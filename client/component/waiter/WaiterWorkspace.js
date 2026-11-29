'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import api from '@/utils/api';
import { toast } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import {
  FiBell,
  FiGrid,
  FiCheck,
  FiRefreshCw,
  FiUnlock,
  FiLock,
  FiPlus,
  FiMinus,
  FiShoppingBag,
  FiX,
  FiSearch,
  FiList,
  FiClock,
  FiTrash2,
  FiAlertTriangle,
} from 'react-icons/fi';
import { useSocket, useRealtimeFallback } from '@/context/SocketContext';
import LoadingSpinner from '@/component/LoadingSpinner';

const ORDER_STATUS_BADGE = {
  Pending: 'bg-sky-100 text-sky-800 border-sky-200',
  Cooking: 'bg-amber-100 text-amber-800 border-amber-200',
  Ready: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  Served: 'bg-violet-100 text-violet-800 border-violet-200',
  Completed: 'bg-slate-100 text-slate-600 border-slate-200',
};

const TABLE_CARD_STATUS = {
  Blocked: {
    bar: 'bg-rose-500',
    badge: 'bg-rose-100 text-rose-800 border-rose-200',
    dot: 'bg-rose-500',
    text: 'text-rose-700',
    border: 'border-slate-200/90 hover:border-rose-300',
  },
  Clean: {
    bar: 'bg-emerald-500',
    badge: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    dot: 'bg-emerald-500',
    text: 'text-emerald-700',
    border: 'border-slate-200/90 hover:border-emerald-300',
  },
  Occupied: {
    bar: 'bg-sky-500',
    badge: 'bg-sky-100 text-sky-800 border-sky-200',
    dot: 'bg-sky-500',
    text: 'text-slate-900',
    border: 'border-sky-200 hover:border-sky-300',
  },
  Dirty: {
    bar: 'bg-amber-500',
    badge: 'bg-amber-100 text-amber-800 border-amber-200',
    dot: 'bg-amber-500',
    text: 'text-amber-700',
    border: 'border-slate-200/90 hover:border-amber-300',
  },
};

/**
 * Aggregate ordered items across all orders in an active table visit.
 */
function aggregateVisitItems(orders = []) {
  const map = new Map();
  for (const order of orders) {
    for (const item of order.items || []) {
      const key = item.menuItem?._id || item.menuItem || item.name;
      const existing = map.get(key);
      if (existing) {
        existing.quantity += item.quantity || 0;
        existing.subtotal += (item.price || 0) * (item.quantity || 0);
      } else {
        map.set(key, {
          key,
          name: item.name,
          price: item.price || 0,
          quantity: item.quantity || 0,
          subtotal: (item.price || 0) * (item.quantity || 0),
        });
      }
    }
  }
  return Array.from(map.values());
}

/**
 * Shared Waiter Operations Workspace used by both /waiter and /dashboard/waiter.
 */
