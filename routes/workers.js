const express = require('express');
const Worker = require('../models/Worker');
const Job = require('../models/Job');
const { authenticateToken, authenticateWorker } = require('../middleware/auth');
const { getJobRecommendations, updateWorkerLocation, getJobMarketInsights } = require('../services/jobMatchingService');

const router = express.Router();

// Get worker profile
router.get('/profile', authenticateWorker, async (req, res) => {
  try {
    const { userId } = req.user;
    
    const worker = await Worker.findById(userId).select('-aadhaarNumber');
    if (!worker) {
      return res.status(404).json({ error: 'Worker not found' });
    }
    
    res.json({
      success: true,
      worker: worker
    });
    
  } catch (error) {
    console.error('Get worker profile error:', error);
    res.status(500).json({ error: 'Failed to get worker profile' });
  }
});

// Update worker profile
router.put('/profile', authenticateWorker, async (req, res) => {
  try {
    const { userId } = req.user;
    const updateData = req.body;
    
    // Remove sensitive fields that shouldn't be updated via this endpoint
    delete updateData.phone;
    delete updateData.isPhoneVerified;
    delete updateData.isAadhaarVerified;
    delete updateData.aadhaarNumber;
    
    const worker = await Worker.findByIdAndUpdate(
      userId,
      updateData,
      { new: true, runValidators: true }
    ).select('-aadhaarNumber');
    
    if (!worker) {
      return res.status(404).json({ error: 'Worker not found' });
    }
    
    res.json({
      success: true,
      message: 'Profile updated successfully',
      worker: worker
    });
    
  } catch (error) {
    console.error('Update worker profile error:', error);
    res.status(500).json({ error: 'Failed to update worker profile' });
  }
});

// Update worker location
router.put('/location', authenticateWorker, async (req, res) => {
  try {
    const { userId } = req.user;
    const { lat, lng, address } = req.body;
    
    if (!lat || !lng) {
      return res.status(400).json({ error: 'Latitude and longitude are required' });
    }
    
    const result = await updateWorkerLocation(userId, { lat, lng, address });
    
    res.json({
      success: true,
      message: 'Location updated successfully',
      result: result
    });
    
  } catch (error) {
    console.error('Update worker location error:', error);
    res.status(500).json({ error: 'Failed to update location' });
  }
});

// Get job recommendations for worker
router.get('/job-recommendations', authenticateWorker, async (req, res) => {
  try {
    const { userId } = req.user;
    const { limit = 20, skills, location, minPay, maxPay } = req.query;
    
    // Get base recommendations
    let recommendations = await getJobRecommendations(userId, parseInt(limit));
    
    // Apply additional filters if provided
    if (skills) {
      const skillArray = skills.split(',');
      recommendations = recommendations.filter(rec => 
        skillArray.some(skill => rec.job.requiredSkills.includes(skill))
      );
    }
    
    if (location && location.lat && location.lng) {
      // Filter by custom location if provided
      const { calculateDistance } = require('../services/jobMatchingService');
      recommendations = recommendations.filter(rec => {
        const distance = calculateDistance(
          location.lat,
          location.lng,
          rec.job.location.coordinates[1],
          rec.job.location.coordinates[0]
        );
        return distance <= (location.radius || 50); // Default 50km radius
      });
    }
    
    if (minPay || maxPay) {
      recommendations = recommendations.filter(rec => {
        const pay = rec.job.payment.amount;
        if (minPay && pay < parseFloat(minPay)) return false;
        if (maxPay && pay > parseFloat(maxPay)) return false;
        return true;
      });
    }
    
    res.json({
      success: true,
      recommendations: recommendations,
      total: recommendations.length
    });
    
  } catch (error) {
    console.error('Get job recommendations error:', error);
    res.status(500).json({ error: 'Failed to get job recommendations' });
  }
});

// Get worker's job history
router.get('/job-history', authenticateWorker, async (req, res) => {
  try {
    const { userId } = req.user;
    const { status, page = 1, limit = 20 } = req.query;
    
    const query = { assignedWorker: userId };
    if (status) {
      query.status = status;
    }
    
    const skip = (page - 1) * limit;
    
    const jobs = await Job.find(query)
      .populate('jobOwner', 'name businessName rating')
      .sort({ assignedAt: -1 })
      .skip(skip)
      .limit(parseInt(limit));
    
    const total = await Job.countDocuments(query);
    
    res.json({
      success: true,
      jobs: jobs,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      }
    });
    
  } catch (error) {
    console.error('Get job history error:', error);
    res.status(500).json({ error: 'Failed to get job history' });
  }
});

