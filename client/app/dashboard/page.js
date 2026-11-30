'use client';

import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import Link from 'next/link';
import api from '@/utils/api';
import { useAuth } from '@/context/AuthContext';
import { useSocket } from '@/context/SocketContext';
import { toast } from 'react-toastify';
import RevenueTrendChart from '../../component/admin/RevenueTrendChart';
import PopularItemsChart from '../../component/admin/PopularItemsChart';
import LoadingSpinner from '@/component/LoadingSpinner';
import {
  IndianRupee,
  ShoppingBag,
  Armchair,
  UtensilsCrossed,
  RefreshCw,
  ArrowUpRight,
  Clock,
  Flame,
  CheckCircle2,
  AlertTriangle,
  Receipt,
  Users,
  ChefHat,
  Coffee,
  Sparkles,
  TrendingUp,
  TrendingDown,
  Plus,
} from 'lucide-react';

const ORDER_STATUS_STYLES = {
  Pending: {
    badge: 'bg-amber-100 text-amber-800 border-amber-200',
    dot: 'bg-amber-500',
  },
  Cooking: {
    badge: 'bg-orange-100 text-orange-800 border-orange-200',
    dot: 'bg-orange-500',
  },
  Ready: {
    badge: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    dot: 'bg-emerald-500',
  },
  Served: {
    badge: 'bg-sky-100 text-sky-800 border-sky-200',
    dot: 'bg-sky-500',
  },
};

const TABLE_STATUS_STYLES = {
  Clean: {
    card: 'bg-emerald-50/70 border-emerald-200 hover:border-emerald-300',
    badge: 'bg-emerald-100 text-emerald-700',
    dot: 'bg-emerald-500',
  },
  Occupied: {
    card: 'bg-amber-50/80 border-amber-200 hover:border-amber-300',
    badge: 'bg-amber-100 text-amber-800',
    dot: 'bg-amber-500',
  },
  Dirty: {
    card: 'bg-slate-100 border-slate-300 hover:border-slate-400',
    badge: 'bg-slate-200 text-slate-700',
    dot: 'bg-slate-500',
  },
  Blocked: {
    card: 'bg-rose-50/80 border-rose-200 hover:border-rose-300',
    badge: 'bg-rose-100 text-rose-700',
    dot: 'bg-rose-500',
  },
};

function toLocalDateKey(date) {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function buildLast7DaysSeries(rows = []) {
  const rowMap = new Map(rows.map((r) => [r.date, r]));
  const result = [];
  const today = new Date();

  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const key = toLocalDateKey(d);
    const match = rowMap.get(key);
    result.push({
      date: key,
      label: d.toLocaleDateString('en-US', { weekday: 'short' }),
      fullDate: d.toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
      }),
      billCount: match?.billCount || 0,
      totalItemsSold: match?.totalItemsSold || 0,
      totalRevenue: match?.totalRevenue || 0,
      wrongOrderCount: match?.wrongOrderCount || 0,
      wrongOrderLoss: match?.wrongOrderLoss || 0,
    });
  }

  return result;
}

function formatElapsed(createdAt) {
  if (!createdAt) return 'Just now';
  const diffMins = Math.max(0, Math.floor((Date.now() - new Date(createdAt).getTime()) / 60000));
  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  const hrs = Math.floor(diffMins / 60);
  return `${hrs}h ${diffMins % 60}m ago`;
}

