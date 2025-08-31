const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const workerSchema = new mongoose.Schema({
  // Basic Information
  name: {
    type: String,
    required: true,
    trim: true
  },
  phone: {
    type: String,
    required: true,
    unique: true,
    trim: true
  },
  email: {
    type: String,
    trim: true,
    lowercase: true
  },
  
  // Skills and Expertise
  skills: [{
    type: String,
    required: true,
    enum: [
      'plumbing', 'electrical', 'carpentry', 'painting', 'cleaning',
      'gardening', 'construction', 'welding', 'masonry', 'roofing',
      'flooring', 'tiling', 'plastering', 'landscaping', 'maintenance',
      'installation', 'repair', 'assembly', 'packing', 'loading'
    ]
  }],
  experience: {
    type: Number, // years of experience
    min: 0,
    default: 0
  },
  
  // Location and Availability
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
  preferredWorkRadius: {
    type: Number, // in kilometers
    default: 10,
    min: 1,
    max: 50
  },
  
  // Language and Communication
  preferredLanguage: {
    type: String,
    enum: ['hindi', 'english', 'telugu', 'tamil', 'bengali', 'marathi', 'gujarati', 'kannada', 'malayalam', 'punjabi'],
    default: 'hindi'
  },
  languages: [{
    type: String,
    enum: ['hindi', 'english', 'telugu', 'tamil', 'bengali', 'marathi', 'gujarati', 'kannada', 'malayalam', 'punjabi']
  }],
  
  // Verification and Trust
  isPhoneVerified: {
    type: Boolean,
    default: false
  },
  isAadhaarVerified: {
    type: Boolean,
    default: false
  },
  aadhaarNumber: {
    type: String,
    trim: true,
    sparse: true
  },
  
  // WhatsApp and Communication Preferences
  hasWhatsApp: {
    type: Boolean,
    default: true
  },
  whatsappNumber: {
    type: String,
    trim: true
  },
  prefersIVR: {
    type: Boolean,
    default: false
  },
  
  // Work Preferences
  preferredWorkTime: {
    start: { type: String, default: '08:00' }, // 24-hour format
    end: { type: String, default: '18:00' }
  },
  preferredWorkDays: [{
    type: String,
    enum: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']
  }],
  minHourlyRate: {
    type: Number,
    required: true,
    min: 50
  },
  
  // Status and Availability
  isAvailable: {
    type: Boolean,
    default: true
  },
  currentJob: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Job',
    default: null
  },
  
  // Ratings and Reviews
  rating: {
    average: { type: Number, default: 0, min: 0, max: 5 },
    count: { type: Number, default: 0 }
  },
  
  // Gamification
  badges: [{
    type: String,
    enum: ['fast_responder', 'high_quality', 'reliable', 'experienced', 'multilingual']
  }],
  responseTime: {
    average: { type: Number, default: 0 }, // in minutes
    count: { type: Number, default: 0 }
  },
  
  // Timestamps
  lastActive: {
    type: Date,
    default: Date.now
  },
  lastLocationUpdate: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true
});

// Indexes for efficient querying
workerSchema.index({ location: '2dsphere' });
workerSchema.index({ skills: 1 });
workerSchema.index({ phone: 1 });
workerSchema.index({ isAvailable: 1, skills: 1 });

// Virtual for full address
workerSchema.virtual('fullAddress').get(function() {
  if (!this.location.address) return '';
  const addr = this.location.address;
  return [addr.street, addr.city, addr.state, addr.pincode, addr.country]
    .filter(Boolean)
    .join(', ');
});

// Method to calculate distance from a point
workerSchema.methods.calculateDistance = function(lat, lng) {
  const R = 6371; // Earth's radius in kilometers
  const dLat = (lat - this.location.coordinates[1]) * Math.PI / 180;
  const dLng = (lng - this.location.coordinates[0]) * Math.PI / 180;
  const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
    Math.cos(this.location.coordinates[1] * Math.PI / 180) * Math.cos(lat * Math.PI / 180) *
    Math.sin(dLng/2) * Math.sin(dLng/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  return R * c;
};

// Method to update location
workerSchema.methods.updateLocation = function(lat, lng, address = {}) {
  this.location.coordinates = [lng, lat];
  if (address.street) this.location.address = { ...this.location.address, ...address };
  this.lastLocationUpdate = new Date();
  return this.save();
};

// Method to check if worker is available for a job
workerSchema.methods.isAvailableForJob = function(job) {
  if (!this.isAvailable || this.currentJob) return false;
  
  // Check if worker has required skills
  const hasRequiredSkill = this.skills.some(skill => 
    job.requiredSkills.includes(skill)
  );
  if (!hasRequiredSkill) return false;
  
  // Check if job is within preferred radius
  const distance = this.calculateDistance(job.location.coordinates[1], job.location.coordinates[0]);
  if (distance > this.preferredWorkRadius) return false;
  
  return true;
};

// Pre-save middleware to hash sensitive data
workerSchema.pre('save', function(next) {
  if (this.isModified('aadhaarNumber') && this.aadhaarNumber) {
    this.aadhaarNumber = bcrypt.hashSync(this.aadhaarNumber, 10);
  }
  next();
});

module.exports = mongoose.model('Worker', workerSchema);
