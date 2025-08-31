const twilio = require('twilio');

// Initialize Twilio client for voice calls
const twilioClient = process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN 
  ? twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN)
  : null;

// Generate TwiML for job notification call
const generateJobNotificationTwiML = (job, language = 'hindi') => {
  const messages = {
    hindi: {
      greeting: 'नमस्ते, आपको Haazri से एक नई नौकरी मिली है।',
      jobDetails: `काम: ${job.title}, जगह: ${job.location.address.city || 'आपके आसपास'}, वेतन: ${job.paymentDisplay}, समय: ${job.estimatedDuration} घंटे।`,
      accept: 'स्वीकार करने के लिए एक दबाएं।',
      decline: 'अस्वीकार करने के लिए दो दबाएं।',
      repeat: 'दोहराने के लिए तीन दबाएं।',
      goodbye: 'धन्यवाद, अलविदा।'
    },
    english: {
      greeting: 'Hello, you have a new job from Haazri.',
      jobDetails: `Job: ${job.title}, Location: ${job.location.address.city || 'Near you'}, Pay: ${job.paymentDisplay}, Duration: ${job.estimatedDuration} hours.`,
      accept: 'Press one to accept.',
      decline: 'Press two to decline.',
      repeat: 'Press three to repeat.',
      goodbye: 'Thank you, goodbye.'
    },
    telugu: {
      greeting: 'నమస్కారం, మీకు Haazri నుండి కొత్త ఉద్యోగం లభించింది.',
      jobDetails: `పని: ${job.title}, స్థానం: ${job.location.address.city || 'మీ సమీపంలో'}, జీతం: ${job.paymentDisplay}, కాలం: ${job.estimatedDuration} గంటలు.`,
      accept: 'అంగీకరించడానికి ఒకటి నొక్కండి.',
      decline: 'తిరస్కరించడానికి రెండు నొక్కండి.',
      repeat: 'మళ్లీ వినడానికి మూడు నొక్కండి.',
      goodbye: 'ధన్యవాదాలు, వీడ్కోలు.'
    },
    tamil: {
      greeting: 'வணக்கம், Haazri இலிருந்து உங்களுக்கு புதிய வேலை கிடைத்துள்ளது.',
      jobDetails: `வேலை: ${job.title}, இடம்: ${job.location.address.city || 'உங்களுக்கு அருகில்'}, ஊதியம்: ${job.paymentDisplay}, காலம்: ${job.estimatedDuration} மணி.`,
      accept: 'ஏற்க ஒன்று அழுத்தவும்.',
      decline: 'நிராகரிக்க இரண்டு அழுத்தவும்.',
      repeat: 'மீண்டும் கேட்க மூன்று அழுத்தவும்.',
      goodbye: 'நன்றி, விடைபெறுகிறேன்.'
    }
  };
  
  const msg = messages[language] || messages.english;
  
  return `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say voice="alice" language="${language === 'hindi' ? 'hi-IN' : language === 'telugu' ? 'te-IN' : language === 'tamil' ? 'ta-IN' : 'en-US'}">${msg.greeting}</Say>
  <Pause length="1"/>
  <Say voice="alice" language="${language === 'hindi' ? 'hi-IN' : language === 'telugu' ? 'te-IN' : language === 'tamil' ? 'ta-IN' : 'en-US'}">${msg.jobDetails}</Say>
  <Pause length="1"/>
  <Say voice="alice" language="${language === 'hindi' ? 'hi-IN' : language === 'telugu' ? 'te-IN' : language === 'tamil' ? 'ta-IN' : 'en-US'}">${msg.accept}</Say>
  <Pause length="1"/>
  <Say voice="alice" language="${language === 'hindi' ? 'hi-IN' : language === 'telugu' ? 'te-IN' : language === 'tamil' ? 'ta-IN' : 'en-US'}">${msg.decline}</Say>
  <Pause length="1"/>
  <Say voice="alice" language="${language === 'hindi' ? 'hi-IN' : language === 'telugu' ? 'te-IN' : language === 'tamil' ? 'ta-IN' : 'en-US'}">${msg.repeat}</Say>
  <Pause length="1"/>
  <Gather numDigits="1" action="/api/ivr/handle-response" method="POST" timeout="10">
    <Say voice="alice" language="${language === 'hindi' ? 'hi-IN' : language === 'telugu' ? 'te-IN' : language === 'tamil' ? 'ta-IN' : 'en-US'}">${msg.repeat}</Say>
  </Gather>
  <Say voice="alice" language="${language === 'hindi' ? 'hi-IN' : language === 'telugu' ? 'te-IN' : language === 'tamil' ? 'ta-IN' : 'en-US'}">${msg.goodbye}</Say>
</Response>`;
};

