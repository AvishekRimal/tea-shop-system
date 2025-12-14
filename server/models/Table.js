// server/models/Table.js
const mongoose = require('mongoose');

const TableSchema = new mongoose.Schema({
  name: { 
    type: String, 
    required: true, 
    unique: true // Prevent duplicate "Table 1"
  },
  status: { 
    type: String, 
    enum: ['Blocked','Clean', 'Dirty', 'Occupied'], 
    default: 'Blocked' 
  }
});

module.exports = mongoose.model('Table', TableSchema);