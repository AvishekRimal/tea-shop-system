// server/routes/authRoutes.js
const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');

// @route   GET /api/auth/setup-status
// @desc    Check if initial Admin setup is required (no Admin account exists yet)
router.get('/setup-status', async (req, res) => {
  try {
    const adminCount = await User.countDocuments({ role: 'Admin' });
    res.json({ needsSetup: adminCount === 0 });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// @route   POST /api/auth/setup-admin
// @desc    Create the first Admin account when no Admin exists in the database
router.post('/setup-admin', async (req, res) => {
  try {
    const adminCount = await User.countDocuments({ role: 'Admin' });
    if (adminCount > 0) {
      return res.status(403).json({
        message: 'An Admin account already exists. Please log in instead.'
      });
    }

    const { name, email, phone, password } = req.body;
    const normalizedName = name?.trim();
    const normalizedEmail = email?.trim().toLowerCase();
    const normalizedPhone = phone ? phone.trim() : '';

    if (!normalizedName || !normalizedEmail || !password) {
      return res.status(400).json({
        message: 'Name, email, and password are required.'
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        message: 'Password must be at least 6 characters long.'
      });
    }

    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) {
      return res.status(400).json({ message: 'A user with this email already exists.' });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const adminUser = new User({
      name: normalizedName,
      email: normalizedEmail,
      phone: normalizedPhone,
      password: hashedPassword,
      role: 'Admin'
    });

    await adminUser.save();

    res.status(201).json({
      message: 'Admin account created successfully.'
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// @route   POST /api/auth/register
// @desc    Register a new Admin (Run this once via Postman to create your account)
router.post('/register', async (req, res) => {
  try {
    const { name, email, phone, password, role } = req.body;
    const normalizedEmail = email?.trim().toLowerCase();

    if (!name || !normalizedEmail || !password) {
      return res.status(400).json({ message: 'Name, email, and password are required' });
    }

    // Check if user exists
    let user = await User.findOne({ email: normalizedEmail });
    if (user) return res.status(400).json({ message: 'User already exists' });

    const assignedRole = role || 'Admin';
    if (assignedRole === 'Kitchen') {
      const existingKitchen = await User.findOne({ role: 'Kitchen' });
      if (existingKitchen) {
        return res.status(400).json({ message: 'Only one Kitchen login account is allowed' });
      }
    }

    // Hash password
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    // Create User
    user = new User({
      name: name.trim(),
      email: normalizedEmail,
      phone: phone ? phone.trim() : '',
      password: hashedPassword,
      role: assignedRole
    });
    await user.save();

    res.status(201).json({ message: 'User created successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// @route   POST /api/auth/login
// @desc    Login & Get Token
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const normalizedEmail = email?.trim().toLowerCase();

    if (!normalizedEmail || !password) {
      return res.status(400).json({ message: 'Email and password are required' });
    }

    // 1. Check User
    const user = await User.findOne({ email: normalizedEmail });
    if (!user) return res.status(400).json({ message: 'Invalid credentials' });

    // 2. Check Password
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) return res.status(400).json({ message: 'Invalid credentials' });

    // 3. Generate Token
    const token = jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET, { expiresIn: '1d' });

    res.json({
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone || '',
        image: user.image || '',
        role: user.role
      }
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;