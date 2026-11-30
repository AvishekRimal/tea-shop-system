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
  X,
  Clock,
  CheckCircle2,
  Flame,
  Sparkles,
  Banknote,
  Smartphone,
  CreditCard,
  Users,
  FileText,
  Armchair,
  AlertCircle,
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

const EMPTY_TODAY_BILLS = {
  bills: [],
  summary: {
    totalBills: 0,
    totalRevenue: 0,
    totalDiscount: 0,
    cashTotal: 0,
    upiTotal: 0,
    cardTotal: 0,
  },
};

function getLocalDateKey(date = new Date()) {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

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

function summarizeBills(bills = []) {
  return bills.reduce(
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
      cardTotal: 0,
    }
  );
}

/**
 * Shared Reception Desk workspace used by both /reception and /dashboard/reception.
 */
export default function ReceptionWorkspace({ embedded = false }) {
  const socket = useSocket();

  const [activeWorkspaceTab, setActiveWorkspaceTab] = useState('tables'); // 'tables' | 'bills'
  const [tables, setTables] = useState([]);
  const [activeByTable, setActiveByTable] = useState({});
  const [todayBillsData, setTodayBillsData] = useState(EMPTY_TODAY_BILLS);
  const [billsError, setBillsError] = useState('');
  const [loadingBills, setLoadingBills] = useState(false);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Filters
  const [tableFilter, setTableFilter] = useState('All');
  const [tableSearch, setTableSearch] = useState('');
  const [billSearch, setBillSearch] = useState('');

  // Selected Table Modal state
  const [selectedTableId, setSelectedTableId] = useState(null);

  // Billing form controls inside Table Modal
  const [paymentMethod, setPaymentMethod] = useState('Cash');
  const [discountInput, setDiscountInput] = useState('');
  const [customerNote, setCustomerNote] = useState('');
  const [splitCountInput, setSplitCountInput] = useState('1');

  // Confirm & Invoice Modals
  const [confirmBillOpen, setConfirmBillOpen] = useState(false);
  const [isGeneratingBill, setIsGeneratingBill] = useState(false);
  const [invoiceModalBill, setInvoiceModalBill] = useState(null);

  const fetchTodayBills = useCallback(async () => {
    setLoadingBills(true);
    setBillsError('');
    const todayStr = getLocalDateKey(new Date());

    try {
      const { data } = await api.get('/billing/today', {
        params: { date: todayStr },
      });
      setTodayBillsData(data || EMPTY_TODAY_BILLS);
    } catch (err) {
      // Fallback to /reports/bills for Admin if /billing/today is unavailable
      try {
        const { data: reportData } = await api.get('/reports/bills', {
          params: { startDate: todayStr, endDate: todayStr },
        });
        const bills = (reportData?.bills || []).map((b) => ({
          ...b,
          paymentMethod: b.paymentMethod || 'Cash',
          discount: Number(b.discount) || 0,
        }));
        setTodayBillsData({
          bills,
          summary: summarizeBills(bills),
        });
      } catch (fallbackErr) {
        const msg =
          err?.response?.data?.message ||
          fallbackErr?.response?.data?.message ||
          'Could not load today’s bills. Please make sure the backend server is up to date.';
        setBillsError(msg);
      }
    } finally {
      setLoadingBills(false);
    }
  }, []);

  const fetchReceptionData = useCallback(
    async ({ manual = false } = {}) => {
      if (manual) setRefreshing(true);
      try {
        const [tablesRes, activeRes] = await Promise.allSettled([
          api.get('/tables'),
          api.get('/orders/active-by-table'),
        ]);

        if (tablesRes.status === 'fulfilled') {
          const sorted = [...(tablesRes.value.data || [])].sort(naturalTableCompare);
          setTables(sorted);
        }
        if (activeRes.status === 'fulfilled') {
          setActiveByTable(activeRes.value.data || {});
        }

        await fetchTodayBills();
      } catch (err) {
        console.error('Reception data load error:', err);
        toast.error('Failed to load reception data');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [fetchTodayBills]
  );

  useEffect(() => {
    fetchReceptionData();
  }, [fetchReceptionData]);

  useEffect(() => {
    if (activeWorkspaceTab === 'bills') {
      fetchTodayBills();
    }
  }, [activeWorkspaceTab, fetchTodayBills]);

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

  const parsedSplitCount = useMemo(() => {
    const val = parseInt(splitCountInput, 10);
    if (!Number.isFinite(val) || val < 1) return 1;
    return val;
  }, [splitCountInput]);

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
    setSelectedTableId(table._id);
    setPaymentMethod('Cash');
    setDiscountInput('');
    setCustomerNote('');
    setSplitCountInput('1');
    setConfirmBillOpen(false);
  };

  const closeTableModal = () => {
    setSelectedTableId(null);
    setConfirmBillOpen(false);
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
        billNumber:
          data.bill?.billNumber || data.bill?._id?.slice(-6).toUpperCase() || 'BILL',
        tableName: data.bill?.tableName || data.table?.name || selectedTable.name,
        items: data.bill?.items?.length ? data.bill.items : data.items || [],
        paymentMethod: data.bill?.paymentMethod || paymentMethod,
        discount: Number(data.bill?.discount ?? parsedDiscount) || 0,
        subtotal: Number(data.bill?.subtotal ?? selectedSubtotal) || 0,
        total: Number(data.bill?.total ?? netPayable) || 0,
        createdAt: data.bill?.createdAt || new Date().toISOString(),
      };

      setTodayBillsData((prev) => {
        const nextBills = prev.bills.some((b) => b._id === generatedBill._id)
          ? prev.bills
          : [generatedBill, ...prev.bills];
        return {
          bills: nextBills,
          summary: summarizeBills(nextBills),
        };
      });

      toast.success(
        `Bill ${generatedBill.billNumber} generated for ${selectedTable.name}. Table marked Dirty.`
      );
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

                return (
                  <button
                    key={table._id}
                    type="button"
                    onClick={() => openTableModal(table)}
                    className={`bg-white rounded-2xl border shadow-sm overflow-hidden flex flex-col justify-between text-left cursor-pointer transition hover:shadow-md focus:outline-none focus:ring-2 focus:ring-emerald-500 ${style.border}`}
                  >
                    <div className={`h-1.5 w-full ${style.bar}`} />

                    <div className="p-4 w-full flex-1 flex flex-col justify-between gap-3">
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
                            </div>
                          </div>
                        ) : (
                          <p className="mt-3 text-xs text-slate-400">
                            {table.status === 'Occupied'
                              ? 'Occupied — no items ordered yet'
                              : table.status === 'Dirty'
                              ? 'Dirty — awaiting cleaning'
                              : table.status === 'Blocked'
                              ? 'Blocked'
                              : 'Clean — no active orders'}
                          </p>
                        )}
                      </div>

                      <div className="pt-2 border-t border-slate-100">
                        {hasOrders ? (
                          <span className="w-full py-2 px-3 rounded-xl bg-slate-900 text-white text-xs font-semibold flex items-center justify-center gap-1.5">
                            <Receipt className="w-3.5 h-3.5 text-emerald-400" />
                            View Orders &amp; Make Bill
                          </span>
                        ) : (
                          <span className="w-full py-2 px-3 rounded-xl bg-slate-100 text-slate-500 text-xs font-semibold flex items-center justify-center gap-1.5">
                            View Table
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 2: TODAY'S BILLS & SHIFT SUMMARY */}
      {activeWorkspaceTab === 'bills' && (
        <section className="space-y-5">
          {billsError && (
            <div className="rounded-2xl bg-rose-50 border border-rose-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-rose-800 text-xs sm:text-sm">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                <span>{billsError}</span>
              </div>
              <button
                type="button"
                onClick={fetchTodayBills}
                className="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold self-start sm:self-auto"
              >
                Retry
              </button>
            </div>
          )}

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
              <div className="flex items-center gap-2">
                <h2 className="font-bold text-slate-900 text-base">Today&apos;s Generated Bills</h2>
                <button
                  type="button"
                  onClick={fetchTodayBills}
                  disabled={loadingBills}
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 transition disabled:opacity-50"
                  title="Reload today's bills"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingBills ? 'animate-spin' : ''}`} />
                </button>
              </div>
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
                    <th className="px-5 py-3.5">Items</th>
                    <th className="px-5 py-3.5">Payment</th>
                    <th className="px-5 py-3.5">Billed By</th>
                    <th className="px-5 py-3.5 text-right">Discount</th>
                    <th className="px-5 py-3.5 text-right">Total</th>
                    <th className="px-5 py-3.5 text-right">Invoice</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loadingBills && filteredTodayBills.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-5 py-10 text-center text-slate-400">
                        Loading today&apos;s bills...
                      </td>
                    </tr>
                  ) : filteredTodayBills.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-5 py-10 text-center text-slate-400">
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
                        <td className="px-5 py-3.5 text-slate-600 text-xs">
                          {bill.items?.length > 0 ? (
                            <div className="space-y-0.5 max-w-[200px]">
                              {bill.items.slice(0, 2).map((it, idx) => (
                                <div key={idx} className="truncate">
                                  {it.name} <span className="font-semibold">×{it.quantity}</span>
                                </div>
                              ))}
                              {bill.items.length > 2 && (
                                <span className="text-[11px] text-slate-400">
                                  +{bill.items.length - 2} more
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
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
                            View / Print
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

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-5 bg-white">
              {selectedOrders.length === 0 ? (
                <div className="text-center py-12 rounded-2xl border border-dashed border-slate-200 bg-slate-50/70">
                  <Receipt className="w-9 h-9 text-slate-300 mx-auto mb-3" />
                  <p className="text-sm font-semibold text-slate-700">
                    No active orders on {selectedTable.name}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Table is currently <span className="font-semibold">{selectedTable.status}</span>.
                    Orders placed by the customer or waiter will appear here for billing.
                  </p>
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
                                </div>
                              </div>

                              <div className="space-y-2">
                                {(ord.items || []).map((it, itemIdx) => (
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
                                    <span className="font-semibold text-slate-900 shrink-0">
                                      ₹
                                      {(
                                        (Number(it.price) || 0) * (Number(it.quantity) || 0)
                                      ).toFixed(2)}
                                    </span>
                                  </div>
                                ))}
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
                      <h3 className="font-bold text-sm text-slate-900">Bill Summary</h3>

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

                      {/* Split Bill Input Field */}
                      <div className="bg-white rounded-xl border border-slate-200/80 p-3 space-y-2">
                        <div className="flex items-center justify-between gap-3">
                          <label
                            htmlFor="split-bill-people"
                            className="flex items-center gap-1.5 text-xs font-semibold text-slate-700"
                          >
                            <Users className="w-3.5 h-3.5 text-slate-400" />
                            Split Between (People)
                          </label>
                          <input
                            id="split-bill-people"
                            type="number"
                            min="1"
                            step="1"
                            value={splitCountInput}
                            onChange={(e) => setSplitCountInput(e.target.value)}
                            placeholder="1"
                            className="w-24 px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-sm font-bold text-slate-900 text-right focus:outline-none focus:ring-2 focus:ring-emerald-500"
                          />
                        </div>
                        {parsedSplitCount > 1 && (
                          <div className="flex items-center justify-between pt-1.5 border-t border-slate-100 text-xs">
                            <span className="text-slate-500">
                              Per person ({parsedSplitCount} guests)
                            </span>
                            <span className="font-bold text-emerald-700">
                              ₹{(netPayable / parsedSplitCount).toFixed(2)} / person
                            </span>
                          </div>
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
                  Paid:{' '}
                  <strong className="text-slate-900">
                    {invoiceModalBill.paymentMethod || 'Cash'}
                  </strong>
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
                  <span>
                    ₹{Number(invoiceModalBill.subtotal ?? invoiceModalBill.total ?? 0).toFixed(2)}
                  </span>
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
