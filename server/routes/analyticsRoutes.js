// server/routes/analyticsRoutes.js
const express = require('express');
const router = express.Router();
const Order = require('../models/Order');
const Bill = require('../models/Bill');
const protect = require('../middleware/authMiddleware');
const { adminOnly } = require('../middleware/roleMiddleware');

// @route   GET /api/analytics/summary
// @desc    Get key stats like daily revenue and active orders
router.get('/summary', protect, adminOnly, async (req, res) => {
  try {
    // 1. Calculate Daily Revenue
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const endOfDay = new Date();
    endOfDay.setHours(23, 59, 59, 999);

    const dailyBills = await Bill.find({
      createdAt: { $gte: startOfDay, $lte: endOfDay }
    });
    
    const dailyRevenue = dailyBills.reduce((acc, bill) => acc + bill.total, 0);

    // 2. Get other stats
    const activeOrders = await Order.countDocuments({ status: { $in: ['Pending', 'Cooking', 'Ready'] } });
    const occupiedTables = await require('../models/Table').countDocuments({ status: 'Occupied' });

    res.json({ dailyRevenue, activeOrders, occupiedTables });

  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// @route   GET /api/analytics/popular-items
// @desc    Get the most frequently ordered items
router.get('/popular-items', protect, adminOnly, async (req, res) => {
  try {
    const popularItems = await Order.aggregate([
      // 1. Filter for completed orders only
      { $match: { status: 'Completed' } },
      // 2. Deconstruct the items array into separate documents
      { $unwind: '$items' },
      // 3. Group by item name and sum the quantities
      {
        $group: {
          _id: '$items.name',
          totalSold: { $sum: '$items.quantity' }
        }
      },
      // 4. Sort by the most sold
      { $sort: { totalSold: -1 } },
      // 5. Limit to the top 5
      { $limit: 5 }
    ]);

    res.json(popularItems);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});


module.exports = router;