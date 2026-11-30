'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import api from '@/utils/api';
import { toast } from 'react-toastify';
import { useSocket } from '@/context/SocketContext';
import LoadingSpinner from '@/component/LoadingSpinner';
import ConfirmBillModal from '@/component/admin/ConfirmBillModal';
import {
  Receipt,
  Printer,
  RefreshCw,
  Search,
  Plus,
  Minus,
  X,
  Clock,
  CheckCircle2,
  ChefHat,
  Flame,
  Sparkles,
  Trash2,
  AlertTriangle,
  Banknote,
  Smartphone,
  CreditCard,
  Users,
  Unlock,
  Lock,
  ShoppingBag,
  FileText,
  Armchair,
} from 'lucide-react';

const TABLE_STATUS_STYLE = {
  Occupied: {
    bar: 'bg-sky-500',
    badge: 'bg-sky-100 text-sky-800 border-sky-200',
    dot: 'bg-sky-500',
    border: 'border-sky-200 hover:border-sky-400',
  },
  Clean: {
    bar: 'bg-emerald-500',
    badge: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    dot: 'bg-emerald-500',
    border: 'border-slate-200 hover:border-emerald-300',
  },
  Dirty: {
    bar: 'bg-amber-500',
    badge: 'bg-amber-100 text-amber-800 border-amber-200',
    dot: 'bg-amber-500',
    border: 'border-slate-200 hover:border-amber-300',
  },
  Blocked: {
    bar: 'bg-rose-500',
    badge: 'bg-rose-100 text-rose-800 border-rose-200',
    dot: 'bg-rose-500',
    border: 'border-slate-200 hover:border-rose-300',
  },
};

const ORDER_STATUS_META = {
  Pending: {
    badge: 'bg-rose-100 text-rose-800 border-rose-200',
    label: 'Pending (Not Served)',
  },
  Cooking: {
    badge: 'bg-amber-100 text-amber-800 border-amber-200',
    label: 'Cooking (Not Served)',
  },
  Ready: {
    badge: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    label: 'Ready (Not Served)',
  },
  Served: {
    badge: 'bg-violet-100 text-violet-800 border-violet-200',
    label: 'Served',
  },
  Completed: {
    badge: 'bg-slate-100 text-slate-600 border-slate-200',
    label: 'Completed',
  },
};

const PAYMENT_METHODS = [
  { id: 'Cash', label: 'Cash', icon: Banknote },
  { id: 'UPI', label: 'UPI', icon: Smartphone },
  { id: 'Card', label: 'Card', icon: CreditCard },
];

function naturalTableCompare(a, b) {
  return String(a?.name || '').localeCompare(String(b?.name || ''), undefined, {
    numeric: true,
    sensitivity: 'base',
  });
}

function aggregateVisitItems(orders = []) {
  const map = new Map();
  for (const order of orders) {
    for (const item of order.items || []) {
      const key = item.menuItem?._id || item.menuItem || item.name;
      const qty = Number(item.quantity) || 0;
      const price = Number(item.price) || 0;
      const existing = map.get(key);
      if (existing) {
        existing.quantity += qty;
        existing.subtotal += price * qty;
      } else {
        map.set(key, {
          key,
          name: item.name,
          price,
          quantity: qty,
          subtotal: price * qty,
        });
      }
    }
  }
  return Array.from(map.values());
}

/**
 * Shared Reception Desk workspace used by both /reception and /dashboard/reception.
 */
