// server/routes/tableRoutes.js
const express = require('express');
const router = express.Router();
const Table = require('../models/Table');
const Visit = require('../models/Visit');
const protect = require('../middleware/authMiddleware');
const { adminOnly } = require('../middleware/roleMiddleware');

router.get('/', async (req, res) => {
  try {
    const tables = await Table.find();
    res.json(tables);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', protect, adminOnly, async (req, res) => {
  try {
    const { name } = req.body;
    
    // Check if table exists
    const existingTable = await Table.findOne({ name });
    if (existingTable) {
      return res.status(400).json({ message: 'Table already exists' });
    }

    const newTable = new Table({ name });
    await newTable.save();
    
    res.status(201).json(newTable);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/:id', protect, async (req, res) => {
  try {
    const { name, status } = req.body;
    
    const updateData = {};
    if (name) updateData.name = name;
    if (status) {
      if (!['Blocked', 'Clean', 'Dirty', 'Occupied'].includes(status)) {
    return res.status(400).json({ message: 'Invalid status' });
  }
  updateData.status = status;
}

    const table = await Table.findByIdAndUpdate(
      req.params.id, 
      updateData,
      { new: true } // Return the updated document
    );

    if (!table) return res.status(404).json({ message: 'Table not found' });

    // Ensure a newly cleaned table has no leftover active visits from unbilled sessions
    if (updateData.status === 'Clean') {
      await Visit.updateMany(
        { tableId: table._id, isActive: true },
        { $set: { isActive: false } }
      );
    }

    if (updateData.status && req.io) {
      req.io.emit('table_status_update', {
        tableId: table._id,
        status: table.status
      });
    }

    res.json(table);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', protect, adminOnly, async (req, res) => {
  try {
    await Table.findByIdAndDelete(req.params.id);
    res.json({ message: 'Table deleted' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const table = await Table.findById(req.params.id);
    
    if (!table) {
      return res.status(404).json({ message: 'Table not found' });
    }

    res.json(table);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;