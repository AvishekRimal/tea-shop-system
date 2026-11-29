'use client';

import { useState, useEffect, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import api from '@/utils/api';
import {
  FiArrowLeft,
  FiPlus,
  FiMinus,
  FiShoppingBag,
  FiCheckCircle,
  FiLock,
  FiChevronDown,
  FiChevronUp,
  FiClock,
  FiList,
  FiTrash2
} from 'react-icons/fi';
import { toast, ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import { useSocket, useRealtimeFallback } from '@/context/SocketContext';
import LoadingSpinner from '@/component/LoadingSpinner';

export default function CustomerMenu() {
  const { id: tableId } = useParams();
  const router = useRouter();
  const socket = useSocket();

  const [menu, setMenu] = useState([]);
  const [table, setTable] = useState(null);
  const [cart, setCart] = useState({}); // Format: { itemId: quantity }
  const [activeOrders, setActiveOrders] = useState([]);
  const [showOrderHistory, setShowOrderHistory] = useState(false);
  const [showCartDetails, setShowCartDetails] = useState(false);
  const [cancellingItemKey, setCancellingItemKey] = useState(null);
  const [loading, setLoading] = useState(true);
  const [occupiedByOther, setOccupiedByOther] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [orderPlaced, setOrderPlaced] = useState(false);
  const [lastOrderTypes, setLastOrderTypes] = useState({ hasKitchen: false, hasReadyMade: false });

  // ===============================
  // FETCH TABLE, MENU & ACTIVE ORDERS
  // ===============================
  const syncTableAndOrders = useCallback(async ({ occupyIfClean = false } = {}) => {
    if (!tableId) return;
    try {
      const [tableRes, activeOrdersRes] = await Promise.all([
        api.get(`/tables/${tableId}`),
        api.get(`/orders/table/${tableId}/active`).catch(() => ({ data: { orders: [] } }))
      ]);

      let currentTable = tableRes.data;
      const savedTableId = localStorage.getItem('customer_table_id');

      // If table is Clean on initial entry (e.g. QR/link) or after unlock, occupy it automatically
      if (occupyIfClean && currentTable?.status === 'Clean') {
        try {
          const occupyRes = await api.post(`/tables/${tableId}/occupy`);
          currentTable = occupyRes.data?.table || { ...currentTable, status: 'Occupied' };
          localStorage.setItem('customer_table_id', tableId);
          if (currentTable?.name) localStorage.setItem('customer_table_name', currentTable.name);
          setOccupiedByOther(false);
        } catch (occupyErr) {
          if (occupyErr.response?.data?.table) {
            currentTable = occupyErr.response.data.table;
          }
        }
      }

      if (currentTable?.status === 'Occupied') {
        const latestSavedId = localStorage.getItem('customer_table_id');
        if (latestSavedId !== tableId) {
          setOccupiedByOther(true);
        } else {
          setOccupiedByOther(false);
          if (currentTable?.name) {
            localStorage.setItem('customer_table_name', currentTable.name);
          }
        }
      } else {
        setOccupiedByOther(false);
        if (savedTableId === tableId) {
          localStorage.removeItem('customer_table_id');
          localStorage.removeItem('customer_table_name');
        }
      }

      setTable(currentTable);
      setActiveOrders(activeOrdersRes.data?.orders || []);
    } catch (err) {
      console.error('Error syncing table data:', err);
    }
  }, [tableId]);

  const fetchTableAndMenu = useCallback(async () => {
    if (!tableId) return;
    try {
      const [menuRes] = await Promise.all([
        api.get('/menu'),
        syncTableAndOrders({ occupyIfClean: true })
      ]);

      setMenu(menuRes.data);
    } catch (err) {
      console.error('Error loading table data:', err);
      toast.error('Could not find that table. Redirecting home.');
      router.push('/');
    } finally {
      setLoading(false);
    }
  }, [tableId, router, syncTableAndOrders]);

  useEffect(() => {
    fetchTableAndMenu();
  }, [fetchTableAndMenu]);

  useRealtimeFallback(
    () =>
      syncTableAndOrders({
        occupyIfClean: table?.status === 'Blocked' || table?.status === 'Dirty'
      }),
    4000,
    !loading
  );

  // ===============================
  // REAL-TIME SOCKET LISTENERS
  // ===============================
  useEffect(() => {
    if (!socket || !tableId) return;

    // 1. Table status updates (e.g. Waiter unblocks or clears table)
    const handleTableStatusUpdate = ({ tableId: updatedId, status }) => {
      if (updatedId === tableId) {
        setTable(prev => {
          if (status === 'Clean' && (prev?.status === 'Blocked' || prev?.status === 'Dirty')) {
            toast.success('Table has been activated by waiter! You can now order.');
            syncTableAndOrders({ occupyIfClean: true });
          } else if (status === 'Clean' && prev?.status === 'Occupied') {
            localStorage.removeItem('customer_table_id');
            localStorage.removeItem('customer_table_name');
            toast.info('This table session has ended.');
          }
          return prev ? { ...prev, status } : null;
        });

        if (status === 'Dirty' || status === 'Blocked') {
          localStorage.removeItem('customer_table_id');
          localStorage.removeItem('customer_table_name');
          setOccupiedByOther(false);
          toast.info('This table session has ended.');
        }
      }
    };

    // 2. Order status updates (e.g. Cooking, Ready, Served)
    const handleOrderStatusUpdate = (updatedOrder) => {
      if (updatedOrder.status === 'Completed') {
        setActiveOrders(prev => prev.filter(ord => ord._id !== updatedOrder._id));
        return;
      }
      setActiveOrders(prev =>
        prev.map(ord => (ord._id === updatedOrder._id ? { ...ord, status: updatedOrder.status } : ord))
      );
    };

    // 3. New order placed for this table
    const handleNewOrder = (newOrder) => {
      if (newOrder.tableId?._id === tableId || newOrder.tableId === tableId) {
        setActiveOrders(prev => {
          if (prev.some(o => o._id === newOrder._id)) return prev;
          return [newOrder, ...prev];
        });
      }
    };

    // 4. Item removed from an order
    const handleOrderUpdated = (updatedOrder) => {
      const updatedTableId = updatedOrder.tableId?._id || updatedOrder.tableId;
      if (updatedTableId === tableId) {
        setActiveOrders(prev =>
          prev.map(ord => (ord._id === updatedOrder._id ? updatedOrder : ord))
        );
      }
    };

    // 5. Entire order cancelled (last item removed)
    const handleOrderCancelled = ({ orderId, tableId: cancelledTableId }) => {
      if (!cancelledTableId || cancelledTableId === tableId) {
        setActiveOrders(prev => prev.filter(ord => ord._id !== orderId));
      }
    };

    socket.on('table_status_update', handleTableStatusUpdate);
    socket.on('order_status_update', handleOrderStatusUpdate);
    socket.on('new_order', handleNewOrder);
    socket.on('order_updated', handleOrderUpdated);
    socket.on('order_cancelled', handleOrderCancelled);

    return () => {
      socket.off('table_status_update', handleTableStatusUpdate);
      socket.off('order_status_update', handleOrderStatusUpdate);
      socket.off('new_order', handleNewOrder);
      socket.off('order_updated', handleOrderUpdated);
      socket.off('order_cancelled', handleOrderCancelled);
    };
  }, [socket, tableId, syncTableAndOrders]);

  // ===============================
  // CART LOGIC
  // ===============================
  const addToCart = (itemId) => {
    setCart(prev => ({ ...prev, [itemId]: (prev[itemId] || 0) + 1 }));
  };

  const removeFromCart = (itemId) => {
    setCart(prev => {
      const newQuantity = (prev[itemId] || 0) - 1;
      if (newQuantity <= 0) {
        const newCart = { ...prev };
        delete newCart[itemId];
        return newCart;
      }
      return { ...prev, [itemId]: newQuantity };
    });
  };

  const deleteFromCart = (itemId) => {
    setCart(prev => {
      const newCart = { ...prev };
      delete newCart[itemId];
      return newCart;
    });
  };

  const canCancelOrderItem = (order) => {
    if (!order) return false;
    if (order.status === 'Served' || order.status === 'Completed') return false;
    if (order.orderType === 'Ready-Made') return true;
    return order.status === 'Pending';
  };

  const handleCancelOrderedItem = async (orderId, itemId) => {
    if (!orderId || !itemId) return;
    const key = `${orderId}:${itemId}`;
    setCancellingItemKey(key);
    try {
      const { data } = await api.delete(`/orders/${orderId}/items/${itemId}`);
      if (data.deleted) {
        setActiveOrders(prev => prev.filter(ord => ord._id !== orderId));
      } else if (data.order) {
        setActiveOrders(prev =>
          prev.map(ord => (ord._id === orderId ? data.order : ord))
        );
      }
      toast.success('Item removed from order');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Cannot cancel this item');
      fetchTableAndMenu();
    } finally {
      setCancellingItemKey(null);
    }
  };

  const getCartCount = () =>
    Object.values(cart).reduce((total, quantity) => total + quantity, 0);

  const getCartTotal = () => {
    return Object.entries(cart).reduce((total, [itemId, quantity]) => {
      const item = menu.find(i => i._id === itemId);
      return total + (item ? item.price * quantity : 0);
    }, 0);
  };

  // Grand total of already placed orders in this visit
  const totalOfActiveOrders = activeOrders.reduce(
    (sum, ord) => sum + (ord.totalAmount || 0),
    0
  );

  // ===============================
  // PLACE ORDER
  // ===============================
  const handlePlaceOrder = async () => {
    if (getCartCount() === 0) return;
    setIsSubmitting(true);

    const orderItems = Object.entries(cart)
      .map(([itemId, quantity]) => {
        const item = menu.find(i => i._id === itemId);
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
      const res = await api.post('/orders', {
        tableId,
        items: orderItems,
        totalAmount: getCartTotal()
      });

      // Keep active table in localStorage
      localStorage.setItem('customer_table_id', tableId);
      if (table?.name) localStorage.setItem('customer_table_name', table.name);

      // Append newly created order(s) to activeOrders list (deduplicated with socket)
      const createdOrders = res.data?.orders
        ? res.data.orders
        : res.data
        ? [res.data]
        : [];
      if (createdOrders.length > 0) {
        setActiveOrders(prev => {
          const existingIds = new Set(prev.map(o => o._id));
          const fresh = createdOrders.filter(o => o && !existingIds.has(o._id));
          return [...fresh, ...prev];
        });
      }

      const hasReadyMade = createdOrders.some(o => o?.orderType === 'Ready-Made') ||
        orderItems.some(it => it.itemType === 'Ready-Made');
      const hasKitchen = createdOrders.some(o => o?.orderType !== 'Ready-Made') ||
        orderItems.some(it => it.itemType !== 'Ready-Made');
      setLastOrderTypes({ hasKitchen, hasReadyMade });

      setOrderPlaced(true);
      setCart({}); // Reset current cart
      setShowCartDetails(false);
    } catch (err) {
      toast.error('Failed to place order. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // ===============================
  // RENDER STATES
  // ===============================

  if (loading) {
    return (
      <div className="flex justify-center items-center h-screen bg-slate-50">
        <div className="flex flex-col items-center gap-4">
          <svg className="animate-spin h-8 w-8 text-slate-600" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
          </svg>
          <span className="text-lg text-slate-500">Loading Menu...</span>
        </div>
      </div>
    );
  }

  // 🔒 IF TABLE IS BLOCKED BY WAITER
  if (table?.status === 'Blocked') {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6 text-center">
        <div className="w-20 h-20 bg-rose-100 text-rose-600 rounded-full flex items-center justify-center text-4xl mb-6 shadow-sm animate-pulse">
          <FiLock />
        </div>
        <h1 className="text-3xl font-bold text-slate-800">
          Table {table.name} is Locked
        </h1>
        <p className="text-slate-500 mt-3 max-w-md">
          Please ask your waiter to activate this table. This page will unlock automatically once activated.
        </p>
        <button
          onClick={() => router.push('/')}
          className="mt-8 bg-slate-200 hover:bg-slate-300 text-slate-700 px-6 py-2.5 rounded-xl font-semibold transition"
        >
          Select Another Table
        </button>
      </div>
    );
  }

  // 🔒 IF TABLE IS OCCUPIED BY ANOTHER GUEST
  if (occupiedByOther && table?.status === 'Occupied') {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6 text-center">
        <div className="w-20 h-20 bg-amber-100 text-amber-600 rounded-full flex items-center justify-center text-4xl mb-6 shadow-sm">
          <FiLock />
        </div>
        <h1 className="text-2xl font-bold text-slate-800">
          Table {table.name} is Currently Occupied
        </h1>
        <p className="text-slate-500 mt-2 max-w-md">
          Another guest is currently seated at this table. Please choose an available table.
        </p>
        <button
          onClick={() => router.push('/')}
          className="mt-6 bg-blue-600 text-white px-6 py-2.5 rounded-xl font-semibold hover:bg-blue-700 transition"
        >
          Back to Tables
        </button>
      </div>
    );
  }

  // 🔒 IF TABLE IS DIRTY / BEING CLEANED
  if (table?.status === 'Dirty') {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6 text-center">
        <h1 className="text-2xl font-bold text-slate-800">
          Table {table.name} is Being Cleaned
        </h1>
        <p className="text-slate-500 mt-2 max-w-md">
          This table was recently vacated and is being prepped. Please ask a staff member or choose another table.
        </p>
        <button
          onClick={() => router.push('/')}
          className="mt-6 bg-blue-600 text-white px-6 py-2.5 rounded-xl font-semibold hover:bg-blue-700 transition"
        >
          Back to Tables
        </button>
      </div>
    );
  }

  // ✅ ORDER SUCCESS SCREEN
  if (orderPlaced) {
    return (
      <div className="min-h-screen bg-white flex flex-col items-center justify-center p-6 text-center">
        <FiCheckCircle className="text-emerald-500 text-7xl mb-5 animate-bounce" />
        <h1 className="text-3xl font-bold text-slate-800">Order Placed Successfully!</h1>
        <p className="text-slate-500 mt-2 max-w-md">
          {lastOrderTypes.hasKitchen && lastOrderTypes.hasReadyMade ? (
            <>
              Your kitchen items for <strong>Table {table?.name}</strong> are being prepared, and your ready-made items will be served from the counter shortly.
            </>
          ) : lastOrderTypes.hasReadyMade && !lastOrderTypes.hasKitchen ? (
            <>
              Your ready-made order for <strong>Table {table?.name}</strong> is ready at the counter. A waiter will bring it to you shortly.
            </>
          ) : (
            <>
              The kitchen has received your order for <strong>Table {table?.name}</strong>. Your items are being prepared.
            </>
          )}
        </p>

        <div className="mt-8 flex flex-col sm:flex-row gap-4 w-full max-w-sm">
          <button
            onClick={() => setOrderPlaced(false)}
            className="flex-1 bg-slate-900 text-white py-3 px-6 rounded-xl font-semibold shadow hover:bg-slate-800 transition"
          >
            Add More Items
          </button>
          <button
            onClick={() => router.push('/')}
            className="flex-1 bg-slate-100 text-slate-700 py-3 px-6 rounded-xl font-semibold hover:bg-slate-200 transition"
          >
            Home
          </button>
        </div>
      </div>
    );
  }

  // 🍽️ MENU & ORDERING INTERFACE
  return (
    <>
      <ToastContainer position="bottom-center" theme="colored" />
      <div className="bg-slate-50 min-h-screen pb-40">
        {/* Header */}
        <header className="bg-white/90 backdrop-blur-md p-4 sticky top-0 z-10 border-b border-slate-200 flex items-center justify-between">
          <button
            onClick={() => router.push('/')}
            className="text-slate-600 p-2 rounded-full hover:bg-slate-100 transition"
            title="Back to tables"
          >
            <FiArrowLeft size={20} />
          </button>

          <div className="text-center">
            <h1 className="font-bold text-xl text-slate-800">
              {table ? `Table ${table.name}` : 'Loading...'}
            </h1>
            <span className="text-xs text-emerald-600 font-medium">
              ● Active Dining Session
            </span>
          </div>

          <button
            onClick={() => setShowOrderHistory(prev => !prev)}
            className={`p-2 rounded-lg flex items-center gap-1.5 text-xs font-semibold transition ${
              activeOrders.length > 0
                ? 'bg-blue-50 text-blue-700 hover:bg-blue-100'
                : 'text-slate-400'
            }`}
            title="View ongoing orders"
          >
            <FiList size={16} />
            {activeOrders.length > 0 && (
              <span className="bg-blue-600 text-white text-[10px] px-1.5 py-0.5 rounded-full">
                {activeOrders.length}
              </span>
            )}
          </button>
        </header>

        {/* ACTIVE VISIT ORDERS BANNER / DRAWER */}
        {activeOrders.length > 0 && (
          <div className="max-w-7xl mx-auto px-4 mt-4">
            <div className="bg-white border border-blue-200 rounded-2xl shadow-sm overflow-hidden">
              <button
                onClick={() => setShowOrderHistory(prev => !prev)}
                className="w-full p-4 flex items-center justify-between bg-blue-50/70 hover:bg-blue-50 transition text-left"
              >
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center text-sm">
                    <FiClock />
                  </div>
                  <div>
                    <p className="font-bold text-sm text-blue-950">
                      Ongoing Orders for {table?.name} ({activeOrders.length})
                    </p>
                    <p className="text-xs text-blue-700">
                      Already ordered ₹{totalOfActiveOrders.toFixed(2)} • Tap to view or cancel unserved items
                    </p>
                  </div>
                </div>
                <div className="text-slate-400">
                  {showOrderHistory ? <FiChevronUp size={20} /> : <FiChevronDown size={20} />}
                </div>
              </button>

              {showOrderHistory && (
                <div className="p-4 border-t border-blue-100 space-y-4 max-h-80 overflow-y-auto">
                  {activeOrders.map((ord, idx) => {
                    const cancellable = canCancelOrderItem(ord);
                    return (
                      <div key={ord._id || idx} className="bg-slate-50 p-3 rounded-xl border border-slate-100">
                        <div className="flex justify-between items-center mb-2">
                          <span className="text-xs font-semibold text-slate-500">
                            Order #{idx + 1} • {new Date(ord.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                ord.orderType === 'Ready-Made'
                                  ? 'bg-indigo-100 text-indigo-700'
                                  : 'bg-orange-100 text-orange-700'
                              }`}
                            >
                              {ord.orderType === 'Ready-Made' ? 'Counter' : 'Kitchen'}
                            </span>
                            <span
                              className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                                ord.status === 'Served'
                                  ? 'bg-purple-100 text-purple-700'
                                  : ord.status === 'Ready'
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : ord.status === 'Cooking'
                                  ? 'bg-amber-100 text-amber-700'
                                  : 'bg-blue-100 text-blue-700'
                              }`}
                            >
                              {ord.status || 'Pending'}
                            </span>
                          </div>
                        </div>
                        <div className="space-y-2">
                          {ord.items?.map((it, i) => {
                            const key = `${ord._id}:${it._id}`;
                            const isCancelling = cancellingItemKey === key;
                            return (
                              <div key={it._id || i} className="flex items-center justify-between gap-2 text-xs text-slate-700">
                                <span className="truncate">{it.name} x{it.quantity}</span>
                                <div className="flex items-center gap-2 flex-shrink-0">
                                  <span className="font-medium">₹{(it.price * it.quantity).toFixed(2)}</span>
                                  {cancellable && it._id ? (
                                    <button
                                      onClick={() => handleCancelOrderedItem(ord._id, it._id)}
                                      disabled={isCancelling}
                                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-rose-50 hover:bg-rose-100 text-rose-600 font-semibold transition disabled:opacity-50 disabled:cursor-not-allowed"
                                      title="Remove item from order"
                                    >
                                      {isCancelling ? (
                                        <LoadingSpinner className="w-3 h-3" />
                                      ) : (
                                        <FiTrash2 size={12} />
                                      )}
                                      {isCancelling ? 'Removing...' : 'Remove'}
                                    </button>
                                  ) : (
                                    <span className="text-[10px] text-slate-400 font-medium">
                                      {ord.status === 'Served'
                                        ? 'Served'
                                        : ord.orderType !== 'Ready-Made'
                                        ? 'In Kitchen'
                                        : ''}
                                    </span>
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
              )}
            </div>
          </div>
        )}

        {/* Menu Grid */}
        <main className="p-4 md:p-6">
          <div className="max-w-7xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {menu.map(item => (
              <div
                key={item._id}
                className="bg-white rounded-2xl border border-slate-200 shadow-sm flex flex-col overflow-hidden transition-all hover:shadow-md"
              >
                <div className="h-48 w-full bg-slate-100 overflow-hidden relative">
                  <img
                    src={item.image || 'https://via.placeholder.com/600x400'}
                    alt={item.name}
                    className="w-full h-full object-cover transition-transform duration-300 hover:scale-105"
                  />
                </div>

                <div className="p-4 flex flex-col flex-grow">
                  <h3 className="font-bold text-lg text-slate-800">{item.name}</h3>
                  <p className="text-sm text-slate-500 line-clamp-2 mt-1 flex-grow">
                    {item.description}
                  </p>

                  <div className="flex justify-between items-center mt-4 pt-2 border-t border-slate-100">
                    <span className="text-base font-bold text-slate-900">
                      ₹{item.price.toFixed(2)}
                    </span>

                    {/* Add/Remove Buttons */}
                    <div className="flex items-center">
                      {!cart[item._id] ? (
                        <button
                          onClick={() => addToCart(item._id)}
                          className="px-4 py-2 bg-blue-50 text-blue-700 text-xs font-bold rounded-xl uppercase hover:bg-blue-100 transition-colors"
                        >
                          Add
                        </button>
                      ) : (
                        <div className="flex items-center gap-1.5 bg-slate-100 rounded-xl p-1">
                          <button
                            onClick={() => removeFromCart(item._id)}
                            className="p-1.5 text-slate-600 hover:text-blue-600 rounded-lg hover:bg-white transition"
                            aria-label={`Decrease ${item.name}`}
                          >
                            <FiMinus size={14} />
                          </button>
                          <span className="font-bold text-slate-800 w-5 text-center text-sm">
                            {cart[item._id]}
                          </span>
                          <button
                            onClick={() => addToCart(item._id)}
                            className="p-1.5 text-slate-600 hover:text-blue-600 rounded-lg hover:bg-white transition"
                            aria-label={`Increase ${item.name}`}
                          >
                            <FiPlus size={14} />
                          </button>
                          <button
                            onClick={() => deleteFromCart(item._id)}
                            className="p-1.5 text-rose-500 hover:text-rose-700 rounded-lg hover:bg-rose-50 transition"
                            title="Remove item"
                            aria-label={`Remove ${item.name}`}
                          >
                            <FiTrash2 size={14} />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </main>

        {/* Floating Cart Footer */}
        {getCartCount() > 0 && (
          <footer className="fixed bottom-0 left-0 w-full bg-white/95 backdrop-blur-md border-t border-slate-200 p-4 shadow-2xl z-20">
            <div className="max-w-4xl mx-auto">
              {showCartDetails && (
                <div className="mb-3 pb-3 border-b border-slate-200 max-h-48 overflow-y-auto space-y-2">
                  {Object.entries(cart).map(([itemId, quantity]) => {
                    const item = menu.find(i => i._id === itemId);
                    if (!item) return null;
                    return (
                      <div key={itemId} className="flex items-center justify-between gap-2 text-sm">
                        <span className="text-slate-700 font-medium truncate">
                          {item.name} <span className="text-slate-400">x{quantity}</span>
                        </span>
                        <div className="flex items-center gap-2 flex-shrink-0">
                          <span className="font-semibold text-slate-800">
                            ₹{(item.price * quantity).toFixed(2)}
                          </span>
                          <button
                            onClick={() => deleteFromCart(itemId)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-rose-50 hover:bg-rose-100 text-rose-600 text-xs font-semibold transition"
                          >
                            <FiTrash2 size={12} /> Remove
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="flex justify-between items-center gap-4">
                <button
                  type="button"
                  onClick={() => setShowCartDetails(prev => !prev)}
                  className="text-left group"
                >
                  <span className="text-xs text-slate-500 flex items-center gap-1 group-hover:text-blue-600 transition">
                    {getCartCount()} new item{getCartCount() > 1 && 's'} • {showCartDetails ? 'Hide' : 'Review / Remove'}
                    {showCartDetails ? <FiChevronDown size={13} /> : <FiChevronUp size={13} />}
                  </span>
                  <p className="font-bold text-xl text-slate-900">
                    ₹{getCartTotal().toFixed(2)}
                  </p>
                </button>

                <button
                  onClick={handlePlaceOrder}
                  disabled={isSubmitting}
                  className="bg-slate-900 hover:bg-slate-800 text-white py-3 px-6 rounded-xl font-bold text-base flex items-center gap-2 transition disabled:bg-slate-400"
                >
                {isSubmitting ? (
                  <>
                    <svg className="animate-spin -ml-1 mr-2 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                    </svg>
                    Placing...
                  </>
                ) : (
                  <>
                    <FiShoppingBag />
                    <span>Place Order</span>
                  </>
                )}
              </button>
              </div>
            </div>
          </footer>
        )}
      </div>
    </>
  );
}