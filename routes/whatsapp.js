const express = require('express');
const Worker = require('../models/Worker');
const Job = require('../models/Job');
const { sendJobAcceptanceConfirmation, sendJobRejectionNotification } = require('../services/whatsappService');
const { processJobApplications } = require('../services/jobMatchingService');

const router = express.Router();

// WhatsApp webhook for receiving messages
router.post('/webhook', async (req, res) => {
  try {
    const { Body, From, MessageSid } = req.body;
    
    if (!Body || !From) {
      return res.status(400).json({ error: 'Missing required fields' });
    }
    
    // Extract phone number from WhatsApp format
    const phone = From.replace('whatsapp:', '');
    
    // Find worker by phone number
    const worker = await Worker.findOne({ 
      $or: [
        { phone: phone },
        { whatsappNumber: phone }
      ]
    });
    
    if (!worker) {
      console.log(`Worker not found for phone: ${phone}`);
      return res.status(200).json({ message: 'Worker not found' });
    }
    
    // Process the response
    const response = Body.trim().toUpperCase();
    let result;
    
    if (response === 'YES' || response === 'हाँ' || response === 'అవును' || response === 'ஆம்') {
      result = await handleJobAcceptance(worker);
    } else if (response === 'NO' || response === 'नहीं' || response === 'లేదు' || response === 'இல்லை') {
      result = await handleJobRejection(worker);
    } else {
      // Send help message
      await sendHelpMessage(worker);
      return res.status(200).json({ message: 'Help message sent' });
    }
    
    res.status(200).json({
      message: 'Response processed successfully',
      result
    });
    
  } catch (error) {
    console.error('WhatsApp webhook error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Handle job acceptance via WhatsApp
const handleJobAcceptance = async (worker) => {
  try {
    // Find the most recent job notification for this worker
    // In a real implementation, you'd track which job the worker is responding to
    const recentJobs = await Job.find({
      status: 'open',
      requiredSkills: { $in: worker.skills },
      'location.coordinates': {
        $near: {
          $geometry: {
            type: 'Point',
            coordinates: worker.location.coordinates
          },
          $maxDistance: worker.preferredWorkRadius * 1000
        }
      }
    }).sort({ postedAt: -1 }).limit(1);
    
    if (recentJobs.length === 0) {
      await sendNoJobsMessage(worker);
      return { success: false, message: 'No recent jobs found' };
    }
    
    const job = recentJobs[0];
    
    // Check if worker is still available
    if (!worker.isAvailable || worker.currentJob) {
      await sendAlreadyBusyMessage(worker);
      return { success: false, message: 'Worker is already busy' };
    }
    
    // Check if job is still open
    if (job.status !== 'open') {
      await sendJobAlreadyAssignedMessage(worker);
      return { success: false, message: 'Job already assigned' };
    }
    
    // Add worker to job applications
    await job.addApplication(worker._id, 'Accepted via WhatsApp');
    
    // Try to assign job immediately if it's urgent
    if (job.isUrgent || job.urgency === 'urgent') {
      const assignmentResult = await processJobApplications(job._id);
      
      if (assignmentResult.success && assignmentResult.assignment.worker._id.toString() === worker._id.toString()) {
        // Worker got the job!
        await sendJobAcceptanceConfirmation(worker, job);
        
        // Update worker status
        worker.currentJob = job._id;
        worker.isAvailable = false;
        await worker.save();
        
        return {
          success: true,
          message: 'Job accepted and assigned immediately',
          jobId: job._id,
          immediateAssignment: true
        };
      }
    }
    
    // Send confirmation that application was received
    await sendApplicationReceivedMessage(worker, job);
    
    return {
      success: true,
      message: 'Job application submitted successfully',
      jobId: job._id,
      immediateAssignment: false
    };
    
  } catch (error) {
    console.error('Handle job acceptance error:', error);
    throw error;
  }
};

// Handle job rejection via WhatsApp
const handleJobRejection = async (worker) => {
  try {
    // Send confirmation of rejection
    await sendJobRejectionConfirmation(worker);
    
    return {
      success: true,
      message: 'Job rejection confirmed'
    };
    
  } catch (error) {
    console.error('Handle job rejection error:', error);
    throw error;
  }
};

// Send help message in worker's preferred language
const sendHelpMessage = async (worker) => {
  const language = worker.preferredLanguage || 'hindi';
  
  const messages = {
    hindi: `🤖 Haazri WhatsApp Bot

✅ नौकरी स्वीकार करने के लिए "YES" या "हाँ" लिखें
❌ नौकरी अस्वीकार करने के लिए "NO" या "नहीं" लिखें

अधिक जानकारी के लिए ऐप खोलें।`,
    
    english: `🤖 Haazri WhatsApp Bot

✅ Reply "YES" to accept a job
❌ Reply "NO" to decline a job

Open the app for more details.`,
    
    telugu: `🤖 Haazri WhatsApp Bot

✅ ఉద్యోగాన్ని అంగీకరించడానికి "YES" లేదా "అవును" రాయండి
❌ ఉద్యోగాన్ని తిరస్కరించడానికి "NO" లేదా "లేదు" రాయండి

మరిన్ని వివరాల కోసం యాప్‌ని తెరవండి।`,
    
    tamil: `🤖 Haazri WhatsApp Bot

✅ வேலையை ஏற்க "YES" அல்லது "ஆம்" எழுதுங்கள்
❌ வேலையை நிராகரிக்க "NO" அல்லது "இல்லை" எழுதுங்கள்

மேலும் விவரங்களுக்கு செயலியைத் திறக்கவும்.`
  };
  
  const message = messages[language] || messages.english;
  
  // Send via WhatsApp service
  try {
    await sendWhatsAppMessage(worker, message);
  } catch (error) {
    console.error('Failed to send help message:', error);
  }
};

// Send no jobs available message
const sendNoJobsMessage = async (worker) => {
  const language = worker.preferredLanguage || 'hindi';
  
  const messages = {
    hindi: `😔 वर्तमान में आपके लिए कोई नौकरी उपलब्ध नहीं है।

हम आपको नई नौकरियों के बारे में सूचित करते रहेंगे।
अपनी स्थिति और कौशल अपडेट करने के लिए ऐप खोलें।`,
    
    english: `😔 No jobs are currently available for you.

We'll keep you informed about new opportunities.
Open the app to update your location and skills.`,
    
    telugu: `😔 ప్రస్తుతం మీ కోసం ఎటువంటి ఉద్యోగాలు లేవు.

మేము మీకు కొత్త అవకాశాల గురించి తెలియజేస్తూనే ఉంటాము.
మీ స్థానం మరియు నైపుణ్యాలను నవీకరించడానికి యాప్‌ని తెరవండి.`,
    
    tamil: `😔 தற்போது உங்களுக்கு எந்த வேலைகளும் கிடைக்கவில்லை.

புதிய வாய்ப்புகளைப் பற்றி நாங்கள் உங்களுக்கு தெரிவிக்கிறோம்.
உங்கள் இடம் மற்றும் திறன்களை புதுப்பிக்க செயலியைத் திறக்கவும்.`
  };
  
  const message = messages[language] || messages.english;
  
  try {
    await sendWhatsAppMessage(worker, message);
  } catch (error) {
    console.error('Failed to send no jobs message:', error);
  }
};

// Send already busy message
const sendAlreadyBusyMessage = async (worker) => {
  const language = worker.preferredLanguage || 'hindi';
  
  const messages = {
    hindi: `⚠️ आप वर्तमान में किसी अन्य नौकरी में व्यस्त हैं।

नई नौकरी स्वीकार करने से पहले वर्तमान नौकरी को पूरा करें।
अपनी स्थिति अपडेट करने के लिए ऐप खोलें।`,
    
    english: `⚠️ You are currently busy with another job.

Please complete your current job before accepting a new one.
Open the app to update your status.`,
    
    telugu: `⚠️ మీరు ప్రస్తుతం మరొక ఉద్యోగంలో బిజీగా ఉన్నారు.

కొత్త ఉద్యోగాన్ని అంగీకరించే ముందు మీ ప్రస్తుత ఉద్యోగాన్ని పూర్తి చేయండి.
మీ స్థితిని నవీకరించడానికి యాప్‌ని తెరవండి.`,
    
    tamil: `⚠️ நீங்கள் தற்போது வேறொரு வேலையில் பிஸியாக உள்ளீர்கள்.

புதிய வேலையை ஏற்கும் முன் தற்போதைய வேலையை முடிக்கவும்.
உங்கள் நிலையை புதுப்பிக்க செயலியைத் திறக்கவும்.`
  };
  
  const message = messages[language] || messages.english;
  
  try {
    await sendWhatsAppMessage(worker, message);
  } catch (error) {
    console.error('Failed to send already busy message:', error);
  }
};

// Send job already assigned message
const sendJobAlreadyAssignedMessage = async (worker) => {
  const language = worker.preferredLanguage || 'hindi';
  
  const messages = {
    hindi: `❌ यह नौकरी पहले ही किसी अन्य कर्मचारी को दे दी गई है।

चिंता न करें, हम जल्द ही आपको नए अवसरों के बारे में सूचित करेंगे।
अधिक नौकरियों के लिए ऐप देखते रहें।`,
    
    english: `❌ This job has already been assigned to another worker.

Don't worry, we'll notify you about new opportunities soon.
Keep checking the app for more jobs.`,
    
    telugu: `❌ ఈ ఉద్యోగం ఇప్పటికే మరొక కార్మికునికి ఇవ్వబడింది.

చింతించకండి, మేము వెంటనే మీకు కొత్త అవకాశాల గురించి తెలియజేస్తాము.
మరిన్ని ఉద్యోగాల కోసం యాప్‌ని చూస్తూనే ఉండండి.`,
    
    tamil: `❌ இந்த வேலை ஏற்கனவே வேறொரு தொழிலாளிக்கு ஒதுக்கப்பட்டுள்ளது.

கவலைப்பட வேண்டாம், நாங்கள் விரைவில் புதிய வாய்ப்புகளைப் பற்றி உங்களுக்கு தெரிவிப்போம்.
மேலும் வேலைகளுக்கு செயலியைப் பார்த்துக்கொண்டே இருங்கள்.`
  };
  
  const message = messages[language] || messages.english;
  
  try {
    await sendWhatsAppMessage(worker, message);
  } catch (error) {
    console.error('Failed to send job already assigned message:', error);
  }
};

// Send application received message
const sendApplicationReceivedMessage = async (worker, job) => {
  const language = worker.preferredLanguage || 'hindi';
  
  const messages = {
    hindi: `📝 आपकी नौकरी के लिए आवेदन प्राप्त हो गया है!

📋 नौकरी: ${job.title}
📍 स्थान: ${job.location.address.city || 'निर्दिष्ट स्थान'}
💰 वेतन: ${job.paymentDisplay}

हम जल्द ही आपको निर्णय के बारे में सूचित करेंगे।
अपनी स्थिति देखने के लिए ऐप खोलें।`,
    
    english: `📝 Your job application has been received!

📋 Job: ${job.title}
📍 Location: ${job.location.address.city || 'As specified'}
💰 Pay: ${job.paymentDisplay}

We'll notify you about the decision soon.
Open the app to check your status.`,
    
    telugu: `📝 మీ ఉద్యోగ దరఖాస్తు స్వీకరించబడింది!

📋 ఉద్యోగం: ${job.title}
📍 స్థానం: ${job.location.address.city || 'నిర్దేశించబడిన స్థానం'}
💰 జీతం: ${job.paymentDisplay}

మేము వెంటనే నిర్ణయం గురించి మీకు తెలియజేస్తాము.
మీ స్థితిని చూడటానికి యాప్‌ని తెరవండి.`,
    
    tamil: `📝 உங்கள் வேலை விண்ணப்பம் பெறப்பட்டது!

📋 வேலை: ${job.title}
📍 இடம்: ${job.location.address.city || 'குறிப்பிடப்பட்ட இடம்'}
💰 ஊதியம்: ${job.paymentDisplay}

நாங்கள் விரைவில் முடிவைப் பற்றி உங்களுக்கு தெரிவிப்போம்.
உங்கள் நிலையை பார்க்க செயலியைத் திறக்கவும்.`
  };
  
  const message = messages[language] || messages.english;
  
  try {
    await sendWhatsAppMessage(worker, message);
  } catch (error) {
    console.error('Failed to send application received message:', error);
  }
};

// Send job rejection confirmation
const sendJobRejectionConfirmation = async (worker) => {
  const language = worker.preferredLanguage || 'hindi';
  
  const messages = {
    hindi: `✅ आपकी नौकरी अस्वीकृति की पुष्टि हो गई है।

हम जल्द ही आपको नए अवसरों के बारे में सूचित करेंगे।
अधिक नौकरियों के लिए ऐप देखते रहें।`,
    
    english: `✅ Your job rejection has been confirmed.

We'll notify you about new opportunities soon.
Keep checking the app for more jobs.`,
    
    telugu: `✅ మీ ఉద్యోగ తిరస్కారం నిర్ధారించబడింది.

మేము వెంటనే మీకు కొత్త అవకాశాల గురించి తెలియజేస్తాము.
మరిన్ని ఉద్యోగాల కోసం యాప్‌ని చూస్తూనే ఉండండి.`,
    
    tamil: `✅ உங்கள் வேலை நிராகரிப்பு உறுதிப்படுத்தப்பட்டது.

நாங்கள் விரைவில் புதிய வாய்ப்புகளைப் பற்றி உங்களுக்கு தெரிவிப்போம்.
மேலும் வேலைகளுக்கு செயலியைப் பார்த்துக்கொண்டே இருங்கள்.`
  };
  
  const message = messages[language] || messages.english;
  
  try {
    await sendWhatsAppMessage(worker, message);
  } catch (error) {
    console.error('Failed to send rejection confirmation:', error);
  }
};

// Helper function to send WhatsApp message
const sendWhatsAppMessage = async (worker, message) => {
  try {
    const { sendJobNotification } = require('../services/whatsappService');
    
    // Create a mock job object for the message
    const mockJob = {
      title: 'Message',
      location: { address: { city: 'System' } },
      paymentDisplay: 'N/A',
      estimatedDuration: 0,
      preferredStartDate: new Date()
    };
    
    // Use the existing WhatsApp service
    await sendJobNotification(worker, mockJob);
    
  } catch (error) {
    console.error('Failed to send WhatsApp message:', error);
    throw error;
  }
};

// WhatsApp webhook verification (for Meta Business API)
router.get('/webhook', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];
  
  if (mode === 'subscribe' && token === process.env.WHATSAPP_VERIFY_TOKEN) {
    console.log('WhatsApp webhook verified');
    res.status(200).send(challenge);
  } else {
    console.log('WhatsApp webhook verification failed');
    res.status(403).json({ error: 'Verification failed' });
  }
});

module.exports = router;
