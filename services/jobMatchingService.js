const Worker = require('../models/Worker');
const Job = require('../models/Job');

// Calculate distance between two points using Haversine formula
const calculateDistance = (lat1, lng1, lat2, lng2) => {
  const R = 6371; // Earth's radius in kilometers
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLng = (lng2 - lng1) * Math.PI / 180;
  const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLng/2) * Math.sin(dLng/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  return R * c;
};

// Find eligible workers for a job
const findEligibleWorkers = async (job) => {
  try {
    const { requiredSkills, location, requirements } = job;
    
    // Step 1: Match workers by skills
    const skillMatchQuery = {
      skills: { $in: requiredSkills },
      isAvailable: true,
      currentJob: null
    };
    
    // Add experience filter if specified
    if (requirements && requirements.experience > 0) {
      skillMatchQuery.experience = { $gte: requirements.experience };
    }
    
    let eligibleWorkers = await Worker.find(skillMatchQuery);
    
    if (eligibleWorkers.length === 0) {
      return [];
    }
    
    // Step 2: Filter by location proximity
    const workersWithDistance = eligibleWorkers.map(worker => {
      const distance = calculateDistance(
        location.coordinates[1], // job lat
        location.coordinates[0], // job lng
        worker.location.coordinates[1], // worker lat
        worker.location.coordinates[0] // worker lng
      );
      
      return {
        worker,
        distance,
        score: 0
      };
    });
    
    // Filter workers within their preferred radius
    const workersInRange = workersWithDistance.filter(
      w => w.distance <= w.worker.preferredWorkRadius
    );
    
    if (workersInRange.length === 0) {
      return [];
    }
    
    // Step 3: Calculate comprehensive score for ranking
    const workersWithScore = workersInRange.map(w => {
      let score = 0;
      
      // Distance score (closer = higher score)
      const maxDistance = Math.max(...workersInRange.map(w => w.distance));
      const distanceScore = 100 - (w.distance / maxDistance) * 100;
      score += distanceScore * 0.4; // 40% weight
      
      // Experience score
      const maxExperience = Math.max(...workersInRange.map(w => w.worker.experience));
      const experienceScore = w.worker.experience / maxExperience * 100;
      score += experienceScore * 0.2; // 20% weight
      
      // Rating score
      const ratingScore = w.worker.rating.average * 20; // Convert 0-5 to 0-100
      score += ratingScore * 0.2; // 20% weight
      
      // Response time score (faster = higher score)
      const avgResponseTime = w.worker.responseTime.average;
      if (avgResponseTime > 0) {
        const responseScore = Math.max(0, 100 - avgResponseTime);
        score += responseScore * 0.1; // 10% weight
      }
      
      // Badge bonus
      const badgeScore = w.worker.badges.length * 5; // 5 points per badge
      score += Math.min(badgeScore, 10); // Max 10 points
      
      // Language match bonus
      if (w.worker.preferredLanguage === job.preferredLanguage) {
        score += 5;
      }
      
      return {
        ...w,
        score: Math.round(score)
      };
    });
    
    // Sort by score (highest first)
    workersWithScore.sort((a, b) => b.score - a.score);
    
    return workersWithScore;
  } catch (error) {
    console.error('Find eligible workers error:', error);
    throw error;
  }
};

// Assign job to the best available worker
const assignJobToWorker = async (job, workers) => {
  try {
    if (workers.length === 0) {
      throw new Error('No eligible workers found');
    }
    
    // Get the highest scored worker
    const bestWorker = workers[0];
    
    // Check if worker is still available
    const currentWorker = await Worker.findById(bestWorker.worker._id);
    if (!currentWorker || !currentWorker.isAvailable || currentWorker.currentJob) {
      // Remove this worker and try the next one
      workers.shift();
      return assignJobToWorker(job, workers);
    }
    
    // Assign job to worker
    await job.assignWorker(currentWorker._id);
    
    // Update worker status
    currentWorker.currentJob = job._id;
    currentWorker.isAvailable = false;
    await currentWorker.save();
    
    return {
      success: true,
      worker: currentWorker,
      job: job,
      assignmentScore: bestWorker.score
    };
  } catch (error) {
    console.error('Assign job to worker error:', error);
    throw error;
  }
};

// Process job applications and assign to best worker
const processJobApplications = async (jobId) => {
  try {
    const job = await Job.findById(jobId).populate('jobOwner');
    if (!job) {
      throw new Error('Job not found');
    }
    
    if (job.status !== 'open') {
      throw new Error('Job is not open for applications');
    }
    
    // Find eligible workers
    const eligibleWorkers = await findEligibleWorkers(job);
    
    if (eligibleWorkers.length === 0) {
      return {
        success: false,
        message: 'No eligible workers found for this job',
        jobId
      };
    }
    
    // Assign job to best worker
    const assignment = await assignJobToWorker(job, eligibleWorkers);
    
    return {
      success: true,
      message: 'Job assigned successfully',
      assignment,
      totalEligibleWorkers: eligibleWorkers.length
    };
  } catch (error) {
    console.error('Process job applications error:', error);
    throw error;
  }
};

