const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const jobOwnerSchema = new mongoose.Schema({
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
    required: true,
    unique: true,
    trim: true,
    lowercase: true
  },
  
  // Business Information
  businessName: {
    type: String,
    trim: true
  },
  businessType: {
    type: String,
    enum: ['individual', 'company', 'contractor', 'property_owner', 'other'],
    default: 'individual'
  },
  
  // Location
  primaryLocation: {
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
  
  // Verification and Trust
  isPhoneVerified: {
    type: Boolean,
    default: false
  },
  isEmailVerified: {
    type: Boolean,
    default: false
  },
  
  // Payment and Billing
  paymentMethods: [{
    type: String,
    enum: ['cash', 'upi', 'bank_transfer', 'card', 'cheque']
  }],
  preferredPaymentMethod: {
    type: String,
    enum: ['cash', 'upi', 'bank_transfer', 'card', 'cheque'],
    default: 'cash'
  },
  
  // Communication Preferences
  preferredLanguage: {
    type: String,
    enum: ['hindi', 'english', 'telugu', 'tamil', 'bengali', 'marathi', 'gujarati', 'kannada', 'malayalam', 'punjabi'],
    default: 'hindi'
  },
  notificationPreferences: {
    email: { type: Boolean, default: true },
    sms: { type: Boolean, default: true },
    push: { type: Boolean, default: true }
  },
  
  // Ratings and Reviews
  rating: {
    average: { type: Number, default: 0, min: 0, max: 5 },
    count: { type: Number, default: 0 }
  },
  
  // Statistics
  totalJobsPosted: {
    type: Number,
    default: 0
  },
  totalJobsCompleted: {
    type: Number,
    default: 0
  },
  averageResponseTime: {
    type: Number,
    default: 0 // in minutes
  },
  
  // Account Status
  isActive: {
    type: Boolean,
    default: true
  },
  isBlocked: {
    type: Boolean,
    default: false
  },
  blockReason: String,
  
  // Timestamps
  lastActive: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true
});

// Indexes
jobOwnerSchema.index({ primaryLocation: '2dsphere' });
jobOwnerSchema.index({ phone: 1 });
jobOwnerSchema.index({ email: 1 });
jobOwnerSchema.index({ isActive: 1 });

// Virtual for full address
jobOwnerSchema.virtual('fullAddress').get(function() {
  if (!this.primaryLocation.address) return '';
  const addr = this.primaryLocation.address;
  return [addr.street, addr.city, addr.state, addr.pincode, addr.country]
    .filter(Boolean)
    .join(', ');
});

// Method to update location
jobOwnerSchema.methods.updateLocation = function(lat, lng, address = {}) {
  this.primaryLocation.coordinates = [lng, lat];
  if (address.street) {
    this.primaryLocation.address = { ...this.primaryLocation.address, ...address };
  }
  return this.save();
};

// Method to increment job statistics
jobOwnerSchema.methods.incrementJobStats = function(isCompleted = false) {
  this.totalJobsPosted += 1;
  if (isCompleted) {
    this.totalJobsCompleted += 1;
  }
  return this.save();
};

// Method to update rating
jobOwnerSchema.methods.updateRating = function(newRating) {
  const currentTotal = this.rating.average * this.rating.count;
  this.rating.count += 1;
  this.rating.average = (currentTotal + newRating) / this.rating.count;
  return this.save();
};

module.exports = mongoose.model('JobOwner', jobOwnerSchema);
