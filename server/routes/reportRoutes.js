const express = require('express');
const router = express.Router();
const Bill = require('../models/Bill');
const Order = require('../models/Order');
const WrongOrder = require('../models/WrongOrder');
const protect = require('../middleware/authMiddleware');
const { adminOnly } = require('../middleware/roleMiddleware');

/**
 * Build MongoDB createdAt filter from optional YYYY-MM-DD startDate / endDate query params.
 */
function buildDateRangeFilter(startDate, endDate) {
  if (!startDate && !endDate) return {};
  const range = {};
  if (startDate) {
    const start = new Date(`${startDate}T00:00:00.000`);
    if (!Number.isNaN(start.getTime())) range.$gte = start;
  }
  if (endDate) {
    const end = new Date(`${endDate}T23:59:59.999`);
    if (!Number.isNaN(end.getTime())) range.$lte = end;
  }
  return Object.keys(range).length > 0 ? { createdAt: range } : {};
}

/**
 * Resolve bill items cleanly, falling back to linked Order/Visit for legacy bills created before items snapshot.
 */
async function resolveBillsWithItems(bills) {
  const legacyOrderIds = [];
  const legacyVisitIds = [];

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

  return bills.map((bill) => {
    let items = bill.items && bill.items.length > 0 ? bill.items : [];
    if (items.length === 0) {
      if (bill.visitId && visitOrdersMap.has(bill.visitId.toString())) {
        items = visitOrdersMap.get(bill.visitId.toString());
      } else if (bill.orderId && orderMap.has(bill.orderId.toString())) {
        items = orderMap.get(bill.orderId.toString());
      }
    }

    const displayBillNo = bill.billNumber || bill._id.toString().slice(-6).toUpperCase();
    const displayTableName = bill.tableName || bill.tableId?.name || 'Table';
    const itemCount = items.reduce((sum, it) => sum + (Number(it.quantity) || 0), 0);

    return {
      _id: bill._id,
      billNumber: displayBillNo,
      tableName: displayTableName,
      items,
      itemCount,
      subtotal: bill.subtotal || 0,
      discount: bill.discount || 0,
      tax: bill.tax || 0,
      total: bill.total || 0,
      paymentMethod: bill.paymentMethod || 'Cash',
      customerNote: bill.customerNote || '',
      billedByName: bill.billedByName || '',
      createdAt: bill.createdAt
    };
  });
}

function toLocalDateKey(dateValue) {
  const d = new Date(dateValue);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// @route   GET /api/reports/bills
// @desc    Bill-no-wise report
// @access  Admin
router.get('/bills', protect, adminOnly, async (req, res) => {
  try {
    const { startDate, endDate, search } = req.query;
    const filter = buildDateRangeFilter(startDate, endDate);

    const bills = await Bill.find(filter)
      .sort({ createdAt: -1 })
      .populate('tableId', 'name')
      .lean();

    let resolved = await resolveBillsWithItems(bills);

    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      resolved = resolved.filter(
        (b) =>
          b.billNumber.toLowerCase().includes(q) ||
          b.tableName.toLowerCase().includes(q)
      );
    }

    const totalRevenue = resolved.reduce((sum, b) => sum + (b.total || 0), 0);
    const totalItemsSold = resolved.reduce((sum, b) => sum + (b.itemCount || 0), 0);

    res.json({
      bills: resolved,
      summary: {
        totalBills: resolved.length,
        totalRevenue,
        totalItemsSold
      }
    });
  } catch (err) {
    console.error('Bill-wise report error:', err);
    res.status(500).json({ error: err.message });
  }
});

// @route   GET /api/reports/date-wise
// @desc    Date-wise sales and wrong order summary report
// @access  Admin
router.get('/date-wise', protect, adminOnly, async (req, res) => {
  try {
    const { startDate, endDate } = req.query;
    const filter = buildDateRangeFilter(startDate, endDate);

    const [bills, wrongOrders] = await Promise.all([
      Bill.find(filter).sort({ createdAt: -1 }).populate('tableId', 'name').lean(),
      WrongOrder.find(filter).sort({ createdAt: -1 }).lean()
    ]);

    const resolvedBills = await resolveBillsWithItems(bills);
    const dayMap = new Map();

    const ensureDay = (dateKey) => {
      if (!dayMap.has(dateKey)) {
        dayMap.set(dateKey, {
          date: dateKey,
          billCount: 0,
          totalItemsSold: 0,
          totalRevenue: 0,
          wrongOrderCount: 0,
          wrongOrderLoss: 0
        });
      }
      return dayMap.get(dateKey);
    };

    for (const bill of resolvedBills) {
      const dateKey = toLocalDateKey(bill.createdAt);
      const entry = ensureDay(dateKey);
      entry.billCount += 1;
      entry.totalItemsSold += bill.itemCount || 0;
      entry.totalRevenue += bill.total || 0;
    }

    for (const wo of wrongOrders) {
      const dateKey = toLocalDateKey(wo.createdAt);
      const entry = ensureDay(dateKey);
      entry.wrongOrderCount += 1;
      entry.wrongOrderLoss += wo.totalAmount || 0;
    }

    const rows = Array.from(dayMap.values()).sort((a, b) => b.date.localeCompare(a.date));

    const summary = rows.reduce(
      (acc, r) => {
        acc.totalDays += 1;
        acc.totalBills += r.billCount;
        acc.totalItemsSold += r.totalItemsSold;
        acc.totalRevenue += r.totalRevenue;
        acc.totalWrongOrders += r.wrongOrderCount;
        acc.totalWrongLoss += r.wrongOrderLoss;
        return acc;
      },
      {
        totalDays: 0,
        totalBills: 0,
        totalItemsSold: 0,
        totalRevenue: 0,
        totalWrongOrders: 0,
        totalWrongLoss: 0
      }
    );

    res.json({ rows, summary });
  } catch (err) {
    console.error('Date-wise report error:', err);
    res.status(500).json({ error: err.message });
  }
});

