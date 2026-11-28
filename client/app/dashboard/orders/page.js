'use client';
import { useState, useEffect } from 'react';
import api from '@/utils/api';
import { FaClock, FaFire, FaFileInvoiceDollar, FaCheckCircle } from 'react-icons/fa';
import { toast } from 'react-toastify';
import { useSocket } from '@/context/SocketContext';
import ConfirmBillModal from '@/component/admin/ConfirmBillModal';

export default function LiveOrders() {
  const socket = useSocket();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [billDetails, setBillDetails] = useState(null);
  const [confirmBillTarget, setConfirmBillTarget] = useState(null);
  const [isGeneratingBill, setIsGeneratingBill] = useState(false);
  const [delayedOrders, setDelayedOrders] = useState(new Set());
  const [updatedOrderId, setUpdatedOrderId] = useState(null);

  useEffect(() => {
    const fetchOrders = async () => {
      try {
        const { data } = await api.get('/orders');
        setOrders(data);
        setLoading(false);
      } catch (err) {
        console.error(err);
      }
    };
    fetchOrders();

    // --- CONSOLIDATED SOCKET LISTENERS ---
    const handleNewOrder = (newOrder) =>
      setOrders(prev => (prev.some(o => o._id === newOrder._id) ? prev : [newOrder, ...prev]));
    
    const handleStatusUpdate = (updatedOrder) => {
      setOrders(prevOrders =>
        prevOrders.map(order =>
          order._id === updatedOrder._id ? updatedOrder : order
        )
      );
      // Highlight the card that just changed state
      setUpdatedOrderId(updatedOrder._id);
      setTimeout(() => setUpdatedOrderId(null), 2000);
    };

    const handleDelayedOrder = ({ orderId }) => {
      setDelayedOrders(prev => new Set(prev).add(orderId));
    };

    const handleOrderUpdated = (updatedOrder) => {
      setOrders(prevOrders =>
        prevOrders.map(order =>
          order._id === updatedOrder._id ? updatedOrder : order
        )
      );
    };

    const handleOrderCancelled = ({ orderId }) => {
      setOrders(prevOrders => prevOrders.filter(order => order._id !== orderId));
    };

    socket.on('new_order', handleNewOrder);
    socket.on('order_status_update', handleStatusUpdate); // This now handles Cooking, Ready, AND Served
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
  }, [socket]); // Depend on socket from context

  const updateStatus = async (orderId, newStatus) => {
    if (newStatus !== 'Pending') {
      setDelayedOrders(prev => {
        const newSet = new Set(prev);
        newSet.delete(orderId);
        return newSet;
      });
    }
    // Optimistic UI update
    setOrders(prev => prev.map(o => (o._id === orderId ? { ...o, status: newStatus } : o)));
    try {
      await api.put(`/orders/${orderId}/status`, { status: newStatus });
    } catch (err) {
      toast.error("Failed to update status");
      // You might want to revert the state here on failure
    }
  };

  const requestFinalizeTableBill = (tableId, tableData) => {
    const totalAmount = tableData.orders.reduce((sum, o) => sum + (o.totalAmount || 0), 0);
    setConfirmBillTarget({
      tableId,
      tableName: tableData.name,
      orderCount: tableData.orders.length,
      totalAmount
    });
  };

  const confirmFinalizeTableBill = async () => {
    if (!confirmBillTarget) return;
    setIsGeneratingBill(true);
    try {
      const { data } = await api.post(`/billing/finalize/visit-by-table/${confirmBillTarget.tableId}`);
      setBillDetails({
        bill: data.bill,
        order: { tableId: data.table, items: data.items }
      });
      setOrders(prev => prev.filter(o => o.tableId?._id !== confirmBillTarget.tableId));
      setConfirmBillTarget(null);
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to finalize bill.");
    } finally {
      setIsGeneratingBill(false);
    }
  };

  const renderOrderCard = (order) => {
    const isDelayed = delayedOrders.has(order._id);
    const isUpdating = updatedOrderId === order._id;

    return (
      <div 
        key={order._id} 
        className={`bg-white p-4 rounded-xl shadow-sm mb-4 animate-fade-in transition-all duration-300 ${
          isDelayed ? 'border-2 border-red-500 animate-pulse' : 'border border-gray-100'
        } ${
          isUpdating ? 'ring-4 ring-blue-500 ring-opacity-50' : ''
        }`}
      >
        <div className="flex justify-between items-start mb-3">
          <span className="bg-black text-white text-xs font-bold px-2 py-1 rounded">{order.tableId?.name || '...'}</span>
          <span className="text-xs text-gray-500 flex items-center gap-1"><FaClock /> {new Date(order.createdAt).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</span>
        </div>
        <div className="space-y-2 mb-4">
          {order.items.map((item, idx) => (
            <div key={idx} className="flex justify-between text-sm text-gray-700">
              <span>{item.name}</span><span className="font-bold">x{item.quantity}</span>
            </div>
          ))}
        </div>
        {/* --- UPDATED BUTTONS/BADGE SECTION --- */}
        <div className="pt-3 border-t flex justify-between items-center">
            <span className="font-bold text-gray-800">₹{order.totalAmount}</span>
            <div>
                {order.status === 'Pending' && (
                    <button onClick={() => updateStatus(order._id, 'Cooking')} className="bg-blue-100 text-blue-700 px-3 py-1 rounded-lg text-sm font-bold hover:bg-blue-200 transition">Start Cooking</button>
                )}
                {order.status === 'Cooking' && (
                    <button onClick={() => updateStatus(order._id, 'Ready')} className="bg-yellow-100 text-yellow-700 px-3 py-1 rounded-lg text-sm font-bold hover:bg-yellow-200 transition flex items-center gap-1"><FaFire /> Mark Ready</button>
                )}
                {order.status === 'Served' && (
                    <span className="bg-purple-100 text-purple-700 text-xs font-bold px-3 py-1 rounded-full flex items-center gap-1.5"><FaCheckCircle /> Served</span>
                )}
            </div>
        </div>
      </div>
    );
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
    .filter(o => o.status === 'Ready' || o.status === 'Served')
    .reduce((acc, order) => {
        const tableId = order.tableId?._id;
        if (!tableId) return acc;
        if (!acc[tableId]) {
            acc[tableId] = { name: order.tableId.name, orders: [] };
        }
        acc[tableId].orders.push(order);
        return acc;
    }, {});

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-800 mb-6">Kitchen Display System (KDS)</h1>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="bg-gray-50 p-4 rounded-2xl min-h-[500px]">
          <h2 className="text-red-600 font-bold mb-4 flex items-center gap-2 uppercase tracking-wide"><span className="w-3 h-3 bg-red-500 rounded-full animate-pulse"></span> Pending ({kitchenOrders.filter(o => o.status === 'Pending').length})</h2>
          {kitchenOrders.filter(o => o.status === 'Pending').map(renderOrderCard)}
        </div>
        <div className="bg-gray-50 p-4 rounded-2xl min-h-[500px]">
          <h2 className="text-yellow-600 font-bold mb-4 flex items-center gap-2 uppercase tracking-wide"><span className="w-3 h-3 bg-yellow-500 rounded-full"></span> Cooking ({kitchenOrders.filter(o => o.status === 'Cooking').length})</h2>
          {kitchenOrders.filter(o => o.status === 'Cooking').map(renderOrderCard)}
        </div>
        <div className="bg-gray-50 p-4 rounded-2xl min-h-[500px]">
          <h2 className="text-green-600 font-bold mb-4 flex items-center gap-2 uppercase tracking-wide"><span className="w-3 h-3 bg-green-500 rounded-full"></span> Ready ({kitchenOrders.filter(o => o.status === 'Ready').length})</h2>
          {kitchenOrders.filter(o => o.status === 'Ready').map(renderOrderCard)}
        </div>
        <div className="bg-gray-50 p-4 rounded-2xl min-h-[500px]">
          <h2 className="text-purple-600 font-bold mb-4 flex items-center gap-2 uppercase tracking-wide"><span className="w-3 h-3 bg-purple-500 rounded-full"></span> Served ({kitchenOrders.filter(o => o.status === 'Served').length})</h2>
          {kitchenOrders.filter(o => o.status === 'Served').map(renderOrderCard)}
        </div>
      </div>
      <div className="mt-8">
        <h2 className="text-xl font-bold text-gray-800 mb-4">Ready for Billing</h2>
        <div className="bg-white p-4 rounded-xl shadow-sm border">
          {Object.keys(readyOrdersByTable).length > 0 ? (
            Object.entries(readyOrdersByTable).map(([tableId, data]) => {
              const tableTotal = data.orders.reduce((sum, o) => sum + (o.totalAmount || 0), 0);
              return (
                <div key={tableId} className="flex justify-between items-center p-3 border-b last:border-b-0">
                  <div>
                    <p className="font-bold text-lg">{data.name}</p>
                    <p className="text-xs text-gray-500">
                      {data.orders.length} ready/served order(s) &bull; Total ₹{tableTotal.toFixed(2)}
                    </p>
                  </div>
                  <button
                    onClick={() => requestFinalizeTableBill(tableId, data)}
                    className="bg-green-600 text-white px-4 py-2 rounded-lg font-bold hover:bg-green-700 flex items-center gap-2"
                  >
                    <FaFileInvoiceDollar /> Generate Final Bill
                  </button>
                </div>
              );
            })
          ) : ( <p className="text-center text-gray-500 py-4">No tables are ready for billing.</p> )}
        </div>
      </div>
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
        <div className="fixed inset-0 bg-black bg-opacity-60 flex items-center justify-center z-50">
          <div className="bg-white p-8 rounded-lg shadow-2xl w-full max-w-sm font-mono text-sm">
            <h2 className="text-center font-bold text-2xl border-b pb-4 mb-4">TEA SHOP INVOICE</h2>
            <div className="flex justify-between mb-2"><span>Table: {billDetails.order.tableId.name}</span><span>Date: {new Date(billDetails.bill.createdAt).toLocaleDateString()}</span></div>
            <div className="flex justify-between mb-4"><span>Bill No: {billDetails.bill.billNumber || billDetails.bill._id.slice(-6).toUpperCase()}</span></div>
            <hr className="my-3 border-dashed" />
            <div className="space-y-2">
              {billDetails.order.items.map((item, i) => (
                <div key={i} className="flex"><span className="flex-1">{item.name} x{item.quantity}</span><span className="w-16 text-right">₹{item.price * item.quantity}</span></div>
              ))}
            </div>
            <hr className="my-3 border-dashed" />
            <div className="space-y-2">
              <div className="flex justify-between font-bold text-lg pt-1"><span>TOTAL:</span><span>₹{billDetails.bill.total.toFixed(2)}</span></div>
              <p className="text-[11px] text-gray-500 text-center">All prices are inclusive of tax</p>
            </div>
            <p className="text-center text-xs mt-6">Thank you for your visit!</p>
            <div className="flex gap-4 mt-6"><button onClick={() => window.print()} className="w-full bg-blue-600 text-white py-2 rounded-lg hover:bg-blue-700">Print</button><button onClick={() => setBillDetails(null)} className="w-full bg-gray-200 text-gray-800 py-2 rounded-lg hover:bg-gray-300">Close</button></div>
          </div>
        </div>
      )}
    </div>
  );
}