// Generate TwiML for job acceptance confirmation
const generateAcceptanceTwiML = (job, language = 'hindi') => {
  const messages = {
    hindi: {
      confirmation: 'बधाई हो! आपको यह नौकरी मिल गई है।',
      details: `काम: ${job.title}, जगह: ${job.location.address.city || 'निर्दिष्ट स्थान'}, तारीख: ${new Date(job.preferredStartDate).toLocaleDateString('hi-IN')}।`,
      instructions: 'समय पर पहुंचें और आवश्यक औजार लाएं। किसी भी प्रश्न के लिए नौकरी मालिक से संपर्क करें।',
      goodbye: 'शुभकामनाएं!'
    },
    english: {
      confirmation: 'Congratulations! You have been assigned this job.',
      details: `Job: ${job.title}, Location: ${job.location.address.city || 'As specified'}, Date: ${new Date(job.preferredStartDate).toLocaleDateString('en-US')}.`,
      instructions: 'Please arrive on time and bring necessary tools. Contact the job owner if you have any questions.',
      goodbye: 'Good luck!'
    }
  };
  
  const msg = messages[language] || messages.english;
  
  return `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say voice="alice" language="${language === 'hindi' ? 'hi-IN' : 'en-US'}">${msg.confirmation}</Say>
  <Pause length="1"/>
  <Say voice="alice" language="${language === 'hindi' ? 'hi-IN' : 'en-US'}">${msg.details}</Say>
  <Pause length="1"/>
  <Say voice="alice" language="${language === 'hindi' ? 'hi-IN' : 'en-US'}">${msg.instructions}</Say>
  <Pause length="1"/>
  <Say voice="alice" language="${language === 'hindi' ? 'hi-IN' : 'en-US'}">${msg.goodbye}</Say>
</Response>`;
};

// Generate TwiML for job rejection
const generateRejectionTwiML = (job, language = 'hindi') => {
  const messages = {
    hindi: {
      message: 'यह नौकरी दूसरे कर्मचारी को दे दी गई है। चिंता न करें, हम जल्द ही आपको नए अवसरों के बारे में सूचित करेंगे।',
      goodbye: 'धन्यवाद, अलविदा।'
    },
    english: {
      message: 'This job has been assigned to another worker. Don\'t worry, we\'ll notify you about new opportunities soon.',
      goodbye: 'Thank you, goodbye.'
    }
  };
  
  const msg = messages[language] || messages.english;
  
  return `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say voice="alice" language="${language === 'hindi' ? 'hi-IN' : 'en-US'}">${msg.message}</Say>
  <Pause length="1"/>
  <Say voice="alice" language="${language === 'hindi' ? 'hi-IN' : 'en-US'}">${msg.goodbye}</Say>
</Response>`;
};

// Make IVR call to worker
const makeIVRCall = async (worker, job, callType = 'notification') => {
  try {
    if (!twilioClient) {
      throw new Error('Twilio client not configured');
    }
    
    let twiml;
    switch (callType) {
      case 'notification':
        twiml = generateJobNotificationTwiML(job, worker.preferredLanguage);
        break;
      case 'acceptance':
        twiml = generateAcceptanceTwiML(job, worker.preferredLanguage);
        break;
      case 'rejection':
        twiml = generateRejectionTwiML(job, worker.preferredLanguage);
        break;
      default:
        twiml = generateJobNotificationTwiML(job, worker.preferredLanguage);
    }
    
    const call = await twilioClient.calls.create({
      twiml: twiml,
      to: worker.phone,
      from: process.env.TWILIO_PHONE_NUMBER,
      statusCallback: `${process.env.BASE_URL}/api/ivr/call-status`,
      statusCallbackEvent: ['completed', 'answered', 'busy', 'failed', 'no-answer'],
      statusCallbackMethod: 'POST'
    });
    
    return {
      success: true,
      callSid: call.sid,
      status: call.status,
      provider: 'twilio'
    };
  } catch (error) {
    console.error('IVR call error:', error);
    return {
      success: false,
      error: error.message,
      provider: 'twilio'
    };
  }
};

// Send bulk IVR notifications
const sendBulkIVRNotifications = async (workers, job) => {
  const results = [];
  
  for (const worker of workers) {
    if (worker.prefersIVR || !worker.hasWhatsApp) {
      const result = await makeIVRCall(worker, job, 'notification');
      results.push({
        workerId: worker._id,
        phone: worker.phone,
        result
      });
    }
  }
  
  return results;
};

// Handle IVR response (accept/decline)
const handleIVRResponse = (digits, workerId, jobId) => {
  const response = parseInt(digits);
  
  switch (response) {
    case 1: // Accept
      return { action: 'accept', workerId, jobId };
    case 2: // Decline
      return { action: 'decline', workerId, jobId };
    case 3: // Repeat
      return { action: 'repeat', workerId, jobId };
    default:
      return { action: 'invalid', workerId, jobId };
  }
};

// Get call status
const getCallStatus = async (callSid) => {
  try {
    if (!twilioClient) {
      throw new Error('Twilio client not configured');
    }
    
    const call = await twilioClient.calls(callSid).fetch();
    return {
      callSid: call.sid,
      status: call.status,
      duration: call.duration,
      startTime: call.startTime,
      endTime: call.endTime
    };
  } catch (error) {
    console.error('Get call status error:', error);
    return {
      error: error.message
    };
  }
};

module.exports = {
  makeIVRCall,
  sendBulkIVRNotifications,
  handleIVRResponse,
  getCallStatus,
  generateJobNotificationTwiML,
  generateAcceptanceTwiML,
  generateRejectionTwiML
};
