const express = require('express');
const Worker = require('../models/Worker');
const Job = require('../models/Job');
const { 
  generateJobNotificationTwiML, 
  generateAcceptanceTwiML, 
  generateRejectionTwiML,
  handleIVRResponse,
  getCallStatus
} = require('../services/ivrService');
const { processJobApplications } = require('../services/jobMatchingService');

const router = express.Router();

// IVR webhook for handling call responses
router.post('/handle-response', async (req, res) => {
  try {
    const { Digits, CallSid, From } = req.body;
    
    if (!Digits || !CallSid || !From) {
      return res.status(400).json({ error: 'Missing required fields' });
    }
    
    // Extract phone number
    const phone = From.replace('+', '');
    
    // Find worker by phone number
    const worker = await Worker.findOne({ phone });
    
    if (!worker) {
      console.log(`Worker not found for phone: ${phone}`);
      return res.status(200).json({ message: 'Worker not found' });
    }
    
    // Process the response
    const response = handleIVRResponse(Digits, worker._id);
    
    if (response.action === 'accept') {
      const result = await handleJobAcceptanceViaIVR(worker);
      
      // Generate TwiML for acceptance confirmation
      const twiml = generateAcceptanceTwiML(result.job, worker.preferredLanguage);
      
      res.type('text/xml');
      res.send(twiml);
      
    } else if (response.action === 'decline') {
      await handleJobRejectionViaIVR(worker);
      
      // Generate TwiML for rejection confirmation
      const twiml = generateRejectionTwiML({ title: 'Job' }, worker.preferredLanguage);
      
      res.type('text/xml');
      res.send(twiml);
      
    } else if (response.action === 'repeat') {
      // Find the most recent job for this worker
      const recentJob = await findRecentJobForWorker(worker);
      
      if (recentJob) {
        const twiml = generateJobNotificationTwiML(recentJob, worker.preferredLanguage);
        res.type('text/xml');
        res.send(twiml);
      } else {
        const twiml = generateRejectionTwiML({ title: 'No Jobs' }, worker.preferredLanguage);
        res.type('text/xml');
        res.send(twiml);
      }
      
    } else {
      // Invalid response - send help message
      const twiml = generateRejectionTwiML({ title: 'Invalid Response' }, worker.preferredLanguage);
      res.type('text/xml');
      res.send(twiml);
    }
    
  } catch (error) {
    console.error('IVR response handling error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Handle job acceptance via IVR
const handleJobAcceptanceViaIVR = async (worker) => {
  try {
    // Find the most recent job notification for this worker
    const recentJob = await findRecentJobForWorker(worker);
    
    if (!recentJob) {
      throw new Error('No recent jobs found');
    }
    
    // Check if worker is still available
    if (!worker.isAvailable || worker.currentJob) {
      throw new Error('Worker is already busy');
    }
    
    // Check if job is still open
    if (recentJob.status !== 'open') {
      throw new Error('Job already assigned');
    }
    
    // Add worker to job applications
    await recentJob.addApplication(worker._id, 'Accepted via IVR call');
    
    // Try to assign job immediately if it's urgent
    if (recentJob.isUrgent || recentJob.urgency === 'urgent') {
      const assignmentResult = await processJobApplications(recentJob._id);
      
      if (assignmentResult.success && assignmentResult.assignment.worker._id.toString() === worker._id.toString()) {
        // Worker got the job!
        
        // Update worker status
        worker.currentJob = recentJob._id;
        worker.isAvailable = false;
        await worker.save();
        
        return {
          success: true,
          message: 'Job accepted and assigned immediately',
          job: recentJob,
          immediateAssignment: true
        };
      }
    }
    
    return {
      success: true,
      message: 'Job application submitted successfully',
      job: recentJob,
      immediateAssignment: false
    };
    
  } catch (error) {
    console.error('Handle job acceptance via IVR error:', error);
    throw error;
  }
};

// Handle job rejection via IVR
const handleJobRejectionViaIVR = async (worker) => {
  try {
    // Log the rejection
    console.log(`Worker ${worker._id} rejected job via IVR`);
    
    return {
      success: true,
      message: 'Job rejection confirmed'
    };
    
  } catch (error) {
    console.error('Handle job rejection via IVR error:', error);
    throw error;
  }
};

// Find recent job for worker
const findRecentJobForWorker = async (worker) => {
  try {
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
    
    return recentJobs.length > 0 ? recentJobs[0] : null;
    
  } catch (error) {
    console.error('Find recent job for worker error:', error);
    return null;
  }
};

// Call status webhook
router.post('/call-status', async (req, res) => {
  try {
    const { CallSid, CallStatus, CallDuration, From, To } = req.body;
    
    console.log(`Call ${CallSid} status: ${CallStatus}, duration: ${CallDuration}`);
    
    // Update call status in database if needed
    // This could be used for analytics and tracking
    
    res.status(200).json({ message: 'Call status received' });
    
  } catch (error) {
    console.error('Call status webhook error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get call status
router.get('/call-status/:callSid', async (req, res) => {
  try {
    const { callSid } = req.params;
    
    const status = await getCallStatus(callSid);
    
    res.json(status);
    
  } catch (error) {
    console.error('Get call status error:', error);
    res.status(500).json({ error: 'Failed to get call status' });
  }
});

// Test IVR call endpoint (for development)
router.post('/test-call', async (req, res) => {
  try {
    const { workerId, jobId, callType = 'notification' } = req.body;
    
    if (!workerId || !jobId) {
      return res.status(400).json({ error: 'Worker ID and Job ID are required' });
    }
    
    const worker = await Worker.findById(workerId);
    const job = await Job.findById(jobId);
    
    if (!worker || !job) {
      return res.status(404).json({ error: 'Worker or Job not found' });
    }
    
    // Generate appropriate TwiML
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
    
    res.type('text/xml');
    res.send(twiml);
    
  } catch (error) {
    console.error('Test IVR call error:', error);
    res.status(500).json({ error: 'Failed to generate test call' });
  }
});

// Generate TwiML for different call types
router.post('/generate-twill', async (req, res) => {
  try {
    const { callType, jobId, workerId, language = 'hindi' } = req.body;
    
    if (!callType || !jobId || !workerId) {
      return res.status(400).json({ error: 'Call type, job ID, and worker ID are required' });
    }
    
    const job = await Job.findById(jobId);
    const worker = await Worker.findById(workerId);
    
    if (!job || !worker) {
      return res.status(404).json({ error: 'Job or Worker not found' });
    }
    
    let twiml;
    switch (callType) {
      case 'notification':
        twiml = generateJobNotificationTwiML(job, language);
        break;
      case 'acceptance':
        twiml = generateAcceptanceTwiML(job, language);
        break;
      case 'rejection':
        twiml = generateRejectionTwiML(job, language);
        break;
      default:
        return res.status(400).json({ error: 'Invalid call type' });
    }
    
    res.json({
      success: true,
      twiml,
      callType,
      language
    });
    
  } catch (error) {
    console.error('Generate TwiML error:', error);
    res.status(500).json({ error: 'Failed to generate TwiML' });
  }
});

module.exports = router;
