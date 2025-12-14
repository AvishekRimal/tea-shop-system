// server/models/Visit.js
const mongoose = require('mongoose');

const VisitSchema = new mongoose.Schema({
  tableId: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'Table', 
    required: true 
    // Removed unique:true to allow multiple visits over time
  },
  isActive: { type: Boolean, default: true }
}, { timestamps: true });

module.exports = mongoose.model('Visit', VisitSchema);
