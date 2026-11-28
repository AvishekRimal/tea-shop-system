const express = require('express');
console.log("✅ Billing Routes file loaded!");
const router = express.Router();
const Order = require('../models/Order');
const Bill = require('../models/Bill');
const Table = require('../models/Table');
const Visit = require('../models/Visit');
const protect = require('../middleware/authMiddleware');
const { adminOnly } = require('../middleware/roleMiddleware');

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

// @route   POST /api/billing/finalize/visit-by-table/:tableId
// @desc    Finalize a VISIT for a table, generate one bill for ALL its orders
router.post('/finalize/visit-by-table/:tableId', protect, adminOnly, async (req, res) => {
  try {
    const { tableId } = req.params;

    // 1. Find the active visit for the specific table
    const visit = await Visit.findOne({ tableId: tableId, isActive: true });
    if (!visit) {
      return res.status(404).json({ message: 'No active visit found for this table.' });
    }

    // 2. Find ALL orders associated with this visit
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
    const tax = 0;
    const total = subtotal;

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
      tax,
      total
    });
    await newBill.save();

    // 5. Clean up: Mark all associated orders as 'Completed' and deactivate the visit
    await Order.updateMany({ visitId: visit._id }, { $set: { status: 'Completed' } });
    visit.isActive = false;
    await visit.save();

    // 6. Mark table as Dirty
    const updatedTable = await Table.findByIdAndUpdate(tableId, { status: 'Dirty' }, { new: true });

    // 7. Notify all clients (waiters, etc.) that this table is now dirty
    req.io.emit('table_status_update', { tableId: updatedTable._id, status: updatedTable.status });

    // 8. Send back a combined object for the bill modal on the frontend
    res.json({
      bill: newBill,
      table: orders[0].tableId,
      items: allItems
    });
  } catch (err) {
    console.error("Billing Error:", err);
    res.status(500).json({ error: 'Server error during billing process.' });
  }
});

module.exports = router;
