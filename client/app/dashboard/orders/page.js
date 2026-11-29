'use client';

import { useState, useEffect, useCallback } from 'react';
import api from '@/utils/api';
import { toast } from 'react-toastify';
import { useSocket, useRealtimeFallback } from '@/context/SocketContext';
import ConfirmBillModal from '@/component/admin/ConfirmBillModal';
import LoadingSpinner from '@/component/LoadingSpinner';
import {
  Clock,
  Flame,
  Receipt,
  CheckCircle2,
  ChefHat,
  Printer,
  X,
  AlertCircle,
  Sparkles,
} from 'lucide-react';

export default function LiveOrders() {
  const socket = useSocket();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [billDetails, setBillDetails] = useState(null);
  const [confirmBillTarget, setConfirmBillTarget] = useState(null);
  const [isGeneratingBill, setIsGeneratingBill] = useState(false);
  const [delayedOrders, setDelayedOrders] = useState(new Set());
  const [updatedOrderId, setUpdatedOrderId] = useState(null);
  const [updatingOrderId, setUpdatingOrderId] = useState(null);

  const fetchOrders = useCallback(async () => {
    try {
      const { data } = await api.get('/orders');
      setOrders(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchOrders();

    if (!socket) return;

    // --- CONSOLIDATED SOCKET LISTENERS ---
    const handleNewOrder = (newOrder) =>
      setOrders((prev) => (prev.some((o) => o._id === newOrder._id) ? prev : [newOrder, ...prev]));

    const handleStatusUpdate = (updatedOrder) => {
      setOrders((prevOrders) =>
        prevOrders.map((order) =>
          order._id === updatedOrder._id ? updatedOrder : order
        )
      );
      setUpdatedOrderId(updatedOrder._id);
      setTimeout(() => setUpdatedOrderId(null), 2000);
    };

    const handleDelayedOrder = ({ orderId }) => {
      setDelayedOrders((prev) => new Set(prev).add(orderId));
    };

    const handleOrderUpdated = (updatedOrder) => {
      setOrders((prevOrders) =>
        prevOrders.map((order) =>
          order._id === updatedOrder._id ? updatedOrder : order
        )
      );
    };

    const handleOrderCancelled = ({ orderId }) => {
      setOrders((prevOrders) => prevOrders.filter((order) => order._id !== orderId));
    };

    socket.on('new_order', handleNewOrder);
    socket.on('order_status_update', handleStatusUpdate);
    socket.on('order_delayed', handleDelayedOrder);
    socket.on('order_updated', handleOrderUpdated);
    socket.on('order_cancelled', handleOrderCancelled);

    return () => {
      socket.off('new_order', handleNewOrder);
      socket.off('order_status_update', handleStatusUpdate);
      socket.off('order_delayed', handleDelayedOrder);
      socket.off('order_updated', handleOrderUpdated);
      socket.off('order_cancelled', handleOrderCancelled);
    };
  }, [socket, fetchOrders]);

  useRealtimeFallback(fetchOrders, 4000, !loading);

  const updateStatus = async (orderId, newStatus) => {
    if (newStatus !== 'Pending') {
      setDelayedOrders((prev) => {
        const newSet = new Set(prev);
        newSet.delete(orderId);
        return newSet;
      });
    }
    const previousOrders = orders;
    setUpdatingOrderId(orderId);
    setOrders((prev) => prev.map((o) => (o._id === orderId ? { ...o, status: newStatus } : o)));
    try {
      await api.put(`/orders/${orderId}/status`, { status: newStatus });
    } catch (err) {
      setOrders(previousOrders);
      toast.error('Failed to update status');
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const requestFinalizeTableBill = (tableId, tableData) => {
    const totalAmount = tableData.orders.reduce((sum, o) => sum + (o.totalAmount || 0), 0);
    setConfirmBillTarget({
      tableId,
      tableName: tableData.name,
      orderCount: tableData.orders.length,
      totalAmount,
    });
  };

  const confirmFinalizeTableBill = async () => {
    if (!confirmBillTarget) return;
    setIsGeneratingBill(true);
    try {
      const { data } = await api.post(`/billing/finalize/visit-by-table/${confirmBillTarget.tableId}`);
      setBillDetails({
        bill: data.bill,
        order: { tableId: data.table, items: data.items },
      });
      setOrders((prev) => prev.filter((o) => o.tableId?._id !== confirmBillTarget.tableId));
      setConfirmBillTarget(null);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to finalize bill.');
    } finally {
      setIsGeneratingBill(false);
    }
  };

  const isReadyMadeItem = (it) =>
    it?.itemType === 'Ready-Made' || it?.menuItem?.itemType === 'Ready-Made';

  const isReadyMadeOrder = (order) =>
    order.orderType === 'Ready-Made' ||
    (Array.isArray(order.items) &&
      order.items.length > 0 &&
      order.items.every(isReadyMadeItem));

  const kitchenOrders = orders
    .filter((o) => !isReadyMadeOrder(o))
    .map((o) => {
      const originalItems = Array.isArray(o.items) ? o.items : [];
      const kitchenItems = originalItems.filter((it) => !isReadyMadeItem(it));
      if (kitchenItems.length === originalItems.length) return o;
      const kitchenTotal = kitchenItems.reduce(
        (sum, it) => sum + (it.price || 0) * (it.quantity || 0),
        0
      );
      return { ...o, items: kitchenItems, totalAmount: kitchenTotal };
    })
    .filter((o) => o.items.length > 0);

  const readyOrdersByTable = orders
    .filter((o) => o.status === 'Ready' || o.status === 'Served')
    .reduce((acc, order) => {
      const tableId = order.tableId?._id;
      if (!tableId) return acc;
      if (!acc[tableId]) {
        acc[tableId] = { name: order.tableId.name, orders: [] };
      }
      acc[tableId].orders.push(order);
      return acc;
    }, {});

  const renderOrderCard = (order) => {
    const isDelayed = delayedOrders.has(order._id);
    const isUpdating = updatedOrderId === order._id;
    const isSubmitting = updatingOrderId === order._id;

    return (
      <div
        key={order._id}
        className={`bg-white p-4 rounded-2xl shadow-xs transition-all duration-300 border ${
          isDelayed
            ? 'border-rose-500 ring-2 ring-rose-200 animate-pulse'
            : 'border-slate-200/90 hover:border-slate-300 hover:shadow-sm'
        } ${isUpdating ? 'ring-2 ring-emerald-500' : ''}`}
      >
        <div className="flex justify-between items-center gap-2 mb-3">
          <div className="flex items-center gap-2 min-w-0">
            <span className="bg-slate-900 text-white text-xs font-bold px-2.5 py-1 rounded-lg truncate">
              {order.tableId?.name || 'Table'}
            </span>
            {isDelayed && (
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-600 bg-rose-50 px-2 py-0.5 rounded-full">
                <AlertCircle className="w-3 h-3" />
                Delayed
              </span>
            )}
          </div>
          <span className="text-xs text-slate-400 font-medium inline-flex items-center gap-1 shrink-0">
            <Clock className="w-3.5 h-3.5" />
            {new Date(order.createdAt).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            })}
          </span>
        </div>

        <div className="space-y-1.5 mb-4 bg-slate-50/80 rounded-xl p-3 border border-slate-100">
          {order.items.map((item, idx) => (
            <div key={idx} className="flex justify-between items-center text-sm text-slate-700 gap-2">
              <span className="truncate font-medium">{item.name}</span>
              <span className="font-bold text-slate-900 bg-white px-2 py-0.5 rounded-md border border-slate-200 text-xs shrink-0">
                ×{item.quantity}
              </span>
            </div>
          ))}
        </div>

        <div className="pt-3 border-t border-slate-100 flex justify-between items-center gap-2">
          <span className="font-bold text-slate-900 text-sm">
            ₹{Number(order.totalAmount || 0).toFixed(2)}
          </span>
          <div>
            {order.status === 'Pending' && (
              <button
                type="button"
                onClick={() => updateStatus(order._id, 'Cooking')}
                disabled={isSubmitting}
                className="bg-sky-600 hover:bg-sky-700 text-white px-3 py-1.5 rounded-xl text-xs font-semibold transition inline-flex items-center gap-1.5 shadow-xs disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isSubmitting && <LoadingSpinner className="w-3.5 h-3.5" />}
                {isSubmitting ? 'Starting...' : 'Start Cooking'}
              </button>
            )}
            {order.status === 'Cooking' && (
              <button
                type="button"
                onClick={() => updateStatus(order._id, 'Ready')}
                disabled={isSubmitting}
                className="bg-amber-500 hover:bg-amber-600 text-white px-3 py-1.5 rounded-xl text-xs font-semibold transition inline-flex items-center gap-1.5 shadow-xs disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isSubmitting ? (
                  <LoadingSpinner className="w-3.5 h-3.5" />
                ) : (
                  <Flame className="w-3.5 h-3.5" />
                )}
                {isSubmitting ? 'Updating...' : 'Mark Ready'}
              </button>
            )}
            {order.status === 'Ready' && (
              <span className="bg-emerald-100 text-emerald-800 text-xs font-semibold px-3 py-1 rounded-full inline-flex items-center gap-1">
                <Sparkles className="w-3 h-3" />
                Ready for Pickup
              </span>
            )}
            {order.status === 'Served' && (
              <span className="bg-violet-100 text-violet-700 text-xs font-semibold px-3 py-1 rounded-full inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Served
              </span>
            )}
          </div>
        </div>
      </div>
    );
  };

  const columns = [
    {
      title: 'Pending',
      status: 'Pending',
      dot: 'bg-rose-500 animate-pulse',
      headerText: 'text-rose-700',
      badge: 'bg-rose-100 text-rose-700',
      wrapper: 'bg-rose-50/40 border-rose-200/70',
      emptyText: 'No pending tickets',
    },
    {
      title: 'Cooking',
      status: 'Cooking',
      dot: 'bg-amber-500',
      headerText: 'text-amber-700',
      badge: 'bg-amber-100 text-amber-800',
      wrapper: 'bg-amber-50/40 border-amber-200/70',
      emptyText: 'Nothing on the stove',
    },
    {
      title: 'Ready',
      status: 'Ready',
      dot: 'bg-emerald-500',
      headerText: 'text-emerald-700',
      badge: 'bg-emerald-100 text-emerald-800',
      wrapper: 'bg-emerald-50/40 border-emerald-200/70',
      emptyText: 'No ready orders waiting',
    },
    {
      title: 'Served',
      status: 'Served',
      dot: 'bg-violet-500',
      headerText: 'text-violet-700',
      badge: 'bg-violet-100 text-violet-700',
      wrapper: 'bg-violet-50/40 border-violet-200/70',
      emptyText: 'No served orders yet',
    },
  ];

  const billingEntries = Object.entries(readyOrdersByTable);

  return (
    <div className="space-y-6 pb-8">
      {/* Hero Header */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-slate-800 to-emerald-950 text-white p-6 sm:p-8 shadow-lg">
        <div className="absolute -right-16 -top-16 w-60 h-60 bg-emerald-500/20 rounded-full blur-3xl pointer-events-none" />
        <div className="relative flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-xs font-semibold text-emerald-300 mb-3">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              Live KDS &amp; Billing
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
              Kitchen Display &amp; Orders
            </h1>
            <p className="text-slate-300 text-sm mt-1">
              Monitor live kitchen preparation stages and settle completed table bills.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="px-3.5 py-2 rounded-xl bg-white/10 border border-white/15 text-xs">
              <span className="text-slate-300">Kitchen Queue</span>{' '}
              <span className="font-bold text-white ml-1">{kitchenOrders.length}</span>
            </div>
            <div className="px-3.5 py-2 rounded-xl bg-emerald-500/20 border border-emerald-400/30 text-xs">
              <span className="text-emerald-200">Tables Ready to Bill</span>{' '}
              <span className="font-bold text-emerald-300 ml-1">{billingEntries.length}</span>
            </div>
          </div>
        </div>
      </section>

      {/* KDS 4-Column Board */}
      <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
        {columns.map((col) => {
          const list = kitchenOrders.filter((o) => o.status === col.status);
          return (
            <div
              key={col.status}
              className={`rounded-2xl border p-4 min-h-[460px] flex flex-col ${col.wrapper}`}
            >
              <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-200/70">
                <h2 className={`font-bold text-sm uppercase tracking-wider flex items-center gap-2 ${col.headerText}`}>
                  <span className={`w-2.5 h-2.5 rounded-full ${col.dot}`} />
                  {col.title}
                </h2>
                <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${col.badge}`}>
                  {list.length}
                </span>
              </div>

              {loading ? (
                <div className="space-y-3">
                  {[1, 2].map((i) => (
                    <div key={i} className="h-32 rounded-2xl bg-white/80 animate-pulse" />
                  ))}
                </div>
              ) : list.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center p-6 rounded-xl border border-dashed border-slate-200/80 bg-white/50">
                  <ChefHat className="w-7 h-7 text-slate-300 mb-2" />
                  <p className="text-xs font-semibold text-slate-400">{col.emptyText}</p>
                </div>
              ) : (
                <div className="space-y-3">{list.map(renderOrderCard)}</div>
              )}
            </div>
          );
        })}
      </section>

      {/* Ready for Billing */}
      <section className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-5">
          <div>
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <span className="p-2 rounded-xl bg-emerald-50 text-emerald-600">
                <Receipt className="w-4 h-4" />
              </span>
              Ready for Billing
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Finalize and print invoices for tables with Ready or Served orders.
            </p>
          </div>
          <span className="text-xs font-semibold text-slate-500">
            {billingEntries.length} {billingEntries.length === 1 ? 'table' : 'tables'} awaiting checkout
          </span>
        </div>

        {billingEntries.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {billingEntries.map(([tableId, data]) => {
              const tableTotal = data.orders.reduce((sum, o) => sum + (o.totalAmount || 0), 0);
              return (
                <div
                  key={tableId}
                  className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 hover:bg-white hover:border-emerald-300 transition flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-base text-slate-900">{data.name}</span>
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                        {data.orders.length} order{data.orders.length > 1 ? 's' : ''}
                      </span>
                    </div>
                    <p className="text-sm font-bold text-emerald-700 mt-1">
                      Total ₹{tableTotal.toFixed(2)}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => requestFinalizeTableBill(tableId, data)}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-2 shadow-xs transition shrink-0"
                  >
                    <Receipt className="w-4 h-4" />
                    Generate Final Bill
                  </button>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-8 text-center">
            <p className="text-sm font-semibold text-slate-600">No tables are ready for billing</p>
            <p className="text-xs text-slate-400 mt-1">
              Tables with Ready or Served orders will appear here for checkout.
            </p>
          </div>
        )}
      </section>

      <ConfirmBillModal
        isOpen={Boolean(confirmBillTarget)}
        tableName={confirmBillTarget?.tableName}
        orderCount={confirmBillTarget?.orderCount}
        totalAmount={confirmBillTarget?.totalAmount || 0}
        isProcessing={isGeneratingBill}
        onCancel={() => !isGeneratingBill && setConfirmBillTarget(null)}
        onConfirm={confirmFinalizeTableBill}
      />

      {billDetails && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-sm overflow-hidden animate-fade-in-up">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Receipt className="w-4 h-4 text-emerald-400" />
                <span className="font-bold text-sm tracking-wide">TEA SHOP INVOICE</span>
              </div>
              <button
                type="button"
                onClick={() => setBillDetails(null)}
                className="text-slate-400 hover:text-white p-1 rounded-lg transition"
                aria-label="Close invoice"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 font-mono text-sm">
              <div className="flex justify-between text-xs text-slate-600 mb-1.5">
                <span>Table: <strong className="text-slate-900">{billDetails.order.tableId.name}</strong></span>
                <span>{new Date(billDetails.bill.createdAt).toLocaleDateString()}</span>
              </div>
              <div className="text-xs text-slate-600 mb-4">
                Bill No:{' '}
                <strong className="text-slate-900">
                  {billDetails.bill.billNumber || billDetails.bill._id.slice(-6).toUpperCase()}
                </strong>
              </div>

              <hr className="my-3 border-dashed border-slate-300" />
              <div className="space-y-2">
                {billDetails.order.items.map((item, i) => (
                  <div key={i} className="flex text-slate-800">
                    <span className="flex-1 truncate pr-2">
                      {item.name} ×{item.quantity}
                    </span>
                    <span className="w-20 text-right font-semibold">
                      ₹{(item.price * item.quantity).toFixed(2)}
                    </span>
                  </div>
                ))}
              </div>
              <hr className="my-3 border-dashed border-slate-300" />

              <div className="flex justify-between font-bold text-lg text-slate-900 pt-1">
                <span>TOTAL</span>
                <span className="text-emerald-700">₹{billDetails.bill.total.toFixed(2)}</span>
              </div>
              <p className="text-[11px] text-slate-400 text-center mt-1">
                All prices are inclusive of tax
              </p>
              <p className="text-center text-xs text-slate-600 mt-5">
                Thank you for your visit!
              </p>

              <div className="flex gap-3 mt-6">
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
                  onClick={() => setBillDetails(null)}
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
