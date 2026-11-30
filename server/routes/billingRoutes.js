const express = require('express');
console.log("✅ Billing Routes file loaded!");
const router = express.Router();
const Order = require('../models/Order');
const Bill = require('../models/Bill');
const Table = require('../models/Table');
const Visit = require('../models/Visit');
const User = require('../models/User');
const protect = require('../middleware/authMiddleware');
const { receptionOrAdmin } = require('../middleware/roleMiddleware');

/**
 * Generate the next sequential bill number (e.g. BILL-0001).
 */
async function generateNextBillNumber() {
  const latestBill = await Bill.findOne({ billNumber: { $regex: /^BILL-\d+$/ } })
    .sort({ createdAt: -1 })
    .select('billNumber');

  let nextNum = 1;
  if (latestBill?.billNumber) {
    const parsed = parseInt(latestBill.billNumber.replace('BILL-', ''), 10);
    if (!Number.isNaN(parsed)) {
      nextNum = parsed + 1;
    }
  } else {
    const totalBills = await Bill.countDocuments();
    nextNum = totalBills + 1;
  }

  return `BILL-${String(nextNum).padStart(4, '0')}`;
}

// @route   GET /api/billing/today
// @desc    Get today's generated bills and payment breakdown for Reception / Admin
// @access  Reception or Admin
router.get('/today', protect, receptionOrAdmin, async (req, res) => {
  try {
    const dateParam = typeof req.query.date === 'string' ? req.query.date.trim() : '';
    let startOfDay;
    let endOfDay;

    if (/^\d{4}-\d{2}-\d{2}$/.test(dateParam)) {
      startOfDay = new Date(`${dateParam}T00:00:00.000`);
      endOfDay = new Date(`${dateParam}T23:59:59.999`);
    } else {
      startOfDay = new Date();
      startOfDay.setHours(0, 0, 0, 0);
      endOfDay = new Date();
      endOfDay.setHours(23, 59, 59, 999);
    }

    const bills = await Bill.find({
      createdAt: { $gte: startOfDay, $lte: endOfDay }
    })
      .sort({ createdAt: -1 })
      .populate('tableId', 'name')
      .populate('billedBy', 'name')
      .lean();

    const legacyVisitIds = [];
    const legacyOrderIds = [];
    for (const bill of bills) {
      if (!bill.items || bill.items.length === 0) {
        if (bill.visitId) legacyVisitIds.push(bill.visitId);
        else if (bill.orderId) legacyOrderIds.push(bill.orderId);
      }
    }

    const visitOrdersMap = new Map();
    const orderMap = new Map();

    if (legacyVisitIds.length > 0) {
      const visitOrders = await Order.find({ visitId: { $in: legacyVisitIds } }).lean();
      for (const ord of visitOrders) {
        const key = ord.visitId.toString();
        if (!visitOrdersMap.has(key)) visitOrdersMap.set(key, []);
        visitOrdersMap.get(key).push(...(ord.items || []));
      }
    }

    if (legacyOrderIds.length > 0) {
      const orders = await Order.find({ _id: { $in: legacyOrderIds } }).lean();
      for (const ord of orders) {
        orderMap.set(ord._id.toString(), ord.items || []);
      }
    }

    const normalizedBills = bills.map((bill) => {
      let items = bill.items && bill.items.length > 0 ? bill.items : [];
      if (items.length === 0) {
        if (bill.visitId && visitOrdersMap.has(bill.visitId.toString())) {
          items = visitOrdersMap.get(bill.visitId.toString());
        } else if (bill.orderId && orderMap.has(bill.orderId.toString())) {
          items = orderMap.get(bill.orderId.toString());
        }
      }

      const itemCount = items.reduce((sum, it) => sum + (Number(it.quantity) || 0), 0);

      return {
        ...bill,
        items,
        itemCount,
        billNumber: bill.billNumber || bill._id.toString().slice(-6).toUpperCase(),
        tableName: bill.tableName || bill.tableId?.name || 'Table',
        paymentMethod: bill.paymentMethod || 'Cash',
        subtotal: Number(bill.subtotal ?? bill.total ?? 0),
        discount: Number(bill.discount) || 0,
        total: Number(bill.total) || 0,
        billedByName: bill.billedByName || bill.billedBy?.name || ''
      };
    });

    const summary = normalizedBills.reduce(
      (acc, bill) => {
        const total = Number(bill.total) || 0;
        const discount = Number(bill.discount) || 0;
        const method = bill.paymentMethod || 'Cash';

        acc.totalBills += 1;
        acc.totalRevenue += total;
        acc.totalDiscount += discount;

        if (method === 'UPI') acc.upiTotal += total;
        else if (method === 'Card') acc.cardTotal += total;
        else acc.cashTotal += total;

        return acc;
      },
      {
        totalBills: 0,
        totalRevenue: 0,
        totalDiscount: 0,
        cashTotal: 0,
        upiTotal: 0,
        cardTotal: 0
      }
    );

    res.json({ bills: normalizedBills, summary });
  } catch (err) {
    console.error('Fetch today bills error:', err);
    res.status(500).json({ error: 'Server error while loading today bills.' });
  }
});

