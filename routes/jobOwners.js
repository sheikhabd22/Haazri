const express = require('express');
const JobOwner = require('../models/JobOwner');
const Job = require('../models/Job');
const { authenticateToken, authenticateJobOwner } = require('../middleware/auth');
const { getWorkerRecommendations, getJobMarketInsights } = require('../services/jobMatchingService');

const router = express.Router();

// Get job owner profile
router.get('/profile', authenticateJobOwner, async (req, res) => {
  try {
    const { userId } = req.user;
    
    const jobOwner = await JobOwner.findById(userId);
    if (!jobOwner) {
      return res.status(404).json({ error: 'Job owner not found' });
    }
    
    res.json({
      success: true,
      jobOwner: jobOwner
    });
    
  } catch (error) {
    console.error('Get job owner profile error:', error);
    res.status(500).json({ error: 'Failed to get job owner profile' });
  }
});

// Update job owner profile
router.put('/profile', authenticateJobOwner, async (req, res) => {
  try {
    const { userId } = req.user;
    const updateData = req.body;
    
    // Remove sensitive fields that shouldn't be updated via this endpoint
    delete updateData.phone;
    delete updateData.email;
    delete updateData.isPhoneVerified;
    delete updateData.isEmailVerified;
    
    const jobOwner = await JobOwner.findByIdAndUpdate(
      userId,
      updateData,
      { new: true, runValidators: true }
    );
    
    if (!jobOwner) {
      return res.status(404).json({ error: 'Job owner not found' });
    }
    
    res.json({
      success: true,
      message: 'Profile updated successfully',
      jobOwner: jobOwner
    });
    
  } catch (error) {
    console.error('Update job owner profile error:', error);
    res.status(500).json({ error: 'Failed to update job owner profile' });
  }
});

// Update job owner location
router.put('/location', authenticateJobOwner, async (req, res) => {
  try {
    const { userId } = req.user;
    const { lat, lng, address } = req.body;
    
    if (!lat || !lng) {
      return res.status(400).json({ error: 'Latitude and longitude are required' });
    }
    
    const result = await JobOwner.findById(userId).updateLocation(lat, lng, address);
    
    res.json({
      success: true,
      message: 'Location updated successfully',
      result: result
    });
    
  } catch (error) {
    console.error('Update job owner location error:', error);
    res.status(500).json({ error: 'Failed to update location' });
  }
});

// Get job owner's posted jobs
router.get('/posted-jobs', authenticateJobOwner, async (req, res) => {
  try {
    const { userId } = req.user;
    const { status, page = 1, limit = 20 } = req.query;
    
    const query = { jobOwner: userId };
    if (status) {
      query.status = status;
    }
    
    const skip = (page - 1) * limit;
    
    const jobs = await Job.find(query)
      .populate('assignedWorker', 'name phone rating skills')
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
    console.error('Get posted jobs error:', error);
    res.status(500).json({ error: 'Failed to get posted jobs' });
  }
});

// Get job owner's active jobs
router.get('/active-jobs', authenticateJobOwner, async (req, res) => {
  try {
    const { userId } = req.user;
    
    const activeJobs = await Job.find({
      jobOwner: userId,
      status: { $in: ['assigned', 'in_progress'] }
    }).populate('assignedWorker', 'name phone rating skills');
    
    res.json({
      success: true,
      activeJobs: activeJobs,
      total: activeJobs.length
    });
    
  } catch (error) {
    console.error('Get active jobs error:', error);
    res.status(500).json({ error: 'Failed to get active jobs' });
  }
});

// Get job owner's completed jobs
router.get('/completed-jobs', authenticateJobOwner, async (req, res) => {
  try {
    const { userId } = req.user;
    const { page = 1, limit = 20 } = req.query;
    
    const skip = (page - 1) * limit;
    
    const completedJobs = await Job.find({
      jobOwner: userId,
      status: 'completed'
    })
    .populate('assignedWorker', 'name phone rating skills')
    .sort({ completedAt: -1 })
    .skip(skip)
    .limit(parseInt(limit));
    
    const total = await Job.countDocuments({
      jobOwner: userId,
      status: 'completed'
    });
    
    res.json({
      success: true,
      completedJobs: completedJobs,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      }
    });
    
  } catch (error) {
    console.error('Get completed jobs error:', error);
    res.status(500).json({ error: 'Failed to get completed jobs' });
  }
});

