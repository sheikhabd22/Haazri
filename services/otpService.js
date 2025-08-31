const twilio = require('twilio');

// In-memory OTP storage (in production, use Redis or database)
const otpStorage = new Map();

// Initialize Twilio client
const twilioClient = process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN 
  ? twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN)
  : null;

// Generate 6-digit OTP
const generateOTP = () => {
  return Math.floor(100000 + Math.random() * 900000).toString();
};

// Send OTP via SMS
const sendOTPViaSMS = async (phone, otp) => {
  try {
    if (twilioClient) {
      // Use Twilio SMS
      await twilioClient.messages.create({
        body: `Your Haazri verification code is: ${otp}. Valid for 10 minutes.`,
        from: process.env.TWILIO_PHONE_NUMBER,
        to: phone
      });
    } else {
      // Use SMS Gateway API
      const response = await fetch(process.env.SMS_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${process.env.SMS_API_KEY}`
        },
        body: JSON.stringify({
          to: phone,
          message: `Your Haazri verification code is: ${otp}. Valid for 10 minutes.`,
          sender_id: process.env.SMS_SENDER_ID
        })
      });
      
      if (!response.ok) {
        throw new Error('SMS gateway error');
      }
    }
    
    return true;
  } catch (error) {
    console.error('SMS sending error:', error);
    return false;
  }
};

// Send OTP
const sendOTP = async (phone) => {
  try {
    const otp = generateOTP();
    const expiryTime = Date.now() + 10 * 60 * 1000; // 10 minutes
    
    // Store OTP with expiry
    otpStorage.set(phone, {
      otp,
      expiry: expiryTime
    });
    
    // Send OTP via SMS
    const sent = await sendOTPViaSMS(phone, otp);
    
    if (!sent) {
      otpStorage.delete(phone);
      throw new Error('Failed to send OTP');
    }
    
    // Clean up expired OTPs
    setTimeout(() => {
      otpStorage.delete(phone);
    }, 10 * 60 * 1000);
    
    return otp;
  } catch (error) {
    console.error('Send OTP error:', error);
    throw error;
  }
};

// Verify OTP
const verifyOTP = (phone, otp) => {
  try {
    const storedData = otpStorage.get(phone);
    
    if (!storedData) {
      return false;
    }
    
    if (Date.now() > storedData.expiry) {
      otpStorage.delete(phone);
      return false;
    }
    
    if (storedData.otp === otp) {
      otpStorage.delete(phone);
      return true;
    }
    
    return false;
  } catch (error) {
    console.error('Verify OTP error:', error);
    return false;
  }
};

// Resend OTP
const resendOTP = async (phone) => {
  try {
    // Remove existing OTP if any
    otpStorage.delete(phone);
    
    // Send new OTP
    return await sendOTP(phone);
  } catch (error) {
    console.error('Resend OTP error:', error);
    throw error;
  }
};

// Check if OTP exists and is valid
const hasValidOTP = (phone) => {
  const storedData = otpStorage.get(phone);
  return storedData && Date.now() <= storedData.expiry;
};

module.exports = {
  sendOTP,
  verifyOTP,
  resendOTP,
  hasValidOTP
};
