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
const jwt = require('jsonwebtoken');
const Order = require('../models/Order');
const Table = require('../models/Table');
const Menu = require('../models/Menu');
const Visit = require('../models/Visit');
const User = require('../models/User');
const WrongOrder = require('../models/WrongOrder');
const protect = require('../middleware/authMiddleware');
const { adminOnly, kitchenOrAdmin } = require('../middleware/roleMiddleware');

/**
 * Resolve logged-in staff user from optional Bearer token (for waiter/admin attribution).
 */
async function resolveOptionalUser(req) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  try {
    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id).select('name role');
    return user || null;
  } catch {
    return null;
  }
}

// @route   POST /api/orders
// @desc    Place a new order and link it to an active visit
// @access  Public
router.post('/', async (req, res) => {
  try {
    const { tableId, items, totalAmount } = req.body;

    if (!tableId || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: 'Table ID and at least one item are required.' });
    }

    const table = await Table.findById(tableId);
    if (!table) {
      return res.status(404).json({ message: 'Table not found.' });
    }

    if (table.status === 'Blocked' || table.status === 'Dirty') {
      return res.status(400).json({
        message: `Cannot place order while table is ${table.status}. Please activate or clean the table first.`
      });
    }

    // A. Find or create an active visit for this table
    let visit = await Visit.findOneAndUpdate(
      { tableId: tableId, isActive: true },
      { $setOnInsert: { tableId: tableId, isActive: true } },
      { upsert: true, new: true, runValidators: true }
    );

    // Look up menu items to split Kitchen vs Ready-Made (counter/reception) items
    const extractMenuId = (menuRef) =>
      menuRef && typeof menuRef === 'object' ? menuRef._id?.toString() : menuRef?.toString();

    const menuIds = items.map(it => extractMenuId(it.menuItem)).filter(Boolean);
    const menuDocs = await Menu.find({ _id: { $in: menuIds } });
    const menuMap = new Map(menuDocs.map(doc => [doc._id.toString(), doc]));

    const kitchenItems = [];
    const readyMadeItems = [];

    for (const it of items) {
      const menuId = extractMenuId(it.menuItem);
      const menuDoc = menuId ? menuMap.get(menuId) : null;
      const effectiveType = menuDoc ? menuDoc.itemType : it.itemType;
      const resolvedType = effectiveType === 'Ready-Made' ? 'Ready-Made' : 'Kitchen';
      const normalizedItem = {
        menuItem: menuId || it.menuItem,
        name: it.name || menuDoc?.name,
        price: Number(it.price ?? menuDoc?.price ?? 0),
        quantity: Number(it.quantity || 1),
        itemType: resolvedType
      };
      if (resolvedType === 'Ready-Made') {
        readyMadeItems.push(normalizedItem);
      } else {
        kitchenItems.push(normalizedItem);
      }
    }

    const orderGroups = [];
    if (kitchenItems.length > 0) {
      const kitchenTotal = kitchenItems.reduce((sum, i) => sum + i.price * i.quantity, 0);
      orderGroups.push({
        items: kitchenItems,
        orderType: 'Kitchen',
        status: 'Pending',
        totalAmount: readyMadeItems.length === 0 && totalAmount != null ? totalAmount : kitchenTotal
      });
    }
    if (readyMadeItems.length > 0) {
      const readyTotal = readyMadeItems.reduce((sum, i) => sum + i.price * i.quantity, 0);
      orderGroups.push({
        items: readyMadeItems,
        orderType: 'Ready-Made',
        status: 'Ready',
        totalAmount: kitchenItems.length === 0 && totalAmount != null ? totalAmount : readyTotal
      });
    }

    const authUser = await resolveOptionalUser(req);

    const createdOrders = [];
    for (const group of orderGroups) {
      const newOrder = new Order({
        tableId,
        visitId: visit._id,
        items: group.items,
        orderType: group.orderType,
        status: group.status,
        totalAmount: group.totalAmount,
        orderedBy: authUser?._id || null,
        orderedByName: authUser?.name || 'Customer',
        orderedByRole: authUser?.role || 'Customer'
      });
      const savedOrder = await newOrder.save();
      const populatedOrder = await savedOrder.populate([
        { path: 'tableId', select: 'name' },
        { path: 'items.menuItem', select: 'name estimatedCookingTime itemType' }
      ]);
      createdOrders.push(populatedOrder);
    }

    // D. Update table status and get the updated document back
    const updatedTable = await Table.findByIdAndUpdate(
      tableId, 
      { status: 'Occupied' },
      { new: true } // This option returns the modified document
    );

    // E. Notify clients (KDS & Waiter) for each created order
    for (const ord of createdOrders) {
      req.io.emit('new_order', ord);
    }
    
    // F. Notify all clients of the TABLE STATUS CHANGE
    if (updatedTable) {
        req.io.emit('table_status_update', { 
            tableId: updatedTable._id, 
            status: updatedTable.status 
        });
    }

    if (createdOrders.length === 1) {
      return res.status(201).json(createdOrders[0]);
    }
    res.status(201).json({ orders: createdOrders });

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
    const activeVisits = await Visit.find({ isActive: true }).select('_id');
    const activeVisitIds = activeVisits.map(v => v._id);

    const query = {
      visitId: { $in: activeVisitIds },
      status: { $ne: 'Completed' }
    };
    if (req.query.status) {
      query.status = req.query.status;
    }
    if (req.query.orderType) {
      query.orderType = req.query.orderType;
    }
    const orders = await Order.find(query)
      .sort({ createdAt: -1 })
      .populate('tableId', 'name')
      .populate('items.menuItem', 'name price itemType');

    if (req.user?.role?.toLowerCase() === 'kitchen') {
      const sanitized = orders.map((order) => {
        const obj = order.toObject();
        delete obj.totalAmount;
        obj.items = (obj.items || []).map(({ price, ...rest }) => {
          if (rest.menuItem && typeof rest.menuItem === 'object') {
            const { price: _menuPrice, ...menuRest } = rest.menuItem;
            return { ...rest, menuItem: menuRest };
          }
          return rest;
        });
        return obj;
      });
      return res.json(sanitized);
    }

    res.json(orders);
  } catch (err) {
    console.error('Fetch orders error:', err);
    res.status(500).json({ error: err.message });
  }
});

