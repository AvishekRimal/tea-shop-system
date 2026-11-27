// const express = require('express');
// const router = express.Router();
// const Order = require('../models/Order');
// const Table = require('../models/Table');
// const Menu = require('../models/Menu'); // It's good practice to validate menu items
// const Visit = require('../models/Visit');
// const protect = require('../middleware/authMiddleware');
// const { adminOnly } = require('../middleware/roleMiddleware');

// // @route   POST /api/orders
// // @desc    Place a new order and link it to an active visit
// // @access  Public
// router.post('/', async (req, res) => {
//   try {
//     const { tableId, items, totalAmount } = req.body;

//     // A. Find or create an active visit for this table
//     let visit = await Visit.findOneAndUpdate(
//       { tableId: tableId, isActive: true },
//       { $setOnInsert: { tableId: tableId, isActive: true } }, // Prevents changing existing doc
//       { upsert: true, new: true, runValidators: true }
//     );

//     // B. Create the new order record
//     const newOrder = new Order({
//       tableId,
//       visitId: visit._id,
//       items,
//       totalAmount
//     });

//     const savedOrder = await newOrder.save();

//     // C. Populate details for the real-time update
//     const populatedOrder = await savedOrder.populate([
//       { path: 'tableId', select: 'name' },
//       { path: 'items.menuItem', select: 'name estimatedCookingTime' }
//     ]);

//     // D. Update table status
//     await Table.findByIdAndUpdate(tableId, { status: 'Occupied' });

//     // E. Notify the kitchen via socket
//     req.io.emit('new_order', populatedOrder);
    
    

//     res.status(201).json(populatedOrder);

//   } catch (err)
//  {
//     console.error('Order creation error:', err);
//     res.status(500).json({ error: err.message || 'Server error while creating order' });
//   }
// });

// router.get('/', protect, async (req, res) => {
//   try {
//     // Allow filtering by status, e.g., /api/orders?status=Ready
//     const query = { status: { $nin: ['Completed', 'Served'] } };
//     if (req.query.status) {
//       query.status = req.query.status;
//     }
    
//     const orders = await Order.find(query)
//       .sort({ createdAt: -1 })
//       .populate('tableId', 'name')
//       .populate('items.menuItem', 'name price');
      
//     res.json(orders);
//   } catch (err) {
//     console.error('Fetch orders error:', err);
//     res.status(500).json({ error: err.message });
//   }
// });

// // @route   PUT /api/orders/:id/status
// // @desc    Update order status (Cooking -> Ready)
// // @access  ADMIN ONLY
// router.put('/:id/status', protect, adminOnly, async (req, res) => {
//   try {
//     const { status } = req.body;
    
//     // Validate that only allowed statuses can be set here
//     if (!['Cooking', 'Ready'].includes(status)) {
//       return res.status(400).json({ message: 'Invalid status update for this endpoint.' });
//     }

//     const order = await Order.findByIdAndUpdate(
//       req.params.id,
//       { status },
//       { new: true }
//     ).populate('tableId');

//     if (!order) return res.status(404).json({ message: 'Order not found' });

//     // Notify all clients (KDS, Waiter) of the change
//     req.io.emit('order_status_update', order);

//     res.json(order);
//   } catch (err) {
//     console.error('Update order status error:', err);
//     res.status(500).json({ error: err.message });
//   }
// });

// // --- NEW ROUTE FOR WAITERS ---
// // @route   PUT /api/orders/:id/serve
// // @desc    Mark an order as served
// // @access  Protected (Waiter/Admin)
// router.put('/:id/serve', protect, async (req, res) => {
//   try {
//     const order = await Order.findByIdAndUpdate(
//       req.params.id,
//       { status: 'Served' },
//       { new: true }
//     ).populate('tableId');

//     if (!order) return res.status(404).json({ message: 'Order not found' });

//     // Notify all clients that this order is no longer 'Ready'
//     req.io.emit('order_status_update', order);

//     res.json(order);
//   } catch (err) {
//     console.error('Mark as served error:', err);
//     res.status(500).json({ error: err.message });
//   }
// });

// module.exports = router;




const express = require('express');
const router = express.Router();
const Order = require('../models/Order');
const Table = require('../models/Table');
const Menu = require('../models/Menu');
const Visit = require('../models/Visit');
const protect = require('../middleware/authMiddleware');
const { adminOnly } = require('../middleware/roleMiddleware');

