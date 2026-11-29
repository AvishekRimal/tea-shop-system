'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import api from '@/utils/api';
import { FaChair, FaRegClock, FaArrowRight, FaTimes } from 'react-icons/fa';
import { toast, ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import { useSocket, useRealtimeFallback } from '@/context/SocketContext';
import LoadingSpinner from '@/component/LoadingSpinner';

export default function CustomerLanding() {
  const [tables, setTables] = useState([]);
  const [loading, setLoading] = useState(true);
  const [myTableId, setMyTableId] = useState(null);
  const [navigatingTableId, setNavigatingTableId] = useState(null);
  const router = useRouter();
  const socket = useSocket();

  // ===============================
  // INITIAL LOAD & SESSION CHECK
  // ===============================
  const fetchTables = useCallback(async ({ showError = false } = {}) => {
    const savedTableId = localStorage.getItem('customer_table_id');
    if (savedTableId) {
      setMyTableId(savedTableId);
    }

    try {
      const res = await api.get('/tables');
      setTables(res.data);

      // Clear stale local session if table is no longer Occupied (Clean/Dirty/Blocked)
      if (savedTableId) {
        const matched = res.data.find(t => t._id === savedTableId);
        if (!matched || matched.status !== 'Occupied') {
          localStorage.removeItem('customer_table_id');
          localStorage.removeItem('customer_table_name');
          setMyTableId(null);
        }
      }
    } catch (err) {
      console.error(err);
      if (showError) {
        toast.error('Could not fetch table information.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchTables({ showError: true });
  }, [fetchTables]);

  // Fallback polling when Socket.IO is unavailable (e.g. serverless deployments)
  useRealtimeFallback(() => {
    fetchTables({ showError: false });
  }, 4000);

  // ===============================
  // SOCKET LISTENERS (REAL-TIME UPDATES)
  // ===============================
  useEffect(() => {
    if (!socket) return;

    const handleTableStatusUpdate = ({ tableId, status }) => {
      setTables(prev =>
        prev.map(table =>
          table._id === tableId ? { ...table, status } : table
        )
      );

      // If this customer's active table was closed / cleared / reset by staff
      const currentSavedId = localStorage.getItem('customer_table_id');
      if (currentSavedId === tableId && status !== 'Occupied') {
        localStorage.removeItem('customer_table_id');
        localStorage.removeItem('customer_table_name');
        setMyTableId(null);
        toast.info('Your table session has been closed.');
      }
    };

    socket.on('table_status_update', handleTableStatusUpdate);

    return () => {
      socket.off('table_status_update', handleTableStatusUpdate);
    };
  }, [socket]);

  // ===============================
  // TABLE CLICK HANDLER
  // ===============================
  const handleTableSelect = async (table) => {
    if (navigatingTableId) return;
    const isMyTable = myTableId === table._id;

    // 1. If it's a Clean table, mark it Occupied immediately and start session
    if (table.status === 'Clean') {
      setNavigatingTableId(table._id);
      try {
        const { data } = await api.post(`/tables/${table._id}/occupy`);
        const updatedTable = data?.table;
        if (updatedTable) {
          setTables(prev =>
            prev.map(t => (t._id === table._id ? updatedTable : t))
          );
        }
        localStorage.setItem('customer_table_id', table._id);
        localStorage.setItem('customer_table_name', table.name);
        setMyTableId(table._id);
        router.push(`/table/${table._id}`);
      } catch (err) {
        const latestTable = err.response?.data?.table;
        if (latestTable) {
          setTables(prev =>
            prev.map(t => (t._id === table._id ? latestTable : t))
          );
        } else {
          fetchTables({ showError: false });
        }
        toast.warn(
          err.response?.data?.message ||
            `Table ${table.name} is no longer available.`
        );
        setNavigatingTableId(null);
      }
      return;
    }

    // 2. If it's Occupied but belongs to THIS customer, allow them to re-enter
    if (table.status === 'Occupied' && isMyTable) {
      setNavigatingTableId(table._id);
      router.push(`/table/${table._id}`);
      return;
    }

    // 3. Otherwise, block access with informative toasts
    if (table.status === 'Occupied') {
      toast.warn(`Table ${table.name} is currently occupied by other guests.`);
      return;
    }

    if (table.status === 'Blocked') {
      toast.warn(`Table ${table.name} is locked. Please ask a waiter to activate it.`);
      return;
    }

    toast.warn(`Table ${table.name} is ${table.status}. Please select an available table.`);
  };

  // Leave / clear current table session manually
  const handleLeaveTable = async (e) => {
    e.stopPropagation();
    if (confirm('Do you want to switch or leave your active table?')) {
      if (myTableId) {
        await api.post(`/tables/${myTableId}/release`).catch(() => null);
      }
      localStorage.removeItem('customer_table_id');
      localStorage.removeItem('customer_table_name');
      setMyTableId(null);
      fetchTables({ showError: false });
      toast.info('Table session cleared.');
    }
  };

  // Find active table object if any
  const myActiveTable = myTableId ? tables.find(t => t._id === myTableId) : null;
  const isCurrentlyOccupiedByMe = myActiveTable && myActiveTable.status === 'Occupied';

  // ===============================
  // LOADING STATE
  // ===============================
  if (loading) {
    return (
      <div className="flex justify-center items-center h-screen bg-slate-50">
        <div className="flex flex-col items-center gap-4">
          <svg
            className="animate-spin h-8 w-8 text-slate-600"
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
          >
            <circle
              className="opacity-25"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="4"
            />
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
            />
          </svg>
          <span className="text-lg text-slate-500">
            Loading Tables...
          </span>
        </div>
      </div>
    );
  }

  // ===============================
  // UI
  // ===============================
  return (
    <>
      <ToastContainer position="top-right" autoClose={3500} theme="light" />

      <div className="min-h-screen bg-slate-50 flex flex-col items-center p-6 md:p-8 font-sans">
        {/* HEADER */}
        <div className="text-center w-full max-w-4xl mx-auto mb-8 mt-6">
          <h1 className="text-4xl md:text-5xl font-bold text-slate-800 mb-2">
            Welcome to The Tea Lounge
          </h1>
          <p className="text-lg text-slate-500">
            Select your table to browse the menu and place your order.
          </p>
        </div>

        {/* ACTIVE SESSION BANNER (When customer has an ongoing table order) */}
        {isCurrentlyOccupiedByMe && (
          <div className="w-full max-w-4xl bg-blue-50 border-2 border-blue-400 p-5 rounded-2xl mb-8 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-4 animate-fade-in">
            <div className="flex items-center gap-4 text-center sm:text-left">
              <div className="w-12 h-12 bg-blue-600 text-white rounded-xl flex items-center justify-center text-xl flex-shrink-0">
                <FaChair />
              </div>
              <div>
                <h3 className="font-bold text-lg text-blue-950">
                  You are seated at {myActiveTable.name}
                </h3>
                <p className="text-sm text-blue-700">
                  You have an active table session. Open the menu to place or review your order.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 w-full sm:w-auto">
              <button
                onClick={() => {
                  if (navigatingTableId) return;
                  setNavigatingTableId(myTableId);
                  router.push(`/table/${myTableId}`);
                }}
                disabled={Boolean(navigatingTableId)}
                className="flex-1 sm:flex-none bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white px-5 py-2.5 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 shadow transition"
              >
                {navigatingTableId === myTableId ? (
                  <>
                    <LoadingSpinner className="w-4 h-4 text-white" />
                    <span>Opening Menu...</span>
                  </>
                ) : (
                  <>
                    <span>Return to Menu & Order More</span>
                    <FaArrowRight size={14} />
                  </>
                )}
              </button>
              <button
                onClick={handleLeaveTable}
                title="Leave or switch table"
                className="text-slate-400 hover:text-slate-600 p-2 rounded-lg hover:bg-blue-100/50 transition"
              >
                <FaTimes size={16} />
              </button>
            </div>
          </div>
        )}

        {/* TABLE GRID */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6 w-full max-w-6xl">
          {tables.map((table) => {
            const isMyTable = myTableId === table._id;
            const isClean = table.status === 'Clean';
            const canOrder = isClean || (table.status === 'Occupied' && isMyTable);
            const isNavigating = navigatingTableId === table._id;

            return (
              <button
                key={table._id}
                onClick={() => handleTableSelect(table)}
                disabled={!canOrder || Boolean(navigatingTableId)}
                className={`group p-6 rounded-2xl flex flex-col items-center justify-center text-center border-2 transition-all duration-300 relative ${
                  isMyTable
                    ? 'bg-blue-50/70 border-blue-500 text-blue-950 shadow-md ring-2 ring-blue-400 hover:shadow-lg hover:-translate-y-1 cursor-pointer'
                    : isClean
                    ? 'bg-white border-slate-200 text-slate-700 hover:border-blue-500 hover:shadow-lg hover:-translate-y-1 cursor-pointer'
                    : 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed opacity-75'
                } ${isNavigating ? 'opacity-80 cursor-wait' : ''}`}
              >
                {/* ICON */}
                <div
                  className={`mb-4 text-5xl transition-colors ${
                    isMyTable
                      ? 'text-blue-600'
                      : isClean
                      ? 'text-blue-500'
                      : 'text-slate-400'
                  }`}
                >
                  {isNavigating ? (
                    <LoadingSpinner className="w-11 h-11 text-blue-600" />
                  ) : table.status === 'Occupied' ? (
                    <FaRegClock />
                  ) : (
                    <FaChair />
                  )}
                </div>

                {/* NAME */}
                <span className="text-2xl font-bold">
                  {isNavigating ? 'Opening...' : table.name}
                </span>

                {/* STATUS BADGE */}
                <span
                  className={`mt-2 text-xs font-semibold px-3 py-1 rounded-full ${
                    isMyTable
                      ? 'bg-blue-600 text-white shadow-sm'
                      : isClean
                      ? 'bg-emerald-100 text-emerald-800'
                      : table.status === 'Occupied'
                      ? 'bg-amber-100 text-amber-800'
                      : table.status === 'Blocked'
                      ? 'bg-rose-100 text-rose-700'
                      : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  {isMyTable
                    ? 'Your Table (Active)'
                    : isClean
                    ? 'Available'
                    : table.status}
                </span>

                {/* SUBTITLE HINT FOR USER */}
                {isMyTable && (
                  <span className="text-[11px] text-blue-600 font-medium mt-1">
                    Tap to order more
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* FOOTER */}
        <div className="mt-auto pt-12 text-center w-full">
          <a
            href="/login"
            className="text-sm text-slate-500 hover:text-slate-900 transition-colors"
          >
            Shopkeeper Login
          </a>
        </div>
      </div>
    </>
  );
}
