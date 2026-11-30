// server/models/Bill.js
const mongoose = require('mongoose');

const BillSchema = new mongoose.Schema({
  billNumber: { type: String, unique: true, sparse: true },
  orderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true },
  visitId: { type: mongoose.Schema.Types.ObjectId, ref: 'Visit', default: null },
  tableId: { type: mongoose.Schema.Types.ObjectId, ref: 'Table', required: true },
  tableName: { type: String, default: '' },
  items: [
    {
      menuItem: { type: mongoose.Schema.Types.ObjectId, ref: 'Menu' },
      name: { type: String, required: true },
      price: { type: Number, required: true },
      quantity: { type: Number, required: true, default: 1 },
      itemType: { type: String, enum: ['Kitchen', 'Ready-Made'], default: 'Kitchen' }
    }
  ],
  subtotal: { type: Number, required: true },
  discount: { type: Number, default: 0 },
  tax: { type: Number, default: 0 },
  total: { type: Number, required: true },
  paymentMethod: { type: String, enum: ['Cash', 'UPI', 'Card'], default: 'Cash' },
  customerNote: { type: String, default: '' },
  billedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  billedByName: { type: String, default: '' }
}, { timestamps: true });

module.exports = mongoose.model('Bill', BillSchema);
