const axios = require('axios');
const fs = require('fs');
const path = require('path');

// Google Speech-to-Text configuration
const googleSpeechConfig = {
  apiKey: process.env.GOOGLE_SPEECH_TO_TEXT_API_KEY,
  baseUrl: 'https://speech.googleapis.com/v1/speech:recognize'
};

// OpenAI Whisper configuration
const openaiConfig = {
  apiKey: process.env.OPENAI_API_KEY,
  baseUrl: 'https://api.openai.com/v1/audio/transcriptions'
};

// Language mapping for Indian languages
const languageMapping = {
  'hindi': 'hi-IN',
  'english': 'en-US',
  'telugu': 'te-IN',
  'tamil': 'ta-IN',
  'bengali': 'bn-IN',
  'marathi': 'mr-IN',
  'gujarati': 'gu-IN',
  'kannada': 'kn-IN',
  'malayalam': 'ml-IN',
  'punjabi': 'pa-IN'
};

// Convert speech to text using Google Speech-to-Text
const transcribeWithGoogle = async (audioBuffer, language = 'hi-IN') => {
  try {
    if (!googleSpeechConfig.apiKey) {
      throw new Error('Google Speech-to-Text API key not configured');
    }
    
    const audioContent = audioBuffer.toString('base64');
    
    const requestBody = {
      config: {
        encoding: 'LINEAR16',
        sampleRateHertz: 16000,
        languageCode: language,
        alternativeLanguageCodes: ['en-US', 'hi-IN'],
        enableAutomaticPunctuation: true,
        enableWordTimeOffsets: false,
        enableWordConfidence: true
      },
      audio: {
        content: audioContent
      }
    };
    
    const response = await axios.post(
      `${googleSpeechConfig.baseUrl}?key=${googleSpeechConfig.apiKey}`,
      requestBody,
      {
        headers: {
          'Content-Type': 'application/json'
        }
      }
    );
    
    if (response.data.results && response.data.results.length > 0) {
      const transcript = response.data.results[0].alternatives[0].transcript;
      const confidence = response.data.results[0].alternatives[0].confidence;
      
      return {
        success: true,
        transcript,
        confidence,
        language,
        provider: 'google'
      };
    } else {
      return {
        success: false,
        error: 'No transcription results',
        provider: 'google'
      };
    }
  } catch (error) {
    console.error('Google Speech-to-Text error:', error);
    return {
      success: false,
      error: error.message,
      provider: 'google'
    };
  }
};

// Convert speech to text using OpenAI Whisper
const transcribeWithWhisper = async (audioBuffer, language = 'hi') => {
  try {
    if (!openaiConfig.apiKey) {
      throw new Error('OpenAI API key not configured');
    }
    
    // Save audio buffer to temporary file
    const tempFilePath = path.join(__dirname, '../temp', `audio_${Date.now()}.wav`);
    fs.writeFileSync(tempFilePath, audioBuffer);
    
    // Create form data
    const FormData = require('form-data');
    const form = new FormData();
    form.append('file', fs.createReadStream(tempFilePath));
    form.append('model', 'whisper-1');
    form.append('language', language);
    form.append('response_format', 'json');
    
    const response = await axios.post(openaiConfig.baseUrl, form, {
      headers: {
        'Authorization': `Bearer ${openaiConfig.apiKey}`,
        ...form.getHeaders()
      }
    });
    
    // Clean up temporary file
    fs.unlinkSync(tempFilePath);
    
    if (response.data.text) {
      return {
        success: true,
        transcript: response.data.text,
        confidence: 0.9, // Whisper doesn't provide confidence scores
        language,
        provider: 'whisper'
      };
    } else {
      return {
        success: false,
        error: 'No transcription results',
        provider: 'whisper'
      };
    }
  } catch (error) {
    console.error('OpenAI Whisper error:', error);
    return {
      success: false,
      error: error.message,
      provider: 'whisper'
    };
  }
};