// Get worker recommendations for a specific job
router.get('/worker-recommendations/:jobId', authenticateJobOwner, async (req, res) => {
  try {
    const { userId } = req.user;
    const { jobId } = req.params;
    const { limit = 10 } = req.query;
    
    // Verify job ownership
    const job = await Job.findById(jobId);
    if (!job) {
      return res.status(404).json({ error: 'Job not found' });
    }
    
    if (job.jobOwner.toString() !== userId) {
      return res.status(403).json({ error: 'Not authorized to view this job' });
    }
    
    // Get worker recommendations
    const recommendations = await getWorkerRecommendations(jobId, parseInt(limit));
    
    res.json({
      success: true,
      job: job,
      recommendations: recommendations,
      total: recommendations.length
    });
    
  } catch (error) {
    console.error('Get worker recommendations error:', error);
    res.status(500).json({ error: 'Failed to get worker recommendations' });
  }
});

// Get job owner statistics
router.get('/statistics', authenticateJobOwner, async (req, res) => {
  try {
    const { userId } = req.user;
    
    const jobOwner = await JobOwner.findById(userId);
    if (!jobOwner) {
      return res.status(404).json({ error: 'Job owner not found' });
    }
    
    // Get job statistics
    const totalJobs = await Job.countDocuments({ jobOwner: userId });
    const openJobs = await Job.countDocuments({ 
      jobOwner: userId, 
      status: 'open' 
    });
    const assignedJobs = await Job.countDocuments({ 
      jobOwner: userId, 
      status: { $in: ['assigned', 'in_progress'] } 
    });
    const completedJobs = await Job.countDocuments({ 
      jobOwner: userId, 
      status: 'completed' 
    });
    
    // Calculate average response time
    const jobsWithApplications = await Job.find({
      jobOwner: userId,
      'applications.0': { $exists: true }
    });
    
    let totalResponseTime = 0;
    let responseCount = 0;
    
    jobsWithApplications.forEach(job => {
      job.applications.forEach(app => {
        if (app.responseTime > 0) {
          totalResponseTime += app.responseTime;
          responseCount++;
        }
      });
    });
    
    const averageResponseTime = responseCount > 0 ? 
      Math.round(totalResponseTime / responseCount) : 0;
    
    // Get recent activity
    const recentJobs = await Job.find({ jobOwner: userId })
      .sort({ postedAt: -1 })
      .limit(5)
      .populate('assignedWorker', 'name');
    
    res.json({
      success: true,
      statistics: {
        totalJobs,
        openJobs,
        assignedJobs,
        completedJobs,
        averageResponseTime,
        rating: jobOwner.rating,
        totalJobsPosted: jobOwner.totalJobsPosted,
        totalJobsCompleted: jobOwner.totalJobsCompleted
      },
      recentJobs: recentJobs
    });
    
  } catch (error) {
    console.error('Get job owner statistics error:', error);
    res.status(500).json({ error: 'Failed to get job owner statistics' });
  }
});

// Get job market insights for job owner's area
router.get('/market-insights', authenticateJobOwner, async (req, res) => {
  try {
    const { userId } = req.user;
    const { radius = 50 } = req.query;
    
    const jobOwner = await JobOwner.findById(userId);
    if (!jobOwner) {
      return res.status(404).json({ error: 'Job owner not found' });
    }
    
    const insights = await getJobMarketInsights(jobOwner.primaryLocation, parseInt(radius));
    
    res.json({
      success: true,
      insights: insights
    });
    
  } catch (error) {
    console.error('Get market insights error:', error);
    res.status(500).json({ error: 'Failed to get market insights' });
  }
});

// Rate a worker after job completion
router.post('/rate-worker/:jobId', authenticateJobOwner, async (req, res) => {
  try {
    const { userId } = req.user;
    const { jobId } = req.params;
    const { rating, comment } = req.body;
    
    if (!rating || rating < 1 || rating > 5) {
      return res.status(400).json({ error: 'Rating must be between 1 and 5' });
    }
    
    // Verify job ownership and completion
    const job = await Job.findById(jobId);
    if (!job) {
      return res.status(404).json({ error: 'Job not found' });
    }
    
    if (job.jobOwner.toString() !== userId) {
      return res.status(403).json({ error: 'Not authorized to rate this job' });
    }
    
    if (job.status !== 'completed') {
      return res.status(400).json({ error: 'Can only rate completed jobs' });
    }
    
    if (!job.assignedWorker) {
      return res.status(400).json({ error: 'No worker assigned to this job' });
    }
    
    // Update worker rating
    const Worker = require('../models/Worker');
    const worker = await Worker.findById(job.assignedWorker);
    if (worker) {
      await worker.updateRating(rating);
    }
    
    // Add rating to job (you might want to add a ratings field to Job model)
    // For now, we'll just return success
    
    res.json({
      success: true,
      message: 'Worker rated successfully',
      rating: rating
    });
    
  } catch (error) {
    console.error('Rate worker error:', error);
    res.status(500).json({ error: 'Failed to rate worker' });
  }
});