function formatMoney(value) {
  return `₹${Number(value || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export default function DashboardHome() {
  const { user } = useAuth();
  const socket = useSocket();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [orderFilter, setOrderFilter] = useState('All');
  const [updatingOrderId, setUpdatingOrderId] = useState(null);
  const [updatingTableId, setUpdatingTableId] = useState(null);

  const [summary, setSummary] = useState({
    dailyRevenue: 0,
    activeOrders: 0,
    occupiedTables: 0,
  });
  const [popularItems, setPopularItems] = useState([]);
  const [itemSales, setItemSales] = useState([]);
  const [tables, setTables] = useState([]);
  const [orders, setOrders] = useState([]);
  const [activeByTable, setActiveByTable] = useState({});
  const [sevenDayRows, setSevenDayRows] = useState([]);
  const [todayBills, setTodayBills] = useState([]);
  const [todayBillSummary, setTodayBillSummary] = useState({
    totalBills: 0,
    totalRevenue: 0,
    totalItemsSold: 0,
  });
  const [wrongSummary, setWrongSummary] = useState({
    totalWrongOrders: 0,
    totalItems: 0,
    totalLoss: 0,
  });
  const [menuItems, setMenuItems] = useState([]);
  const [staffList, setStaffList] = useState([]);
  const [lastSyncedAt, setLastSyncedAt] = useState(null);

  const debounceRef = useRef(null);

  const fetchOverviewData = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setRefreshing(true);

    const today = new Date();
    const sevenDaysAgo = new Date(today);
    sevenDaysAgo.setDate(today.getDate() - 6);

    const todayStr = toLocalDateKey(today);
    const startStr = toLocalDateKey(sevenDaysAgo);

    const results = await Promise.allSettled([
      api.get('/analytics/summary'),
      api.get('/analytics/popular-items'),
      api.get('/tables'),
      api.get('/orders'),
      api.get('/orders/active-by-table'),
      api.get('/reports/date-wise', { params: { startDate: startStr, endDate: todayStr } }),
      api.get('/reports/item-wise', { params: { startDate: startStr, endDate: todayStr } }),
      api.get('/reports/bills', { params: { startDate: todayStr, endDate: todayStr } }),
      api.get('/reports/wrong-orders', { params: { startDate: todayStr, endDate: todayStr } }),
      api.get('/menu'),
      api.get('/users'),
    ]);

    const val = (index, fallback) =>
      results[index].status === 'fulfilled' ? results[index].value.data : fallback;

    setSummary(val(0, { dailyRevenue: 0, activeOrders: 0, occupiedTables: 0 }));
    setPopularItems(val(1, []));
    setTables(val(2, []));
    setOrders(val(3, []));
    setActiveByTable(val(4, {}));
    setSevenDayRows(val(5, { rows: [] }).rows || []);
    setItemSales(val(6, { items: [] }).items || []);

    const billReport = val(7, {
      bills: [],
      summary: { totalBills: 0, totalRevenue: 0, totalItemsSold: 0 },
    });
    setTodayBills(billReport.bills || []);
    setTodayBillSummary(
      billReport.summary || { totalBills: 0, totalRevenue: 0, totalItemsSold: 0 }
    );

    const wrongReport = val(8, {
      summary: { totalWrongOrders: 0, totalItems: 0, totalLoss: 0 },
    });
    setWrongSummary(
      wrongReport.summary || { totalWrongOrders: 0, totalItems: 0, totalLoss: 0 }
    );

    setMenuItems(val(9, []));
    setStaffList(val(10, []));
    setLastSyncedAt(new Date());
    setLoading(false);
    setRefreshing(false);
  }, []);

  useEffect(() => {
    fetchOverviewData({ silent: true });
  }, [fetchOverviewData]);

  useEffect(() => {
    if (!socket) return;

    const scheduleRefresh = () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => {
        fetchOverviewData({ silent: true });
      }, 300);
    };

    const events = [
      'new_order',
      'order_status_update',
      'order_updated',
      'order_cancelled',
      'table_status_update',
    ];

    events.forEach((ev) => socket.on(ev, scheduleRefresh));

    return () => {
      events.forEach((ev) => socket.off(ev, scheduleRefresh));
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [socket, fetchOverviewData]);

  const trendSeries = useMemo(() => buildLast7DaysSeries(sevenDayRows), [sevenDayRows]);

  const revenueComparison = useMemo(() => {
    const todayEntry = trendSeries[trendSeries.length - 1];
    const yesterdayEntry = trendSeries[trendSeries.length - 2];
    const todayVal = summary.dailyRevenue || todayEntry?.totalRevenue || 0;
    const yesterdayVal = yesterdayEntry?.totalRevenue || 0;

    if (yesterdayVal === 0) {
      return {
        pct: null,
        label: todayVal > 0 ? 'No sales yesterday' : 'Same as yesterday',
        positive: todayVal >= 0,
      };
    }

    const diffPct = ((todayVal - yesterdayVal) / yesterdayVal) * 100;
    return {
      pct: diffPct,
      label: `${diffPct >= 0 ? '+' : ''}${diffPct.toFixed(1)}% vs yesterday`,
      positive: diffPct >= 0,
    };
  }, [trendSeries, summary.dailyRevenue]);

  const orderCounts = useMemo(() => {
    const counts = { Pending: 0, Cooking: 0, Ready: 0, Served: 0 };
    for (const order of orders) {
      if (counts[order.status] !== undefined) counts[order.status] += 1;
    }
    return counts;
  }, [orders]);

  const unbilledTotal = useMemo(
    () =>
      Object.values(activeByTable).reduce(
        (sum, entry) => sum + (Number(entry?.totalAmount) || 0),
        0
      ),
    [activeByTable]
  );

  const tableStats = useMemo(() => {
    const counts = { Clean: 0, Occupied: 0, Dirty: 0, Blocked: 0 };
    for (const t of tables) {
      if (counts[t.status] !== undefined) counts[t.status] += 1;
    }
    const total = tables.length;
    const occupancyPct = total > 0 ? Math.round((counts.Occupied / total) * 100) : 0;
    return { ...counts, total, occupancyPct };
  }, [tables]);

  const categoryMix = useMemo(() => {
    let kitchenRev = 0;
    let readyMadeRev = 0;
    let kitchenQty = 0;
    let readyMadeQty = 0;

    for (const item of itemSales) {
      if (item.itemType === 'Ready-Made') {
        readyMadeRev += Number(item.totalRevenue) || 0;
        readyMadeQty += Number(item.totalQuantity) || 0;
      } else {
        kitchenRev += Number(item.totalRevenue) || 0;
        kitchenQty += Number(item.totalQuantity) || 0;
      }
    }

    const totalRev = kitchenRev + readyMadeRev;
    const kitchenPct = totalRev > 0 ? Math.round((kitchenRev / totalRev) * 100) : 50;
    const readyPct = totalRev > 0 ? 100 - kitchenPct : 50;
    return { kitchenRev, readyMadeRev, kitchenQty, readyMadeQty, totalRev, kitchenPct, readyPct };
  }, [itemSales]);

  const staffBreakdown = useMemo(() => {
    const counts = { Admin: 0, Waiter: 0, Reception: 0, Kitchen: 0 };
    for (const member of staffList) {
      if (counts[member.role] !== undefined) counts[member.role] += 1;
    }
    return counts;
  }, [staffList]);

  const filteredOrders = useMemo(() => {
    if (orderFilter === 'All') return orders;
    return orders.filter((o) => o.status === orderFilter);
  }, [orders, orderFilter]);

  const avgBillValue =
    todayBillSummary.totalBills > 0
      ? summary.dailyRevenue / todayBillSummary.totalBills
      : 0;

  const availableMenuCount = useMemo(
    () => menuItems.filter((item) => item.isAvailable !== false).length,
    [menuItems]
  );

  const handleAdvanceOrder = async (order) => {
    setUpdatingOrderId(order._id);
    try {
      if (order.status === 'Pending') {
        await api.put(`/orders/${order._id}/status`, { status: 'Cooking' });
        toast.success('Order moved to Cooking');
      } else if (order.status === 'Cooking') {
        await api.put(`/orders/${order._id}/status`, { status: 'Ready' });
        toast.success('Order marked Ready');
      } else if (order.status === 'Ready') {
        await api.put(`/orders/${order._id}/serve`);
        toast.success('Order marked Served');
      }
      await fetchOverviewData({ silent: true });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not update order status');
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const handleMarkTableClean = async (table) => {
    setUpdatingTableId(table._id);
    try {
      await api.put(`/tables/${table._id}`, { status: 'Clean' });
      toast.success(`${table.name} is now Clean`);
      await fetchOverviewData({ silent: true });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not update table');
    } finally {
      setUpdatingTableId(null);
    }
  };

  const setupReminders = useMemo(() => {
    const items = [];
    if (tables.length === 0) {
      items.push({
        label: 'Add floor tables so customers & waiters can start orders',
        href: '/dashboard/tables',
        cta: 'Add Tables',
      });
    }
    if (menuItems.length === 0) {
      items.push({
        label: 'Add teas & snacks to your menu catalog',
        href: '/dashboard/menu',
        cta: 'Add Menu',
      });
    }
    if (staffBreakdown.Waiter === 0 || staffBreakdown.Kitchen === 0) {
      items.push({
        label: 'Create Waiter or Kitchen staff logins for floor & KDS access',
        href: '/dashboard/users',
        cta: 'Manage Staff',
      });
    }
    return items;
  }, [tables.length, menuItems.length, staffBreakdown.Waiter, staffBreakdown.Kitchen]);

  const todayFormatted = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  return (
    <div className="space-y-6 pb-8">
      {/* Hero Header Banner */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-slate-800 to-emerald-950 text-white p-6 sm:p-8 shadow-lg">
        <div className="absolute -right-16 -top-16 w-64 h-64 bg-emerald-500/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -left-12 -bottom-20 w-56 h-56 bg-sky-500/15 rounded-full blur-3xl pointer-events-none" />

        <div className="relative flex flex-col xl:flex-row xl:items-center xl:justify-between gap-6">
          <div>
            <div className="flex flex-wrap items-center gap-2.5 mb-3">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 text-xs font-semibold">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                Live Sync
              </span>
              <span className="text-xs text-slate-300 font-medium">{todayFormatted}</span>
              {lastSyncedAt && (
                <span className="text-xs text-slate-400">
                  • Updated {lastSyncedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              )}
            </div>

            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
              Welcome back, {user?.name || 'Admin'}
            </h1>
            <p className="text-slate-300 text-sm mt-1.5 max-w-2xl">
              {orders.length > 0
                ? `${orders.length} active ${orders.length === 1 ? 'order' : 'orders'} in progress across ${tableStats.Occupied} occupied tables (${formatMoney(unbilledTotal)} unbilled).`
                : `Floor is calm with ${tableStats.Clean} clean ${tableStats.Clean === 1 ? 'table' : 'tables'} ready for guests.`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/dashboard/reception"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs sm:text-sm transition shadow-sm"
            >
              <Receipt className="w-4 h-4" />
              Reception &amp; Billing
            </Link>
            <Link
              href="/dashboard/orders"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white font-medium text-xs sm:text-sm border border-white/15 transition"
            >
              <Flame className="w-4 h-4" />
              Live Orders
            </Link>
            <Link
              href="/dashboard/tables"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white font-medium text-xs sm:text-sm border border-white/15 transition"
            >
              <Armchair className="w-4 h-4" />
              Tables
            </Link>
            <Link
              href="/dashboard/menu"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white font-medium text-xs sm:text-sm border border-white/15 transition"
            >
              <UtensilsCrossed className="w-4 h-4" />
              Menu
            </Link>
            <Link
              href="/dashboard/reports"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white font-medium text-xs sm:text-sm border border-white/15 transition"
            >
              <Receipt className="w-4 h-4" />
              Reports
            </Link>
            <button
              type="button"
              onClick={() => fetchOverviewData()}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white font-medium text-xs sm:text-sm border border-white/15 transition disabled:opacity-60"
              title="Refresh dashboard"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">{refreshing ? 'Refreshing...' : 'Refresh'}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Setup Checklist Banner (only shown when core items are missing after DB wipe) */}
      {!loading && setupReminders.length > 0 && (
        <section className="rounded-2xl bg-gradient-to-r from-amber-50 via-orange-50/70 to-amber-50 border border-amber-200 p-5">
          <div className="flex items-center gap-2 text-amber-900 font-bold text-sm mb-3">
            <Sparkles className="w-4 h-4 text-amber-600" />
            Finish setting up your Tea Shop
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {setupReminders.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="flex items-center justify-between gap-3 bg-white/90 hover:bg-white border border-amber-200/80 rounded-xl px-4 py-3 transition shadow-xs group"
              >
                <span className="text-xs font-medium text-slate-700">{item.label}</span>
                <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-700 shrink-0 group-hover:translate-x-0.5 transition-transform">
                  <Plus className="w-3.5 h-3.5" />
                  {item.cta}
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* KPI Bento Grid */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        {/* KPI 1: Today's Revenue */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm hover:shadow-md transition-shadow">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Today&apos;s Revenue
              </p>
              <p className="text-2xl sm:text-3xl font-bold text-slate-900 mt-2">
                {loading ? (
                  <span className="inline-block h-8 w-28 rounded-lg bg-slate-200 animate-pulse" />
                ) : (
                  formatMoney(summary.dailyRevenue)
                )}
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-600">
              <IndianRupee className="w-5 h-5" />
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
            <span
              className={`inline-flex items-center gap-1 font-semibold ${
                revenueComparison.positive ? 'text-emerald-600' : 'text-rose-600'
              }`}
            >
              {revenueComparison.positive ? (
                <TrendingUp className="w-3.5 h-3.5" />
              ) : (
                <TrendingDown className="w-3.5 h-3.5" />
              )}
              {revenueComparison.label}
            </span>
            <span className="text-slate-500">
              {todayBillSummary.totalBills} {todayBillSummary.totalBills === 1 ? 'bill' : 'bills'} • Avg{' '}
              {formatMoney(avgBillValue)}
            </span>
          </div>
        </div>

        {/* KPI 2: Active Orders */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm hover:shadow-md transition-shadow">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Active Orders
              </p>
              <p className="text-2xl sm:text-3xl font-bold text-slate-900 mt-2">
                {loading ? (
                  <span className="inline-block h-8 w-16 rounded-lg bg-slate-200 animate-pulse" />
                ) : (
                  orders.length || summary.activeOrders
                )}
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-sky-50 text-sky-600">
              <ShoppingBag className="w-5 h-5" />
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
            <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-800">
              {orderCounts.Pending} Pending
            </span>
            <span className="px-2 py-0.5 rounded-md bg-orange-100 text-orange-800">
              {orderCounts.Cooking} Cooking
            </span>
            <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800">
              {orderCounts.Ready} Ready
            </span>
          </div>
        </div>

        {/* KPI 3: Table Occupancy */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm hover:shadow-md transition-shadow">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Table Occupancy
              </p>
              <div className="flex items-baseline gap-1.5 mt-2">
                <p className="text-2xl sm:text-3xl font-bold text-slate-900">
                  {loading ? (
                    <span className="inline-block h-8 w-16 rounded-lg bg-slate-200 animate-pulse" />
                  ) : (
                    tableStats.Occupied
                  )}
                </p>
                {!loading && (
                  <span className="text-sm font-semibold text-slate-400">
                    / {tableStats.total} tables
                  </span>
                )}
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-violet-50 text-violet-600">
              <Armchair className="w-5 h-5" />
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 space-y-2">
            <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-violet-500 to-emerald-500 rounded-full transition-all duration-500"
                style={{ width: `${tableStats.occupancyPct}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-500 font-medium">
              <span>{tableStats.Clean} Clean</span>
              <span>{tableStats.Dirty} Dirty</span>
              <span>{tableStats.Blocked} Blocked</span>
            </div>
          </div>
        </div>

        {/* KPI 4: Menu & Wrong Orders Pulse */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm hover:shadow-md transition-shadow">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Items Sold Today
              </p>
              <p className="text-2xl sm:text-3xl font-bold text-slate-900 mt-2">
                {loading ? (
                  <span className="inline-block h-8 w-16 rounded-lg bg-slate-200 animate-pulse" />
                ) : (
                  todayBillSummary.totalItemsSold
                )}
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-amber-50 text-amber-600">
              <UtensilsCrossed className="w-5 h-5" />
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-500 font-medium">
              {availableMenuCount}/{menuItems.length} menu active
            </span>
            {wrongSummary.totalWrongOrders > 0 ? (
              <Link
                href="/dashboard/reports"
                className="inline-flex items-center gap-1 font-semibold text-rose-600 hover:text-rose-700"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                {wrongSummary.totalWrongOrders} wrong ({formatMoney(wrongSummary.totalLoss)})
              </Link>
            ) : (
              <span className="inline-flex items-center gap-1 font-semibold text-emerald-600">
                <CheckCircle2 className="w-3.5 h-3.5" />
                0 wrong orders
              </span>
            )}
          </div>
        </div>
      </section>

      {/* Analytics Charts Row */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7">
          <RevenueTrendChart data={trendSeries} loading={loading} />
        </div>
        <div className="xl:col-span-5">
          <PopularItemsChart data={popularItems} itemSales={itemSales} loading={loading} />
        </div>
      </section>

      {/* Live Operations Row: Active Orders + Floor Snapshot */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Live Order Pipeline */}
        <div className="xl:col-span-7 bg-white rounded-2xl border border-slate-200/80 shadow-sm p-6 flex flex-col">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5">
            <div>
              <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
                <Clock className="w-4 h-4 text-sky-600" />
                Live Order Pipeline
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Track and advance kitchen & ready-made tickets in real time
              </p>
            </div>
            <Link
              href="/dashboard/orders"
              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800"
            >
              Open Full Queue
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="flex flex-wrap gap-1.5 mb-4">
            {['All', 'Pending', 'Cooking', 'Ready', 'Served'].map((status) => {
              const count = status === 'All' ? orders.length : orderCounts[status] || 0;
              const isActive = orderFilter === status;
              return (
                <button
                  key={status}
                  type="button"
                  onClick={() => setOrderFilter(status)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                    isActive
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {status} ({count})
                </button>
              );
            })}
          </div>

          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-20 rounded-xl bg-slate-100 animate-pulse" />
              ))}
            </div>
          ) : filteredOrders.length === 0 ? (
            <div className="flex-1 min-h-[220px] rounded-xl border border-dashed border-slate-200 bg-slate-50/70 flex flex-col items-center justify-center text-center p-6">
              <div className="w-11 h-11 rounded-full bg-sky-100 text-sky-600 flex items-center justify-center mb-3">
                <ShoppingBag className="w-5 h-5" />
              </div>
              <p className="text-sm font-semibold text-slate-700">
                No {orderFilter === 'All' ? 'active' : orderFilter.toLowerCase()} orders right now
              </p>
              <p className="text-xs text-slate-500 mt-1 max-w-xs">
                New customer or waiter orders will appear here instantly without refreshing.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredOrders.slice(0, 6).map((order) => {
                const statusStyle = ORDER_STATUS_STYLES[order.status] || ORDER_STATUS_STYLES.Pending;
                const actionLabel =
                  order.status === 'Pending'
                    ? 'Start Cooking'
                    : order.status === 'Cooking'
                    ? 'Mark Ready'
                    : order.status === 'Ready'
                    ? 'Mark Served'
                    : null;

                return (
                  <div
                    key={order._id}
                    className="p-4 rounded-xl border border-slate-200/80 hover:border-slate-300 bg-slate-50/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-sm text-slate-900">
                          {order.tableId?.name || 'Table'}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${statusStyle.badge}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${statusStyle.dot}`} />
                          {order.status}
                        </span>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-200/70 text-slate-700 text-[11px] font-medium">
                          {order.orderType === 'Ready-Made' ? (
                            <Coffee className="w-3 h-3" />
                          ) : (
                            <ChefHat className="w-3 h-3" />
                          )}
                          {order.orderType || 'Kitchen'}
                        </span>
                        <span className="text-xs text-slate-400">
                          {formatElapsed(order.createdAt)}
                        </span>
                      </div>

                      <p className="text-xs text-slate-600 mt-1.5 truncate">
                        {(order.items || [])
                          .map((it) => `${it.quantity}× ${it.name}`)
                          .join(', ')}
                      </p>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                      <span className="font-bold text-sm text-slate-900">
                        {formatMoney(order.totalAmount)}
                      </span>
                      {actionLabel && (
                        <button
                          type="button"
                          onClick={() => handleAdvanceOrder(order)}
                          disabled={updatingOrderId === order._id}
                          className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-emerald-700 text-white text-xs font-semibold transition inline-flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {updatingOrderId === order._id && <LoadingSpinner className="w-3.5 h-3.5" />}
                          {updatingOrderId === order._id ? 'Updating...' : actionLabel}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Floor Snapshot */}
        <div className="xl:col-span-5 bg-white rounded-2xl border border-slate-200/80 shadow-sm p-6 flex flex-col">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div>
              <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
                <Armchair className="w-4 h-4 text-violet-600" />
                Floor Snapshot
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Live table availability & active table totals
              </p>
            </div>
            <Link
              href="/dashboard/tables"
              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800"
            >
              Manage Tables
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {loading ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <div key={i} className="h-24 rounded-xl bg-slate-100 animate-pulse" />
              ))}
            </div>
          ) : tables.length === 0 ? (
            <div className="flex-1 min-h-[220px] rounded-xl border border-dashed border-slate-200 bg-slate-50/70 flex flex-col items-center justify-center text-center p-6">
              <div className="w-11 h-11 rounded-full bg-violet-100 text-violet-600 flex items-center justify-center mb-3">
                <Armchair className="w-5 h-5" />
              </div>
              <p className="text-sm font-semibold text-slate-700">No tables configured yet</p>
              <p className="text-xs text-slate-500 mt-1 mb-4 max-w-xs">
                Create tables like Table 1, Table 2, or Patio to start taking orders.
              </p>
              <Link
                href="/dashboard/tables"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition"
              >
                <Plus className="w-3.5 h-3.5" />
                Add First Table
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {tables.map((table) => {
                const style = TABLE_STATUS_STYLES[table.status] || TABLE_STATUS_STYLES.Clean;
                const activeVisit = activeByTable[table._id];
                const canQuickClean = table.status === 'Dirty' || table.status === 'Blocked';

                return (
                  <div
                    key={table._id}
                    className={`p-3.5 rounded-xl border transition flex flex-col justify-between min-h-[98px] ${style.card}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-sm text-slate-900 truncate">
                        {table.name}
                      </span>
                      <span className={`w-2 h-2 rounded-full shrink-0 ${style.dot}`} />
                    </div>

                    <div className="mt-2">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-md text-[11px] font-semibold ${style.badge}`}
                      >
                        {table.status}
                      </span>
                      {table.status === 'Occupied' && activeVisit && (
                        <p className="text-xs font-bold text-slate-800 mt-1.5">
                          {formatMoney(activeVisit.totalAmount)}
                        </p>
                      )}
                      {canQuickClean && (
                        <button
                          type="button"
                          onClick={() => handleMarkTableClean(table)}
                          disabled={updatingTableId === table._id}
                          className="mt-2 w-full py-1 px-2 rounded-lg bg-white hover:bg-emerald-600 hover:text-white text-slate-700 border border-slate-200 text-[11px] font-semibold transition inline-flex items-center justify-center gap-1 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {updatingTableId === table._id && <LoadingSpinner className="w-3 h-3" />}
                          {updatingTableId === table._id ? 'Saving...' : 'Mark Clean'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Bottom Insights Row: Recent Bills + Shop Pulse */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Recent Bills Today */}
        <div className="xl:col-span-7 bg-white rounded-2xl border border-slate-200/80 shadow-sm p-6">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div>
              <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
                <Receipt className="w-4 h-4 text-emerald-600" />
                Recent Bills (Today)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Latest settled tables and invoice totals
              </p>
            </div>
            <Link
              href="/dashboard/reports"
              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800"
            >
              View All Reports
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {loading ? (
            <div className="space-y-2.5">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-12 rounded-xl bg-slate-100 animate-pulse" />
              ))}
            </div>
          ) : todayBills.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-8 text-center">
              <p className="text-sm font-semibold text-slate-700">No bills generated today</p>
              <p className="text-xs text-slate-500 mt-1">
                Finalized table bills from Live Orders will be listed here.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase text-slate-400">
                    <th className="pb-2.5 font-semibold">Bill #</th>
                    <th className="pb-2.5 font-semibold">Table</th>
                    <th className="pb-2.5 font-semibold">Items</th>
                    <th className="pb-2.5 font-semibold">Time</th>
                    <th className="pb-2.5 font-semibold text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {todayBills.slice(0, 5).map((bill) => (
                    <tr key={bill._id} className="hover:bg-slate-50/80 transition">
                      <td className="py-3 font-mono text-xs font-semibold text-slate-700">
                        {bill.billNumber}
                      </td>
                      <td className="py-3 font-medium text-slate-800">{bill.tableName}</td>
                      <td className="py-3 text-slate-500">{bill.itemCount}</td>
                      <td className="py-3 text-xs text-slate-500">
                        {new Date(bill.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                      <td className="py-3 font-bold text-emerald-700 text-right">
                        {formatMoney(bill.total)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Shop Pulse: Kitchen vs Ready-Made Mix & Team */}
        <div className="xl:col-span-5 bg-white rounded-2xl border border-slate-200/80 shadow-sm p-6 flex flex-col justify-between gap-6">
          {/* Category Mix */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
                <ChefHat className="w-4 h-4 text-orange-500" />
                7-Day Sales Mix
              </h3>
              <span className="text-xs text-slate-400 font-medium">Kitchen vs Ready-Made</span>
            </div>

            <div className="w-full h-3 rounded-full bg-slate-100 overflow-hidden flex">
              <div
                className="bg-orange-500 h-full transition-all duration-500"
                style={{ width: `${categoryMix.kitchenPct}%` }}
              />
              <div
                className="bg-sky-500 h-full transition-all duration-500"
                style={{ width: `${categoryMix.readyPct}%` }}
              />
            </div>

            <div className="grid grid-cols-2 gap-3 mt-3">
              <div className="p-3 rounded-xl bg-orange-50/70 border border-orange-100">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-orange-800">
                  <span className="w-2 h-2 rounded-full bg-orange-500" />
                  Kitchen ({categoryMix.kitchenPct}%)
                </div>
                <p className="text-sm font-bold text-slate-900 mt-1">
                  {formatMoney(categoryMix.kitchenRev)}
                </p>
                <p className="text-[11px] text-slate-500">{categoryMix.kitchenQty} items sold</p>
              </div>

              <div className="p-3 rounded-xl bg-sky-50/70 border border-sky-100">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-sky-800">
                  <span className="w-2 h-2 rounded-full bg-sky-500" />
                  Ready-Made ({categoryMix.readyPct}%)
                </div>
                <p className="text-sm font-bold text-slate-900 mt-1">
                  {formatMoney(categoryMix.readyMadeRev)}
                </p>
                <p className="text-[11px] text-slate-500">{categoryMix.readyMadeQty} items sold</p>
              </div>
            </div>
          </div>

          {/* Active Staff Summary */}
          <div className="pt-4 border-t border-slate-100">
            <div className="flex items-center justify-between mb-3">
              <h4 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <Users className="w-4 h-4 text-indigo-600" />
                Team Accounts ({staffList.length})
              </h4>
              <Link
                href="/dashboard/users"
                className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800"
              >
                Manage Users
                <ArrowUpRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
              <div className="p-2.5 rounded-xl bg-purple-50 border border-purple-100">
                <p className="text-lg font-bold text-purple-800">{staffBreakdown.Admin}</p>
                <p className="text-[11px] font-semibold text-purple-600">Admins</p>
              </div>
              <div className="p-2.5 rounded-xl bg-blue-50 border border-blue-100">
                <p className="text-lg font-bold text-blue-800">{staffBreakdown.Waiter}</p>
                <p className="text-[11px] font-semibold text-blue-600">Waiters</p>
              </div>
              <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-100">
                <p className="text-lg font-bold text-emerald-800">{staffBreakdown.Reception}</p>
                <p className="text-[11px] font-semibold text-emerald-600">Reception</p>
              </div>
              <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-100">
                <p className="text-lg font-bold text-amber-800">{staffBreakdown.Kitchen}</p>
                <p className="text-[11px] font-semibold text-amber-600">Kitchen</p>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
