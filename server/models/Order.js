const mongoose = require('mongoose');

const OrderSchema = new mongoose.Schema({
  tableId: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'Table', 
    required: true 
  },
  visitId: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'Visit', 
    required: true 
  },
  items: [
    {
      menuItem: { type: mongoose.Schema.Types.ObjectId, ref: 'Menu', required: true },
      name: { type: String, required: true }, // Store snapshot of name
      price: { type: Number, required: true }, // Store snapshot of price
      quantity: { type: Number, required: true, default: 1 }
    }
  ],
  totalAmount: { 
    type: Number, 
    required: true 
  },
  status: { 
    type: String, 
    // --- THIS IS THE UPDATED LINE ---
    enum: ['Pending', 'Cooking', 'Ready', 'Served', 'Completed'], 
    default: 'Pending' 
  }
}, { timestamps: true });

module.exports = mongoose.model('Order', OrderSchema);