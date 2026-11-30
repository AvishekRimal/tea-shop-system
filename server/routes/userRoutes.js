const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const { userUpload } = require('../config/cloudinary');
const protect = require('../middleware/authMiddleware');
const { adminOnly } = require('../middleware/roleMiddleware');

const ALLOWED_ROLES = ['Admin', 'Waiter', 'Kitchen', 'Reception'];

/**
 * Wrap multer upload middleware so upload/format errors return clean 400 responses.
 */
const handleOptionalImageUpload = (req, res, next) => {
  userUpload.single('image')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ message: err.message || 'Image upload failed' });
    }
    next();
  });
};

const formatUserResponse = (user) => ({
  _id: user._id,
  name: user.name,
  email: user.email,
  phone: user.phone || '',
  image: user.image || '',
  role: user.role,
  createdAt: user.createdAt,
  updatedAt: user.updatedAt
});

// @route   GET /api/users
// @desc    Get all users (Admin Only)
router.get('/', protect, adminOnly, async (req, res) => {
  try {
    const query = {};
    if (req.query.role && ALLOWED_ROLES.includes(req.query.role)) {
      query.role = req.query.role;
    }

    const users = await User.find(query).select('-password').sort({ createdAt: -1 });
    res.json(users);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// @route   POST /api/users
// @desc    Create a new user (Waiter or Admin) - image is optional (Admin Only)
router.post('/', protect, adminOnly, handleOptionalImageUpload, async (req, res) => {
  try {
    const { name, email, phone, password, role } = req.body;
    const normalizedName = name?.trim();
    const normalizedEmail = email?.trim().toLowerCase();
    const normalizedPhone = phone?.trim();
    const normalizedRole = ALLOWED_ROLES.includes(role) ? role : 'Waiter';

    if (!normalizedName || !normalizedEmail || !normalizedPhone || !password) {
      return res.status(400).json({
        message: 'Full name, email, phone, and password are required.'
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

    if (normalizedRole === 'Kitchen') {
      const existingKitchen = await User.findOne({ role: 'Kitchen' });
      if (existingKitchen) {
        return res.status(400).json({
          message: 'Only one Kitchen login account is allowed. Edit or remove the existing Kitchen account instead.'
        });
      }
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const user = new User({
      name: normalizedName,
      email: normalizedEmail,
      phone: normalizedPhone,
      image: req.file ? req.file.path : '',
      password: hashedPassword,
      role: normalizedRole
    });

    await user.save();
    res.status(201).json(formatUserResponse(user));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// @route   PUT /api/users/:id
// @desc    Update a user (Admin Only)
router.put('/:id', protect, adminOnly, handleOptionalImageUpload, async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ message: 'User not found.' });
    }

    const { name, email, phone, password, role, removeImage } = req.body;

    if (email !== undefined) {
      const normalizedEmail = email.trim().toLowerCase();
      if (!normalizedEmail) {
        return res.status(400).json({ message: 'Email cannot be empty.' });
      }
      const duplicate = await User.findOne({
        email: normalizedEmail,
        _id: { $ne: req.params.id }
      });
      if (duplicate) {
        return res.status(400).json({ message: 'Another user already uses this email.' });
      }
      user.email = normalizedEmail;
    }

    if (name !== undefined) {
      const normalizedName = name.trim();
      if (!normalizedName) {
        return res.status(400).json({ message: 'Full name cannot be empty.' });
      }
      user.name = normalizedName;
    }

    if (phone !== undefined) {
      const normalizedPhone = phone.trim();
      if (!normalizedPhone) {
        return res.status(400).json({ message: 'Phone number cannot be empty.' });
      }
      user.phone = normalizedPhone;
    }

    if (role !== undefined) {
      if (!ALLOWED_ROLES.includes(role)) {
        return res.status(400).json({ message: 'Invalid role selected.' });
      }
      if (req.user.id === req.params.id && role !== 'Admin') {
        return res.status(400).json({ message: 'You cannot change your own Admin role.' });
      }
      if (role === 'Kitchen') {
        const existingKitchen = await User.findOne({
          role: 'Kitchen',
          _id: { $ne: req.params.id }
        });
        if (existingKitchen) {
          return res.status(400).json({
            message: 'Only one Kitchen login account is allowed.'
          });
        }
      }
      user.role = role;
    }

    if (password && password.trim().length > 0) {
      if (password.length < 6) {
        return res.status(400).json({
          message: 'Password must be at least 6 characters long.'
        });
      }
      const salt = await bcrypt.genSalt(10);
      user.password = await bcrypt.hash(password, salt);
    }

    if (req.file) {
      user.image = req.file.path;
    } else if (removeImage === 'true') {
      user.image = '';
    }

    await user.save();
    res.json(formatUserResponse(user));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// @route   DELETE /api/users/:id
// @desc    Delete a user (Admin Only)
router.delete('/:id', protect, adminOnly, async (req, res) => {
  try {
    if (req.user.id === req.params.id) {
      return res.status(400).json({ message: 'You cannot delete your own account.' });
    }

    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ message: 'User not found.' });
    }

    await User.findByIdAndDelete(req.params.id);
    res.json({ message: 'User removed successfully.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