export default function ReceptionWorkspace({ embedded = false }) {
  const socket = useSocket();

  const [activeWorkspaceTab, setActiveWorkspaceTab] = useState('tables'); // 'tables' | 'bills'
  const [tables, setTables] = useState([]);
  const [activeByTable, setActiveByTable] = useState({});
  const [menu, setMenu] = useState([]);
  const [todayBillsData, setTodayBillsData] = useState({
    bills: [],
    summary: {
      totalBills: 0,
      totalRevenue: 0,
      totalDiscount: 0,
      cashTotal: 0,
      upiTotal: 0,
      cardTotal: 0,
    },
  });

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Filters
  const [tableFilter, setTableFilter] = useState('All');
  const [tableSearch, setTableSearch] = useState('');
  const [billSearch, setBillSearch] = useState('');

  // Selected Table Modal state
  const [selectedTableId, setSelectedTableId] = useState(null);
  const [modalTab, setModalTab] = useState('bill'); // 'bill' | 'add'

  // Billing form controls inside Table Modal
  const [paymentMethod, setPaymentMethod] = useState('Cash');
  const [discountInput, setDiscountInput] = useState('');
  const [customerNote, setCustomerNote] = useState('');
  const [splitCount, setSplitCount] = useState(1);

  // Confirm & Invoice Modals
  const [confirmBillOpen, setConfirmBillOpen] = useState(false);
  const [isGeneratingBill, setIsGeneratingBill] = useState(false);
  const [invoiceModalBill, setInvoiceModalBill] = useState(null);

  // Add Items (counter/table order) state
  const [receptionCart, setReceptionCart] = useState({});
  const [menuSearch, setMenuSearch] = useState('');
  const [menuCategory, setMenuCategory] = useState('All');
  const [isPlacingOrder, setIsPlacingOrder] = useState(false);

  // Item & table action loading states
  const [servingOrderId, setServingOrderId] = useState(null);
  const [cancellingItemKey, setCancellingItemKey] = useState(null);
  const [updatingTableId, setUpdatingTableId] = useState(null);

  // Wrong order modal state
  const [wrongTarget, setWrongTarget] = useState(null);
  const [wrongReason, setWrongReason] = useState('');
  const [isMarkingWrong, setIsMarkingWrong] = useState(false);

  const fetchReceptionData = useCallback(async ({ manual = false } = {}) => {
    if (manual) setRefreshing(true);
    try {
      const [tablesRes, activeRes, menuRes, billsRes] = await Promise.allSettled([
        api.get('/tables'),
        api.get('/orders/active-by-table'),
        api.get('/menu'),
        api.get('/billing/today'),
      ]);

      if (tablesRes.status === 'fulfilled') {
        const sorted = [...(tablesRes.value.data || [])].sort(naturalTableCompare);
        setTables(sorted);
      }
      if (activeRes.status === 'fulfilled') {
        setActiveByTable(activeRes.value.data || {});
      }
      if (menuRes.status === 'fulfilled') {
        setMenu(menuRes.value.data || []);
      }
      if (billsRes.status === 'fulfilled') {
        setTodayBillsData(
          billsRes.value.data || {
            bills: [],
            summary: {
              totalBills: 0,
              totalRevenue: 0,
              totalDiscount: 0,
              cashTotal: 0,
              upiTotal: 0,
              cardTotal: 0,
            },
          }
        );
      }
    } catch (err) {
      console.error('Reception data load error:', err);
      toast.error('Failed to load reception data');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchReceptionData();
  }, [fetchReceptionData]);

  useEffect(() => {
    if (!socket) return;

    const syncAll = () => fetchReceptionData();
    const events = [
      'new_order',
      'order_status_update',
      'order_updated',
      'order_cancelled',
      'table_status_update',
      'bill_generated',
    ];

    events.forEach((ev) => socket.on(ev, syncAll));
    return () => {
      events.forEach((ev) => socket.off(ev, syncAll));
    };
  }, [socket, fetchReceptionData]);

  const selectedTable = useMemo(
    () => tables.find((t) => t._id === selectedTableId) || null,
    [tables, selectedTableId]
  );

  const selectedSession = selectedTableId ? activeByTable[selectedTableId] : null;
  const selectedOrders = selectedSession?.orders || [];
  const aggregatedItems = useMemo(
    () => aggregateVisitItems(selectedOrders),
    [selectedOrders]
  );

  const selectedSubtotal = useMemo(
    () => selectedOrders.reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0),
    [selectedOrders]
  );

  const parsedDiscount = useMemo(() => {
    const val = Number(discountInput);
    if (!Number.isFinite(val) || val <= 0) return 0;
    return Math.min(selectedSubtotal, val);
  }, [discountInput, selectedSubtotal]);

  const netPayable = useMemo(
    () => Math.max(0, selectedSubtotal - parsedDiscount),
    [selectedSubtotal, parsedDiscount]
  );

  const unservedOrderCounts = useMemo(() => {
    let pending = 0;
    let cooking = 0;
    let ready = 0;
    let served = 0;

    for (const o of selectedOrders) {
      if (o.status === 'Pending') pending += 1;
      else if (o.status === 'Cooking') cooking += 1;
      else if (o.status === 'Ready') ready += 1;
      else if (o.status === 'Served') served += 1;
    }

    return {
      pending,
      cooking,
      ready,
      served,
      unservedTotal: pending + cooking + ready,
    };
  }, [selectedOrders]);

  const openTableModal = (table) => {
    const hasOrders = (activeByTable[table._id]?.orders?.length || 0) > 0;
    setSelectedTableId(table._id);
    setModalTab(hasOrders || table.status === 'Dirty' || table.status === 'Blocked' ? 'bill' : 'add');
    setPaymentMethod('Cash');
    setDiscountInput('');
    setCustomerNote('');
    setSplitCount(1);
    setReceptionCart({});
    setMenuSearch('');
    setMenuCategory('All');
    setConfirmBillOpen(false);
  };

  const closeTableModal = () => {
    setSelectedTableId(null);
    setConfirmBillOpen(false);
    setReceptionCart({});
  };

  const handleFinalizeBill = async () => {
    if (!selectedTable) return;
    setIsGeneratingBill(true);
    try {
      const { data } = await api.post(`/billing/finalize/visit-by-table/${selectedTable._id}`, {
        paymentMethod,
        discount: parsedDiscount,
        customerNote: customerNote.trim(),
      });

      const generatedBill = {
        ...data.bill,
        tableName: data.bill?.tableName || data.table?.name || selectedTable.name,
        items: data.bill?.items?.length ? data.bill.items : data.items || [],
      };

      toast.success(`Bill ${generatedBill.billNumber || ''} generated for ${selectedTable.name}!`);
      setConfirmBillOpen(false);
      closeTableModal();
      setInvoiceModalBill(generatedBill);
      await fetchReceptionData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to generate bill.');
    } finally {
      setIsGeneratingBill(false);
    }
  };

  const handleMarkOrderServed = async (orderId) => {
    setServingOrderId(orderId);
    try {
      await api.put(`/orders/${orderId}/serve`);
      toast.success('Order marked as Served');
      await fetchReceptionData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to mark order served');
    } finally {
      setServingOrderId(null);
    }
  };

  const canCancelOrderItem = (order) => {
    if (!order) return false;
    if (order.status === 'Served' || order.status === 'Completed') return false;
    if (order.orderType === 'Ready-Made') return true;
    return order.status === 'Pending';
  };

  const handleCancelOrderItem = async (orderId, itemId) => {
    const key = `${orderId}:${itemId}`;
    setCancellingItemKey(key);
    try {
      await api.delete(`/orders/${orderId}/items/${itemId}`);
      toast.success('Item removed from order');
      await fetchReceptionData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Cannot remove item');
    } finally {
      setCancellingItemKey(null);
    }
  };

  const canMarkWrongOrderItem = (order) => {
    if (!order || order.status === 'Completed') return false;
    if (order.status === 'Cooking' || order.status === 'Served') return true;
    return order.orderType !== 'Ready-Made' && order.status === 'Ready';
  };

  const confirmMarkWrongOrder = async (e) => {
    e.preventDefault();
    if (!wrongTarget) return;
    setIsMarkingWrong(true);
    try {
      await api.post(`/orders/${wrongTarget.orderId}/items/${wrongTarget.itemId}/wrong`, {
        reason: wrongReason.trim() || 'Wrong order adjusted at reception',
      });
      toast.success(`"${wrongTarget.itemName}" marked as wrong order & excluded from bill`);
      setWrongTarget(null);
      setWrongReason('');
      await fetchReceptionData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to mark wrong order');
    } finally {
      setIsMarkingWrong(false);
    }
  };

  const handleUpdateTableStatus = async (tableId, status, e) => {
    if (e) e.stopPropagation();
    setUpdatingTableId(tableId);
    try {
      await api.put(`/tables/${tableId}`, { status });
      toast.success(`Table marked as ${status}`);
      await fetchReceptionData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update table status');
    } finally {
      setUpdatingTableId(null);
    }
  };

  const handleReleaseEmptyTable = async (tableId) => {
    setUpdatingTableId(tableId);
    try {
      const { data } = await api.post(`/tables/${tableId}/release`);
      if (data?.released) {
        toast.success('Empty table released back to Clean');
        closeTableModal();
        await fetchReceptionData();
      } else {
        toast.warn('Table has active orders and cannot be released');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to release table');
    } finally {
      setUpdatingTableId(null);
    }
  };

  // Cart helpers for Add Items tab
  const addToCart = (itemId) => {
    setReceptionCart((prev) => ({ ...prev, [itemId]: (prev[itemId] || 0) + 1 }));
  };

  const removeFromCart = (itemId) => {
    setReceptionCart((prev) => {
      const next = (prev[itemId] || 0) - 1;
      if (next <= 0) {
        const copy = { ...prev };
        delete copy[itemId];
        return copy;
      }
      return { ...prev, [itemId]: next };
    });
  };

  const cartCount = useMemo(
    () => Object.values(receptionCart).reduce((sum, qty) => sum + qty, 0),
    [receptionCart]
  );

  const cartTotal = useMemo(
    () =>
      Object.entries(receptionCart).reduce((sum, [id, qty]) => {
        const found = menu.find((m) => m._id === id);
        return sum + (found ? Number(found.price) * qty : 0);
      }, 0),
    [receptionCart, menu]
  );

  const handlePlaceOrder = async () => {
    if (!selectedTable || cartCount === 0) return;
    setIsPlacingOrder(true);
    const orderItems = Object.entries(receptionCart)
      .map(([itemId, quantity]) => {
        const item = menu.find((m) => m._id === itemId);
        if (!item) return null;
        return {
          menuItem: itemId,
          name: item.name,
          price: item.price,
          quantity,
          itemType: item.itemType,
        };
      })
      .filter(Boolean);

    try {
      await api.post('/orders', {
        tableId: selectedTable._id,
        items: orderItems,
        totalAmount: cartTotal,
      });
      toast.success(`Items added to ${selectedTable.name}`);
      setReceptionCart({});
      setModalTab('bill');
      await fetchReceptionData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to place order');
    } finally {
      setIsPlacingOrder(false);
    }
  };

  // Derived summaries
  const tableStats = useMemo(() => {
    let activeBills = 0;
    let unbilledAmount = 0;
    const statusCounts = { Occupied: 0, Clean: 0, Dirty: 0, Blocked: 0 };

    for (const t of tables) {
      if (statusCounts[t.status] !== undefined) statusCounts[t.status] += 1;
      const session = activeByTable[t._id];
      if (session?.orders?.length > 0) {
        activeBills += 1;
        unbilledAmount += Number(session.totalAmount) || 0;
      }
    }

    return {
      total: tables.length,
      activeBills,
      unbilledAmount,
      ...statusCounts,
    };
  }, [tables, activeByTable]);

  const filteredTables = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    return tables.filter((t) => {
      const hasOrders = (activeByTable[t._id]?.orders?.length || 0) > 0;
      const matchesFilter =
        tableFilter === 'All'
          ? true
          : tableFilter === 'Active Bills'
          ? hasOrders
          : t.status === tableFilter;
      const matchesSearch = !q || (t.name || '').toLowerCase().includes(q);
      return matchesFilter && matchesSearch;
    });
  }, [tables, activeByTable, tableFilter, tableSearch]);

  const categories = useMemo(() => {
    const set = new Set(menu.map((m) => m.category).filter(Boolean));
    return ['All', ...Array.from(set)];
  }, [menu]);

  const filteredMenu = useMemo(() => {
    const q = menuSearch.trim().toLowerCase();
    return menu.filter((m) => {
      if (m.isAvailable === false) return false;
      const matchesCat = menuCategory === 'All' || m.category === menuCategory;
      const matchesQ =
        !q ||
        m.name?.toLowerCase().includes(q) ||
        m.description?.toLowerCase().includes(q);
      return matchesCat && matchesQ;
    });
  }, [menu, menuCategory, menuSearch]);

  const filteredTodayBills = useMemo(() => {
    const q = billSearch.trim().toLowerCase();
    const list = todayBillsData.bills || [];
    if (!q) return list;
    return list.filter(
      (b) =>
        (b.billNumber || '').toLowerCase().includes(q) ||
        (b.tableName || '').toLowerCase().includes(q) ||
        (b.paymentMethod || '').toLowerCase().includes(q)
    );
  }, [todayBillsData.bills, billSearch]);

  const applyDiscountPercent = (pct) => {
    if (pct <= 0) {
      setDiscountInput('');
      return;
    }
    const amt = Math.round(((selectedSubtotal * pct) / 100) * 100) / 100;
    setDiscountInput(String(amt));
  };

  return (
    <div className={embedded ? 'space-y-6 pb-8 font-sans' : 'space-y-6 pb-8 font-sans'}>
      {/* Hero Header */}
      <header className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-slate-800 to-emerald-950 text-white p-6 sm:p-8 shadow-lg">
        <div className="absolute -right-16 -top-16 w-60 h-60 bg-emerald-500/20 rounded-full blur-3xl pointer-events-none" />
        <div className="relative flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-xs font-semibold text-emerald-300 mb-3">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              Reception &amp; Billing Counter
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
              Table Billing &amp; Checkout
            </h1>
            <p className="text-slate-300 text-sm mt-1">
              Click any table to view all active orders (including cooking &amp; unserved items) and generate the bill.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="px-3.5 py-2 rounded-xl bg-sky-500/20 border border-sky-400/30 text-xs">
              <span className="text-sky-200">Active Tables</span>{' '}
              <span className="font-bold text-white ml-1">{tableStats.activeBills}</span>
            </div>
            <div className="px-3.5 py-2 rounded-xl bg-amber-500/20 border border-amber-400/30 text-xs">
              <span className="text-amber-200">Running Unbilled</span>{' '}
              <span className="font-bold text-amber-300 ml-1">
                ₹{tableStats.unbilledAmount.toFixed(2)}
              </span>
            </div>
            <div className="px-3.5 py-2 rounded-xl bg-emerald-500/20 border border-emerald-400/30 text-xs">
              <span className="text-emerald-200">Today Billed</span>{' '}
              <span className="font-bold text-emerald-300 ml-1">
                ₹{Number(todayBillsData.summary?.totalRevenue || 0).toFixed(2)}
              </span>
            </div>
            <button
              type="button"
              onClick={() => fetchReceptionData({ manual: true })}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 bg-white/10 hover:bg-white/20 border border-white/15 text-white px-3.5 py-2 rounded-xl text-xs font-semibold transition disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              {refreshing ? 'Refreshing...' : 'Refresh'}
            </button>
          </div>
        </div>
      </header>

      {/* Workspace Sub-Navigation Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex bg-white p-1.5 rounded-2xl border border-slate-200 shadow-xs self-start">
          <button
            type="button"
            onClick={() => setActiveWorkspaceTab('tables')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition ${
              activeWorkspaceTab === 'tables'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Armchair className="w-4 h-4" />
            Tables &amp; Billing ({tableStats.total})
          </button>
          <button
            type="button"
            onClick={() => setActiveWorkspaceTab('bills')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition ${
              activeWorkspaceTab === 'bills'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <FileText className="w-4 h-4" />
            Today&apos;s Bills ({todayBillsData.summary?.totalBills || 0})
          </button>
        </div>

        {activeWorkspaceTab === 'tables' && (
          <div className="relative sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={tableSearch}
              onChange={(e) => setTableSearch(e.target.value)}
              placeholder="Search table number..."
              className="w-full pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
        )}
      </div>

      {/* TAB 1: TABLES GRID (Table No -> Click to inspect orders & bill) */}
      {activeWorkspaceTab === 'tables' && (
        <section className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {[
              { key: 'All', count: tableStats.total },
              { key: 'Active Bills', count: tableStats.activeBills },
              { key: 'Occupied', count: tableStats.Occupied },
              { key: 'Clean', count: tableStats.Clean },
              { key: 'Dirty', count: tableStats.Dirty },
              { key: 'Blocked', count: tableStats.Blocked },
            ].map((pill) => (
              <button
                key={pill.key}
                type="button"
                onClick={() => setTableFilter(pill.key)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition ${
                  tableFilter === pill.key
                    ? 'bg-slate-900 text-white'
                    : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                {pill.key} ({pill.count})
              </button>
            ))}
          </div>

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="h-44 rounded-2xl bg-white border border-slate-200 animate-pulse" />
              ))}
            </div>
          ) : filteredTables.length === 0 ? (
            <div className="bg-white rounded-2xl border border-dashed border-slate-200 p-12 text-center">
              <Armchair className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-700">No tables match this filter</p>
              <p className="text-xs text-slate-400 mt-1">
                Try switching filters or clearing your table search.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {filteredTables.map((table) => {
                const style = TABLE_STATUS_STYLE[table.status] || TABLE_STATUS_STYLE.Clean;
                const session = activeByTable[table._id];
                const tableOrders = session?.orders || [];
                const hasOrders = tableOrders.length > 0;

                const pendingOrCooking = tableOrders.filter(
                  (o) => o.status === 'Pending' || o.status === 'Cooking'
                ).length;
                const readyCount = tableOrders.filter((o) => o.status === 'Ready').length;
                const servedCount = tableOrders.filter((o) => o.status === 'Served').length;
                const counterReady = tableOrders.filter(
                  (o) => o.orderType === 'Ready-Made' && o.status === 'Ready'
                ).length;

                return (
                  <div
                    key={table._id}
                    role="button"
                    tabIndex={0}
                    onClick={() => openTableModal(table)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        openTableModal(table);
                      }
                    }}
                    className={`bg-white rounded-2xl border shadow-sm overflow-hidden flex flex-col justify-between text-left cursor-pointer transition hover:shadow-md focus:outline-none focus:ring-2 focus:ring-emerald-500 ${style.border}`}
                  >
                    <div className={`h-1.5 w-full ${style.bar}`} />

                    <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-lg font-bold text-slate-900 truncate">
                            {table.name}
                          </h3>
                          <span
                            className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full border shrink-0 ${style.badge}`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${style.dot}`} />
                            {table.status}
                          </span>
                        </div>

                        {hasOrders ? (
                          <div className="mt-3 space-y-2">
                            <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3">
                              <div className="flex items-center justify-between text-xs text-slate-600">
                                <span>
                                  {tableOrders.length} order{tableOrders.length !== 1 ? 's' : ''} •{' '}
                                  {session.totalItems} item{session.totalItems !== 1 ? 's' : ''}
                                </span>
                                <span className="text-base font-bold text-emerald-700">
                                  ₹{Number(session.totalAmount || 0).toFixed(2)}
                                </span>
                              </div>

                              <div className="flex flex-wrap gap-1.5 mt-2">
                                {pendingOrCooking > 0 && (
                                  <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                                    <Flame className="w-3 h-3" />
                                    {pendingOrCooking} Cooking/Pending
                                  </span>
                                )}
                                {readyCount > 0 && (
                                  <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                                    <Sparkles className="w-3 h-3" />
                                    {readyCount} Ready
                                  </span>
                                )}
                                {servedCount > 0 && (
                                  <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-violet-100 text-violet-800">
                                    <CheckCircle2 className="w-3 h-3" />
                                    {servedCount} Served
                                  </span>
                                )}
                              </div>

                              {counterReady > 0 && (
                                <p className="text-[11px] font-semibold text-indigo-700 mt-2">
                                  {counterReady} counter item{counterReady > 1 ? 's' : ''} ready at reception
                                </p>
                              )}
                            </div>
                          </div>
                        ) : (
                          <p className="mt-3 text-xs text-slate-400">
                            {table.status === 'Occupied'
                              ? 'Occupied — no items ordered yet'
                              : table.status === 'Dirty'
                              ? 'Waiting to be cleaned'
                              : table.status === 'Blocked'
                              ? 'Table is currently blocked'
                              : 'Available — click to take order'}
                          </p>
                        )}
                      </div>

                      <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                        {hasOrders ? (
                          <span className="w-full py-2 px-3 rounded-xl bg-slate-900 text-white text-xs font-semibold flex items-center justify-center gap-1.5">
                            <Receipt className="w-3.5 h-3.5 text-emerald-400" />
                            View Orders &amp; Make Bill
                          </span>
                        ) : table.status === 'Dirty' ? (
                          <button
                            type="button"
                            onClick={(e) => handleUpdateTableStatus(table._id, 'Clean', e)}
                            disabled={updatingTableId === table._id}
                            className="w-full py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition disabled:opacity-50"
                          >
                            {updatingTableId === table._id ? (
                              <LoadingSpinner className="w-3.5 h-3.5" />
                            ) : (
                              <RefreshCw className="w-3.5 h-3.5" />
                            )}
                            Mark Clean
                          </button>
                        ) : table.status === 'Blocked' ? (
                          <button
                            type="button"
                            onClick={(e) => handleUpdateTableStatus(table._id, 'Clean', e)}
                            disabled={updatingTableId === table._id}
                            className="w-full py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition disabled:opacity-50"
                          >
                            {updatingTableId === table._id ? (
                              <LoadingSpinner className="w-3.5 h-3.5" />
                            ) : (
                              <Unlock className="w-3.5 h-3.5" />
                            )}
                            Unblock Table
                          </button>
                        ) : (
                          <span className="w-full py-2 px-3 rounded-xl bg-slate-100 text-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5">
                            <Plus className="w-3.5 h-3.5" />
                            Open Table
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 2: TODAY'S BILLS & SHIFT SUMMARY */}
      {activeWorkspaceTab === 'bills' && (
        <section className="space-y-5">
          {/* Collection Breakdown Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
              <p className="text-xs font-bold uppercase text-slate-400">Today&apos;s Collection</p>
              <p className="text-2xl font-bold text-slate-900 mt-1">
                ₹{Number(todayBillsData.summary?.totalRevenue || 0).toFixed(2)}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {todayBillsData.summary?.totalBills || 0} bills • ₹
                {Number(todayBillsData.summary?.totalDiscount || 0).toFixed(2)} discount given
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold uppercase text-slate-400">Cash</p>
                <Banknote className="w-4 h-4 text-emerald-600" />
              </div>
              <p className="text-2xl font-bold text-emerald-700 mt-1">
                ₹{Number(todayBillsData.summary?.cashTotal || 0).toFixed(2)}
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold uppercase text-slate-400">UPI</p>
                <Smartphone className="w-4 h-4 text-sky-600" />
              </div>
              <p className="text-2xl font-bold text-sky-700 mt-1">
                ₹{Number(todayBillsData.summary?.upiTotal || 0).toFixed(2)}
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold uppercase text-slate-400">Card</p>
                <CreditCard className="w-4 h-4 text-violet-600" />
              </div>
              <p className="text-2xl font-bold text-violet-700 mt-1">
                ₹{Number(todayBillsData.summary?.cardTotal || 0).toFixed(2)}
              </p>
            </div>
          </div>

          {/* Search & Bills Table */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="font-bold text-slate-900 text-base">Today&apos;s Generated Bills</h2>
              <div className="relative sm:w-72">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={billSearch}
                  onChange={(e) => setBillSearch(e.target.value)}
                  placeholder="Search bill no, table, Cash/UPI..."
                  className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-5 py-3.5">Bill No</th>
                    <th className="px-5 py-3.5">Time</th>
                    <th className="px-5 py-3.5">Table</th>
                    <th className="px-5 py-3.5">Payment</th>
                    <th className="px-5 py-3.5">Billed By</th>
                    <th className="px-5 py-3.5 text-right">Discount</th>
                    <th className="px-5 py-3.5 text-right">Total</th>
                    <th className="px-5 py-3.5 text-right">Invoice</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredTodayBills.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-5 py-10 text-center text-slate-400">
                        No bills generated today matching your search.
                      </td>
                    </tr>
                  ) : (
                    filteredTodayBills.map((bill) => (
                      <tr key={bill._id} className="hover:bg-slate-50/80">
                        <td className="px-5 py-3.5 font-mono font-bold text-slate-900">
                          {bill.billNumber}
                        </td>
                        <td className="px-5 py-3.5 text-slate-600 text-xs">
                          {new Date(bill.createdAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </td>
                        <td className="px-5 py-3.5 font-medium text-slate-800">{bill.tableName}</td>
                        <td className="px-5 py-3.5">
                          <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700">
                            {bill.paymentMethod || 'Cash'}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-slate-600 text-xs">
                          {bill.billedByName || 'Staff'}
                        </td>
                        <td className="px-5 py-3.5 text-right text-slate-500">
                          {bill.discount > 0 ? `-₹${Number(bill.discount).toFixed(2)}` : '—'}
                        </td>
                        <td className="px-5 py-3.5 text-right font-bold text-emerald-700">
                          ₹{Number(bill.total || 0).toFixed(2)}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => setInvoiceModalBill(bill)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            Reprint
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* TABLE DETAIL, ORDER LIST (INCLUDING COOKING/UNSERVED) & BILLING MODAL */}
      {selectedTable && (
        <div className="fixed inset-0 bg-slate-900/65 backdrop-blur-xs z-50 flex items-center justify-center p-2 sm:p-4">
          <div className="bg-white w-full max-w-4xl max-h-[92vh] rounded-3xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden animate-fade-in-up">
            {/* Modal Header */}
            <div className="p-5 sm:p-6 bg-gradient-to-r from-slate-900 to-slate-800 text-white flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h2 className="text-xl sm:text-2xl font-bold">{selectedTable.name}</h2>
                  <span
                    className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${
                      (TABLE_STATUS_STYLE[selectedTable.status] || TABLE_STATUS_STYLE.Clean).badge
                    }`}
                  >
                    {selectedTable.status}
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-slate-300 mt-1.5 flex flex-wrap items-center gap-2">
                  <span>
                    {selectedOrders.length} active order{selectedOrders.length !== 1 ? 's' : ''}
                  </span>
                  <span>&bull;</span>
                  <span className="font-semibold text-emerald-300">
                    Subtotal: ₹{selectedSubtotal.toFixed(2)}
                  </span>
                  {selectedSession?.visit?.createdAt && (
                    <>
                      <span>&bull;</span>
                      <span className="inline-flex items-center gap-1 text-slate-300">
                        <Clock className="w-3.5 h-3.5" />
                        Started{' '}
                        {new Date(selectedSession.visit.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </>
                  )}
                </p>
              </div>

              <button
                type="button"
                onClick={closeTableModal}
                className="p-2 text-slate-300 hover:text-white hover:bg-white/10 rounded-xl transition"
                aria-label="Close table billing modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Tabs */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-5 py-2.5">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setModalTab('bill')}
                  className={`py-2 px-4 rounded-xl text-xs sm:text-sm font-semibold transition flex items-center gap-2 ${
                    modalTab === 'bill'
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-200/70'
                  }`}
                >
                  <Receipt className="w-4 h-4" />
                  Orders &amp; Billing ({selectedOrders.length})
                </button>
                {(selectedTable.status === 'Clean' || selectedTable.status === 'Occupied') && (
                  <button
                    type="button"
                    onClick={() => setModalTab('add')}
                    className={`py-2 px-4 rounded-xl text-xs sm:text-sm font-semibold transition flex items-center gap-2 ${
                      modalTab === 'add'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'text-slate-600 hover:bg-slate-200/70'
                    }`}
                  >
                    <Plus className="w-4 h-4" />
                    Add Items
                    {cartCount > 0 && (
                      <span
                        className={`text-[11px] px-1.5 py-0.5 rounded-full font-bold ${
                          modalTab === 'add'
                            ? 'bg-white text-emerald-700'
                            : 'bg-emerald-600 text-white'
                        }`}
                      >
                        {cartCount}
                      </span>
                    )}
                  </button>
                )}
              </div>

              {/* Quick Table Status Controls */}
              <div className="flex items-center gap-2">
                {selectedTable.status === 'Occupied' && selectedOrders.length === 0 && (
                  <button
                    type="button"
                    onClick={() => handleReleaseEmptyTable(selectedTable._id)}
                    disabled={updatingTableId === selectedTable._id}
                    className="px-3 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-800 text-xs font-semibold transition"
                  >
                    Release to Clean
                  </button>
                )}
                {(selectedTable.status === 'Dirty' || selectedTable.status === 'Blocked') && (
                  <button
                    type="button"
                    onClick={() => handleUpdateTableStatus(selectedTable._id, 'Clean')}
                    disabled={updatingTableId === selectedTable._id}
                    className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition"
                  >
                    {selectedTable.status === 'Blocked' ? 'Unblock Table' : 'Mark Clean'}
                  </button>
                )}
                {selectedTable.status === 'Clean' && (
                  <button
                    type="button"
                    onClick={() => handleUpdateTableStatus(selectedTable._id, 'Blocked')}
                    disabled={updatingTableId === selectedTable._id}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-semibold transition"
                  >
                    <Lock className="w-3 h-3" /> Block Table
                  </button>
                )}
              </div>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-5 bg-white">
              {modalTab === 'bill' ? (
                selectedOrders.length === 0 ? (
                  <div className="text-center py-12 rounded-2xl border border-dashed border-slate-200 bg-slate-50/70">
                    <Receipt className="w-9 h-9 text-slate-300 mx-auto mb-3" />
                    <p className="text-sm font-semibold text-slate-700">
                      No active orders on {selectedTable.name}
                    </p>
                    <p className="text-xs text-slate-500 mt-1 mb-4">
                      {selectedTable.status === 'Clean' || selectedTable.status === 'Occupied'
                        ? 'Add items from the counter or menu to start a bill for this table.'
                        : `Table is currently ${selectedTable.status}.`}
                    </p>
                    {(selectedTable.status === 'Clean' || selectedTable.status === 'Occupied') && (
                      <button
                        type="button"
                        onClick={() => setModalTab('add')}
                        className="inline-flex items-center gap-1.5 bg-slate-900 hover:bg-emerald-700 text-white px-5 py-2.5 rounded-xl text-xs font-semibold transition"
                      >
                        <Plus className="w-4 h-4" />
                        Add Items to Table
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                    {/* Left: Full Order List (including Pending / Cooking / Ready / Served) */}
                    <div className="lg:col-span-7 space-y-4">
                      {unservedOrderCounts.unservedTotal > 0 && (
                        <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3.5 flex items-start gap-3">
                          <Flame className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                          <div className="text-xs text-amber-900">
                            <p className="font-bold">
                              {unservedOrderCounts.unservedTotal} order
                              {unservedOrderCounts.unservedTotal > 1 ? 's are' : ' is'} not served yet
                            </p>
                            <p className="text-amber-800 mt-0.5">
                              Includes{' '}
                              {[
                                unservedOrderCounts.pending > 0 &&
                                  `${unservedOrderCounts.pending} Pending`,
                                unservedOrderCounts.cooking > 0 &&
                                  `${unservedOrderCounts.cooking} Cooking`,
                                unservedOrderCounts.ready > 0 &&
                                  `${unservedOrderCounts.ready} Ready`,
                              ]
                                .filter(Boolean)
                                .join(', ')}
                              . All items shown below are included in the bill.
                            </p>
                          </div>
                        </div>
                      )}

                      <div>
                        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
                          All Active Orders ({selectedOrders.length})
                        </h3>
                        <div className="space-y-3">
                          {selectedOrders.map((ord, idx) => {
                            const statusMeta = ORDER_STATUS_META[ord.status] || {
                              badge: 'bg-slate-100 text-slate-700 border-slate-200',
                              label: ord.status || 'Pending',
                            };
                            return (
                              <div
                                key={ord._id || idx}
                                className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                                  <span className="text-xs font-semibold text-slate-500">
                                    Order #{selectedOrders.length - idx} &bull;{' '}
                                    {new Date(ord.createdAt).toLocaleTimeString([], {
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    })}
                                    {ord.orderedByName ? ` • By ${ord.orderedByName}` : ''}
                                  </span>

                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span
                                      className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                                        ord.orderType === 'Ready-Made'
                                          ? 'bg-indigo-100 text-indigo-700'
                                          : 'bg-orange-100 text-orange-700'
                                      }`}
                                    >
                                      {ord.orderType === 'Ready-Made' ? 'Counter' : 'Kitchen'}
                                    </span>
                                    <span
                                      className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${statusMeta.badge}`}
                                    >
                                      {statusMeta.label}
                                    </span>
                                    {ord.status === 'Ready' && (
                                      <button
                                        type="button"
                                        onClick={() => handleMarkOrderServed(ord._id)}
                                        disabled={servingOrderId === ord._id}
                                        className="bg-slate-900 hover:bg-emerald-700 text-white text-[11px] font-semibold px-2.5 py-1 rounded-full inline-flex items-center gap-1 transition disabled:opacity-50"
                                      >
                                        {servingOrderId === ord._id ? (
                                          <LoadingSpinner className="w-3 h-3" />
                                        ) : (
                                          <CheckCircle2 className="w-3 h-3" />
                                        )}
                                        Mark Served
                                      </button>
                                    )}
                                  </div>
                                </div>

                                <div className="space-y-2">
                                  {(ord.items || []).map((it, itemIdx) => {
                                    const cancelKey = `${ord._id}:${it._id}`;
                                    const isCancelling = cancellingItemKey === cancelKey;
                                    return (
                                      <div
                                        key={it._id || itemIdx}
                                        className="flex items-center justify-between gap-2 bg-white px-3 py-2 rounded-xl border border-slate-200/70 text-sm"
                                      >
                                        <div className="min-w-0">
                                          <span className="font-medium text-slate-800">
                                            {it.name}
                                          </span>{' '}
                                          <span className="text-xs font-bold text-slate-500">
                                            ×{it.quantity}
                                          </span>
                                        </div>
                                        <div className="flex items-center gap-2 shrink-0">
                                          <span className="font-semibold text-slate-900">
                                            ₹{((Number(it.price) || 0) * (Number(it.quantity) || 0)).toFixed(2)}
                                          </span>
                                          {canCancelOrderItem(ord) && it._id && (
                                            <button
                                              type="button"
                                              onClick={() => handleCancelOrderItem(ord._id, it._id)}
                                              disabled={isCancelling}
                                              title="Cancel / remove item"
                                              className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 transition disabled:opacity-50"
                                            >
                                              {isCancelling ? (
                                                <LoadingSpinner className="w-3 h-3" />
                                              ) : (
                                                <Trash2 className="w-3.5 h-3.5" />
                                              )}
                                            </button>
                                          )}
                                          {canMarkWrongOrderItem(ord) && it._id && (
                                            <button
                                              type="button"
                                              onClick={() => {
                                                setWrongTarget({
                                                  orderId: ord._id,
                                                  itemId: it._id,
                                                  itemName: it.name,
                                                  quantity: it.quantity,
                                                  status: ord.status,
                                                });
                                                setWrongReason('');
                                              }}
                                              title="Mark as wrong order and exclude from bill"
                                              className="p-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-700 transition"
                                            >
                                              <AlertTriangle className="w-3.5 h-3.5" />
                                            </button>
                                          )}
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {/* Right: Consolidated Bill Summary & Checkout */}
                    <div className="lg:col-span-5">
                      <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-5 space-y-4 sticky top-0">
                        <div className="flex items-center justify-between">
                          <h3 className="font-bold text-sm text-slate-900">Bill Summary</h3>
                          <button
                            type="button"
                            onClick={() => setModalTab('add')}
                            className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            Add Items
                          </button>
                        </div>

                        {/* Aggregated Item List */}
                        <div className="bg-white rounded-xl border border-slate-200/80 p-3 max-h-48 overflow-y-auto space-y-1.5 text-xs">
                          {aggregatedItems.map((item) => (
                            <div
                              key={item.key}
                              className="flex justify-between items-center text-slate-700 py-1 border-b border-slate-100 last:border-b-0"
                            >
                              <span className="truncate pr-2">
                                {item.name}{' '}
                                <span className="font-bold text-slate-900">×{item.quantity}</span>
                              </span>
                              <span className="font-semibold text-slate-900 shrink-0">
                                ₹{item.subtotal.toFixed(2)}
                              </span>
                            </div>
                          ))}
                        </div>

                        {/* Payment Method */}
                        <div>
                          <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                            Payment Method
                          </label>
                          <div className="grid grid-cols-3 gap-2">
                            {PAYMENT_METHODS.map((pm) => {
                              const Icon = pm.icon;
                              const active = paymentMethod === pm.id;
                              return (
                                <button
                                  key={pm.id}
                                  type="button"
                                  onClick={() => setPaymentMethod(pm.id)}
                                  className={`py-2 px-2 rounded-xl text-xs font-semibold border flex items-center justify-center gap-1.5 transition ${
                                    active
                                      ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                                  }`}
                                >
                                  <Icon className="w-3.5 h-3.5" />
                                  {pm.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Optional Discount */}
                        <div>
                          <div className="flex items-center justify-between mb-1.5">
                            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                              Discount (₹)
                            </label>
                            <div className="flex gap-1">
                              {[0, 5, 10].map((pct) => (
                                <button
                                  key={pct}
                                  type="button"
                                  onClick={() => applyDiscountPercent(pct)}
                                  className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-[10px] font-semibold text-slate-600 hover:bg-slate-100"
                                >
                                  {pct === 0 ? 'None' : `${pct}%`}
                                </button>
                              ))}
                            </div>
                          </div>
                          <input
                            type="number"
                            min="0"
                            max={selectedSubtotal}
                            step="1"
                            value={discountInput}
                            onChange={(e) => setDiscountInput(e.target.value)}
                            placeholder="0.00"
                            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                          />
                        </div>

                        {/* Optional Customer Note */}
                        <div>
                          <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                            Customer Note (Optional)
                          </label>
                          <input
                            type="text"
                            value={customerNote}
                            onChange={(e) => setCustomerNote(e.target.value)}
                            placeholder="e.g. Regular guest / Paid via GPay"
                            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                          />
                        </div>

                        {/* Split Bill Helper */}
                        <div className="bg-white rounded-xl border border-slate-200/80 p-3 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 text-xs text-slate-600">
                            <Users className="w-3.5 h-3.5 text-slate-400" />
                            <span>Split:</span>
                            {[1, 2, 3, 4].map((num) => (
                              <button
                                key={num}
                                type="button"
                                onClick={() => setSplitCount(num)}
                                className={`w-6 h-6 rounded-lg text-[11px] font-bold transition ${
                                  splitCount === num
                                    ? 'bg-emerald-600 text-white'
                                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                }`}
                              >
                                {num}
                              </button>
                            ))}
                          </div>
                          {splitCount > 1 && (
                            <span className="text-xs font-bold text-slate-800">
                              ₹{(netPayable / splitCount).toFixed(2)} / person
                            </span>
                          )}
                        </div>

                        {/* Totals & Make Bill CTA */}
                        <div className="pt-3 border-t border-emerald-200 space-y-1.5 text-sm">
                          <div className="flex justify-between text-slate-600">
                            <span>Subtotal</span>
                            <span>₹{selectedSubtotal.toFixed(2)}</span>
                          </div>
                          {parsedDiscount > 0 && (
                            <div className="flex justify-between text-rose-600 font-medium">
                              <span>Discount</span>
                              <span>-₹{parsedDiscount.toFixed(2)}</span>
                            </div>
                          )}
                          <div className="flex justify-between items-center text-lg font-bold text-slate-900 pt-1">
                            <span>Net Payable</span>
                            <span className="text-emerald-700">₹{netPayable.toFixed(2)}</span>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => setConfirmBillOpen(true)}
                          className="w-full bg-emerald-600 hover:bg-emerald-700 text-white py-3 rounded-xl font-bold text-sm inline-flex items-center justify-center gap-2 shadow-sm transition"
                        >
                          <Receipt className="w-4 h-4" />
                          Make Bill (₹{netPayable.toFixed(2)})
                        </button>
                      </div>
                    </div>
                  </div>
                )
              ) : (
                /* ADD ITEMS TAB (Counter / Reception Order Form) */
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row gap-3">
                    <div className="relative flex-1">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={menuSearch}
                        onChange={(e) => setMenuSearch(e.target.value)}
                        placeholder="Search menu items..."
                        className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {categories.map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setMenuCategory(cat)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                            menuCategory === cat
                              ? 'bg-slate-900 text-white'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                          }`}
                        >
                          {cat}
                        </button>
                      ))}
                    </div>
                  </div>

                  {filteredMenu.length === 0 ? (
                    <div className="text-center py-10 rounded-2xl border border-dashed border-slate-200 text-sm text-slate-500">
                      No available menu items match your filter.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {filteredMenu.map((item) => {
                        const qty = receptionCart[item._id] || 0;
                        return (
                          <div
                            key={item._id}
                            className={`p-3.5 rounded-2xl border transition flex items-center justify-between gap-3 ${
                              qty > 0
                                ? 'border-emerald-400 bg-emerald-50/50'
                                : 'border-slate-200 bg-white'
                            }`}
                          >
                            <div className="min-w-0">
                              <p className="font-semibold text-sm text-slate-900 truncate">
                                {item.name}
                              </p>
                              <div className="flex items-center gap-2 mt-0.5">
                                <span className="text-xs font-bold text-emerald-700">
                                  ₹{Number(item.price || 0).toFixed(2)}
                                </span>
                                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                                  {item.itemType === 'Ready-Made' ? 'Counter' : 'Kitchen'}
                                </span>
                              </div>
                            </div>

                            {qty === 0 ? (
                              <button
                                type="button"
                                onClick={() => addToCart(item._id)}
                                className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-emerald-700 text-white text-xs font-semibold transition shrink-0"
                              >
                                + Add
                              </button>
                            ) : (
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => removeFromCart(item._id)}
                                  className="w-7 h-7 rounded-lg bg-white border border-slate-200 text-slate-700 flex items-center justify-center hover:bg-slate-100"
                                >
                                  <Minus className="w-3.5 h-3.5" />
                                </button>
                                <span className="w-6 text-center text-xs font-bold text-slate-900">
                                  {qty}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => addToCart(item._id)}
                                  className="w-7 h-7 rounded-lg bg-emerald-600 text-white flex items-center justify-center hover:bg-emerald-700"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {cartCount > 0 && (
                    <div className="sticky bottom-0 bg-slate-900 text-white rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-lg">
                      <div className="flex items-center gap-3">
                        <ShoppingBag className="w-5 h-5 text-emerald-400" />
                        <div>
                          <p className="text-sm font-bold">
                            {cartCount} item{cartCount !== 1 ? 's' : ''} selected • ₹
                            {cartTotal.toFixed(2)}
                          </p>
                          <p className="text-xs text-slate-300">
                            Will be added to {selectedTable.name}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handlePlaceOrder}
                        disabled={isPlacingOrder}
                        className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 px-5 py-2.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 transition disabled:opacity-60"
                      >
                        {isPlacingOrder && <LoadingSpinner className="w-4 h-4" />}
                        {isPlacingOrder ? 'Adding...' : 'Add to Table Order'}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* CONFIRM BILL MODAL */}
      <ConfirmBillModal
        isOpen={confirmBillOpen && Boolean(selectedTable)}
        tableName={selectedTable?.name}
        orderCount={selectedOrders.length}
        totalAmount={netPayable}
        unservedCount={unservedOrderCounts.unservedTotal}
        paymentMethod={paymentMethod}
        isProcessing={isGeneratingBill}
        onCancel={() => !isGeneratingBill && setConfirmBillOpen(false)}
        onConfirm={handleFinalizeBill}
      />

      {/* WRONG ORDER MODAL */}
      {wrongTarget && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-[60] flex items-center justify-center p-4">
          <form
            onSubmit={confirmMarkWrongOrder}
            className="bg-white rounded-2xl w-full max-w-md shadow-2xl border border-slate-200 p-6 space-y-4 animate-fade-in-up"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900">Exclude Wrong Order?</h3>
                  <p className="text-xs text-slate-500">
                    {wrongTarget.itemName} ×{wrongTarget.quantity} ({wrongTarget.status})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setWrongTarget(null)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Reason (saved in Wrong Order report)
              </label>
              <input
                type="text"
                value={wrongReason}
                onChange={(e) => setWrongReason(e.target.value)}
                placeholder="e.g. Guest changed mind / Wrong item punched"
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setWrongTarget(null)}
                disabled={isMarkingWrong}
                className="flex-1 py-2.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-semibold hover:bg-slate-200 transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isMarkingWrong}
                className="flex-1 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition disabled:opacity-50"
              >
                {isMarkingWrong && <LoadingSpinner className="w-3.5 h-3.5" />}
                Exclude &amp; Log
              </button>
            </div>
          </form>
        </div>
      )}

      {/* PRINTABLE INVOICE MODAL */}
      {invoiceModalBill && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-sm overflow-hidden animate-fade-in-up">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Receipt className="w-4 h-4 text-emerald-400" />
                <span className="font-bold text-sm tracking-wide">TEA SHOP INVOICE</span>
              </div>
              <button
                type="button"
                onClick={() => setInvoiceModalBill(null)}
                className="text-slate-400 hover:text-white p-1 rounded-lg transition"
                aria-label="Close invoice"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 font-mono text-sm">
              <div className="flex justify-between text-xs text-slate-600 mb-1.5">
                <span>
                  Table: <strong className="text-slate-900">{invoiceModalBill.tableName}</strong>
                </span>
                <span>{new Date(invoiceModalBill.createdAt).toLocaleDateString()}</span>
              </div>
              <div className="flex justify-between text-xs text-slate-600 mb-1.5">
                <span>
                  Bill No:{' '}
                  <strong className="text-slate-900">
                    {invoiceModalBill.billNumber ||
                      invoiceModalBill._id?.slice(-6).toUpperCase()}
                  </strong>
                </span>
                <span>
                  Paid: <strong className="text-slate-900">{invoiceModalBill.paymentMethod || 'Cash'}</strong>
                </span>
              </div>
              {invoiceModalBill.billedByName && (
                <div className="text-xs text-slate-500 mb-2">
                  Cashier: {invoiceModalBill.billedByName}
                </div>
              )}

              <hr className="my-3 border-dashed border-slate-300" />
              <div className="space-y-2 max-h-52 overflow-y-auto">
                {(invoiceModalBill.items || []).map((item, i) => (
                  <div key={i} className="flex text-slate-800">
                    <span className="flex-1 truncate pr-2">
                      {item.name} ×{item.quantity}
                    </span>
                    <span className="w-20 text-right font-semibold">
                      ₹{(Number(item.price || 0) * Number(item.quantity || 0)).toFixed(2)}
                    </span>
                  </div>
                ))}
              </div>
              <hr className="my-3 border-dashed border-slate-300" />

              <div className="space-y-1 text-xs text-slate-600">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span>₹{Number(invoiceModalBill.subtotal ?? invoiceModalBill.total ?? 0).toFixed(2)}</span>
                </div>
                {Number(invoiceModalBill.discount) > 0 && (
                  <div className="flex justify-between text-rose-600">
                    <span>Discount</span>
                    <span>-₹{Number(invoiceModalBill.discount).toFixed(2)}</span>
                  </div>
                )}
              </div>

              <div className="flex justify-between font-bold text-lg text-slate-900 pt-2">
                <span>TOTAL</span>
                <span className="text-emerald-700">
                  ₹{Number(invoiceModalBill.total || 0).toFixed(2)}
                </span>
              </div>
              {invoiceModalBill.customerNote && (
                <p className="text-[11px] text-slate-500 text-center mt-2">
                  Note: {invoiceModalBill.customerNote}
                </p>
              )}
              <p className="text-[11px] text-slate-400 text-center mt-1">
                All prices are inclusive of tax
              </p>
              <p className="text-center text-xs text-slate-600 mt-4">
                Thank you for your visit!
              </p>

              <div className="flex gap-3 mt-5">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="flex-1 bg-slate-900 hover:bg-emerald-700 text-white py-2.5 rounded-xl font-sans font-semibold text-xs inline-flex items-center justify-center gap-1.5 transition"
                >
                  <Printer className="w-4 h-4" />
                  Print
                </button>
                <button
                  type="button"
                  onClick={() => setInvoiceModalBill(null)}
                  className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 py-2.5 rounded-xl font-sans font-semibold text-xs transition"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