export default function WaiterWorkspace({ embedded = false }) {
  const [tables, setTables] = useState([]);
  const [readyOrders, setReadyOrders] = useState([]);
  const [activeByTable, setActiveByTable] = useState({});
  const [menu, setMenu] = useState([]);
  const [tableStatusFilter, setTableStatusFilter] = useState('All');

  // Modal state for inspecting table details & placing backup orders
  const [selectedTableId, setSelectedTableId] = useState(null);
  const [modalTab, setModalTab] = useState('details'); // 'details' | 'add'
  const [waiterCart, setWaiterCart] = useState({}); // { menuItemId: quantity }
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false);

  // Wrong Order confirmation modal state
  const [wrongTarget, setWrongTarget] = useState(null);
  const [wrongReason, setWrongReason] = useState('');
  const [isMarkingWrong, setIsMarkingWrong] = useState(false);

  // Action loading states
  const [refreshing, setRefreshing] = useState(false);
  const [servingOrderId, setServingOrderId] = useState(null);
  const [updatingTableId, setUpdatingTableId] = useState(null);
  const [cancellingItemKey, setCancellingItemKey] = useState(null);

  const socket = useSocket();

  // ===============================
  // FETCH DATA
  // ===============================
  const fetchInitialData = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    try {
      const [tablesRes, ordersRes] = await Promise.all([
        api.get('/tables'),
        api.get('/orders', { params: { status: 'Ready' } }),
      ]);

      const loadedTables = tablesRes.data || [];
      setTables(loadedTables);
      setReadyOrders(ordersRes.data || []);

      const [activeResult, menuResult] = await Promise.allSettled([
        api.get('/orders/active-by-table'),
        api.get('/menu'),
      ]);

      if (menuResult.status === 'fulfilled') {
        setMenu(menuResult.value.data || []);
      }

      if (activeResult.status === 'fulfilled') {
        setActiveByTable(activeResult.value.data || {});
      } else {
        const occupiedTables = loadedTables.filter((t) => t.status === 'Occupied');
        const perTableResults = await Promise.allSettled(
          occupiedTables.map((t) => api.get(`/orders/table/${t._id}/active`))
        );
        const fallbackMap = {};
        occupiedTables.forEach((t, idx) => {
          const res = perTableResults[idx];
          if (res.status === 'fulfilled' && res.value.data?.orders?.length) {
            const orders = res.value.data.orders;
            const totalAmount = orders.reduce((s, o) => s + (o.totalAmount || 0), 0);
            const totalItems = orders.reduce(
              (s, o) => s + (o.items || []).reduce((iSum, it) => iSum + (it.quantity || 0), 0),
              0
            );
            fallbackMap[t._id] = {
              visit: res.value.data.visit,
              orders,
              totalAmount,
              totalItems,
            };
          }
        });
        setActiveByTable(fallbackMap);
      }
    } catch (err) {
      console.error(err);
      toast.error('Failed to load waiter dashboard');
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchInitialData();
  }, [fetchInitialData]);

  useRealtimeFallback(() => fetchInitialData(false), 4000);

  // ===============================
  // SOCKET EVENTS
  // ===============================
  useEffect(() => {
    if (!socket) return;

    const handleOrderUpdate = (order) => {
      if (order.status === 'Ready') {
        setReadyOrders((prev) =>
          prev.some((o) => o._id === order._id) ? prev : [order, ...prev]
        );
      } else {
        setReadyOrders((prev) => prev.filter((o) => o._id !== order._id));
      }
      fetchInitialData();
    };

    const handleTableUpdate = () => {
      fetchInitialData();
    };

    const handleNewOrder = () => {
      fetchInitialData();
    };

    const handleOrderUpdated = () => {
      fetchInitialData();
    };

    const handleOrderCancelled = ({ orderId }) => {
      setReadyOrders((prev) => prev.filter((o) => o._id !== orderId));
      fetchInitialData();
    };

    socket.on('order_status_update', handleOrderUpdate);
    socket.on('table_status_update', handleTableUpdate);
    socket.on('new_order', handleNewOrder);
    socket.on('order_updated', handleOrderUpdated);
    socket.on('order_cancelled', handleOrderCancelled);

    return () => {
      socket.off('order_status_update', handleOrderUpdate);
      socket.off('table_status_update', handleTableUpdate);
      socket.off('new_order', handleNewOrder);
      socket.off('order_updated', handleOrderUpdated);
      socket.off('order_cancelled', handleOrderCancelled);
    };
  }, [socket, fetchInitialData]);

  // ===============================
  // ACTIONS
  // ===============================
  const updateTableStatus = async (tableId, status) => {
    setUpdatingTableId(tableId);
    try {
      await api.put(`/tables/${tableId}`, { status });
      toast.success(`Table marked as ${status}`);
      await fetchInitialData();
    } catch (err) {
      toast.error('Failed to update table');
    } finally {
      setUpdatingTableId(null);
    }
  };

  const markOrderServed = async (orderId) => {
    setServingOrderId(orderId);
    try {
      await api.put(`/orders/${orderId}/serve`);
      toast.success('Order served');
      await fetchInitialData();
    } catch (err) {
      toast.error('Failed to serve order');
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
      await fetchInitialData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Cannot cancel this item');
      await fetchInitialData();
    } finally {
      setCancellingItemKey(null);
    }
  };

  const canMarkWrongOrderItem = (order) => {
    if (!order || order.status === 'Completed') return false;
    if (order.status === 'Cooking' || order.status === 'Served') return true;
    return order.orderType !== 'Ready-Made' && order.status === 'Ready';
  };

  const openWrongOrderModal = (order, item) => {
    setWrongTarget({
      orderId: order._id,
      itemId: item._id,
      itemName: item.name,
      quantity: item.quantity,
      status: order.status,
    });
    setWrongReason('');
  };

  const confirmMarkWrongOrder = async (e) => {
    e.preventDefault();
    if (!wrongTarget) return;
    setIsMarkingWrong(true);
    try {
      await api.post(`/orders/${wrongTarget.orderId}/items/${wrongTarget.itemId}/wrong`, {
        reason: wrongReason.trim() || 'Wrong order taken by waiter',
      });
      toast.success(`"${wrongTarget.itemName}" marked as wrong order & removed from bill`);
      setWrongTarget(null);
      setWrongReason('');
      await fetchInitialData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to mark wrong order');
    } finally {
      setIsMarkingWrong(false);
    }
  };

  // ===============================
  // TABLE MODAL & BACKUP ORDERING
  // ===============================
  const openTableModal = (table, initialTab) => {
    const hasOrders = (activeByTable[table._id]?.orders?.length || 0) > 0;
    setSelectedTableId(table._id);
    setModalTab(initialTab || (hasOrders ? 'details' : 'add'));
    setWaiterCart({});
    setSearchQuery('');
    setSelectedCategory('All');
  };

  const closeTableModal = () => {
    setSelectedTableId(null);
    setWaiterCart({});
  };

  const addToWaiterCart = (itemId) => {
    setWaiterCart((prev) => ({ ...prev, [itemId]: (prev[itemId] || 0) + 1 }));
  };

  const removeFromWaiterCart = (itemId) => {
    setWaiterCart((prev) => {
      const nextQty = (prev[itemId] || 0) - 1;
      if (nextQty <= 0) {
        const next = { ...prev };
        delete next[itemId];
        return next;
      }
      return { ...prev, [itemId]: nextQty };
    });
  };

  const waiterCartCount = useMemo(
    () => Object.values(waiterCart).reduce((sum, qty) => sum + qty, 0),
    [waiterCart]
  );

  const waiterCartTotal = useMemo(
    () =>
      Object.entries(waiterCart).reduce((sum, [itemId, qty]) => {
        const item = menu.find((m) => m._id === itemId);
        return sum + (item ? item.price * qty : 0);
      }, 0),
    [waiterCart, menu]
  );

  const selectedTable = useMemo(
    () => tables.find((t) => t._id === selectedTableId) || null,
    [tables, selectedTableId]
  );

  const handlePlaceWaiterOrder = async () => {
    if (!selectedTableId || waiterCartCount === 0) return;
    setIsSubmittingOrder(true);

    const orderItems = Object.entries(waiterCart)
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
        tableId: selectedTableId,
        items: orderItems,
        totalAmount: waiterCartTotal,
      });
      toast.success(`Order added for ${selectedTable?.name || 'table'}!`);
      setWaiterCart({});
      setModalTab('details');
      await fetchInitialData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to place order for table');
    } finally {
      setIsSubmittingOrder(false);
    }
  };

  const selectedTableSession = selectedTableId ? activeByTable[selectedTableId] : null;
  const selectedTableOrders = selectedTableSession?.orders || [];
  const aggregatedItems = useMemo(
    () => aggregateVisitItems(selectedTableOrders),
    [selectedTableOrders]
  );

  const categories = useMemo(() => {
    const cats = new Set(menu.map((item) => item.category).filter(Boolean));
    return ['All', ...Array.from(cats)];
  }, [menu]);

  const filteredMenu = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return menu.filter((item) => {
      if (item.isAvailable === false) return false;
      const matchesCategory = selectedCategory === 'All' || item.category === selectedCategory;
      const matchesQuery =
        !query ||
        item.name?.toLowerCase().includes(query) ||
        item.description?.toLowerCase().includes(query);
      return matchesCategory && matchesQuery;
    });
  }, [menu, selectedCategory, searchQuery]);

  const tableCounts = useMemo(() => {
    const counts = { All: tables.length, Occupied: 0, Clean: 0, Dirty: 0, Blocked: 0 };
    for (const t of tables) {
      if (counts[t.status] !== undefined) counts[t.status] += 1;
    }
    return counts;
  }, [tables]);

  const filteredTables = useMemo(() => {
    if (tableStatusFilter === 'All') return tables;
    return tables.filter((t) => t.status === tableStatusFilter);
  }, [tables, tableStatusFilter]);

  const activeRunningTotal = useMemo(
    () =>
      Object.values(activeByTable).reduce(
        (sum, entry) => sum + (Number(entry?.totalAmount) || 0),
        0
      ),
    [activeByTable]
  );

  // ===============================
  // UI
  // ===============================
  return (
    <div className={embedded ? 'space-y-6 pb-8 font-sans' : 'min-h-screen bg-slate-50 p-4 sm:p-6 space-y-6 font-sans'}>
      {/* Hero Header */}
      <header className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-slate-800 to-emerald-950 text-white p-6 sm:p-8 shadow-lg">
        <div className="absolute -right-16 -top-16 w-60 h-60 bg-emerald-500/20 rounded-full blur-3xl pointer-events-none" />
        <div className="relative flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-xs font-semibold text-emerald-300 mb-3">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              Floor &amp; Service Desk
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Waiter Operations</h1>
            <p className="text-slate-300 text-sm mt-1">
              Serve ready items, manage table turns, and place orders directly for guests.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="px-3.5 py-2 rounded-xl bg-amber-500/20 border border-amber-400/30 text-xs">
              <span className="text-amber-200">Ready Pickup</span>{' '}
              <span className="font-bold text-amber-300 ml-1">{readyOrders.length}</span>
            </div>
            <div className="px-3.5 py-2 rounded-xl bg-sky-500/20 border border-sky-400/30 text-xs">
              <span className="text-sky-200">Occupied</span>{' '}
              <span className="font-bold text-sky-300 ml-1">{tableCounts.Occupied}</span>
            </div>
            <div className="px-3.5 py-2 rounded-xl bg-white/10 border border-white/15 text-xs">
              <span className="text-slate-300">Active Total</span>{' '}
              <span className="font-bold text-emerald-300 ml-1">
                ₹{activeRunningTotal.toFixed(2)}
              </span>
            </div>
            <button
              type="button"
              onClick={() => fetchInitialData(true)}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 bg-white/10 hover:bg-white/20 border border-white/15 text-white px-3.5 py-2 rounded-xl text-xs font-semibold transition disabled:opacity-60"
            >
              <FiRefreshCw className={refreshing ? 'animate-spin' : ''} size={13} />
              {refreshing ? 'Refreshing...' : 'Refresh'}
            </button>
          </div>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* READY ORDERS & COUNTER PICKUP */}
        <section className="lg:col-span-4 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold flex items-center gap-2 text-slate-900">
              <span className="p-2 rounded-xl bg-amber-50 text-amber-600">
                <FiBell size={16} />
              </span>
              Ready &amp; Pickup
            </h2>
            <span className="px-2.5 py-0.5 rounded-full bg-slate-900 text-white text-xs font-bold">
              {readyOrders.length}
            </span>
          </div>

          {readyOrders.length ? (
            <div className="space-y-3.5">
              {readyOrders.map((order) => {
                const isReadyMade = order.orderType === 'Ready-Made';
                return (
                  <div
                    key={order._id}
                    className={`bg-white p-4 rounded-2xl shadow-sm border transition ${
                      isReadyMade
                        ? 'border-indigo-200 ring-1 ring-indigo-100'
                        : 'border-emerald-200/80'
                    }`}
                  >
                    <div className="flex justify-between items-start gap-2 mb-2.5">
                      <div>
                        <h3 className="font-bold text-slate-900 text-base">
                          {order.tableId?.name}
                        </h3>
                        <span
                          className={`inline-block text-[11px] font-semibold px-2.5 py-0.5 rounded-full mt-1 ${
                            isReadyMade
                              ? 'bg-indigo-100 text-indigo-800'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {isReadyMade ? 'Reception / Counter Pickup' : 'Kitchen Ready'}
                        </span>
                      </div>
                      <span className="text-xs text-slate-400 font-medium">
                        {new Date(order.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>

                    {isReadyMade && (
                      <p className="text-xs text-indigo-700 bg-indigo-50/80 border border-indigo-100 rounded-xl px-3 py-2 mb-2.5">
                        Collect from reception/counter and deliver to table.
                      </p>
                    )}

                    <ul className="text-sm my-2.5 space-y-1.5 bg-slate-50 rounded-xl p-3 border border-slate-100">
                      {order.items.map((item, idx) => (
                        <li key={item._id || idx} className="flex justify-between items-center text-slate-700">
                          <span className="truncate pr-2">{item.name}</span>
                          <span className="font-bold text-xs bg-white px-2 py-0.5 rounded-md border border-slate-200 text-slate-900">
                            ×{item.quantity}
                          </span>
                        </li>
                      ))}
                    </ul>

                    <div className="mt-3 flex gap-2">
                      <button
                        type="button"
                        onClick={() => markOrderServed(order._id)}
                        disabled={servingOrderId === order._id}
                        className={`flex-1 text-white py-2.5 rounded-xl flex items-center justify-center gap-1.5 text-xs font-semibold transition shadow-xs disabled:opacity-50 disabled:cursor-not-allowed ${
                          isReadyMade
                            ? 'bg-indigo-600 hover:bg-indigo-700'
                            : 'bg-slate-900 hover:bg-emerald-700'
                        }`}
                      >
                        {servingOrderId === order._id ? (
                          <LoadingSpinner className="w-3.5 h-3.5" />
                        ) : (
                          <FiCheck size={14} />
                        )}
                        {servingOrderId === order._id ? 'Serving...' : 'Mark Served'}
                      </button>
                      {order.tableId?._id && (
                        <button
                          type="button"
                          onClick={() => {
                            const tableObj = tables.find((t) => t._id === order.tableId._id);
                            if (tableObj) openTableModal(tableObj, 'details');
                          }}
                          className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 text-xs font-semibold transition"
                          title="View order details or mark wrong order"
                        >
                          Details
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="bg-white p-8 rounded-2xl border border-dashed border-slate-200 text-center">
              <div className="w-11 h-11 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
                <FiBell size={20} />
              </div>
              <p className="text-sm font-semibold text-slate-700">No ready orders right now</p>
              <p className="text-xs text-slate-400 mt-1">
                Kitchen and counter pickups will pop up here as soon as they are ready.
              </p>
            </div>
          )}
        </section>

        {/* TABLE MANAGEMENT & ACTIVE TABLE ORDERS */}
        <section className="lg:col-span-8 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="text-base font-bold flex items-center gap-2 text-slate-900">
              <span className="p-2 rounded-xl bg-sky-50 text-sky-600">
                <FiGrid size={16} />
              </span>
              Tables &amp; Active Orders
            </h2>

            <div className="flex flex-wrap gap-1.5">
              {['All', 'Occupied', 'Clean', 'Dirty', 'Blocked'].map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setTableStatusFilter(status)}
                  className={`px-3 py-1 rounded-xl text-xs font-semibold transition ${
                    tableStatusFilter === status
                      ? 'bg-slate-900 text-white'
                      : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {status} ({tableCounts[status] ?? 0})
                </button>
              ))}
            </div>
          </div>

          {filteredTables.length === 0 ? (
            <div className="bg-white rounded-2xl border border-dashed border-slate-200 p-10 text-center">
              <p className="text-sm font-semibold text-slate-700">
                {tables.length === 0
                  ? 'No floor tables created yet'
                  : `No ${tableStatusFilter.toLowerCase()} tables`}
              </p>
              <p className="text-xs text-slate-400 mt-1">
                {tables.length === 0
                  ? 'Add tables in the Tables section to start taking guest orders.'
                  : 'Switch filter above to view other tables.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredTables.map((table) => {
                const styles = TABLE_CARD_STATUS[table.status] || TABLE_CARD_STATUS.Clean;
                const session = activeByTable[table._id];
                const orders = session?.orders || [];
                const tableItems = aggregateVisitItems(orders);
                const canOrder = table.status === 'Occupied' || table.status === 'Clean';

                return (
                  <div
                    key={table._id}
                    className={`bg-white rounded-2xl shadow-sm border overflow-hidden flex flex-col justify-between transition ${styles.border}`}
                  >
                    <div className={`h-1.5 w-full ${styles.bar}`} />

                    <div className="p-4 flex-1 flex flex-col justify-between">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <p className={`text-lg font-bold truncate ${styles.text}`}>
                            {table.name}
                          </p>
                          <span
                            className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full border shrink-0 ${styles.badge}`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${styles.dot}`} />
                            {table.status}
                          </span>
                        </div>

                        {/* Active Session Details & Ordered Items Preview */}
                        {orders.length > 0 ? (
                          <div className="mt-3 bg-sky-50/70 border border-sky-100 rounded-xl p-3 text-xs">
                            <div className="flex justify-between items-center font-bold text-slate-900 mb-2">
                              <span>
                                {orders.length} order{orders.length > 1 ? 's' : ''} &bull;{' '}
                                {session.totalItems} items
                              </span>
                              <span className="text-emerald-700">
                                ₹{(session.totalAmount || 0).toFixed(2)}
                              </span>
                            </div>
                            <ul className="space-y-1 text-slate-700">
                              {tableItems.slice(0, 3).map((item) => (
                                <li key={item.key} className="flex justify-between">
                                  <span className="truncate pr-2">{item.name}</span>
                                  <span className="font-semibold flex-shrink-0">
                                    ×{item.quantity}
                                  </span>
                                </li>
                              ))}
                              {tableItems.length > 3 && (
                                <li className="text-sky-700 font-semibold pt-0.5">
                                  +{tableItems.length - 3} more item(s)
                                </li>
                              )}
                            </ul>
                          </div>
                        ) : (
                          <p className="mt-3 text-xs text-slate-400">
                            {table.status === 'Occupied'
                              ? 'Occupied — no active orders yet'
                              : 'Ready for assignment'}
                          </p>
                        )}
                      </div>

                      <div className="mt-4 space-y-2 text-xs">
                        {canOrder && (
                          <button
                            type="button"
                            onClick={() => openTableModal(table)}
                            className="w-full bg-slate-900 hover:bg-emerald-700 text-white py-2.5 px-3 rounded-xl font-semibold flex items-center justify-center gap-1.5 transition"
                          >
                            {orders.length > 0 ? (
                              <>
                                <FiList size={13} /> Details &amp; Add Items
                              </>
                            ) : (
                              <>
                                <FiPlus size={13} /> Take Order
                              </>
                            )}
                          </button>
                        )}

                        {table.status === 'Blocked' && (
                          <button
                            type="button"
                            onClick={() => updateTableStatus(table._id, 'Clean')}
                            disabled={updatingTableId === table._id}
                            className="w-full bg-emerald-600 hover:bg-emerald-700 text-white py-2.5 rounded-xl font-semibold flex items-center justify-center gap-1.5 transition disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {updatingTableId === table._id ? (
                              <LoadingSpinner className="w-3.5 h-3.5" />
                            ) : (
                              <FiUnlock size={12} />
                            )}
                            {updatingTableId === table._id ? 'Unblocking...' : 'Unblock Table'}
                          </button>
                        )}

                        {table.status === 'Occupied' && (
                          <button
                            type="button"
                            onClick={() => updateTableStatus(table._id, 'Dirty')}
                            disabled={updatingTableId === table._id}
                            className="w-full bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 py-2 rounded-xl font-semibold flex items-center justify-center gap-1.5 transition disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {updatingTableId === table._id && <LoadingSpinner className="w-3.5 h-3.5" />}
                            {updatingTableId === table._id ? 'Updating...' : 'Mark Dirty'}
                          </button>
                        )}

                        {table.status === 'Dirty' && (
                          <button
                            type="button"
                            onClick={() => updateTableStatus(table._id, 'Clean')}
                            disabled={updatingTableId === table._id}
                            className="w-full bg-emerald-600 hover:bg-emerald-700 text-white py-2.5 rounded-xl font-semibold flex items-center justify-center gap-1.5 transition disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {updatingTableId === table._id ? (
                              <LoadingSpinner className="w-3.5 h-3.5" />
                            ) : (
                              <FiRefreshCw size={12} />
                            )}
                            {updatingTableId === table._id ? 'Updating...' : 'Mark Clean'}
                          </button>
                        )}

                        {table.status === 'Clean' && (
                          <button
                            type="button"
                            onClick={() => updateTableStatus(table._id, 'Blocked')}
                            disabled={updatingTableId === table._id}
                            className="w-full bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 py-2 rounded-xl font-semibold flex items-center justify-center gap-1.5 transition disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {updatingTableId === table._id ? (
                              <LoadingSpinner className="w-3.5 h-3.5" />
                            ) : (
                              <FiLock size={12} />
                            )}
                            {updatingTableId === table._id ? 'Blocking...' : 'Block Table'}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* TABLE DETAILS & BACKUP ORDER FORM MODAL */}
      {selectedTable && (
        <div className="fixed inset-0 bg-slate-900/65 backdrop-blur-xs z-50 flex items-center justify-center p-2 sm:p-4">
          <div className="bg-white w-full max-w-3xl max-h-[92vh] rounded-3xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden animate-fade-in-up">
            {/* Modal Header */}
            <div className="p-5 sm:p-6 bg-gradient-to-r from-slate-900 to-slate-800 text-white flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h2 className="text-xl sm:text-2xl font-bold">{selectedTable.name}</h2>
                  <span
                    className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${
                      (TABLE_CARD_STATUS[selectedTable.status] || TABLE_CARD_STATUS.Clean).badge
                    }`}
                  >
                    {selectedTable.status}
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-slate-300 mt-1.5 flex flex-wrap items-center gap-2">
                  <span>
                    {selectedTableOrders.length} active order
                    {selectedTableOrders.length !== 1 ? 's' : ''}
                  </span>
                  <span>&bull;</span>
                  <span className="font-semibold text-emerald-300">
                    Running Total: ₹{(selectedTableSession?.totalAmount || 0).toFixed(2)}
                  </span>
                  {selectedTableSession?.visit?.createdAt && (
                    <>
                      <span>&bull;</span>
                      <span className="inline-flex items-center gap-1 text-slate-300">
                        <FiClock size={12} /> Started{' '}
                        {new Date(selectedTableSession.visit.createdAt).toLocaleTimeString([], {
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
                aria-label="Close modal"
              >
                <FiX size={20} />
              </button>
            </div>

            {/* Modal Tabs */}
            <div className="flex gap-2 border-b border-slate-200 bg-slate-50 px-5 py-2.5">
              <button
                type="button"
                onClick={() => setModalTab('details')}
                className={`py-2 px-4 rounded-xl text-xs sm:text-sm font-semibold transition flex items-center gap-2 ${
                  modalTab === 'details'
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-200/70'
                }`}
              >
                <FiList size={15} />
                Ordered Items ({selectedTableOrders.length})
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
                  <FiPlus size={15} />
                  Order Form
                  {waiterCartCount > 0 && (
                    <span
                      className={`text-[11px] px-1.5 py-0.5 rounded-full font-bold ${
                        modalTab === 'add'
                          ? 'bg-white text-emerald-700'
                          : 'bg-emerald-600 text-white'
                      }`}
                    >
                      {waiterCartCount}
                    </span>
                  )}
                </button>
              )}
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5 bg-white">
              {modalTab === 'details' ? (
                selectedTableOrders.length === 0 ? (
                  <div className="text-center py-12 rounded-2xl border border-dashed border-slate-200 bg-slate-50/70">
                    <p className="text-sm font-semibold text-slate-700 mb-1">
                      No items ordered for {selectedTable.name} yet
                    </p>
                    <p className="text-xs text-slate-500 mb-4">
                      Switch to the Order Form tab to add teas or snacks for this table.
                    </p>
                    <button
                      type="button"
                      onClick={() => setModalTab('add')}
                      className="bg-slate-900 hover:bg-emerald-700 text-white px-5 py-2.5 rounded-xl font-semibold text-xs inline-flex items-center gap-2 transition"
                    >
                      <FiPlus /> Open Order Form
                    </button>
                  </div>
                ) : (
                  <>
                    {/* Aggregated Summary */}
                    <div className="bg-emerald-50/60 border border-emerald-200/80 rounded-2xl p-4">
                      <div className="flex justify-between items-center mb-3">
                        <h3 className="font-bold text-xs text-emerald-950 uppercase tracking-wider">
                          All Ordered Items Summary
                        </h3>
                        <button
                          type="button"
                          onClick={() => setModalTab('add')}
                          className="bg-slate-900 hover:bg-emerald-700 text-white text-xs font-semibold px-3 py-1.5 rounded-xl flex items-center gap-1 transition"
                        >
                          <FiPlus size={13} /> Add More Items
                        </button>
                      </div>

                      <div className="space-y-1.5 text-sm">
                        {aggregatedItems.map((item) => (
                          <div
                            key={item.key}
                            className="flex justify-between items-center text-slate-800 py-1.5 border-b border-emerald-100 last:border-b-0"
                          >
                            <span>
                              {item.name}{' '}
                              <span className="text-slate-500 font-semibold">
                                ×{item.quantity}
                              </span>
                            </span>
                            <span className="font-semibold">₹{item.subtotal.toFixed(2)}</span>
                          </div>
                        ))}
                      </div>

                      <div className="mt-3 pt-2.5 border-t border-emerald-200 flex justify-between font-bold text-emerald-950">
                        <span>Total Ordered Subtotal</span>
                        <span>₹{(selectedTableSession?.totalAmount || 0).toFixed(2)}</span>
                      </div>
                    </div>

                    {/* Individual Order Breakdown */}
                    <div>
                      <h3 className="font-bold text-xs text-slate-500 uppercase tracking-wider mb-3">
                        Order History ({selectedTableOrders.length})
                      </h3>
                      <div className="space-y-3">
                        {selectedTableOrders.map((ord, idx) => (
                          <div
                            key={ord._id || idx}
                            className="bg-slate-50/80 border border-slate-200 rounded-2xl p-4"
                          >
                            <div className="flex flex-wrap justify-between items-center mb-2.5 gap-2">
                              <span className="text-xs font-semibold text-slate-500">
                                Order #{selectedTableOrders.length - idx} &bull;{' '}
                                {new Date(ord.createdAt).toLocaleTimeString([], {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                                {ord.orderedByName ? ` • By ${ord.orderedByName}` : ''}
                              </span>
                              <div className="flex items-center gap-2">
                                <span
                                  className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${
                                    ord.orderType === 'Ready-Made'
                                      ? 'bg-indigo-100 text-indigo-700'
                                      : 'bg-orange-100 text-orange-700'
                                  }`}
                                >
                                  {ord.orderType === 'Ready-Made' ? 'Counter' : 'Kitchen'}
                                </span>
                                <span
                                  className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
                                    ORDER_STATUS_BADGE[ord.status] ||
                                    'bg-slate-100 text-slate-700 border-slate-200'
                                  }`}
                                >
                                  {ord.status || 'Pending'}
                                </span>
                                {ord.status === 'Ready' && (
                                  <button
                                    type="button"
                                    onClick={() => markOrderServed(ord._id)}
                                    disabled={servingOrderId === ord._id}
                                    className="bg-slate-900 hover:bg-emerald-700 text-white text-[11px] font-semibold px-2.5 py-1 rounded-full flex items-center gap-1 transition disabled:opacity-50 disabled:cursor-not-allowed"
                                  >
                                    {servingOrderId === ord._id ? (
                                      <LoadingSpinner className="w-3 h-3" />
                                    ) : (
                                      <FiCheck size={11} />
                                    )}
                                    {servingOrderId === ord._id ? 'Serving...' : 'Serve'}
                                  </button>
                                )}
                              </div>
                            </div>

                            <div className="space-y-2 text-sm text-slate-700">
                              {(ord.items || []).map((it, i) => {
                                const cancelKey = `${ord._id}:${it._id}`;
                                const isCancelling = cancellingItemKey === cancelKey;
                                return (
                                <div key={it._id || i} className="flex items-center justify-between gap-2">
                                  <span className="truncate font-medium">
                                    {it.name} ×{it.quantity}
                                  </span>
                                  <div className="flex items-center gap-2 flex-shrink-0">
                                    <span className="font-semibold text-slate-900">
                                      ₹{((it.price || 0) * (it.quantity || 0)).toFixed(2)}
                                    </span>
                                    {canCancelOrderItem(ord) && it._id && (
                                      <button
                                        type="button"
                                        onClick={() => handleCancelOrderItem(ord._id, it._id)}
                                        disabled={isCancelling}
                                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 text-xs font-semibold transition disabled:opacity-50 disabled:cursor-not-allowed"
                                        title="Remove item from order"
                                      >
                                        {isCancelling ? (
                                          <LoadingSpinner className="w-3 h-3" />
                                        ) : (
                                          <FiTrash2 size={11} />
                                        )}
                                        {isCancelling ? 'Removing...' : 'Remove'}
                                      </button>
                                    )}
                                    {canMarkWrongOrderItem(ord) && it._id && (
                                      <button
                                        type="button"
                                        onClick={() => openWrongOrderModal(ord, it)}
                                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 text-xs font-semibold transition"
                                        title="Food is already cooked/served — mark as wrong order & exclude from bill"
                                      >
                                        <FiAlertTriangle size={11} /> Wrong Order
                                      </button>
                                    )}
                                  </div>
                                </div>
                                );
                              })}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </>
                )
              ) : (
                <>
                  {/* Search & Category Filter */}
                  <div className="space-y-3">
                    <div className="relative">
                      <FiSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search tea, snacks, or drinks..."
                        className="w-full pl-10 pr-9 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:bg-white focus:ring-2 focus:ring-emerald-500"
                      />
                      {searchQuery && (
                        <button
                          type="button"
                          onClick={() => setSearchQuery('')}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                        >
                          <FiX size={14} />
                        </button>
                      )}
                    </div>

                    <div className="flex gap-2 overflow-x-auto pb-1">
                      {categories.map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setSelectedCategory(cat)}
                          className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition ${
                            selectedCategory === cat
                              ? 'bg-slate-900 text-white'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                          }`}
                        >
                          {cat}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Menu Items List */}
                  {filteredMenu.length === 0 ? (
                    <div className="text-center py-10 rounded-2xl border border-dashed border-slate-200 bg-slate-50/70">
                      <p className="text-sm font-semibold text-slate-600">
                        No matching menu items found
                      </p>
                      <p className="text-xs text-slate-400 mt-1">
                        Try another category or make sure menu items are added and available.
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {filteredMenu.map((item) => {
                        const qty = waiterCart[item._id] || 0;
                        return (
                          <div
                            key={item._id}
                            className={`border rounded-2xl p-3 flex items-center justify-between gap-3 transition ${
                              qty > 0
                                ? 'border-emerald-400 bg-emerald-50/50 shadow-xs'
                                : 'border-slate-200 bg-white hover:border-slate-300'
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <img
                                src={item.image || 'https://via.placeholder.com/100'}
                                alt={item.name}
                                className="w-12 h-12 rounded-xl object-cover bg-slate-100 flex-shrink-0 border border-slate-100"
                              />
                              <div className="min-w-0">
                                <p className="font-bold text-sm text-slate-900 truncate">
                                  {item.name}
                                </p>
                                <div className="flex items-center gap-1.5 mt-0.5">
                                  <span className="text-xs font-semibold text-emerald-700">
                                    ₹{Number(item.price).toFixed(2)}
                                  </span>
                                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-medium">
                                    {item.itemType === 'Ready-Made' ? 'Counter' : 'Kitchen'}
                                  </span>
                                </div>
                              </div>
                            </div>

                            <div className="flex-shrink-0">
                              {qty === 0 ? (
                                <button
                                  type="button"
                                  onClick={() => addToWaiterCart(item._id)}
                                  className="px-3.5 py-1.5 bg-slate-900 hover:bg-emerald-700 text-white font-semibold text-xs rounded-xl transition"
                                >
                                  + Add
                                </button>
                              ) : (
                                <div className="flex items-center gap-1 bg-white border border-emerald-200 rounded-xl p-1 shadow-xs">
                                  <button
                                    type="button"
                                    onClick={() => removeFromWaiterCart(item._id)}
                                    className="p-1.5 text-slate-600 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
                                    aria-label={`Remove ${item.name}`}
                                  >
                                    <FiMinus size={12} />
                                  </button>
                                  <span className="font-bold text-slate-900 w-5 text-center text-xs">
                                    {qty}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => addToWaiterCart(item._id)}
                                    className="p-1.5 text-slate-600 hover:text-emerald-700 hover:bg-emerald-50 rounded-lg transition"
                                    aria-label={`Add ${item.name}`}
                                  >
                                    <FiPlus size={12} />
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Sticky Footer for Placing Waiter Order */}
            {waiterCartCount > 0 && (
              <div className="p-4 sm:px-6 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-4">
                <div>
                  <span className="text-xs font-medium text-slate-500">
                    {waiterCartCount} new item{waiterCartCount > 1 ? 's' : ''} for{' '}
                    {selectedTable.name}
                  </span>
                  <p className="font-bold text-lg text-slate-900">
                    ₹{waiterCartTotal.toFixed(2)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handlePlaceWaiterOrder}
                  disabled={isSubmittingOrder}
                  className="bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-400 text-white px-5 py-2.5 rounded-xl font-semibold text-sm flex items-center gap-2 transition shadow-sm disabled:cursor-not-allowed"
                >
                  {isSubmittingOrder ? <LoadingSpinner className="w-4 h-4" /> : <FiShoppingBag />}
                  {isSubmittingOrder ? 'Placing...' : `Place Order (${selectedTable.name})`}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* WRONG ORDER CONFIRMATION MODAL */}
      {wrongTarget && (
        <div className="fixed inset-0 bg-slate-900/65 backdrop-blur-xs z-[60] flex items-center justify-center p-4">
          <form
            onSubmit={confirmMarkWrongOrder}
            className="bg-white w-full max-w-md rounded-2xl shadow-2xl border border-slate-200 p-6 space-y-4 animate-fade-in-up"
          >
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-2xl bg-amber-100 text-amber-600 flex items-center justify-center flex-shrink-0">
                <FiAlertTriangle size={20} />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900">Mark as Wrong Order</h3>
                <p className="text-xs sm:text-sm text-slate-500 mt-1">
                  <strong className="text-slate-800">
                    {wrongTarget.itemName} ×{wrongTarget.quantity}
                  </strong>{' '}
                  is currently{' '}
                  <span className="font-semibold text-slate-700">{wrongTarget.status}</span>. It
                  will be removed from the customer&apos;s bill and logged in the Wrong Order
                  Report.
                </p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                Reason / Note (optional)
              </label>
              <input
                type="text"
                value={wrongReason}
                onChange={(e) => setWrongReason(e.target.value)}
                placeholder="e.g., Waiter entered wrong item"
                className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => !isMarkingWrong && setWrongTarget(null)}
                disabled={isMarkingWrong}
                className="px-4 py-2.5 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100 transition disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isMarkingWrong}
                className="px-5 py-2.5 rounded-xl text-sm font-semibold bg-amber-600 hover:bg-amber-700 text-white transition inline-flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isMarkingWrong && <LoadingSpinner className="w-4 h-4" />}
                {isMarkingWrong ? 'Saving...' : 'Confirm Wrong Order'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
