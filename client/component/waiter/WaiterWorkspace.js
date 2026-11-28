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
  FiAlertTriangle
} from 'react-icons/fi';
import { useSocket } from '@/context/SocketContext';

const ORDER_STATUS_BADGE = {
  Pending: 'bg-blue-100 text-blue-700',
  Cooking: 'bg-amber-100 text-amber-700',
  Ready: 'bg-emerald-100 text-emerald-700',
  Served: 'bg-purple-100 text-purple-700',
  Completed: 'bg-slate-100 text-slate-600'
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
          subtotal: (item.price || 0) * (item.quantity || 0)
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

  // Modal state for inspecting table details & placing backup orders
  const [selectedTableId, setSelectedTableId] = useState(null);
  const [modalTab, setModalTab] = useState('details'); // 'details' | 'add'
  const [waiterCart, setWaiterCart] = useState({}); // { menuItemId: quantity }
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false);

  // Wrong Order confirmation modal state
  const [wrongTarget, setWrongTarget] = useState(null); // { orderId, itemId, itemName, quantity, status }
  const [wrongReason, setWrongReason] = useState('');
  const [isMarkingWrong, setIsMarkingWrong] = useState(false);

  const socket = useSocket();

  // ===============================
  // FETCH DATA
  // ===============================
  const fetchInitialData = useCallback(async () => {
    try {
      const [tablesRes, ordersRes] = await Promise.all([
        api.get('/tables'),
        api.get('/orders', { params: { status: 'Ready' } })
      ]);

      const loadedTables = tablesRes.data || [];
      setTables(loadedTables);
      setReadyOrders(ordersRes.data || []);

      // Fetch active visit orders per table and menu without failing core dashboard load
      const [activeResult, menuResult] = await Promise.allSettled([
        api.get('/orders/active-by-table'),
        api.get('/menu')
      ]);

      if (menuResult.status === 'fulfilled') {
        setMenu(menuResult.value.data || []);
      }

      if (activeResult.status === 'fulfilled') {
        setActiveByTable(activeResult.value.data || {});
      } else {
        // Fallback if backend server hasn't restarted to pick up /orders/active-by-table
        const occupiedTables = loadedTables.filter(t => t.status === 'Occupied');
        const perTableResults = await Promise.allSettled(
          occupiedTables.map(t => api.get(`/orders/table/${t._id}/active`))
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
              totalItems
            };
          }
        });
        setActiveByTable(fallbackMap);
      }
    } catch (err) {
      console.error(err);
      toast.error('Failed to load waiter dashboard');
    }
  }, []);

  useEffect(() => {
    fetchInitialData();
  }, [fetchInitialData]);

  // ===============================
  // SOCKET EVENTS
  // ===============================
  useEffect(() => {
    if (!socket) return;

    const handleOrderUpdate = (order) => {
      if (order.status === 'Ready') {
        setReadyOrders(prev =>
          prev.some(o => o._id === order._id) ? prev : [order, ...prev]
        );
      } else {
        setReadyOrders(prev => prev.filter(o => o._id !== order._id));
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
      setReadyOrders(prev => prev.filter(o => o._id !== orderId));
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
    try {
      await api.put(`/tables/${tableId}`, { status });
      toast.success(`Table marked as ${status}`);
      fetchInitialData();
    } catch (err) {
      toast.error('Failed to update table');
    }
  };

  const markOrderServed = async (orderId) => {
    try {
      await api.put(`/orders/${orderId}/serve`);
      toast.success('Order served');
      fetchInitialData();
    } catch (err) {
      toast.error('Failed to serve order');
    }
  };

  const canCancelOrderItem = (order) => {
    if (!order) return false;
    if (order.status === 'Served' || order.status === 'Completed') return false;
    if (order.orderType === 'Ready-Made') return true;
    return order.status === 'Pending';
  };

  const handleCancelOrderItem = async (orderId, itemId) => {
    try {
      await api.delete(`/orders/${orderId}/items/${itemId}`);
      toast.success('Item removed from order');
      fetchInitialData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Cannot cancel this item');
      fetchInitialData();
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
      status: order.status
    });
    setWrongReason('');
  };

  const confirmMarkWrongOrder = async (e) => {
    e.preventDefault();
    if (!wrongTarget) return;
    setIsMarkingWrong(true);
    try {
      await api.post(`/orders/${wrongTarget.orderId}/items/${wrongTarget.itemId}/wrong`, {
        reason: wrongReason.trim() || 'Wrong order taken by waiter'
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
    setWaiterCart(prev => ({ ...prev, [itemId]: (prev[itemId] || 0) + 1 }));
  };

  const removeFromWaiterCart = (itemId) => {
    setWaiterCart(prev => {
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
        const item = menu.find(m => m._id === itemId);
        return sum + (item ? item.price * qty : 0);
      }, 0),
    [waiterCart, menu]
  );

  const selectedTable = useMemo(
    () => tables.find(t => t._id === selectedTableId) || null,
    [tables, selectedTableId]
  );

  const handlePlaceWaiterOrder = async () => {
    if (!selectedTableId || waiterCartCount === 0) return;
    setIsSubmittingOrder(true);

    const orderItems = Object.entries(waiterCart)
      .map(([itemId, quantity]) => {
        const item = menu.find(m => m._id === itemId);
        if (!item) return null;
        return {
          menuItem: itemId,
          name: item.name,
          price: item.price,
          quantity,
          itemType: item.itemType
        };
      })
      .filter(Boolean);

    try {
      await api.post('/orders', {
        tableId: selectedTableId,
        items: orderItems,
        totalAmount: waiterCartTotal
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
    const cats = new Set(menu.map(item => item.category).filter(Boolean));
    return ['All', ...Array.from(cats)];
  }, [menu]);

  const filteredMenu = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return menu.filter(item => {
      if (item.isAvailable === false) return false;
      const matchesCategory = selectedCategory === 'All' || item.category === selectedCategory;
      const matchesQuery =
        !query ||
        item.name?.toLowerCase().includes(query) ||
        item.description?.toLowerCase().includes(query);
      return matchesCategory && matchesQuery;
    });
  }, [menu, selectedCategory, searchQuery]);

  // ===============================
  // STYLES
  // ===============================
  const getStatusStyles = (status) => {
    switch (status) {
      case 'Blocked':
        return { badge: 'bg-red-100 text-red-800', text: 'text-red-700' };
      case 'Clean':
        return { badge: 'bg-green-100 text-green-800', text: 'text-green-700' };
      case 'Occupied':
        return { badge: 'bg-blue-100 text-blue-800', text: 'text-blue-700' };
      case 'Dirty':
        return { badge: 'bg-amber-100 text-amber-800', text: 'text-amber-700' };
      default:
        return { badge: 'bg-slate-100 text-slate-800', text: 'text-slate-700' };
    }
  };

  // ===============================
  // UI
  // ===============================
  return (
    <div className={embedded ? 'font-sans' : 'min-h-screen bg-slate-50 p-4 sm:p-6 font-sans'}>
      <header className="mb-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-900">Waiter Operations</h1>
          <p className="text-slate-500">
            Control tables, serve ready orders, inspect table orders &amp; add items for guests
          </p>
        </div>
        <button
          onClick={fetchInitialData}
          className="self-start sm:self-auto inline-flex items-center gap-2 bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 px-4 py-2 rounded-lg text-sm font-semibold shadow-sm transition"
        >
          <FiRefreshCw size={14} /> Refresh
        </button>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* READY ORDERS & COUNTER PICKUP */}
        <section>
          <h2 className="text-xl font-bold flex items-center gap-2 mb-4 text-slate-800">
            <FiBell /> Ready &amp; Counter Pickup ({readyOrders.length})
          </h2>

          {readyOrders.length ? (
            readyOrders.map(order => {
              const isReadyMade = order.orderType === 'Ready-Made';
              return (
                <div
                  key={order._id}
                  className={`bg-white p-4 rounded-xl shadow-sm border mb-4 ${
                    isReadyMade ? 'border-indigo-300 ring-1 ring-indigo-100' : 'border-slate-200'
                  }`}
                >
                  <div className="flex justify-between items-start gap-2 mb-2">
                    <div>
                      <h3 className="font-bold text-blue-600 text-lg">
                        {order.tableId?.name}
                      </h3>
                      <span
                        className={`inline-block text-[11px] font-bold px-2 py-0.5 rounded-full mt-0.5 ${
                          isReadyMade
                            ? 'bg-indigo-100 text-indigo-800'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {isReadyMade ? 'Reception / Counter Pickup' : 'Kitchen Ready'}
                      </span>
                    </div>
                    <span className="text-xs text-slate-400">
                      {new Date(order.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>

                  {isReadyMade && (
                    <p className="text-xs text-indigo-700 bg-indigo-50 rounded-lg px-2.5 py-1.5 mb-2">
                      Collect from reception/counter and deliver to table.
                    </p>
                  )}

                  <ul className="text-sm my-2 space-y-1">
                    {order.items.map((item, idx) => (
                      <li key={item._id || idx} className="flex justify-between">
                        <span>{item.name}</span>
                        <strong>x{item.quantity}</strong>
                      </li>
                    ))}
                  </ul>

                  <div className="mt-2 flex gap-2">
                    <button
                      onClick={() => markOrderServed(order._id)}
                      className={`flex-1 text-white py-2 rounded-lg flex items-center justify-center gap-2 text-sm font-semibold transition ${
                        isReadyMade
                          ? 'bg-indigo-600 hover:bg-indigo-700'
                          : 'bg-slate-800 hover:bg-slate-900'
                      }`}
                    >
                      <FiCheck /> Mark Served
                    </button>
                    {order.tableId?._id && (
                      <button
                        onClick={() => {
                          const tableObj = tables.find(t => t._id === order.tableId._id);
                          if (tableObj) openTableModal(tableObj, 'details');
                        }}
                        className="px-3 py-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 text-xs font-semibold transition"
                        title="View order details or mark wrong order"
                      >
                        Details
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          ) : (
            <p className="text-slate-500 bg-white p-6 rounded-xl border border-slate-200 text-center">
              No ready orders
            </p>
          )}
        </section>

        {/* TABLE MANAGEMENT & ACTIVE TABLE ORDERS */}
        <section className="lg:col-span-2">
          <h2 className="text-xl font-bold flex items-center gap-2 mb-4 text-slate-800">
            <FiGrid /> Tables &amp; Active Orders
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {tables.map(table => {
              const styles = getStatusStyles(table.status);
              const session = activeByTable[table._id];
              const orders = session?.orders || [];
              const tableItems = aggregateVisitItems(orders);
              const canOrder = table.status === 'Occupied' || table.status === 'Clean';

              return (
                <div
                  key={table._id}
                  className={`bg-white p-4 rounded-xl shadow-sm border flex flex-col justify-between transition ${
                    table.status === 'Occupied' ? 'border-blue-200' : 'border-slate-200'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <p className={`text-xl font-bold ${styles.text}`}>
                        {table.name}
                      </p>
                      <span
                        className={`text-xs font-semibold px-2.5 py-1 rounded-full ${styles.badge}`}
                      >
                        {table.status}
                      </span>
                    </div>

                    {/* Active Session Details & Ordered Items Preview */}
                    {orders.length > 0 ? (
                      <div className="mt-3 bg-blue-50/70 border border-blue-100 rounded-lg p-2.5 text-xs">
                        <div className="flex justify-between items-center font-bold text-blue-950 mb-1.5">
                          <span>
                            {orders.length} order{orders.length > 1 ? 's' : ''} &bull; {session.totalItems} items
                          </span>
                          <span>₹{(session.totalAmount || 0).toFixed(2)}</span>
                        </div>
                        <ul className="space-y-1 text-slate-700">
                          {tableItems.slice(0, 3).map(item => (
                            <li key={item.key} className="flex justify-between">
                              <span className="truncate pr-2">{item.name}</span>
                              <span className="font-semibold flex-shrink-0">x{item.quantity}</span>
                            </li>
                          ))}
                          {tableItems.length > 3 && (
                            <li className="text-blue-600 font-medium">
                              +{tableItems.length - 3} more item(s)...
                            </li>
                          )}
                        </ul>
                      </div>
                    ) : (
                      <p className="mt-3 text-xs text-slate-400 italic">
                        {table.status === 'Occupied'
                          ? 'Occupied (no active orders found)'
                          : 'No active orders'}
                      </p>
                    )}
                  </div>

                  <div className="mt-4 space-y-2 text-xs">
                    {canOrder && (
                      <button
                        onClick={() => openTableModal(table)}
                        className="w-full bg-blue-600 hover:bg-blue-700 text-white py-2 px-3 rounded-lg font-semibold flex items-center justify-center gap-1.5 transition"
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
                        onClick={() => updateTableStatus(table._id, 'Clean')}
                        className="w-full bg-green-600 hover:bg-green-700 text-white py-2 rounded-lg font-semibold flex items-center justify-center gap-1 transition"
                      >
                        <FiUnlock size={12} /> Unblock Table
                      </button>
                    )}

                    {table.status === 'Occupied' && (
                      <button
                        onClick={() => updateTableStatus(table._id, 'Dirty')}
                        className="w-full bg-amber-500 hover:bg-amber-600 text-white py-2 rounded-lg font-semibold transition"
                      >
                        Mark Dirty
                      </button>
                    )}

                    {table.status === 'Dirty' && (
                      <button
                        onClick={() => updateTableStatus(table._id, 'Clean')}
                        className="w-full bg-green-500 hover:bg-green-600 text-white py-2 rounded-lg font-semibold flex items-center justify-center gap-1 transition"
                      >
                        <FiRefreshCw size={12} /> Mark Clean
                      </button>
                    )}

                    {table.status === 'Clean' && (
                      <button
                        onClick={() => updateTableStatus(table._id, 'Blocked')}
                        className="w-full bg-red-500 hover:bg-red-600 text-white py-2 rounded-lg font-semibold flex items-center justify-center gap-1 transition"
                      >
                        <FiLock size={12} /> Block Table
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* TABLE DETAILS & BACKUP ORDER MODAL */}
      {selectedTable && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-2 sm:p-4">
          <div className="bg-white w-full max-w-3xl max-h-[92vh] rounded-2xl shadow-2xl flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="p-4 sm:p-5 border-b border-slate-200 flex items-start justify-between gap-4 bg-slate-50">
              <div>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                    {selectedTable.name}
                  </h2>
                  <span
                    className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                      getStatusStyles(selectedTable.status).badge
                    }`}
                  >
                    {selectedTable.status}
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-slate-500 mt-1 flex flex-wrap items-center gap-2">
                  <span>
                    {selectedTableOrders.length} active order{selectedTableOrders.length !== 1 ? 's' : ''}
                  </span>
                  <span>&bull;</span>
                  <span className="font-semibold text-slate-700">
                    Running Total: ₹{(selectedTableSession?.totalAmount || 0).toFixed(2)}
                  </span>
                  {selectedTableSession?.visit?.createdAt && (
                    <>
                      <span>&bull;</span>
                      <span className="inline-flex items-center gap-1">
                        <FiClock size={12} /> Started{' '}
                        {new Date(selectedTableSession.visit.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit'
                        })}
                      </span>
                    </>
                  )}
                </p>
              </div>

              <button
                onClick={closeTableModal}
                className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-200 rounded-lg transition"
                aria-label="Close modal"
              >
                <FiX size={20} />
              </button>
            </div>

            {/* Modal Tabs */}
            <div className="flex border-b border-slate-200 bg-white px-4 sm:px-5">
              <button
                onClick={() => setModalTab('details')}
                className={`py-3 px-4 text-sm font-semibold border-b-2 transition flex items-center gap-2 ${
                  modalTab === 'details'
                    ? 'border-blue-600 text-blue-600'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <FiList size={15} />
                Ordered Items ({selectedTableOrders.length})
              </button>
              {(selectedTable.status === 'Clean' || selectedTable.status === 'Occupied') && (
                <button
                  onClick={() => setModalTab('add')}
                  className={`py-3 px-4 text-sm font-semibold border-b-2 transition flex items-center gap-2 ${
                    modalTab === 'add'
                      ? 'border-blue-600 text-blue-600'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <FiPlus size={15} />
                  Add Items
                  {waiterCartCount > 0 && (
                    <span className="bg-blue-600 text-white text-[11px] px-1.5 py-0.5 rounded-full">
                      {waiterCartCount}
                    </span>
                  )}
                </button>
              )}
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
              {modalTab === 'details' ? (
                selectedTableOrders.length === 0 ? (
                  <div className="text-center py-12">
                    <p className="text-slate-500 mb-4">
                      No items have been ordered for {selectedTable.name} yet.
                    </p>
                    <button
                      onClick={() => setModalTab('add')}
                      className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 rounded-xl font-semibold text-sm inline-flex items-center gap-2 transition"
                    >
                      <FiPlus /> Add Items for Customer
                    </button>
                  </div>
                ) : (
                  <>
                    {/* Aggregated Summary */}
                    <div className="bg-blue-50/60 border border-blue-200 rounded-xl p-4">
                      <div className="flex justify-between items-center mb-3">
                        <h3 className="font-bold text-sm text-blue-950 uppercase tracking-wide">
                          All Ordered Items Summary
                        </h3>
                        <button
                          onClick={() => setModalTab('add')}
                          className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold px-3 py-1.5 rounded-lg flex items-center gap-1 transition"
                        >
                          <FiPlus size={13} /> Add More Items
                        </button>
                      </div>

                      <div className="space-y-1.5 text-sm">
                        {aggregatedItems.map(item => (
                          <div
                            key={item.key}
                            className="flex justify-between items-center text-slate-800 py-1 border-b border-blue-100 last:border-b-0"
                          >
                            <span>
                              {item.name}{' '}
                              <span className="text-slate-500 font-semibold">x{item.quantity}</span>
                            </span>
                            <span className="font-semibold">₹{item.subtotal.toFixed(2)}</span>
                          </div>
                        ))}
                      </div>

                      <div className="mt-3 pt-2 border-t border-blue-200 flex justify-between font-bold text-blue-950">
                        <span>Total Ordered Subtotal</span>
                        <span>₹{(selectedTableSession?.totalAmount || 0).toFixed(2)}</span>
                      </div>
                    </div>

                    {/* Individual Order Breakdown */}
                    <div>
                      <h3 className="font-bold text-sm text-slate-700 uppercase tracking-wide mb-3">
                        Order History ({selectedTableOrders.length})
                      </h3>
                      <div className="space-y-3">
                        {selectedTableOrders.map((ord, idx) => (
                          <div
                            key={ord._id || idx}
                            className="bg-slate-50 border border-slate-200 rounded-xl p-3.5"
                          >
                            <div className="flex justify-between items-center mb-2 gap-2">
                              <span className="text-xs font-semibold text-slate-500">
                                Order #{selectedTableOrders.length - idx} &bull;{' '}
                                {new Date(ord.createdAt).toLocaleTimeString([], {
                                  hour: '2-digit',
                                  minute: '2-digit'
                                })}
                                {ord.orderedByName ? ` • By ${ord.orderedByName}` : ''}
                              </span>
                              <div className="flex items-center gap-2">
                                <span
                                  className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                                    ord.orderType === 'Ready-Made'
                                      ? 'bg-indigo-100 text-indigo-700'
                                      : 'bg-orange-100 text-orange-700'
                                  }`}
                                >
                                  {ord.orderType === 'Ready-Made' ? 'Counter' : 'Kitchen'}
                                </span>
                                <span
                                  className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                                    ORDER_STATUS_BADGE[ord.status] || 'bg-slate-100 text-slate-700'
                                  }`}
                                >
                                  {ord.status || 'Pending'}
                                </span>
                                {ord.status === 'Ready' && (
                                  <button
                                    onClick={() => markOrderServed(ord._id)}
                                    className="bg-slate-800 hover:bg-slate-900 text-white text-[11px] font-semibold px-2.5 py-0.5 rounded-full flex items-center gap-1 transition"
                                  >
                                    <FiCheck size={11} /> Serve
                                  </button>
                                )}
                              </div>
                            </div>

                            <div className="space-y-1.5 text-sm text-slate-700">
                              {(ord.items || []).map((it, i) => (
                                <div key={it._id || i} className="flex items-center justify-between gap-2">
                                  <span className="truncate">
                                    {it.name} x{it.quantity}
                                  </span>
                                  <div className="flex items-center gap-2 flex-shrink-0">
                                    <span className="font-medium">
                                      ₹{((it.price || 0) * (it.quantity || 0)).toFixed(2)}
                                    </span>
                                    {canCancelOrderItem(ord) && it._id && (
                                      <button
                                        onClick={() => handleCancelOrderItem(ord._id, it._id)}
                                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-50 hover:bg-rose-100 text-rose-600 text-xs font-semibold transition"
                                        title="Remove item from order"
                                      >
                                        <FiTrash2 size={11} /> Remove
                                      </button>
                                    )}
                                    {canMarkWrongOrderItem(ord) && it._id && (
                                      <button
                                        onClick={() => openWrongOrderModal(ord, it)}
                                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 text-xs font-semibold transition"
                                        title="Food is already cooked/served — mark as wrong order & exclude from bill"
                                      >
                                        <FiAlertTriangle size={11} /> Wrong Order
                                      </button>
                                    )}
                                  </div>
                                </div>
                              ))}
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
                      <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search menu items..."
                        className="w-full pl-9 pr-4 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>

                    <div className="flex gap-2 overflow-x-auto pb-1">
                      {categories.map(cat => (
                        <button
                          key={cat}
                          onClick={() => setSelectedCategory(cat)}
                          className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition ${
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
                    <p className="text-center text-slate-500 py-8 text-sm">
                      No matching menu items found.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {filteredMenu.map(item => {
                        const qty = waiterCart[item._id] || 0;
                        return (
                          <div
                            key={item._id}
                            className={`border rounded-xl p-3 flex items-center justify-between gap-3 transition ${
                              qty > 0 ? 'border-blue-400 bg-blue-50/40' : 'border-slate-200 bg-white'
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <img
                                src={item.image || 'https://via.placeholder.com/100'}
                                alt={item.name}
                                className="w-12 h-12 rounded-lg object-cover bg-slate-100 flex-shrink-0"
                              />
                              <div className="min-w-0">
                                <p className="font-bold text-sm text-slate-800 truncate">
                                  {item.name}
                                </p>
                                <p className="text-xs text-slate-500">
                                  {item.category} &bull; ₹{Number(item.price).toFixed(2)}
                                </p>
                              </div>
                            </div>

                            <div className="flex-shrink-0">
                              {qty === 0 ? (
                                <button
                                  onClick={() => addToWaiterCart(item._id)}
                                  className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-xs rounded-lg transition"
                                >
                                  + Add
                                </button>
                              ) : (
                                <div className="flex items-center gap-1.5 bg-slate-100 rounded-lg p-1">
                                  <button
                                    onClick={() => removeFromWaiterCart(item._id)}
                                    className="p-1 text-slate-600 hover:text-blue-600 hover:bg-white rounded transition"
                                    aria-label={`Remove ${item.name}`}
                                  >
                                    <FiMinus size={13} />
                                  </button>
                                  <span className="font-bold text-slate-800 w-5 text-center text-xs">
                                    {qty}
                                  </span>
                                  <button
                                    onClick={() => addToWaiterCart(item._id)}
                                    className="p-1 text-slate-600 hover:text-blue-600 hover:bg-white rounded transition"
                                    aria-label={`Add ${item.name}`}
                                  >
                                    <FiPlus size={13} />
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
              <div className="p-4 border-t border-slate-200 bg-white flex items-center justify-between gap-4">
                <div>
                  <span className="text-xs text-slate-500">
                    {waiterCartCount} new item{waiterCartCount > 1 ? 's' : ''} for {selectedTable.name}
                  </span>
                  <p className="font-bold text-lg text-slate-900">
                    ₹{waiterCartTotal.toFixed(2)}
                  </p>
                </div>
                <button
                  onClick={handlePlaceWaiterOrder}
                  disabled={isSubmittingOrder}
                  className="bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 text-white px-5 py-2.5 rounded-xl font-bold text-sm flex items-center gap-2 transition"
                >
                  <FiShoppingBag />
                  {isSubmittingOrder ? 'Placing...' : `Place Order (${selectedTable.name})`}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* WRONG ORDER CONFIRMATION MODAL */}
      {wrongTarget && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[60] flex items-center justify-center p-4">
          <form
            onSubmit={confirmMarkWrongOrder}
            className="bg-white w-full max-w-md rounded-2xl shadow-2xl p-6 space-y-4"
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center flex-shrink-0">
                <FiAlertTriangle size={20} />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900">Mark as Wrong Order</h3>
                <p className="text-sm text-slate-500 mt-0.5">
                  <strong>{wrongTarget.itemName} x{wrongTarget.quantity}</strong> is currently{' '}
                  <span className="font-semibold text-slate-700">{wrongTarget.status}</span>. It will be
                  removed from the customer&apos;s bill and logged in the Wrong Order Report.
                </p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-slate-500 mb-1.5">
                Reason / Note (optional)
              </label>
              <input
                type="text"
                value={wrongReason}
                onChange={(e) => setWrongReason(e.target.value)}
                placeholder="e.g., Waiter entered wrong item"
                className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => !isMarkingWrong && setWrongTarget(null)}
                className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100 transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isMarkingWrong}
                className="px-5 py-2 rounded-xl text-sm font-bold bg-amber-600 hover:bg-amber-700 text-white transition disabled:opacity-50"
              >
                {isMarkingWrong ? 'Saving...' : 'Confirm Wrong Order'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