// @route   PUT /api/orders/:id/status
// @desc    Update order status (Cooking -> Ready)
// @access  KITCHEN OR ADMIN
router.put('/:id/status', protect, kitchenOrAdmin, async (req, res) => {
  try {
    const { status } = req.body;
    if (!['Cooking', 'Ready'].includes(status)) {
      return res.status(400).json({ message: 'Invalid status update for this endpoint.' });
    }
    const order = await Order.findByIdAndUpdate(
      req.params.id,
      { status },
      { new: true }
    )
      .populate('tableId', 'name')
      .populate('items.menuItem', 'name estimatedCookingTime itemType');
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
    )
      .populate('tableId', 'name')
      .populate('items.menuItem', 'name estimatedCookingTime itemType');
    if (!order) return res.status(404).json({ message: 'Order not found' });
    req.io.emit('order_status_update', order);
    res.json(order);
  } catch (err) {
    console.error('Mark as served error:', err);
    res.status(500).json({ error: err.message });
  }
});

// @route   GET /api/orders/active-by-table
// @desc    Get all active visits and their orders grouped by tableId (for Waiter/Admin)
// @access  Protected (Admin/Waiter)
router.get('/active-by-table', protect, async (req, res) => {
  try {
    const activeVisits = await Visit.find({ isActive: true });
    if (activeVisits.length === 0) {
      return res.json({});
    }

    const visitIds = activeVisits.map((v) => v._id);
    const orders = await Order.find({ visitId: { $in: visitIds } })
      .sort({ createdAt: -1 })
      .populate('tableId', 'name status')
      .populate('items.menuItem', 'name price category itemType');

    const grouped = {};
    for (const visit of activeVisits) {
      const tId = visit.tableId.toString();
      grouped[tId] = {
        visit,
        orders: [],
        totalAmount: 0,
        totalItems: 0
      };
    }

    for (const order of orders) {
      const tId = (order.tableId?._id || order.tableId)?.toString();
      if (!tId || !grouped[tId]) continue;
      grouped[tId].orders.push(order);
      grouped[tId].totalAmount += order.totalAmount || 0;
      grouped[tId].totalItems += (order.items || []).reduce(
        (sum, item) => sum + (item.quantity || 0),
        0
      );
    }

    res.json(grouped);
  } catch (err) {
    console.error('Fetch active orders by table error:', err);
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
      return res.json({ visit: null, orders: [], totalAmount: 0, totalItems: 0 });
    }
    const orders = await Order.find({ visitId: visit._id })
      .sort({ createdAt: -1 })
      .populate('items.menuItem', 'name price category itemType');
    const totalAmount = orders.reduce((sum, o) => sum + (o.totalAmount || 0), 0);
    const totalItems = orders.reduce(
      (sum, o) => sum + (o.items || []).reduce((iSum, it) => iSum + (it.quantity || 0), 0),
      0
    );
    res.json({ visit, orders, totalAmount, totalItems });
  } catch (err) {
    console.error('Fetch table active orders error:', err);
    res.status(500).json({ error: err.message });
  }
});