// @route   POST /api/billing/finalize/visit-by-table/:tableId
// @desc    Finalize a VISIT for a table, generate one bill for ALL its orders
// @access  Reception or Admin
router.post('/finalize/visit-by-table/:tableId', protect, receptionOrAdmin, async (req, res) => {
  try {
    const { tableId } = req.params;
    const { paymentMethod, discount, customerNote } = req.body || {};

    // 1. Find the active visit for the specific table
    const visit = await Visit.findOne({ tableId: tableId, isActive: true });
    if (!visit) {
      return res.status(404).json({ message: 'No active visit found for this table.' });
    }

    // 2. Find ALL orders associated with this visit (including Pending/Cooking/Ready/Served)
    const orders = await Order.find({ visitId: visit._id }).populate('tableId items.menuItem');
    if (orders.length === 0) {
      visit.isActive = false;
      await visit.save();
      return res.status(404).json({ message: 'No orders found for this visit. Visit closed.' });
    }

    // 3. Combine all items and calculate grand total (menu prices already include tax)
    const allItems = orders.flatMap(order => order.items);
    const snapshotItems = allItems.map((it) => ({
      menuItem: it.menuItem?._id || it.menuItem,
      name: it.name,
      price: Number(it.price) || 0,
      quantity: Number(it.quantity) || 1,
      itemType: it.itemType || it.menuItem?.itemType || 'Kitchen'
    }));

    const subtotal = orders.reduce((acc, order) => acc + (order.totalAmount || 0), 0);
    const parsedDiscount = Math.max(0, Math.min(subtotal, Number(discount) || 0));
    const tax = 0;
    const total = Math.max(0, subtotal - parsedDiscount);
    const allowedPaymentMethods = ['Cash', 'UPI', 'Card'];
    const resolvedPaymentMethod = allowedPaymentMethods.includes(paymentMethod)
      ? paymentMethod
      : 'Cash';

    const staffUserId = req.user?.id || req.user?._id || null;
    const staffUser = staffUserId
      ? await User.findById(staffUserId).select('name').lean()
      : null;

    // 4. Create ONE final bill with sequential billNumber and item snapshot
    const billNumber = await generateNextBillNumber();
    const newBill = new Bill({
      billNumber,
      orderId: orders[0]._id,
      visitId: visit._id,
      tableId: tableId,
      tableName: orders[0].tableId?.name || '',
      items: snapshotItems,
      subtotal,
      discount: parsedDiscount,
      tax,
      total,
      paymentMethod: resolvedPaymentMethod,
      customerNote: typeof customerNote === 'string' ? customerNote.trim() : '',
      billedBy: staffUserId,
      billedByName: staffUser?.name || req.user?.name || ''
    });
    await newBill.save();

    // 5. Clean up: Mark all associated orders as 'Completed' and deactivate the visit
    await Order.updateMany({ visitId: visit._id }, { $set: { status: 'Completed' } });
    visit.isActive = false;
    await visit.save();

    // 6. Mark table as Dirty
    const updatedTable = await Table.findByIdAndUpdate(tableId, { status: 'Dirty' }, { new: true });

    // 7. Notify all clients (KDS, Waiter, Reception) of order completion, bill, and table status
    if (req.io) {
      for (const ord of orders) {
        req.io.emit('order_status_update', {
          ...ord.toObject(),
          status: 'Completed'
        });
      }
      if (updatedTable) {
        req.io.emit('table_status_update', {
          tableId: updatedTable._id,
          status: updatedTable.status
        });
      }
      req.io.emit('bill_generated', {
        bill: newBill,
        tableId: updatedTable?._id || tableId
      });
    }

    // 8. Send back a combined object for the bill modal on the frontend
    res.json({
      bill: newBill,
      table: orders[0].tableId,
      items: snapshotItems
    });
  } catch (err) {
    console.error("Billing Error:", err);
    res.status(500).json({ error: 'Server error during billing process.' });
  }
});

module.exports = router;
