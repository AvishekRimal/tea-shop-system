'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import api from '@/utils/api';
import { toast } from 'react-toastify';
import { useSocket, useRealtimeFallback } from '@/context/SocketContext';
import LoadingSpinner from '@/component/LoadingSpinner';
import { FaClock, FaFire, FaCheckCircle, FaSyncAlt } from 'react-icons/fa';

const isReadyMadeItem = (item) =>
  item?.itemType === 'Ready-Made' || item?.menuItem?.itemType === 'Ready-Made';

const isReadyMadeOrder = (order) =>
  order.orderType === 'Ready-Made' ||
  (Array.isArray(order.items) &&
    order.items.length > 0 &&
    order.items.every(isReadyMadeItem));

const COLUMNS = [
  {
    key: 'Pending',
    label: 'Pending',
    dotClass: 'bg-red-500 animate-pulse',
    titleClass: 'text-red-600',
    emptyText: 'No pending kitchen orders'
  },
  {
    key: 'Cooking',
    label: 'Cooking',
    dotClass: 'bg-yellow-500',
    titleClass: 'text-yellow-600',
    emptyText: 'Nothing currently cooking'
  },
  {
    key: 'Ready',
    label: 'Ready',
    dotClass: 'bg-green-500',
    titleClass: 'text-green-600',
    emptyText: 'No orders waiting for pickup'
  },
  {
    key: 'Served',
    label: 'Served',
    dotClass: 'bg-purple-500',
    titleClass: 'text-purple-600',
    emptyText: 'No served orders in active visits'
  }
];