// Get worker's current job
router.get('/current-job', authenticateWorker, async (req, res) => {
  try {
    const { userId } = req.user;
    
    const worker = await Worker.findById(userId);
    if (!worker || !worker.currentJob) {
      return res.json({
        success: true,
        hasCurrentJob: false,
        currentJob: null
      });
    }
    
    const currentJob = await Job.findById(worker.currentJob)
      .populate('jobOwner', 'name businessName phone rating');
    
    if (!currentJob) {
      // Clear invalid current job reference
      await Worker.findByIdAndUpdate(userId, { currentJob: null, isAvailable: true });
      
      return res.json({
        success: true,
        hasCurrentJob: false,
        currentJob: null
      });
    }
    
    res.json({
      success: true,
      hasCurrentJob: true,
      currentJob: currentJob
    });
    
  } catch (error) {
    console.error('Get current job error:', error);
    res.status(500).json({ error: 'Failed to get current job' });
  }
});

// Update worker availability status
router.put('/availability', authenticateWorker, async (req, res) => {
  try {
    const { userId } = req.user;
    const { isAvailable, currentJob } = req.body;
    
    const updateData = {};
    if (typeof isAvailable === 'boolean') {
      updateData.isAvailable = isAvailable;
    }
    if (currentJob !== undefined) {
      updateData.currentJob = currentJob;
    }
    
    const worker = await Worker.findByIdAndUpdate(
      userId,
      updateData,
      { new: true, runValidators: true }
    ).select('-aadhaarNumber');
    
    if (!worker) {
      return res.status(404).json({ error: 'Worker not found' });
    }
    
    res.json({
      success: true,
      message: 'Availability updated successfully',
      worker: worker
    });
    
  } catch (error) {
    console.error('Update availability error:', error);
    res.status(500).json({ error: 'Failed to update availability' });
  }
});

// Get worker statistics
router.get('/statistics', authenticateWorker, async (req, res) => {
  try {
    const { userId } = req.user;
    
    const worker = await Worker.findById(userId);
    if (!worker) {
      return res.status(404).json({ error: 'Worker not found' });
    }
    
    // Get job statistics
    const totalJobs = await Job.countDocuments({ assignedWorker: userId });
    const completedJobs = await Job.countDocuments({ 
      assignedWorker: userId, 
      status: 'completed' 
    });
    const activeJobs = await Job.countDocuments({ 
      assignedWorker: userId, 
      status: { $in: ['assigned', 'in_progress'] } 
    });
    
    // Calculate earnings (if payment tracking is implemented)
    const earnings = {
      total: 0,
      thisMonth: 0,
      thisWeek: 0
    };
    
    // Get response time statistics
    const responseTimeStats = {
      average: worker.responseTime.average || 0,
      count: worker.responseTime.count || 0
    };
    
    // Get badge information
    const badges = worker.badges || [];
    
    res.json({
      success: true,
      statistics: {
        totalJobs,
        completedJobs,
        activeJobs,
        earnings,
        responseTime: responseTimeStats,
        badges,
        rating: worker.rating,
        experience: worker.experience
      }
    });
    
  } catch (error) {
    console.error('Get worker statistics error:', error);
    res.status(500).json({ error: 'Failed to get worker statistics' });
  }
});

// Get job market insights for worker's area
router.get('/market-insights', authenticateWorker, async (req, res) => {
  try {
    const { userId } = req.user;
    const { radius = 50 } = req.query;
    
    const worker = await Worker.findById(userId);
    if (!worker) {
      return res.status(404).json({ error: 'Worker not found' });
    }
    
    const insights = await getJobMarketInsights(worker.location, parseInt(radius));
    
    res.json({
      success: true,
      insights: insights
    });
    
  } catch (error) {
    console.error('Get market insights error:', error);
    res.status(500).json({ error: 'Failed to get market insights' });
  }
});

