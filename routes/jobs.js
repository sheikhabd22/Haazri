const express = require('express');
const Job = require('../models/Job');
const { authenticateToken, authenticateJobOwner } = require('../middleware/auth');
const { sendBulkJobNotifications, sendBulkIVRNotifications } = require('../services/whatsappService');
const { processJobApplications } = require('../services/jobMatchingService');

const router = express.Router();

// Post a new job (Job Owner only)
router.post('/', authenticateJobOwner, async (req, res) => {
  try {
    const { userId } = req.user;
    const jobData = req.body;
    
    // Create new job
    const job = new Job({
      ...jobData,
      jobOwner: userId
    });
    
    await job.save();
    
    // Update job owner statistics
    const JobOwner = require('../models/JobOwner');
    await JobOwner.findByIdAndUpdate(userId, { $inc: { totalJobsPosted: 1 } });
    
    // Find eligible workers and send notifications
    const { findEligibleWorkers } = require('../services/jobMatchingService');
    const eligibleWorkers = await findEligibleWorkers(job);
    
    if (eligibleWorkers.length > 0) {
      // Send WhatsApp notifications to workers with WhatsApp
      const whatsappWorkers = eligibleWorkers.filter(w => w.worker.hasWhatsApp);
      if (whatsappWorkers.length > 0) {
        await sendBulkJobNotifications(whatsappWorkers.map(w => w.worker), job);
      }
      
      // Send IVR calls to workers without WhatsApp or who prefer IVR
      const ivrWorkers = eligibleWorkers.filter(w => !w.worker.hasWhatsApp || w.worker.prefersIVR);
      if (ivrWorkers.length > 0) {
        await sendBulkIVRNotifications(ivrWorkers.map(w => w.worker), job);
      }
      
      // Update job notification counts
      job.notificationsSent.whatsapp = whatsappWorkers.length;
      job.notificationsSent.ivr = ivrWorkers.length;
      await job.save();
    }
    
    res.status(201).json({
      message: 'Job posted successfully',
      job,
      eligibleWorkers: eligibleWorkers.length
    });
  } catch (error) {
    console.error('Post job error:', error);
    res.status(500).json({ error: 'Failed to post job' });
  }
});

