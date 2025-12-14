'use client';

import { useState, useEffect, useCallback } from 'react';
import api from '@/utils/api';
import { toast } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import {
  FiBell,
  FiGrid,
  FiCheck,
  FiRefreshCw,
  FiUnlock
} from 'react-icons/fi';
import { useSocket } from '@/context/SocketContext';

export default function WaiterPage() {
  const [tables, setTables] = useState([]);
  const [readyOrders, setReadyOrders] = useState([]);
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

      setTables(tablesRes.data);
      setReadyOrders(ordersRes.data);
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
    };

    const handleTableUpdate = () => {
      fetchInitialData();
    };

    socket.on('order_status_update', handleOrderUpdate);
    socket.on('table_status_update', handleTableUpdate);

    return () => {
      socket.off('order_status_update', handleOrderUpdate);
      socket.off('table_status_update', handleTableUpdate);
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
    <div className="min-h-screen bg-slate-50 p-6 font-sans">
      <header className="mb-8">
        <h1 className="text-3xl font-bold">Waiter Dashboard</h1>
        <p className="text-slate-500">Control tables & serve orders</p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* READY ORDERS */}
        <section>
          <h2 className="text-xl font-bold flex items-center gap-2 mb-4">
            <FiBell /> Ready Orders
          </h2>

          {readyOrders.length ? (
            readyOrders.map(order => (
              <div key={order._id} className="bg-white p-4 rounded shadow mb-4">
                <h3 className="font-bold text-blue-600 text-lg">
                  {order.tableId?.name}
                </h3>

                <ul className="text-sm my-2 space-y-1">
                  {order.items.map(item => (
                    <li key={item._id} className="flex justify-between">
                      <span>{item.name}</span>
                      <strong>x{item.quantity}</strong>
                    </li>
                  ))}
                </ul>

                <button
                  onClick={() => markOrderServed(order._id)}
                  className="w-full mt-2 bg-slate-800 text-white py-2 rounded flex items-center justify-center gap-2"
                >
                  <FiCheck /> Mark Served
                </button>
              </div>
            ))
          ) : (
            <p className="text-slate-500 bg-white p-6 rounded text-center">
              No ready orders
            </p>
          )}
        </section>

        {/* TABLE MANAGEMENT */}
        <section className="lg:col-span-2">
          <h2 className="text-xl font-bold flex items-center gap-2 mb-4">
            <FiGrid /> Tables
          </h2>

          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
            {tables.map(table => {
              const styles = getStatusStyles(table.status);

              return (
                <div
                  key={table._id}
                  className="bg-white p-4 rounded shadow flex flex-col justify-between"
                >
                  <div>
                    <p className={`text-2xl font-bold ${styles.text}`}>
                      {table.name}
                    </p>
                    <span
                      className={`text-xs px-2 py-1 rounded-full ${styles.badge}`}
                    >
                      {table.status}
                    </span>
                  </div>

                  <div className="mt-4 space-y-2 text-xs">
                    {table.status === 'Blocked' && (
                      <button
                        onClick={() =>
                          updateTableStatus(table._id, 'Clean')
                        }
                        className="w-full bg-green-600 text-white py-2 rounded flex items-center justify-center gap-1"
                      >
                        <FiUnlock size={12} /> Unblock Table
                      </button>
                    )}

                    {table.status === 'Occupied' && (
                      <button
                        onClick={() =>
                          updateTableStatus(table._id, 'Dirty')
                        }
                        className="w-full bg-amber-500 text-white py-2 rounded"
                      >
                        Mark Dirty
                      </button>
                    )}

                    {table.status === 'Dirty' && (
                      <button
                        onClick={() =>
                          updateTableStatus(table._id, 'Clean')
                        }
                        className="w-full bg-green-500 text-white py-2 rounded flex items-center justify-center gap-1"
                      >
                        <FiRefreshCw size={12} /> Mark Clean
                      </button>
                    )}
                    {table.status === 'Clean' && (
  <button
    onClick={() => updateTableStatus(table._id, 'Blocked')}
    className="w-full bg-red-500 text-white py-2 rounded flex items-center justify-center gap-1"
  >
    Block Table
  </button>
)}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