// @route   DELETE /api/orders/:orderId/items/:itemId
// @desc    Cancel/remove an item from an order if eligible (Kitchen: Pending only; Ready-Made: before Served)
// @access  Public (customer table) / Staff
router.delete('/:orderId/items/:itemId', async (req, res) => {
  try {
    const { orderId, itemId } = req.params;
    const order = await Order.findById(orderId).populate('items.menuItem', 'name itemType');

    if (!order) {
      return res.status(404).json({ message: 'Order not found.' });
    }

    const targetItem = order.items.find((it) => it._id?.toString() === itemId);
    if (!targetItem) {
      return res.status(404).json({ message: 'Item not found in this order.' });
    }

    const isReadyMade =
      order.orderType === 'Ready-Made' ||
      targetItem.itemType === 'Ready-Made' ||
      targetItem.menuItem?.itemType === 'Ready-Made';

    if (order.status === 'Served' || order.status === 'Completed') {
      return res.status(400).json({
        message: 'Cannot cancel an item after it has been served or completed.'
      });
    }

    if (!isReadyMade && order.status !== 'Pending') {
      return res.status(400).json({
        message: `Cannot cancel kitchen item because it is already ${order.status}.`
      });
    }

    order.items = order.items.filter((it) => it._id?.toString() !== itemId);

    if (order.items.length === 0) {
      await Order.findByIdAndDelete(order._id);

      const tableId = order.tableId?.toString();
      if (req.io) {
        req.io.emit('order_cancelled', { orderId: order._id.toString(), tableId });
      }

      return res.json({
        deleted: true,
        orderId: order._id,
        message: 'Item removed and empty order cancelled.'
      });
    }

    order.totalAmount = order.items.reduce(
      (sum, it) => sum + (Number(it.price) || 0) * (Number(it.quantity) || 0),
      0
    );

    const savedOrder = await order.save();
    const populatedOrder = await savedOrder.populate([
      { path: 'tableId', select: 'name' },
      { path: 'items.menuItem', select: 'name price estimatedCookingTime itemType' }
    ]);

    if (req.io) {
      req.io.emit('order_updated', populatedOrder);
    }

    return res.json({
      deleted: false,
      order: populatedOrder,
      message: 'Item removed from order.'
    });
  } catch (err) {
    console.error('Cancel order item error:', err);
    res.status(500).json({ error: err.message || 'Server error while cancelling item.' });
  }
});

