// server/routes/tableRoutes.js
const express = require('express');
const router = express.Router();
const Table = require('../models/Table');
const Visit = require('../models/Visit');
const Order = require('../models/Order');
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

// @route   POST /api/tables/:id/occupy
// @desc    Atomically mark a Clean table as Occupied when a customer selects it
// @access  Public
router.post('/:id/occupy', async (req, res) => {
  try {
    const occupiedTable = await Table.findOneAndUpdate(
      { _id: req.params.id, status: 'Clean' },
      { $set: { status: 'Occupied' } },
      { new: true }
    );

    if (occupiedTable) {
      if (req.io) {
        req.io.emit('table_status_update', {
          tableId: occupiedTable._id,
          status: occupiedTable.status
        });
      }
      return res.json({ table: occupiedTable, occupiedNow: true });
    }

    const existing = await Table.findById(req.params.id);
    if (!existing) {
      return res.status(404).json({ message: 'Table not found' });
    }

    if (existing.status === 'Occupied') {
      return res.status(409).json({
        message: `Table ${existing.name} is currently occupied by other guests.`,
        table: existing
      });
    }

    return res.status(400).json({
      message: `Table ${existing.name} is currently ${existing.status}.`,
      table: existing
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// @route   POST /api/tables/:id/release
// @desc    Release an Occupied table back to Clean if the customer leaves before placing any orders
// @access  Public
router.post('/:id/release', async (req, res) => {
  try {
    const table = await Table.findById(req.params.id);
    if (!table) {
      return res.status(404).json({ message: 'Table not found' });
    }

    if (table.status !== 'Occupied') {
      return res.json({ released: false, table });
    }

    const activeVisit = await Visit.findOne({ tableId: table._id, isActive: true });
    if (activeVisit) {
      const orderCount = await Order.countDocuments({ visitId: activeVisit._id });
      if (orderCount > 0) {
        return res.json({ released: false, hasOrders: true, table });
      }
      await Visit.updateMany(
        { tableId: table._id, isActive: true },
        { $set: { isActive: false } }
      );
    }

    const releasedTable = await Table.findOneAndUpdate(
      { _id: table._id, status: 'Occupied' },
      { $set: { status: 'Clean' } },
      { new: true }
    );

    if (releasedTable && req.io) {
      req.io.emit('table_status_update', {
        tableId: releasedTable._id,
        status: releasedTable.status
      });
    }

    return res.json({ released: Boolean(releasedTable), table: releasedTable || table });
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