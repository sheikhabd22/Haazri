const twilio = require('twilio');
const axios = require('axios');

// Initialize Twilio client for WhatsApp
const twilioClient = process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN 
  ? twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN)
  : null;

// WhatsApp Business API configuration
const whatsappConfig = {
  token: process.env.WHATSAPP_BUSINESS_TOKEN,
  phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID,
  version: 'v17.0'
};

// Send WhatsApp message via Twilio
const sendWhatsAppViaTwilio = async (to, message) => {
  try {
    if (!twilioClient) {
      throw new Error('Twilio client not configured');
    }
    
    const result = await twilioClient.messages.create({
      body: message,
      from: `whatsapp:${process.env.TWILIO_PHONE_NUMBER}`,
      to: `whatsapp:${to}`
    });
    
    return {
      success: true,
      messageId: result.sid,
      provider: 'twilio'
    };
  } catch (error) {
    console.error('Twilio WhatsApp error:', error);
    return {
      success: false,
      error: error.message,
      provider: 'twilio'
    };
  }
};

// Send WhatsApp message via Meta Business API
const sendWhatsAppViaMeta = async (to, message) => {
  try {
    if (!whatsappConfig.token || !whatsappConfig.phoneNumberId) {
      throw new Error('Meta WhatsApp Business API not configured');
    }
    
    const url = `https://graph.facebook.com/${whatsappConfig.version}/${whatsappConfig.phoneNumberId}/messages`;
    
    const response = await axios.post(url, {
      messaging_product: 'whatsapp',
      to: to,
      type: 'text',
      text: { body: message }
    }, {
      headers: {
        'Authorization': `Bearer ${whatsappConfig.token}`,
        'Content-Type': 'application/json'
      }
    });
    
    return {
      success: true,
      messageId: response.data.messages[0].id,
      provider: 'meta'
    };
  } catch (error) {
    console.error('Meta WhatsApp error:', error);
    return {
      success: false,
      error: error.message,
      provider: 'meta'
    };
  }
};

// Send job notification to worker
const sendJobNotification = async (worker, job) => {
  try {
    const message = createJobNotificationMessage(worker, job);
    const to = worker.whatsappNumber || worker.phone;
    
    // Try Twilio first, fallback to Meta
    let result = await sendWhatsAppViaTwilio(to, message);
    
    if (!result.success) {
      result = await sendWhatsAppViaMeta(to, message);
    }
    
    return result;
  } catch (error) {
    console.error('Send job notification error:', error);
    return {
      success: false,
      error: error.message
    };
  }
};

// Create job notification message in worker's preferred language
const createJobNotificationMessage = (worker, job) => {
  const language = worker.preferredLanguage || 'hindi';
  
  const messages = {
    hindi: `🔨 नई नौकरी मिली है!

📋 काम: ${job.title}
📍 जगह: ${job.location.address.city || 'आपके आसपास'}
💰 वेतन: ${job.paymentDisplay}
⏰ समय: ${job.estimatedDuration} घंटे
📅 तारीख: ${new Date(job.preferredStartDate).toLocaleDateString('hi-IN')}

✅ स्वीकार करने के लिए "YES" लिखें
❌ अस्वीकार करने के लिए "NO" लिखें

अधिक जानकारी के लिए ऐप खोलें।`,
    
    english: `🔨 New Job Available!

📋 Job: ${job.title}
📍 Location: ${job.location.address.city || 'Near you'}
💰 Pay: ${job.paymentDisplay}
⏰ Duration: ${job.estimatedDuration} hours
📅 Date: ${new Date(job.preferredStartDate).toLocaleDateString('en-US')}

✅ Reply "YES" to accept
❌ Reply "NO" to decline

Open the app for more details.`,
    
    telugu: `🔨 కొత్త ఉద్యోగం లభించింది!

📋 పని: ${job.title}
📍 స్థానం: ${job.location.address.city || 'మీ సమీపంలో'}
💰 జీతం: ${job.paymentDisplay}
⏰ కాలం: ${job.estimatedDuration} గంటలు
📅 తేదీ: ${new Date(job.preferredStartDate).toLocaleDateString('te-IN')}

✅ అంగీకరించడానికి "YES" రాయండి
❌ తిరస్కరించడానికి "NO" రాయండి

మరిన్ని వివరాల కోసం యాప్‌ని తెరవండి.`,
    
    tamil: `🔨 புதிய வேலை கிடைத்துள்ளது!

📋 வேலை: ${job.title}
📍 இடம்: ${job.location.address.city || 'உங்களுக்கு அருகில்'}
💰 ஊதியம்: ${job.paymentDisplay}
⏰ காலம்: ${job.estimatedDuration} மணி
📅 தேதி: ${new Date(job.preferredStartDate).toLocaleDateString('ta-IN')}

✅ ஏற்க "YES" எழுதுங்கள்
❌ நிராகரிக்க "NO" எழுதுங்கள்

மேலும் விவரங்களுக்கு செயலியைத் திறக்கவும்.`
  };
  
  return messages[language] || messages.english;
};

// Send bulk job notifications to multiple workers
const sendBulkJobNotifications = async (workers, job) => {
  const results = [];
  
  for (const worker of workers) {
    if (worker.hasWhatsApp && worker.whatsappNumber) {
      const result = await sendJobNotification(worker, job);
      results.push({
        workerId: worker._id,
        phone: worker.phone,
        result
      });
    }
  }
  
  return results;
};

// Send job acceptance confirmation
const sendJobAcceptanceConfirmation = async (worker, job) => {
  try {
    const message = `🎉 Congratulations! You've been assigned the job.

📋 Job: ${job.title}
📍 Location: ${job.location.address.city || 'As specified'}
💰 Pay: ${job.paymentDisplay}
⏰ Duration: ${job.estimatedDuration} hours
📅 Date: ${new Date(job.preferredStartDate).toLocaleDateString()}

Please arrive on time and bring necessary tools.
Contact the job owner if you have any questions.

Good luck! 🚀`;

    const to = worker.whatsappNumber || worker.phone;
    
    let result = await sendWhatsAppViaTwilio(to, message);
    
    if (!result.success) {
      result = await sendWhatsAppViaMeta(to, message);
    }
    
    return result;
  } catch (error) {
    console.error('Send acceptance confirmation error:', error);
    return {
      success: false,
      error: error.message
    };
  }
};

// Send job rejection notification
const sendJobRejectionNotification = async (worker, job) => {
  try {
    const message = `❌ Job Application Update

📋 Job: ${job.title}
📍 Location: ${job.location.address.city || 'As specified'}

Unfortunately, this job has been assigned to another worker.
Don't worry, we'll notify you about new opportunities soon!

Keep checking the app for more jobs. 👍`;

    const to = worker.whatsappNumber || worker.phone;
    
    let result = await sendWhatsAppViaTwilio(to, message);
    
    if (!result.success) {
      result = await sendWhatsAppViaMeta(to, message);
    }
    
    return result;
  } catch (error) {
    console.error('Send rejection notification error:', error);
    return {
      success: false,
      error: error.message
    };
  }
};

module.exports = {
  sendJobNotification,
  sendBulkJobNotifications,
  sendJobAcceptanceConfirmation,
  sendJobRejectionNotification,
  createJobNotificationMessage
};