// @route   POST /api/orders
// @desc    Place a new order and link it to an active visit
// @access  Public
router.post('/', async (req, res) => {
  try {
    const { tableId, items, totalAmount } = req.body;

    // A. Find or create an active visit for this table
    let visit = await Visit.findOneAndUpdate(
      { tableId: tableId, isActive: true },
      { $setOnInsert: { tableId: tableId, isActive: true } },
      { upsert: true, new: true, runValidators: true }
    );

    // B. Create the new order record
    const newOrder = new Order({
      tableId,
      visitId: visit._id,
      items,
      totalAmount
    });
    const savedOrder = await newOrder.save();

    // C. Populate details for the real-time update
    const populatedOrder = await savedOrder.populate([
      { path: 'tableId', select: 'name' },
      { path: 'items.menuItem', select: 'name estimatedCookingTime' }
    ]);

    // D. Update table status and get the updated document back
    const updatedTable = await Table.findByIdAndUpdate(
      tableId, 
      { status: 'Occupied' },
      { new: true } // This option returns the modified document
    );

    // E. Notify the kitchen of the NEW ORDER
    req.io.emit('new_order', populatedOrder);
    
    // F. --- NEW: Notify all clients of the TABLE STATUS CHANGE ---
    if (updatedTable) {
        req.io.emit('table_status_update', { 
            tableId: updatedTable._id, 
            status: updatedTable.status 
        });
    }

    res.status(201).json(populatedOrder);

  } catch (err) {
    console.error('Order creation error:', err);
    res.status(500).json({ error: err.message || 'Server error while creating order' });
  }
});

// @route   GET /api/orders
// @desc    Get all active orders (for KDS and Waiter Dash)
// @access  Protected (Admin/Waiter)
router.get('/', protect, async (req, res) => {
  try {
    const query = { status: { $nin: ['Completed', 'Served'] } };
    if (req.query.status) {
      query.status = req.query.status;
    }
    const orders = await Order.find(query)
      .sort({ createdAt: -1 })
      .populate('tableId', 'name')
      .populate('items.menuItem', 'name price');
    res.json(orders);
  } catch (err) {
    console.error('Fetch orders error:', err);
    res.status(500).json({ error: err.message });
  }
});

// @route   PUT /api/orders/:id/status
// @desc    Update order status (Cooking -> Ready)
// @access  ADMIN ONLY
router.put('/:id/status', protect, adminOnly, async (req, res) => {
  try {
    const { status } = req.body;
    if (!['Cooking', 'Ready'].includes(status)) {
      return res.status(400).json({ message: 'Invalid status update for this endpoint.' });
    }
    const order = await Order.findByIdAndUpdate(
      req.params.id,
      { status },
      { new: true }
    ).populate('tableId');
    if (!order) return res.status(404).json({ message: 'Order not found' });
    req.io.emit('order_status_update', order);
    res.json(order);
  } catch (err) {
    console.error('Update order status error:', err);
    res.status(500).json({ error: err.message });
  }
});

// @route   PUT /api/orders/:id/serve
// @desc    Mark an order as served
// @access  Protected (Waiter/Admin)
router.put('/:id/serve', protect, async (req, res) => {
  try {
    const order = await Order.findByIdAndUpdate(
      req.params.id,
      { status: 'Served' },
      { new: true }
    ).populate('tableId');
    if (!order) return res.status(404).json({ message: 'Order not found' });
    req.io.emit('order_status_update', order);
    res.json(order);
  } catch (err) {
    console.error('Mark as served error:', err);
    res.status(500).json({ error: err.message });
  }
});

// @route   GET /api/orders/table/:tableId/active
// @desc    Get active visit orders for a table (public for customer table view)
// @access  Public
router.get('/table/:tableId/active', async (req, res) => {
  try {
    const { tableId } = req.params;
    const visit = await Visit.findOne({ tableId, isActive: true });
    if (!visit) {
      return res.json({ visit: null, orders: [] });
    }
    const orders = await Order.find({ visitId: visit._id })
      .sort({ createdAt: -1 })
      .populate('items.menuItem', 'name price');
    res.json({ visit, orders });
  } catch (err) {
    console.error('Fetch table active orders error:', err);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;