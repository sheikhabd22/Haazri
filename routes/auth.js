const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const Worker = require('../models/Worker');
const JobOwner = require('../models/JobOwner');
const { sendOTP, verifyOTP } = require('../services/otpService');
const { authenticateToken } = require('../middleware/auth');

const router = express.Router();

// Send OTP for phone verification
router.post('/send-otp', async (req, res) => {
  try {
    const { phone, userType } = req.body;
    
    if (!phone || !userType) {
      return res.status(400).json({ error: 'Phone number and user type are required' });
    }
    
    if (!['worker', 'jobOwner'].includes(userType)) {
      return res.status(400).json({ error: 'Invalid user type' });
    }
    
    // Generate and send OTP
    const otp = await sendOTP(phone);
    
    res.json({ 
      message: 'OTP sent successfully',
      phone,
      userType
    });
  } catch (error) {
    console.error('Send OTP error:', error);
    res.status(500).json({ error: 'Failed to send OTP' });
  }
});

// Verify OTP and register user
router.post('/verify-otp', async (req, res) => {
  try {
    const { phone, otp, userType, userData } = req.body;
    
    if (!phone || !otp || !userType || !userData) {
      return res.status(400).json({ error: 'All fields are required' });
    }
    
    // Verify OTP
    const isValidOTP = await verifyOTP(phone, otp);
    if (!isValidOTP) {
      return res.status(400).json({ error: 'Invalid OTP' });
    }
    
    let user;
    
    if (userType === 'worker') {
      // Check if worker already exists
      const existingWorker = await Worker.findOne({ phone });
      if (existingWorker) {
        return res.status(400).json({ error: 'Worker already registered with this phone number' });
      }
      
      // Create new worker
      user = new Worker({
        ...userData,
        phone,
        isPhoneVerified: true,
        whatsappNumber: phone
      });
      
      await user.save();
    } else if (userType === 'jobOwner') {
      // Check if job owner already exists
      const existingOwner = await JobOwner.findOne({ phone });
      if (existingOwner) {
        return res.status(400).json({ error: 'Job owner already registered with this phone number' });
      }
      
      // Create new job owner
      user = new JobOwner({
        ...userData,
        phone,
        isPhoneVerified: true
      });
      
      await user.save();
    }
    
    // Generate JWT token
    const token = jwt.sign(
      { userId: user._id, userType, phone },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );
    
    res.json({
      message: 'Registration successful',
      token,
      user: {
        id: user._id,
        name: user.name,
        phone: user.phone,
        userType
      }
    });
  } catch (error) {
    console.error('Verify OTP error:', error);
    res.status(500).json({ error: 'Registration failed' });
  }
});

// Login with phone and OTP
router.post('/login', async (req, res) => {
  try {
    const { phone, userType } = req.body;
    
    if (!phone || !userType) {
      return res.status(400).json({ error: 'Phone number and user type are required' });
    }
    
    // Send OTP for login
    await sendOTP(phone);
    
    res.json({ 
      message: 'OTP sent for login',
      phone,
      userType
    });
  } catch (error) {
    console.error('Login OTP error:', error);
    res.status(500).json({ error: 'Failed to send login OTP' });
  }
});

// Verify login OTP
router.post('/login-verify', async (req, res) => {
  try {
    const { phone, otp, userType } = req.body;
    
    if (!phone || !otp || !userType) {
      return res.status(400).json({ error: 'All fields are required' });
    }
    
    // Verify OTP
    const isValidOTP = await verifyOTP(phone, otp);
    if (!isValidOTP) {
      return res.status(400).json({ error: 'Invalid OTP' });
    }
    
    let user;
    
    if (userType === 'worker') {
      user = await Worker.findOne({ phone });
    } else if (userType === 'jobOwner') {
      user = await JobOwner.findOne({ phone });
    }
    
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    
    // Generate JWT token
    const token = jwt.sign(
      { userId: user._id, userType, phone },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );
    
    res.json({
      message: 'Login successful',
      token,
      user: {
        id: user._id,
        name: user.name,
        phone: user.phone,
        userType
      }
    });
  } catch (error) {
    console.error('Login verify error:', error);
    res.status(500).json({ error: 'Login failed' });
  }
});

// Get current user profile
router.get('/profile', authenticateToken, async (req, res) => {
  try {
    const { userId, userType } = req.user;
    
    let user;
    if (userType === 'worker') {
      user = await Worker.findById(userId).select('-aadhaarNumber');
    } else if (userType === 'jobOwner') {
      user = await JobOwner.findById(userId);
    }
    
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    
    res.json({
      user: {
        id: user._id,
        name: user.name,
        phone: user.phone,
        userType,
        ...user.toObject()
      }
    });
  } catch (error) {
    console.error('Get profile error:', error);
    res.status(500).json({ error: 'Failed to get profile' });
  }
});

// Update user profile
router.put('/profile', authenticateToken, async (req, res) => {
  try {
    const { userId, userType } = req.user;
    const updateData = req.body;
    
    let user;
    if (userType === 'worker') {
      user = await Worker.findByIdAndUpdate(
        userId,
        updateData,
        { new: true, runValidators: true }
      ).select('-aadhaarNumber');
    } else if (userType === 'jobOwner') {
      user = await JobOwner.findByIdAndUpdate(
        userId,
        updateData,
        { new: true, runValidators: true }
      );
    }
    
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    
    res.json({
      message: 'Profile updated successfully',
      user: {
        id: user._id,
        name: user.name,
        phone: user.phone,
        userType,
        ...user.toObject()
      }
    });
  } catch (error) {
    console.error('Update profile error:', error);
    res.status(500).json({ error: 'Failed to update profile' });
  }
});

// Refresh token
router.post('/refresh', authenticateToken, async (req, res) => {
  try {
    const { userId, userType, phone } = req.user;
    
    // Generate new token
    const newToken = jwt.sign(
      { userId, userType, phone },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );
    
    res.json({
      message: 'Token refreshed successfully',
      token: newToken
    });
  } catch (error) {
    console.error('Refresh token error:', error);
    res.status(500).json({ error: 'Failed to refresh token' });
  }
});

module.exports = router;