// Get all jobs (with filters)
router.get('/', async (req, res) => {
  try {
    const {
      status,
      skills,
      location,
      minPay,
      maxPay,
      urgency,
      page = 1,
      limit = 20
    } = req.query;
    
    const query = {};
    
    // Filter by status
    if (status) {
      query.status = status;
    }
    
    // Filter by skills
    if (skills) {
      const skillArray = skills.split(',');
      query.requiredSkills = { $in: skillArray };
    }
    
    // Filter by location (near coordinates)
    if (location && location.lat && location.lng) {
      query['location.coordinates'] = {
        $near: {
          $geometry: {
            type: 'Point',
            coordinates: [parseFloat(location.lng), parseFloat(location.lat)]
          },
          $maxDistance: (location.radius || 50) * 1000 // Convert to meters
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
      .populate('assignedWorker', 'name phone rating')
      .sort({ postedAt: -1 })
      .skip(skip)
      .limit(parseInt(limit));
    
    const total = await Job.countDocuments(query);
    
    res.json({
      jobs,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    console.error('Get jobs error:', error);
    res.status(500).json({ error: 'Failed to get jobs' });
  }
});

// Get job by ID
router.get('/:id', async (req, res) => {
  try {
    const job = await Job.findById(req.params.id)
      .populate('jobOwner', 'name businessName phone rating')
      .populate('assignedWorker', 'name phone rating skills')
      .populate('applications.worker', 'name phone rating skills');
    
    if (!job) {
      return res.status(404).json({ error: 'Job not found' });
    }
    
    res.json({ job });
  } catch (error) {
    console.error('Get job error:', error);
    res.status(500).json({ error: 'Failed to get job' });
  }
});

// Update job (Job Owner only)
router.put('/:id', authenticateJobOwner, async (req, res) => {
  try {
    const { userId } = req.user;
    const jobId = req.params.id;
    const updateData = req.body;
    
    const job = await Job.findById(jobId);
    if (!job) {
      return res.status(404).json({ error: 'Job not found' });
    }
    
    // Check if user owns this job
    if (job.jobOwner.toString() !== userId) {
      return res.status(403).json({ error: 'Not authorized to update this job' });
    }
    
    // Only allow updates if job is still open
    if (job.status !== 'open') {
      return res.status(400).json({ error: 'Cannot update job that is not open' });
    }
    
    const updatedJob = await Job.findByIdAndUpdate(
      jobId,
      updateData,
      { new: true, runValidators: true }
    ).populate('jobOwner', 'name businessName rating');
    
    res.json({
      message: 'Job updated successfully',
      job: updatedJob
    });
  } catch (error) {
    console.error('Update job error:', error);
    res.status(500).json({ error: 'Failed to update job' });
  }
});

// Delete job (Job Owner only)
router.delete('/:id', authenticateJobOwner, async (req, res) => {
  try {
    const { userId } = req.user;
    const jobId = req.params.id;
    
    const job = await Job.findById(jobId);
    if (!job) {
      return res.status(404).json({ error: 'Job not found' });
    }
    
    // Check if user owns this job
    if (job.jobOwner.toString() !== userId) {
      return res.status(403).json({ error: 'Not authorized to delete this job' });
    }
    
    // Only allow deletion if job is still open
    if (job.status !== 'open') {
      return res.status(400).json({ error: 'Cannot delete job that is not open' });
    }
    
    await Job.findByIdAndDelete(jobId);
    
    res.json({ message: 'Job deleted successfully' });
  } catch (error) {
    console.error('Delete job error:', error);
    res.status(500).json({ error: 'Failed to delete job' });
  }
});

// Apply for a job (Worker only)
router.post('/:id/apply', authenticateToken, async (req, res) => {
  try {
    const { userId, userType } = req.user;
    const jobId = req.params.id;
    
    if (userType !== 'worker') {
      return res.status(403).json({ error: 'Only workers can apply for jobs' });
    }
    
    const job = await Job.findById(jobId);
    if (!job) {
      return res.status(404).json({ error: 'Job not found' });
    }
    
    if (!job.canApply()) {
      return res.status(400).json({ error: 'Job is not available for applications' });
    }
    
    // Add application
    await job.addApplication(userId, req.body.message);
    
    res.json({
      message: 'Application submitted successfully',
      job
    });
  } catch (error) {
    console.error('Apply for job error:', error);
    res.status(500).json({ error: 'Failed to apply for job' });
  }
});

// Process job applications and assign to best worker
router.post('/:id/process', authenticateJobOwner, async (req, res) => {
  try {
    const { userId } = req.user;
    const jobId = req.params.id;
    
    const job = await Job.findById(jobId);
    if (!job) {
      return res.status(404).json({ error: 'Job not found' });
    }
    
    // Check if user owns this job
    if (job.jobOwner.toString() !== userId) {
      return res.status(403).json({ error: 'Not authorized to process this job' });
    }
    
    // Process applications and assign to best worker
    const result = await processJobApplications(jobId);
    
    if (result.success) {
      // Send acceptance confirmation to assigned worker
      const { sendJobAcceptanceConfirmation } = require('../services/whatsappService');
      await sendJobAcceptanceConfirmation(result.assignment.worker, job);
      
      // Send rejection notifications to other applicants
      const { sendJobRejectionNotification } = require('../services/whatsappService');
      const otherApplicants = job.applications.filter(app => 
        app.worker.toString() !== result.assignment.worker._id.toString()
      );
      
      for (const application of otherApplicants) {
        await sendJobRejectionNotification(application.worker, job);
      }
    }
    
    res.json(result);
  } catch (error) {
    console.error('Process job applications error:', error);
    res.status(500).json({ error: 'Failed to process job applications' });
  }
});

// Update job status
router.patch('/:id/status', authenticateJobOwner, async (req, res) => {
  try {
    const { userId } = req.user;
    const { status } = req.body;
    const jobId = req.params.id;
    
    const job = await Job.findById(jobId);
    if (!job) {
      return res.status(404).json({ error: 'Job not found' });
    }
    
    // Check if user owns this job
    if (job.jobOwner.toString() !== userId) {
      return res.status(403).json({ error: 'Not authorized to update this job' });
    }
    
    // Update status
    await job.updateStatus(status);
    
    // If job is completed, update worker availability
    if (status === 'completed' && job.assignedWorker) {
      const Worker = require('../models/Worker');
      await Worker.findByIdAndUpdate(job.assignedWorker, {
        currentJob: null,
        isAvailable: true
      });
      
      // Update job owner statistics
      const JobOwner = require('../models/JobOwner');
      await JobOwner.findByIdAndUpdate(userId, { $inc: { totalJobsCompleted: 1 } });
    }
    
    res.json({
      message: 'Job status updated successfully',
      job
    });
  } catch (error) {
    console.error('Update job status error:', error);
    res.status(500).json({ error: 'Failed to update job status' });
  }
});

// Get job analytics for job owner
router.get('/:id/analytics', authenticateJobOwner, async (req, res) => {
  try {
    const { userId } = req.user;
    const jobId = req.params.id;
    
    const job = await Job.findById(jobId);
    if (!job) {
      return res.status(404).json({ error: 'Job not found' });
    }
    
    // Check if user owns this job
    if (job.jobOwner.toString() !== userId) {
      return res.status(403).json({ error: 'Not authorized to view this job analytics' });
    }
    
    const analytics = {
      totalApplications: job.applications.length,
      applicationsByStatus: {},
      averageResponseTime: 0,
      notificationsSent: job.notificationsSent,
      timeToAssignment: null
    };
    
    // Calculate applications by status
    job.applications.forEach(app => {
      analytics.applicationsByStatus[app.status] = 
        (analytics.applicationsByStatus[app.status] || 0) + 1;
    });
    
    // Calculate average response time
    if (job.applications.length > 0) {
      const totalResponseTime = job.applications.reduce((sum, app) => sum + app.responseTime, 0);
      analytics.averageResponseTime = Math.round(totalResponseTime / job.applications.length);
    }
    
    // Calculate time to assignment
    if (job.assignedAt && job.postedAt) {
      analytics.timeToAssignment = Math.round(
        (job.assignedAt - job.postedAt) / (1000 * 60) // in minutes
      );
    }
    
    res.json({ analytics });
  } catch (error) {
    console.error('Get job analytics error:', error);
    res.status(500).json({ error: 'Failed to get job analytics' });
  }
});

module.exports = router;