// Get job owner's payment preferences
router.get('/payment-preferences', authenticateJobOwner, (req, res) => {
  try {
    const paymentMethods = [
      { id: 'cash', name: 'Cash', description: 'Pay in cash after job completion' },
      { id: 'upi', name: 'UPI', description: 'Unified Payments Interface' },
      { id: 'bank_transfer', name: 'Bank Transfer', description: 'Direct bank transfer' },
      { id: 'card', name: 'Card', description: 'Credit/Debit card payment' },
      { id: 'cheque', name: 'Cheque', description: 'Pay by cheque' }
    ];
    
    res.json({
      success: true,
      paymentMethods: paymentMethods
    });
    
  } catch (error) {
    console.error('Get payment preferences error:', error);
    res.status(500).json({ error: 'Failed to get payment preferences' });
  }
});

// Update job owner's payment preferences
router.put('/payment-preferences', authenticateJobOwner, async (req, res) => {
  try {
    const { userId } = req.user;
    const { paymentMethods, preferredPaymentMethod } = req.body;
    
    const updateData = {};
    if (paymentMethods) updateData.paymentMethods = paymentMethods;
    if (preferredPaymentMethod) updateData.preferredPaymentMethod = preferredPaymentMethod;
    
    const jobOwner = await JobOwner.findByIdAndUpdate(
      userId,
      updateData,
      { new: true, runValidators: true }
    );
    
    if (!jobOwner) {
      return res.status(404).json({ error: 'Job owner not found' });
    }
    
    res.json({
      success: true,
      message: 'Payment preferences updated successfully',
      jobOwner: jobOwner
    });
    
  } catch (error) {
    console.error('Update payment preferences error:', error);
    res.status(500).json({ error: 'Failed to update payment preferences' });
  }
});

// Get job owner's notification preferences
router.get('/notification-preferences', authenticateJobOwner, async (req, res) => {
  try {
    const { userId } = req.user;
    
    const jobOwner = await JobOwner.findById(userId);
    if (!jobOwner) {
      return res.status(404).json({ error: 'Job owner not found' });
    }
    
    res.json({
      success: true,
      notificationPreferences: jobOwner.notificationPreferences
    });
    
  } catch (error) {
    console.error('Get notification preferences error:', error);
    res.status(500).json({ error: 'Failed to get notification preferences' });
  }
});

// Update job owner's notification preferences
router.put('/notification-preferences', authenticateJobOwner, async (req, res) => {
  try {
    const { userId } = req.user;
    const { notificationPreferences } = req.body;
    
    if (!notificationPreferences) {
      return res.status(400).json({ error: 'Notification preferences are required' });
    }
    
    const jobOwner = await JobOwner.findByIdAndUpdate(
      userId,
      { notificationPreferences: notificationPreferences },
      { new: true, runValidators: true }
    );
    
    if (!jobOwner) {
      return res.status(404).json({ error: 'Job owner not found' });
    }
    
    res.json({
      success: true,
      message: 'Notification preferences updated successfully',
      jobOwner: jobOwner
    });
    
  } catch (error) {
    console.error('Update notification preferences error:', error);
    res.status(500).json({ error: 'Failed to update notification preferences' });
  }
});

// Deactivate job owner account
router.put('/deactivate', authenticateJobOwner, async (req, res) => {
  try {
    const { userId } = req.user;
    const { reason } = req.body;
    
    const updateData = { isActive: false };
    if (reason) updateData.blockReason = reason;
    
    const jobOwner = await JobOwner.findByIdAndUpdate(
      userId,
      updateData,
      { new: true }
    );
    
    if (!jobOwner) {
      return res.status(404).json({ error: 'Job owner not found' });
    }
    
    res.json({
      success: true,
      message: 'Account deactivated successfully',
      jobOwner: jobOwner
    });
    
  } catch (error) {
    console.error('Deactivate account error:', error);
    res.status(500).json({ error: 'Failed to deactivate account' });
  }
});

module.exports = router;
