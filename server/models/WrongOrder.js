const mongoose = require('mongoose');

const WrongOrderSchema = new mongoose.Schema(
  {
    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Order',
      required: true
    },
    visitId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Visit',
      default: null
    },
    tableId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Table',
      required: true
    },
    tableName: {
      type: String,
      default: ''
    },
    waiterId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    waiterName: {
      type: String,
      required: true,
      trim: true
    },
    markedById: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    markedByName: {
      type: String,
      default: ''
    },
    orderType: {
      type: String,
      enum: ['Kitchen', 'Ready-Made'],
      default: 'Kitchen'
    },
    orderStatusAtTime: {
      type: String,
      default: 'Cooking'
    },
    items: [
      {
        menuItem: { type: mongoose.Schema.Types.ObjectId, ref: 'Menu' },
        name: { type: String, required: true },
        price: { type: Number, required: true },
        quantity: { type: Number, required: true, default: 1 },
        itemType: { type: String, enum: ['Kitchen', 'Ready-Made'], default: 'Kitchen' }
      }
    ],
    totalAmount: {
      type: Number,
      required: true,
      default: 0
    },
    reason: {
      type: String,
      default: 'Wrong order marked by waiter',
      trim: true
    }
  },
  { timestamps: true }
);

module.exports = mongoose.model('WrongOrder', WrongOrderSchema);