// @route   POST /api/orders/:orderId/items/:itemId/wrong
// @desc    Mark a cooked/served item as Wrong Order, exclude from bill, and record in WrongOrder report
// @access  Protected (Waiter/Admin)
router.post('/:orderId/items/:itemId/wrong', protect, async (req, res) => {
  try {
    const role = req.user?.role?.toLowerCase();
    if (!['waiter', 'admin', 'shopkeeper', 'reception'].includes(role)) {
      return res.status(403).json({
        message: 'Only Waiter, Reception, or Admin can mark an item as a wrong order.'
      });
    }

    const { orderId, itemId } = req.params;
    const { reason } = req.body || {};

    const order = await Order.findById(orderId)
      .populate('tableId', 'name')
      .populate('orderedBy', 'name role')
      .populate('items.menuItem', 'name itemType');

    if (!order) {
      return res.status(404).json({ message: 'Order not found.' });
    }

    if (order.status === 'Completed') {
      return res.status(400).json({ message: 'Cannot mark a billed order as wrong.' });
    }

    const targetItem = order.items.find((it) => it._id?.toString() === itemId);
    if (!targetItem) {
      return res.status(404).json({ message: 'Item not found in this order.' });
    }

    const lineAmount = (Number(targetItem.price) || 0) * (Number(targetItem.quantity) || 0);
    const hasStaffOrderer =
      order.orderedBy &&
      order.orderedByRole &&
      order.orderedByRole.toLowerCase() !== 'customer';

    const waiterId = hasStaffOrderer ? order.orderedBy._id : req.user._id;
    const waiterName = hasStaffOrderer
      ? order.orderedBy.name || order.orderedByName
      : req.user.name;

    const wrongOrderRecord = await WrongOrder.create({
      orderId: order._id,
      visitId: order.visitId || null,
      tableId: order.tableId?._id || order.tableId,
      tableName: order.tableId?.name || '',
      waiterId,
      waiterName: waiterName || 'Staff',
      markedById: req.user._id,
      markedByName: req.user.name || 'Staff',
      orderType: order.orderType || 'Kitchen',
      orderStatusAtTime: order.status,
      items: [
        {
          menuItem: targetItem.menuItem?._id || targetItem.menuItem,
          name: targetItem.name,
          price: Number(targetItem.price) || 0,
          quantity: Number(targetItem.quantity) || 1,
          itemType: targetItem.itemType || targetItem.menuItem?.itemType || 'Kitchen'
        }
      ],
      totalAmount: lineAmount,
      reason: reason?.trim() || 'Wrong order taken by waiter'
    });

    order.items = order.items.filter((it) => it._id?.toString() !== itemId);

    if (order.items.length === 0) {
      await Order.findByIdAndDelete(order._id);
      const tableIdStr = (order.tableId?._id || order.tableId)?.toString();
      if (req.io) {
        req.io.emit('order_cancelled', { orderId: order._id.toString(), tableId: tableIdStr });
      }
      return res.json({
        deleted: true,
        orderId: order._id,
        wrongOrder: wrongOrderRecord,
        message: 'Marked as wrong order and removed from bill.'
      });
    }

    order.totalAmount = order.items.reduce(
      (sum, it) => sum + (Number(it.price) || 0) * (Number(it.quantity) || 0),
      0
    );
    const savedOrder = await order.save();
    const populatedOrder = await savedOrder.populate([
      { path: 'tableId', select: 'name' },
      { path: 'items.menuItem', select: 'name price estimatedCookingTime itemType' }
    ]);

    if (req.io) {
      req.io.emit('order_updated', populatedOrder);
    }

    return res.json({
      deleted: false,
      order: populatedOrder,
      wrongOrder: wrongOrderRecord,
      message: 'Marked as wrong order and removed from bill.'
    });
  } catch (err) {
    console.error('Mark wrong order error:', err);
    res.status(500).json({ error: err.message || 'Server error while marking wrong order.' });
  }
});

module.exports = router;