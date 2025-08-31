const express = require('express');
const multer = require('multer');
const Worker = require('../models/Worker');
const Job = require('../models/Job');
const { 
  transcribeSpeech, 
  processVoiceJobSearch, 
  getSupportedLanguages 
} = require('../services/speechService');
const { getJobRecommendations } = require('../services/jobMatchingService');
const { authenticateToken, authenticateWorker } = require('../middleware/auth');

const router = express.Router();

// Configure multer for audio file uploads
const storage = multer.memoryStorage();
const upload = multer({ 
  storage: storage,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit
    files: 1
  },
  fileFilter: (req, file, cb) => {
    // Accept audio files
    if (file.mimetype.startsWith('audio/')) {
      cb(null, true);
    } else {
      cb(new Error('Only audio files are allowed'), false);
    }
  }
});

// Voice job search endpoint
router.post('/voice-search', authenticateWorker, upload.single('audio'), async (req, res) => {
  try {
    const { userId } = req.user;
    const { language, searchRadius } = req.body;
    
    if (!req.file) {
      return res.status(400).json({ error: 'Audio file is required' });
    }
    
    // Get worker details
    const worker = await Worker.findById(userId);
    if (!worker) {
      return res.status(404).json({ error: 'Worker not found' });
    }
    
    // Process voice job search
    const result = await processVoiceJobSearch(
      req.file.buffer, 
      worker
    );
    
    if (!result.success) {
      return res.status(400).json({ 
        error: 'Failed to process voice search',
        details: result.error
      });
    }
    
    // Extract search parameters from transcript
    const { skills, location, time, pay } = result.keywords;
    
    // Build job search query
    const searchQuery = {
      status: 'open',
      requiredSkills: skills.length > 0 ? { $in: skills } : { $in: worker.skills }
    };
    
    // Add location filter if specified
    if (location.length > 0) {
      // For now, we'll search by city name
      // In a real implementation, you'd use geocoding to convert city names to coordinates
      searchQuery['location.address.city'] = { 
        $regex: location.join('|'), 
        $options: 'i' 
      };
    } else {
      // Use worker's location and preferred radius
      const radius = searchRadius || worker.preferredWorkRadius;
      searchQuery['location.coordinates'] = {
        $near: {
          $geometry: {
            type: 'Point',
            coordinates: worker.location.coordinates
          },
          $maxDistance: radius * 1000 // Convert to meters
        }
      };
    }
    
    // Add time filter if specified
    if (time.includes('urgent') || time.includes('immediate') || time.includes('asap')) {
      searchQuery.isUrgent = true;
    }
    
    // Add pay filter if specified
    if (pay.includes('high') || pay.includes('good') || pay.includes('best')) {
      searchQuery['payment.amount'] = { $gte: worker.minHourlyRate * 1.5 };
    }
    
    // Search for jobs
    const jobs = await Job.find(searchQuery)
      .populate('jobOwner', 'name businessName rating')
      .sort({ postedAt: -1 })
      .limit(20);
    
    // Get job recommendations with relevance scores
    const jobRecommendations = await getJobRecommendations(userId, 20);
    
    // Filter recommendations based on voice search criteria
    const filteredRecommendations = jobRecommendations.filter(rec => {
      // Check if job matches voice search criteria
      if (skills.length > 0) {
        const hasMatchingSkill = skills.some(skill => 
          rec.job.requiredSkills.includes(skill)
        );
        if (!hasMatchingSkill) return false;
      }
      
      if (location.length > 0) {
        const city = rec.job.location.address.city || '';
        const hasMatchingLocation = location.some(loc => 
          city.toLowerCase().includes(loc.toLowerCase())
        );
        if (!hasMatchingLocation) return false;
      }
      
      return true;
    });
    
    res.json({
      success: true,
      transcript: result.transcript,
      keywords: result.keywords,
      language: result.language,
      confidence: result.confidence,
      searchResults: {
        totalJobs: jobs.length,
        jobs: jobs,
        recommendations: filteredRecommendations.slice(0, 10)
      },
      searchQuery: searchQuery
    });
    
  } catch (error) {
    console.error('Voice job search error:', error);
    res.status(500).json({ error: 'Failed to process voice search' });
  }
});

// Speech-to-text transcription endpoint
router.post('/transcribe', upload.single('audio'), async (req, res) => {
  try {
    const { language = 'hindi' } = req.body;
    
    if (!req.file) {
      return res.status(400).json({ error: 'Audio file is required' });
    }
    
    // Transcribe speech to text
    const result = await transcribeSpeech(req.file.buffer, language);
    
    if (!result.success) {
      return res.status(400).json({ 
        error: 'Failed to transcribe speech',
        details: result.error
      });
    }
    
    res.json({
      success: true,
      transcript: result.transcript,
      confidence: result.confidence,
      language: result.language,
      provider: result.provider
    });
    
  } catch (error) {
    console.error('Speech transcription error:', error);
    res.status(500).json({ error: 'Failed to transcribe speech' });
  }
});