// Main transcription function with fallback
const transcribeSpeech = async (audioBuffer, preferredLanguage = 'hindi') => {
  try {
    const languageCode = languageMapping[preferredLanguage] || 'hi-IN';
    const whisperLanguage = preferredLanguage === 'english' ? 'en' : 'hi';
    
    // Try Google Speech-to-Text first
    let result = await transcribeWithGoogle(audioBuffer, languageCode);
    
    if (result.success) {
      return result;
    }
    
    // Fallback to OpenAI Whisper
    result = await transcribeWithWhisper(audioBuffer, whisperLanguage);
    
    if (result.success) {
      return result;
    }
    
    // If both fail, return error
    return {
      success: false,
      error: 'Both transcription services failed',
      provider: 'none'
    };
  } catch (error) {
    console.error('Speech transcription error:', error);
    return {
      success: false,
      error: error.message,
      provider: 'none'
    };
  }
};

// Process voice job search query
const processVoiceJobSearch = async (audioBuffer, worker) => {
  try {
    // Transcribe speech to text
    const transcription = await transcribeSpeech(
      audioBuffer, 
      worker.preferredLanguage
    );
    
    if (!transcription.success) {
      return {
        success: false,
        error: 'Failed to transcribe speech',
        transcription
      };
    }
    
    // Extract job search keywords from transcript
    const keywords = extractJobKeywords(transcription.transcript, worker.preferredLanguage);
    
    return {
      success: true,
      transcript: transcription.transcript,
      keywords,
      language: worker.preferredLanguage,
      confidence: transcription.confidence
    };
  } catch (error) {
    console.error('Voice job search error:', error);
    return {
      success: false,
      error: error.message
    };
  }
};

// Extract job search keywords from transcript
const extractJobKeywords = (transcript, language) => {
  const keywords = {
    skills: [],
    location: [],
    time: [],
    pay: []
  };
  
  const lowerTranscript = transcript.toLowerCase();
  
  // Extract skills
  const skillKeywords = [
    'plumbing', 'electrical', 'carpentry', 'painting', 'cleaning',
    'gardening', 'construction', 'welding', 'masonry', 'roofing',
    'flooring', 'tiling', 'plastering', 'landscaping', 'maintenance',
    'installation', 'repair', 'assembly', 'packing', 'loading'
  ];
  
  skillKeywords.forEach(skill => {
    if (lowerTranscript.includes(skill)) {
      keywords.skills.push(skill);
    }
  });
  
  // Extract location keywords (common Indian cities)
  const locationKeywords = [
    'mumbai', 'delhi', 'bangalore', 'hyderabad', 'chennai', 'kolkata',
    'pune', 'ahmedabad', 'jaipur', 'lucknow', 'kanpur', 'nagpur',
    'indore', 'thane', 'bhopal', 'visakhapatnam', 'patna', 'vadodara'
  ];
  
  locationKeywords.forEach(location => {
    if (lowerTranscript.includes(location)) {
      keywords.location.push(location);
    }
  });
  
  // Extract time-related keywords
  const timeKeywords = [
    'today', 'tomorrow', 'morning', 'afternoon', 'evening', 'night',
    'urgent', 'immediate', 'asap', 'quick', 'fast'
  ];
  
  timeKeywords.forEach(time => {
    if (lowerTranscript.includes(time)) {
      keywords.time.push(time);
    }
  });
  
  // Extract payment-related keywords
  const payKeywords = [
    'high', 'good', 'best', 'reasonable', 'negotiable', 'fixed',
    'hourly', 'daily', 'weekly', 'monthly'
  ];
  
  payKeywords.forEach(pay => {
    if (lowerTranscript.includes(pay)) {
      keywords.pay.push(pay);
    }
  });
  
  return keywords;
};

// Get supported languages
const getSupportedLanguages = () => {
  return Object.keys(languageMapping).map(lang => ({
    code: lang,
    name: getLanguageName(lang),
    googleCode: languageMapping[lang]
  }));
};

// Get language display name
const getLanguageName = (code) => {
  const names = {
    'hindi': 'हिंदी',
    'english': 'English',
    'telugu': 'తెలుగు',
    'tamil': 'தமிழ்',
    'bengali': 'বাংলা',
    'marathi': 'मराठी',
    'gujarati': 'ગુજરાતી',
    'kannada': 'ಕನ್ನಡ',
    'malayalam': 'മലയാളം',
    'punjabi': 'ਪੰਜਾਬੀ'
  };
  
  return names[code] || code;
};

module.exports = {
  transcribeSpeech,
  processVoiceJobSearch,
  extractJobKeywords,
  getSupportedLanguages,
  getLanguageName,
  transcribeWithGoogle,
  transcribeWithWhisper
};