// @route   GET /api/reports/item-wise
// @desc    Item-wise sales report from finalized bills
// @access  Admin
router.get('/item-wise', protect, adminOnly, async (req, res) => {
  try {
    const { startDate, endDate, itemType, search } = req.query;
    const filter = buildDateRangeFilter(startDate, endDate);

    const bills = await Bill.find(filter).sort({ createdAt: -1 }).lean();
    const resolvedBills = await resolveBillsWithItems(bills);

    const itemMap = new Map();
    for (const bill of resolvedBills) {
      for (const it of bill.items || []) {
        const key = `${it.name}::${it.itemType || 'Kitchen'}`;
        const qty = Number(it.quantity) || 0;
        const price = Number(it.price) || 0;
        const lineTotal = qty * price;

        if (!itemMap.has(key)) {
          itemMap.set(key, {
            name: it.name,
            itemType: it.itemType || 'Kitchen',
            unitPrice: price,
            totalQuantity: 0,
            totalRevenue: 0,
            billCount: 0,
            _billIds: new Set()
          });
        }

        const entry = itemMap.get(key);
        entry.totalQuantity += qty;
        entry.totalRevenue += lineTotal;
        entry._billIds.add(bill._id.toString());
      }
    }

    let items = Array.from(itemMap.values()).map(({ _billIds, ...rest }) => ({
      ...rest,
      billCount: _billIds.size
    }));

    if (itemType && itemType !== 'All') {
      items = items.filter((it) => it.itemType === itemType);
    }

    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      items = items.filter((it) => it.name.toLowerCase().includes(q));
    }

    items.sort((a, b) => b.totalRevenue - a.totalRevenue);

    const summary = items.reduce(
      (acc, it) => {
        acc.uniqueItems += 1;
        acc.totalQuantity += it.totalQuantity;
        acc.totalRevenue += it.totalRevenue;
        return acc;
      },
      { uniqueItems: 0, totalQuantity: 0, totalRevenue: 0 }
    );

    res.json({ items, summary });
  } catch (err) {
    console.error('Item-wise report error:', err);
    res.status(500).json({ error: err.message });
  }
});

// @route   GET /api/reports/wrong-orders
// @desc    Wrong order report with waiter attribution
// @access  Admin
router.get('/wrong-orders', protect, adminOnly, async (req, res) => {
  try {
    const { startDate, endDate, search } = req.query;
    const filter = buildDateRangeFilter(startDate, endDate);

    let records = await WrongOrder.find(filter)
      .sort({ createdAt: -1 })
      .populate('waiterId', 'name email')
      .populate('markedById', 'name role')
      .populate('tableId', 'name')
      .lean();

    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      records = records.filter((rec) => {
        const waiter = (rec.waiterId?.name || rec.waiterName || '').toLowerCase();
        const table = (rec.tableId?.name || rec.tableName || '').toLowerCase();
        const itemMatch = (rec.items || []).some((it) =>
          (it.name || '').toLowerCase().includes(q)
        );
        return waiter.includes(q) || table.includes(q) || itemMatch;
      });
    }

    const waiterMap = new Map();
    let totalLoss = 0;
    let totalItems = 0;

    const normalized = records.map((rec) => {
      const waiterName = rec.waiterId?.name || rec.waiterName || 'Unknown Waiter';
      const itemQty = (rec.items || []).reduce((s, it) => s + (Number(it.quantity) || 0), 0);
      const loss = Number(rec.totalAmount) || 0;
      totalLoss += loss;
      totalItems += itemQty;

      if (!waiterMap.has(waiterName)) {
        waiterMap.set(waiterName, {
          waiterName,
          wrongOrderCount: 0,
          totalItems: 0,
          totalLoss: 0
        });
      }
      const wEntry = waiterMap.get(waiterName);
      wEntry.wrongOrderCount += 1;
      wEntry.totalItems += itemQty;
      wEntry.totalLoss += loss;

      return {
        _id: rec._id,
        tableName: rec.tableId?.name || rec.tableName || 'Table',
        waiterName,
        markedByName: rec.markedById?.name || rec.markedByName || waiterName,
        orderType: rec.orderType || 'Kitchen',
        orderStatusAtTime: rec.orderStatusAtTime || 'Cooking',
        items: rec.items || [],
        totalAmount: loss,
        reason: rec.reason || '',
        createdAt: rec.createdAt
      };
    });

    const byWaiter = Array.from(waiterMap.values()).sort((a, b) => b.totalLoss - a.totalLoss);

    res.json({
      records: normalized,
      byWaiter,
      summary: {
        totalWrongOrders: normalized.length,
        totalItems,
        totalLoss
      }
    });
  } catch (err) {
    console.error('Wrong-orders report error:', err);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
