// server/models/User.js
const mongoose = require('mongoose');

const UserSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  phone: { type: String, default: '', trim: true },
  image: { type: String, default: '' },
  password: { type: String, required: true },
  role: { type: String, enum: ['Admin', 'Waiter', 'Kitchen', 'Reception'], default: 'Waiter' }
}, { timestamps: true });

module.exports = mongoose.model('User', UserSchema);