// Get job recommendations for a worker
const getJobRecommendations = async (workerId, limit = 10) => {
  try {
    const worker = await Worker.findById(workerId);
    if (!worker) {
      throw new Error('Worker not found');
    }
    
    // Find open jobs that match worker's skills
    const query = {
      status: 'open',
      requiredSkills: { $in: worker.skills },
      'location.coordinates': {
        $near: {
          $geometry: {
            type: 'Point',
            coordinates: worker.location.coordinates
          },
          $maxDistance: worker.preferredWorkRadius * 1000 // Convert to meters
        }
      }
    };
    
    const jobs = await Job.find(query)
      .populate('jobOwner', 'name businessName rating')
      .sort({ postedAt: -1 })
      .limit(limit);
    
    // Calculate relevance score for each job
    const jobsWithScore = jobs.map(job => {
      const distance = calculateDistance(
        job.location.coordinates[1],
        job.location.coordinates[0],
        worker.location.coordinates[1],
        worker.location.coordinates[0]
      );
      
      // Calculate skill match percentage
      const skillMatch = job.requiredSkills.filter(skill => 
        worker.skills.includes(skill)
      ).length / job.requiredSkills.length;
      
      // Calculate overall relevance score
      const relevanceScore = Math.round(
        (skillMatch * 0.6) + // 60% weight for skills
        ((worker.preferredWorkRadius - distance) / worker.preferredWorkRadius * 0.4) // 40% weight for proximity
      );
      
      return {
        job,
        distance,
        skillMatch: Math.round(skillMatch * 100),
        relevanceScore: Math.max(0, relevanceScore)
      };
    });
    
    // Sort by relevance score
    jobsWithScore.sort((a, b) => b.relevanceScore - a.relevanceScore);
    
    return jobsWithScore;
  } catch (error) {
    console.error('Get job recommendations error:', error);
    throw error;
  }
};

// Get worker recommendations for a job
const getWorkerRecommendations = async (jobId, limit = 10) => {
  try {
    const job = await Job.findById(jobId);
    if (!job) {
      throw new Error('Job not found');
    }
    
    // Find eligible workers
    const eligibleWorkers = await findEligibleWorkers(job);
    
    // Return top workers (already sorted by score)
    return eligibleWorkers.slice(0, limit);
  } catch (error) {
    console.error('Get worker recommendations error:', error);
    throw error;
  }
};

// Update worker location and recalculate job matches
const updateWorkerLocation = async (workerId, newLocation) => {
  try {
    const worker = await Worker.findById(workerId);
    if (!worker) {
      throw new Error('Worker not found');
    }
    
    // Update worker location
    await worker.updateLocation(newLocation.lat, newLocation.lng, newLocation.address);
    
    // Find new job recommendations based on new location
    const recommendations = await getJobRecommendations(workerId, 5);
    
    return {
      success: true,
      message: 'Location updated successfully',
      newLocation: worker.location,
      jobRecommendations: recommendations
    };
  } catch (error) {
    console.error('Update worker location error:', error);
    throw error;
  }
};

// Get job market insights for analytics
const getJobMarketInsights = async (location, radius = 50) => {
  try {
    const query = {
      status: 'open',
      'location.coordinates': {
        $near: {
          $geometry: {
            type: 'Point',
            coordinates: location.coordinates
          },
          $maxDistance: radius * 1000 // Convert to meters
        }
      }
    };
    
    const jobs = await Job.find(query);
    
    // Analyze job market
    const insights = {
      totalJobs: jobs.length,
      skillsInDemand: {},
      averagePay: 0,
      urgencyBreakdown: {},
      locationDistribution: {}
    };
    
    if (jobs.length > 0) {
      // Skills in demand
      jobs.forEach(job => {
        job.requiredSkills.forEach(skill => {
          insights.skillsInDemand[skill] = (insights.skillsInDemand[skill] || 0) + 1;
        });
      });
      
      // Average pay
      const totalPay = jobs.reduce((sum, job) => sum + job.payment.amount, 0);
      insights.averagePay = Math.round(totalPay / jobs.length);
      
      // Urgency breakdown
      jobs.forEach(job => {
        insights.urgencyBreakdown[job.urgency] = (insights.urgencyBreakdown[job.urgency] || 0) + 1;
      });
      
      // Location distribution
      jobs.forEach(job => {
        const city = job.location.address.city || 'Unknown';
        insights.locationDistribution[city] = (insights.locationDistribution[city] || 0) + 1;
      });
    }
    
    return insights;
  } catch (error) {
    console.error('Get job market insights error:', error);
    throw error;
  }
};

module.exports = {
  findEligibleWorkers,
  assignJobToWorker,
  processJobApplications,
  getJobRecommendations,
  getWorkerRecommendations,
  updateWorkerLocation,
  getJobMarketInsights,
  calculateDistance
};
