const mongoose = require('mongoose');

const jobSchema = new mongoose.Schema({
  // Job Details
  title: {
    type: String,
    required: true,
    trim: true
  },
  description: {
    type: String,
    required: true,
    trim: true
  },
  
  // Required Skills
  requiredSkills: [{
    type: String,
    required: true,
    enum: [
      'plumbing', 'electrical', 'carpentry', 'painting', 'cleaning',
      'gardening', 'construction', 'welding', 'masonry', 'roofing',
      'flooring', 'tiling', 'plastering', 'landscaping', 'maintenance',
      'installation', 'repair', 'assembly', 'packing', 'loading'
    ]
  }],
  
  // Location
  location: {
    type: {
      type: String,
      enum: ['Point'],
      default: 'Point'
    },
    coordinates: {
      type: [Number], // [longitude, latitude]
      required: true
    },
    address: {
      street: String,
      city: String,
      state: String,
      pincode: String,
      country: { type: String, default: 'India' }
    }
  },
  
  // Job Owner
  jobOwner: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'JobOwner',
    required: true
  },
  
  // Payment Details
  payment: {
    type: {
      type: String,
      enum: ['hourly', 'fixed', 'negotiable'],
      required: true
    },
    amount: {
      type: Number,
      required: true,
      min: 50
    },
    currency: {
      type: String,
      default: 'INR'
    }
  },
  
  // Time Requirements
  estimatedDuration: {
    type: Number, // in hours
    required: true,
    min: 0.5,
    max: 168 // 1 week
  },
  preferredStartTime: {
    type: String, // 24-hour format
    default: '09:00'
  },
  preferredStartDate: {
    type: Date,
    required: true
  },
  deadline: {
    type: Date
  },
  
  // Job Status
  status: {
    type: String,
    enum: ['open', 'assigned', 'in_progress', 'completed', 'cancelled', 'expired'],
    default: 'open'
  },
  
  // Worker Assignment
  assignedWorker: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Worker',
    default: null
  },
  assignedAt: {
    type: Date,
    default: null
  },
  
  // Applications and Responses
  applications: [{
    worker: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Worker',
      required: true
    },
    appliedAt: {
      type: Date,
      default: Date.now
    },
    responseTime: {
      type: Number, // in minutes from job posting
      default: 0
    },
    status: {
      type: String,
      enum: ['pending', 'accepted', 'rejected', 'withdrawn'],
      default: 'pending'
    },
    message: String
  }],
  
  // Job Requirements
  requirements: {
    experience: {
      type: Number, // minimum years
      default: 0
    },
    tools: [String], // tools worker should bring
    materials: [String], // materials provided by owner
    specialInstructions: String
  },
  
  // Communication Preferences
  preferredLanguage: {
    type: String,
    enum: ['hindi', 'english', 'telugu', 'tamil', 'bengali', 'marathi', 'gujarati', 'kannada', 'malayalam', 'punjabi'],
    default: 'hindi'
  },
  
  // Urgency and Priority
  urgency: {
    type: String,
    enum: ['low', 'medium', 'high', 'urgent'],
    default: 'medium'
  },
  isUrgent: {
    type: Boolean,
    default: false
  },
  
  // Notifications
  notificationsSent: {
    whatsapp: { type: Number, default: 0 },
    ivr: { type: Number, default: 0 },
    push: { type: Number, default: 0 }
  },
  
  // Timestamps
  postedAt: {
    type: Date,
    default: Date.now
  },
  expiresAt: {
    type: Date,
    default: function() {
      return new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days from posting
    }
  }
}, {
  timestamps: true
});

// Indexes for efficient querying
jobSchema.index({ location: '2dsphere' });
jobSchema.index({ status: 1, requiredSkills: 1 });
jobSchema.index({ jobOwner: 1 });
jobSchema.index({ assignedWorker: 1 });
jobSchema.index({ postedAt: -1 });
jobSchema.index({ expiresAt: 1 });

// Virtual for full address
jobSchema.virtual('fullAddress').get(function() {
  if (!this.location.address) return '';
  const addr = this.location.address;
  return [addr.street, addr.city, addr.state, addr.pincode, addr.country]
    .filter(Boolean)
    .join(', ');
});

// Virtual for payment display
jobSchema.virtual('paymentDisplay').get(function() {
  if (this.payment.type === 'negotiable') {
    return 'Negotiable';
  }
  return `${this.payment.currency} ${this.payment.amount}${this.payment.type === 'hourly' ? '/hr' : ''}`;
});

// Method to check if job is expired
jobSchema.methods.isExpired = function() {
  return new Date() > this.expiresAt;
};

// Method to check if job can be applied to
jobSchema.methods.canApply = function() {
  return this.status === 'open' && !this.isExpired();
};

// Method to add application
jobSchema.methods.addApplication = function(workerId, message = '') {
  const existingApp = this.applications.find(app => app.worker.toString() === workerId.toString());
  if (existingApp) {
    throw new Error('Worker has already applied to this job');
  }
  
  const responseTime = Math.round((Date.now() - this.postedAt.getTime()) / (1000 * 60));
  
  this.applications.push({
    worker: workerId,
    responseTime,
    message
  });
  
  return this.save();
};

// Method to assign worker
jobSchema.methods.assignWorker = function(workerId) {
  if (this.status !== 'open') {
    throw new Error('Job is not open for assignment');
  }
  
  this.assignedWorker = workerId;
  this.assignedAt = new Date();
  this.status = 'assigned';
  
  return this.save();
};

// Method to update status
jobSchema.methods.updateStatus = function(newStatus) {
  const validTransitions = {
    'open': ['assigned', 'cancelled', 'expired'],
    'assigned': ['in_progress', 'cancelled'],
    'in_progress': ['completed', 'cancelled'],
    'completed': [],
    'cancelled': [],
    'expired': []
  };
  
  if (!validTransitions[this.status].includes(newStatus)) {
    throw new Error(`Invalid status transition from ${this.status} to ${newStatus}`);
  }
  
  this.status = newStatus;
  return this.save();
};

// Pre-save middleware to check expiration
jobSchema.pre('save', function(next) {
  if (this.isExpired() && this.status === 'open') {
    this.status = 'expired';
  }
  next();
});

module.exports = mongoose.model('Job', jobSchema);
