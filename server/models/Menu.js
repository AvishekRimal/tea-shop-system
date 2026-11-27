// server/models/Menu.js
const mongoose = require('mongoose');

const MenuSchema = new mongoose.Schema({
  name: { 
    type: String, 
    required: true 
  },
  description: { 
    type: String 
  },
  price: { 
    type: Number, 
    required: true 
  },
  image: { 
    type: String, 
    required: true // This will store the Cloudinary URL
  }, 
  category: { 
    type: String, 
    default: 'Tea' // e.g., 'Tea', 'Snacks', 'Cold Drinks'
  },
  itemType: {
    type: String,
    enum: ['Kitchen', 'Ready-Made'],
    default: 'Kitchen'
  },
  estimatedCookingTime: { 
    type: Number, 
    default: 5 // Time in minutes
  },
  isAvailable: { 
    type: Boolean, 
    default: true 
  }
}, { timestamps: true });

module.exports = mongoose.model('Menu', MenuSchema);