// Get supported languages
router.get('/languages', (req, res) => {
  try {
    const languages = getSupportedLanguages();
    
    res.json({
      success: true,
      languages: languages
    });
    
  } catch (error) {
    console.error('Get languages error:', error);
    res.status(500).json({ error: 'Failed to get supported languages' });
  }
});

// Voice job search with text input (for testing)
router.post('/text-search', authenticateWorker, async (req, res) => {
  try {
    const { userId } = req.user;
    const { text, language = 'hindi', searchRadius } = req.body;
    
    if (!text) {
      return res.status(400).json({ error: 'Text input is required' });
    }
    
    // Get worker details
    const worker = await Worker.findById(userId);
    if (!worker) {
      return res.status(404).json({ error: 'Worker not found' });
    }
    
    // Extract keywords from text (simplified version)
    const keywords = extractKeywordsFromText(text, language);
    
    // Build job search query
    const searchQuery = {
      status: 'open',
      requiredSkills: keywords.skills.length > 0 ? { $in: keywords.skills } : { $in: worker.skills }
    };
    
    // Add location filter if specified
    if (keywords.location.length > 0) {
      searchQuery['location.address.city'] = { 
        $regex: keywords.location.join('|'), 
        $options: 'i' 
      };
    } else {
      // Use worker's location and preferred radius
      const radius = searchRadius || worker.preferredWorkRadius;
      searchQuery['location.coordinates'] = {
        $near: {
          $geometry: {
            type: 'Point',
            coordinates: worker.location.coordinates
          },
          $maxDistance: radius * 1000
        }
      };
    }
    
    // Search for jobs
    const jobs = await Job.find(searchQuery)
      .populate('jobOwner', 'name businessName rating')
      .sort({ postedAt: -1 })
      .limit(20);
    
    // Get job recommendations
    const jobRecommendations = await getJobRecommendations(userId, 20);
    
    res.json({
      success: true,
      inputText: text,
      keywords: keywords,
      language: language,
      searchResults: {
        totalJobs: jobs.length,
        jobs: jobs,
        recommendations: jobRecommendations.slice(0, 10)
      }
    });
    
  } catch (error) {
    console.error('Text job search error:', error);
    res.status(500).json({ error: 'Failed to process text search' });
  }
});

// Helper function to extract keywords from text
const extractKeywordsFromText = (text, language) => {
  const lowerText = text.toLowerCase();
  
  const keywords = {
    skills: [],
    location: [],
    time: [],
    pay: []
  };
  
  // Extract skills
  const skillKeywords = [
    'plumbing', 'electrical', 'carpentry', 'painting', 'cleaning',
    'gardening', 'construction', 'welding', 'masonry', 'roofing',
    'flooring', 'tiling', 'plastering', 'landscaping', 'maintenance',
    'installation', 'repair', 'assembly', 'packing', 'loading'
  ];
  
  skillKeywords.forEach(skill => {
    if (lowerText.includes(skill)) {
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
    if (lowerText.includes(location)) {
      keywords.location.push(location);
    }
  });
  
  // Extract time-related keywords
  const timeKeywords = [
    'today', 'tomorrow', 'morning', 'afternoon', 'evening', 'night',
    'urgent', 'immediate', 'asap', 'quick', 'fast'
  ];
  
  timeKeywords.forEach(time => {
    if (lowerText.includes(time)) {
      keywords.time.push(time);
    }
  });
  
  // Extract payment-related keywords
  const payKeywords = [
    'high', 'good', 'best', 'reasonable', 'negotiable', 'fixed',
    'hourly', 'daily', 'weekly', 'monthly'
  ];
  
  payKeywords.forEach(pay => {
    if (lowerText.includes(pay)) {
      keywords.pay.push(pay);
    }
  });
  
  return keywords;
};

// Test endpoint for voice search (without authentication)
router.post('/test-voice-search', upload.single('audio'), async (req, res) => {
  try {
    const { language = 'hindi' } = req.body;
    
    if (!req.file) {
      return res.status(400).json({ error: 'Audio file is required' });
    }
    
    // Transcribe speech to text
    const result = await transcribeSpeech(req.file.buffer, language);
    
    if (!result.success) {
      return res.status(400).json({ 
        error: 'Failed to transcribe speech',
        details: result.error
      });
    }
    
    // Extract keywords
    const keywords = extractKeywordsFromText(result.transcript, language);
    
    res.json({
      success: true,
      transcript: result.transcript,
      keywords: keywords,
      language: result.language,
      confidence: result.confidence,
      provider: result.provider
    });
    
  } catch (error) {
    console.error('Test voice search error:', error);
    res.status(500).json({ error: 'Failed to process test voice search' });
  }
});

module.exports = router;