// Search jobs with filters
router.get('/search-jobs', authenticateWorker, async (req, res) => {
  try {
    const { userId } = req.user;
    const { 
      skills, 
      location, 
      minPay, 
      maxPay, 
      urgency, 
      radius = 50,
      page = 1, 
      limit = 20 
    } = req.query;
    
    const worker = await Worker.findById(userId);
    if (!worker) {
      return res.status(404).json({ error: 'Worker not found' });
    }
    
    const query = { status: 'open' };
    
    // Filter by skills
    if (skills) {
      const skillArray = skills.split(',');
      query.requiredSkills = { $in: skillArray };
    } else {
      // Use worker's skills as default
      query.requiredSkills = { $in: worker.skills };
    }
    
    // Filter by location
    if (location && location.lat && location.lng) {
      query['location.coordinates'] = {
        $near: {
          $geometry: {
            type: 'Point',
            coordinates: [parseFloat(location.lng), parseFloat(location.lat)]
          },
          $maxDistance: parseInt(radius) * 1000
        }
      };
    } else {
      // Use worker's location
      query['location.coordinates'] = {
        $near: {
          $geometry: {
            type: 'Point',
            coordinates: worker.location.coordinates
          },
          $maxDistance: parseInt(radius) * 1000
        }
      };
    }
    
    // Filter by pay range
    if (minPay || maxPay) {
      query['payment.amount'] = {};
      if (minPay) query['payment.amount'].$gte = parseFloat(minPay);
      if (maxPay) query['payment.amount'].$lte = parseFloat(maxPay);
    }
    
    // Filter by urgency
    if (urgency) {
      query.urgency = urgency;
    }
    
    const skip = (page - 1) * limit;
    
    const jobs = await Job.find(query)
      .populate('jobOwner', 'name businessName rating')
      .sort({ postedAt: -1 })
      .skip(skip)
      .limit(parseInt(limit));
    
    const total = await Job.countDocuments(query);
    
    res.json({
      success: true,
      jobs: jobs,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      }
    });
    
  } catch (error) {
    console.error('Search jobs error:', error);
    res.status(500).json({ error: 'Failed to search jobs' });
  }
});

// Update worker skills
router.put('/skills', authenticateWorker, async (req, res) => {
  try {
    const { userId } = req.user;
    const { skills } = req.body;
    
    if (!skills || !Array.isArray(skills)) {
      return res.status(400).json({ error: 'Skills array is required' });
    }
    
    const worker = await Worker.findByIdAndUpdate(
      userId,
      { skills: skills },
      { new: true, runValidators: true }
    ).select('-aadhaarNumber');
    
    if (!worker) {
      return res.status(404).json({ error: 'Worker not found' });
    }
    
    res.json({
      success: true,
      message: 'Skills updated successfully',
      worker: worker
    });
    
  } catch (error) {
    console.error('Update skills error:', error);
    res.status(500).json({ error: 'Failed to update skills' });
  }
});

// Update worker preferences
router.put('/preferences', authenticateWorker, async (req, res) => {
  try {
    const { userId } = req.user;
    const { 
      preferredWorkRadius, 
      preferredLanguage, 
      preferredWorkTime, 
      preferredWorkDays,
      minHourlyRate,
      hasWhatsApp,
      prefersIVR
    } = req.body;
    
    const updateData = {};
    if (preferredWorkRadius !== undefined) updateData.preferredWorkRadius = preferredWorkRadius;
    if (preferredLanguage !== undefined) updateData.preferredLanguage = preferredLanguage;
    if (preferredWorkTime !== undefined) updateData.preferredWorkTime = preferredWorkTime;
    if (preferredWorkDays !== undefined) updateData.preferredWorkDays = preferredWorkDays;
    if (minHourlyRate !== undefined) updateData.minHourlyRate = minHourlyRate;
    if (hasWhatsApp !== undefined) updateData.hasWhatsApp = hasWhatsApp;
    if (prefersIVR !== undefined) updateData.prefersIVR = prefersIVR;
    
    const worker = await Worker.findByIdAndUpdate(
      userId,
      updateData,
      { new: true, runValidators: true }
    ).select('-aadhaarNumber');
    
    if (!worker) {
      return res.status(404).json({ error: 'Worker not found' });
    }
    
    res.json({
      success: true,
      message: 'Preferences updated successfully',
      worker: worker
    });
    
  } catch (error) {
    console.error('Update preferences error:', error);
    res.status(500).json({ error: 'Failed to update preferences' });
  }
});

module.exports = router;