export default function KitchenPage() {
  const socket = useSocket();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [delayedOrders, setDelayedOrders] = useState(new Set());
  const [updatedOrderId, setUpdatedOrderId] = useState(null);
  const [updatingOrderId, setUpdatingOrderId] = useState(null);

  const fetchOrders = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    try {
      const { data } = await api.get('/orders');
      setOrders(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Failed to fetch kitchen orders:', err);
      toast.error('Failed to load kitchen orders');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  useRealtimeFallback(() => fetchOrders(false), 4000, !loading);

  useEffect(() => {
    if (!socket) return;

    const handleNewOrder = (newOrder) => {
      setOrders((prev) =>
        prev.some((o) => o._id === newOrder._id) ? prev : [newOrder, ...prev]
      );
    };

    const handleStatusUpdate = (updatedOrder) => {
      if (updatedOrder.status === 'Completed') {
        setOrders((prev) => prev.filter((o) => o._id !== updatedOrder._id));
        return;
      }

      if (updatedOrder.status !== 'Pending') {
        setDelayedOrders((prev) => {
          const next = new Set(prev);
          next.delete(updatedOrder._id);
          return next;
        });
      }

      setOrders((prev) => {
        const exists = prev.some((o) => o._id === updatedOrder._id);
        return exists
          ? prev.map((order) => (order._id === updatedOrder._id ? updatedOrder : order))
          : [updatedOrder, ...prev];
      });
      setUpdatedOrderId(updatedOrder._id);
      setTimeout(() => {
        setUpdatedOrderId((curr) => (curr === updatedOrder._id ? null : curr));
      }, 2000);
    };

    const handleDelayedOrder = ({ orderId }) => {
      setDelayedOrders((prev) => new Set(prev).add(orderId));
    };

    const handleTableStatusUpdate = ({ status }) => {
      if (status === 'Dirty' || status === 'Clean') {
        fetchOrders();
      }
    };

    const handleOrderUpdated = (updatedOrder) => {
      setOrders((prev) =>
        prev.map((order) => (order._id === updatedOrder._id ? updatedOrder : order))
      );
    };

    const handleOrderCancelled = ({ orderId }) => {
      setOrders((prev) => prev.filter((order) => order._id !== orderId));
    };

    socket.on('new_order', handleNewOrder);
    socket.on('order_status_update', handleStatusUpdate);
    socket.on('order_delayed', handleDelayedOrder);
    socket.on('table_status_update', handleTableStatusUpdate);
    socket.on('order_updated', handleOrderUpdated);
    socket.on('order_cancelled', handleOrderCancelled);

    return () => {
      socket.off('new_order', handleNewOrder);
      socket.off('order_status_update', handleStatusUpdate);
      socket.off('order_delayed', handleDelayedOrder);
      socket.off('table_status_update', handleTableStatusUpdate);
      socket.off('order_updated', handleOrderUpdated);
      socket.off('order_cancelled', handleOrderCancelled);
    };
  }, [socket, fetchOrders]);

  const updateStatus = async (orderId, newStatus) => {
    if (newStatus !== 'Pending') {
      setDelayedOrders((prev) => {
        const next = new Set(prev);
        next.delete(orderId);
        return next;
      });
    }

    const previousOrders = orders;
    setUpdatingOrderId(orderId);
    setOrders((prev) =>
      prev.map((o) => (o._id === orderId ? { ...o, status: newStatus } : o))
    );

    try {
      await api.put(`/orders/${orderId}/status`, { status: newStatus });
    } catch (err) {
      setOrders(previousOrders);
      if (err.response?.status === 404) {
        fetchOrders();
      }
      toast.error(err.response?.data?.message || 'Failed to update order status');
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const kitchenOrders = useMemo(
    () =>
      orders
        .filter((o) => !isReadyMadeOrder(o))
        .map((o) => {
          const originalItems = Array.isArray(o.items) ? o.items : [];
          const kitchenItems = originalItems.filter((it) => !isReadyMadeItem(it));
          if (kitchenItems.length === originalItems.length) return o;
          return { ...o, items: kitchenItems };
        })
        .filter((o) => o.items.length > 0),
    [orders]
  );

  const renderOrderCard = (order) => {
    const isDelayed = delayedOrders.has(order._id);
    const isUpdated = updatedOrderId === order._id;
    const isSubmitting = updatingOrderId === order._id;
    const totalItems = (order.items || []).reduce(
      (sum, item) => sum + (item.quantity || 0),
      0
    );

    return (
      <div
        key={order._id}
        className={`bg-white p-4 rounded-xl shadow-sm mb-4 transition-all duration-300 ${
          isDelayed ? 'border-2 border-red-500 animate-pulse' : 'border border-slate-200'
        } ${isUpdated ? 'ring-4 ring-blue-500 ring-opacity-50' : ''}`}
      >
        <div className="flex justify-between items-start mb-3 gap-2">
          <span className="bg-slate-900 text-white text-xs font-bold px-2.5 py-1 rounded">
            {order.tableId?.name || 'Table'}
          </span>
          <span className="text-xs text-slate-500 flex items-center gap-1">
            <FaClock />
            {new Date(order.createdAt).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit'
            })}
          </span>
        </div>

        <ul className="space-y-2 mb-4">
          {order.items.map((item, idx) => (
            <li
              key={item._id || idx}
              className="flex justify-between items-center text-sm text-slate-700"
            >
              <span className="pr-2">{item.name}</span>
              <span className="font-bold text-slate-900 flex-shrink-0">
                x{item.quantity}
              </span>
            </li>
          ))}
        </ul>

        <div className="pt-3 border-t border-slate-100 flex justify-between items-center gap-2">
          <span className="text-xs font-semibold text-slate-500">
            {totalItems} item{totalItems !== 1 ? 's' : ''}
          </span>

          <div>
            {order.status === 'Pending' && (
              <button
                onClick={() => updateStatus(order._id, 'Cooking')}
                disabled={isSubmitting}
                className="bg-blue-100 text-blue-700 px-3 py-1.5 rounded-lg text-xs font-bold hover:bg-blue-200 transition inline-flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isSubmitting && <LoadingSpinner className="w-3.5 h-3.5" />}
                {isSubmitting ? 'Starting...' : 'Start Cooking'}
              </button>
            )}
            {order.status === 'Cooking' && (
              <button
                onClick={() => updateStatus(order._id, 'Ready')}
                disabled={isSubmitting}
                className="bg-yellow-100 text-yellow-800 px-3 py-1.5 rounded-lg text-xs font-bold hover:bg-yellow-200 transition inline-flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isSubmitting ? <LoadingSpinner className="w-3.5 h-3.5" /> : <FaFire />}
                {isSubmitting ? 'Updating...' : 'Mark Ready'}
              </button>
            )}
            {order.status === 'Ready' && (
              <span className="bg-emerald-100 text-emerald-700 text-xs font-bold px-3 py-1 rounded-full">
                Ready for Pickup
              </span>
            )}
            {order.status === 'Served' && (
              <span className="bg-purple-100 text-purple-700 text-xs font-bold px-3 py-1 rounded-full flex items-center gap-1.5">
                <FaCheckCircle /> Served
              </span>
            )}
          </div>
        </div>
      </div>
    );
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24 text-slate-500">
        Loading kitchen orders...
      </div>
    );
  }

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">
            Live Kitchen Orders
          </h2>
          <p className="text-sm text-slate-500">
            Prepare incoming kitchen items and mark them ready for waiters
          </p>
        </div>

        <button
          onClick={() => fetchOrders(true)}
          disabled={refreshing}
          className="self-start sm:self-auto inline-flex items-center gap-2 bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 px-4 py-2 rounded-lg text-sm font-semibold shadow-sm transition disabled:opacity-50"
        >
          <FaSyncAlt className={refreshing ? 'animate-spin' : ''} size={13} />
          {refreshing ? 'Refreshing...' : 'Refresh'}
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {COLUMNS.map((col) => {
          const columnOrders = kitchenOrders.filter((o) => o.status === col.key);
          return (
            <div
              key={col.key}
              className="bg-slate-100/80 border border-slate-200/80 p-4 rounded-2xl min-h-[500px]"
            >
              <h3
                className={`${col.titleClass} font-bold mb-4 flex items-center gap-2 uppercase tracking-wide text-sm`}
              >
                <span className={`w-3 h-3 rounded-full ${col.dotClass}`} />
                {col.label} ({columnOrders.length})
              </h3>

              {columnOrders.length > 0 ? (
                columnOrders.map(renderOrderCard)
              ) : (
                <p className="text-xs text-slate-400 text-center py-10">
                  {col.emptyText}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
