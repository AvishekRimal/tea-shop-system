'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import api from '@/utils/api';
import { FaChair, FaRegClock } from 'react-icons/fa';
import { toast, ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';

export default function CustomerLanding() {
  const [tables, setTables] = useState([]);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  // ===============================
  // FETCH TABLES
  // ===============================
  useEffect(() => {
    api.get('/tables')
      .then(res => {
        setTables(res.data);
        setLoading(false);
      })
      .catch(err => {
        console.error(err);
        setLoading(false);
        toast.error('Could not fetch table information.');
      });
  }, []);

  // ===============================
  // TABLE CLICK HANDLER
  // ===============================
  const handleTableSelect = (table) => {
    // 🔒 ONLY CLEAN TABLE CAN ORDER
    if (table.status !== 'Clean') {
      toast.warn(
        `This table is ${table.status}. Please ask a waiter to activate it.`
      );
      return;
    }

    router.push(`/table/${table._id}`);
  };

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
        <div className="text-center w-full max-w-4xl mx-auto mb-12 mt-8">
          <h1 className="text-4xl md:text-5xl font-bold text-slate-800 mb-2">
            Welcome to The Tea Lounge
          </h1>
          <p className="text-lg text-slate-500">
            Please ask a waiter to activate your table before ordering.
          </p>
        </div>

        {/* TABLE GRID */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6 w-full max-w-6xl">
          {tables.map((table) => {
            const isClean = table.status === 'Clean';

            return (
              <button
                key={table._id}
                onClick={() => handleTableSelect(table)}
                disabled={!isClean}
                className={`group p-6 rounded-lg flex flex-col items-center justify-center text-center border transition-all duration-300 ${
                  isClean
                    ? 'bg-white border-slate-200 text-slate-700 hover:border-blue-500 hover:shadow-lg hover:-translate-y-1 cursor-pointer'
                    : 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'
                }`}
              >
                {/* ICON */}
                <div
                  className={`mb-4 text-5xl ${
                    isClean ? 'text-blue-500' : 'text-slate-400'
                  }`}
                >
                  {table.status === 'Occupied' ? <FaRegClock /> : <FaChair />}
                </div>

                {/* NAME */}
                <span className="text-2xl font-semibold">
                  {table.name}
                </span>

                {/* STATUS */}
                <span
                  className={`mt-2 text-xs font-medium px-3 py-1 rounded-full ${
                    isClean
                      ? 'bg-blue-100 text-blue-800'
                      : table.status === 'Occupied'
                      ? 'bg-amber-100 text-amber-800'
                      : table.status === 'Blocked'
                      ? 'bg-red-100 text-red-700'
                      : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  {isClean ? 'Available' : table.status}
                </span>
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
