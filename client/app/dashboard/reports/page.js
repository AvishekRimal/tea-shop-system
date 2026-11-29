'use client';

import { useState, useEffect, useCallback } from 'react';
import api from '@/utils/api';
import { toast } from 'react-toastify';
import {
  FiFileText,
  FiCalendar,
  FiPackage,
  FiAlertTriangle,
  FiSearch,
  FiRefreshCw,
  FiPrinter,
  FiX
} from 'react-icons/fi';

const TABS = [
  { id: 'bills', label: 'Bill No Wise', icon: FiFileText },
  { id: 'date', label: 'Date Wise', icon: FiCalendar },
  { id: 'items', label: 'Item Wise', icon: FiPackage },
  { id: 'wrong', label: 'Wrong Orders', icon: FiAlertTriangle }
];

export default function ReportsPage() {
  const [activeTab, setActiveTab] = useState('bills');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [search, setSearch] = useState('');
  const [itemTypeFilter, setItemTypeFilter] = useState('All');
  const [loading, setLoading] = useState(false);

  // Report data states
  const [billsData, setBillsData] = useState({
    bills: [],
    summary: { totalBills: 0, totalRevenue: 0, totalItemsSold: 0 }
  });
  const [dateData, setDateData] = useState({
    rows: [],
    summary: {
      totalDays: 0,
      totalBills: 0,
      totalItemsSold: 0,
      totalRevenue: 0,
      totalWrongOrders: 0,
      totalWrongLoss: 0
    }
  });
  const [itemData, setItemData] = useState({
    items: [],
    summary: { uniqueItems: 0, totalQuantity: 0, totalRevenue: 0 }
  });
  const [wrongData, setWrongData] = useState({
    records: [],
    byWaiter: [],
    summary: { totalWrongOrders: 0, totalItems: 0, totalLoss: 0 }
  });

  const [selectedBill, setSelectedBill] = useState(null);

  const fetchReport = useCallback(async () => {
    setLoading(true);
    try {
      const params = {};
      if (startDate) params.startDate = startDate;
      if (endDate) params.endDate = endDate;
      if (search.trim()) params.search = search.trim();

      if (activeTab === 'bills') {
        const { data } = await api.get('/reports/bills', { params });
        setBillsData(data);
      } else if (activeTab === 'date') {
        const { data } = await api.get('/reports/date-wise', { params });
        setDateData(data);
      } else if (activeTab === 'items') {
        if (itemTypeFilter !== 'All') params.itemType = itemTypeFilter;
        const { data } = await api.get('/reports/item-wise', { params });
        setItemData(data);
      } else if (activeTab === 'wrong') {
        const { data } = await api.get('/reports/wrong-orders', { params });
        setWrongData(data);
      }
    } catch (err) {
      console.error('Report fetch error:', err);
      toast.error(err.response?.data?.message || 'Failed to load report');
    } finally {
      setLoading(false);
    }
  }, [activeTab, startDate, endDate, search, itemTypeFilter]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  const applyTodayPreset = () => {
    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const dd = String(today.getDate()).padStart(2, '0');
    const formatted = `${yyyy}-${mm}-${dd}`;
    setStartDate(formatted);
    setEndDate(formatted);
  };

  const clearFilters = () => {
    setStartDate('');
    setEndDate('');
    setSearch('');
    setItemTypeFilter('All');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-900">Reports</h1>
          <p className="text-slate-500 mt-1">
            Bill-no wise, date wise, item wise sales, and waiter wrong-order reports
          </p>
        </div>

        <button
          onClick={fetchReport}
          disabled={loading}
          className="self-start sm:self-auto inline-flex items-center gap-2 bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 px-4 py-2 rounded-lg text-sm font-semibold shadow-sm transition disabled:opacity-50"
        >
          <FiRefreshCw className={loading ? 'animate-spin' : ''} size={15} />
          {loading ? 'Refreshing...' : 'Refresh'}
        </button>
      </div>

      {/* Report Tabs */}
      <div className="flex flex-wrap gap-2 bg-white p-2 rounded-xl border border-slate-200 shadow-sm">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold transition ${
                isActive
                  ? tab.id === 'wrong'
                    ? 'bg-amber-600 text-white shadow-sm'
                    : 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Icon size={16} />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Filters Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-wrap items-end gap-4">
        <div>
          <label className="block text-xs font-bold uppercase text-slate-400 mb-1">
            From Date
          </label>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <div>
          <label className="block text-xs font-bold uppercase text-slate-400 mb-1">
            To Date
          </label>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        {activeTab !== 'date' && (
          <div className="flex-1 min-w-[200px]">
            <label className="block text-xs font-bold uppercase text-slate-400 mb-1">
              {activeTab === 'bills'
                ? 'Search Bill No / Table'
                : activeTab === 'items'
                ? 'Search Item Name'
                : 'Search Waiter / Table / Item'}
            </label>
            <div className="relative">
              <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={
                  activeTab === 'bills'
                    ? 'e.g. BILL-0001 or Table 1'
                    : activeTab === 'items'
                    ? 'e.g. Masala Tea'
                    : 'e.g. Waiter name or item'
                }
                className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>
        )}

        {activeTab === 'items' && (
          <div>
            <label className="block text-xs font-bold uppercase text-slate-400 mb-1">
              Item Type
            </label>
            <select
              value={itemTypeFilter}
              onChange={(e) => setItemTypeFilter(e.target.value)}
              className="px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="All">All Types</option>
              <option value="Kitchen">Kitchen</option>
              <option value="Ready-Made">Ready-Made</option>
            </select>
          </div>
        )}

        <div className="flex gap-2">
          <button
            type="button"
            onClick={applyTodayPreset}
            className="px-3 py-2 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 transition"
          >
            Today
          </button>
          <button
            type="button"
            onClick={clearFilters}
            className="px-3 py-2 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-600 transition"
          >
            Clear
          </button>
        </div>
      </div>

      {/* TAB 1: BILL NO WISE REPORT */}
      {activeTab === 'bills' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <p className="text-xs font-bold uppercase text-slate-400">Total Bills</p>
              <p className="text-2xl font-bold text-slate-900 mt-1">
                {billsData.summary.totalBills}
              </p>
            </div>
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <p className="text-xs font-bold uppercase text-slate-400">Total Items Billed</p>
              <p className="text-2xl font-bold text-blue-600 mt-1">
                {billsData.summary.totalItemsSold}
              </p>
            </div>
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <p className="text-xs font-bold uppercase text-slate-400">Total Billed Revenue</p>
              <p className="text-2xl font-bold text-emerald-600 mt-1">
                ₹{Number(billsData.summary.totalRevenue || 0).toFixed(2)}
              </p>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-5 py-3.5">Bill No</th>
                    <th className="px-5 py-3.5">Date &amp; Time</th>
                    <th className="px-5 py-3.5">Table</th>
                    <th className="px-5 py-3.5">Items</th>
                    <th className="px-5 py-3.5 text-right">Total</th>
                    <th className="px-5 py-3.5 text-right">Invoice</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr>
                      <td colSpan={6} className="px-5 py-10 text-center text-slate-400">
                        Loading bills...
                      </td>
                    </tr>
                  ) : billsData.bills.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-5 py-10 text-center text-slate-400">
                        No bills found for the selected criteria.
                      </td>
                    </tr>
                  ) : (
                    billsData.bills.map((bill) => (
                      <tr key={bill._id} className="hover:bg-slate-50/80">
                        <td className="px-5 py-3.5 font-mono font-bold text-slate-900">
                          {bill.billNumber}
                        </td>
                        <td className="px-5 py-3.5 text-slate-600">
                          {new Date(bill.createdAt).toLocaleString()}
                        </td>
                        <td className="px-5 py-3.5 font-medium text-slate-800">
                          {bill.tableName}
                        </td>
                        <td className="px-5 py-3.5 text-slate-600">
                          {bill.items?.length > 0 ? (
                            <div className="space-y-0.5">
                              {bill.items.map((it, idx) => (
                                <div key={idx} className="text-xs">
                                  {it.name} <span className="font-semibold">x{it.quantity}</span>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </td>
                        <td className="px-5 py-3.5 text-right font-bold text-slate-900">
                          ₹{Number(bill.total || 0).toFixed(2)}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <button
                            onClick={() => setSelectedBill(bill)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition"
                          >
                            <FiPrinter size={13} /> View
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: DATE WISE REPORT */}
      {activeTab === 'date' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <p className="text-xs font-bold uppercase text-slate-400">Days Active</p>
              <p className="text-2xl font-bold text-slate-900 mt-1">
                {dateData.summary.totalDays}
              </p>
            </div>
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <p className="text-xs font-bold uppercase text-slate-400">Total Bills</p>
              <p className="text-2xl font-bold text-blue-600 mt-1">
                {dateData.summary.totalBills}
              </p>
            </div>
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <p className="text-xs font-bold uppercase text-slate-400">Total Sales</p>
              <p className="text-2xl font-bold text-emerald-600 mt-1">
                ₹{Number(dateData.summary.totalRevenue || 0).toFixed(2)}
              </p>
            </div>
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <p className="text-xs font-bold uppercase text-slate-400">Wrong Order Loss</p>
              <p className="text-2xl font-bold text-amber-600 mt-1">
                ₹{Number(dateData.summary.totalWrongLoss || 0).toFixed(2)}
              </p>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-5 py-3.5">Date</th>
                    <th className="px-5 py-3.5 text-right">Bills</th>
                    <th className="px-5 py-3.5 text-right">Items Sold</th>
                    <th className="px-5 py-3.5 text-right">Sales Revenue</th>
                    <th className="px-5 py-3.5 text-right">Wrong Orders</th>
                    <th className="px-5 py-3.5 text-right">Wrong Loss</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr>
                      <td colSpan={6} className="px-5 py-10 text-center text-slate-400">
                        Loading date-wise report...
                      </td>
                    </tr>
                  ) : dateData.rows.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-5 py-10 text-center text-slate-400">
                        No data found for the selected date range.
                      </td>
                    </tr>
                  ) : (
                    dateData.rows.map((row) => (
                      <tr key={row.date} className="hover:bg-slate-50/80">
                        <td className="px-5 py-3.5 font-semibold text-slate-900">
                          {row.date}
                        </td>
                        <td className="px-5 py-3.5 text-right text-slate-700">
                          {row.billCount}
                        </td>
                        <td className="px-5 py-3.5 text-right text-slate-700">
                          {row.totalItemsSold}
                        </td>
                        <td className="px-5 py-3.5 text-right font-bold text-emerald-700">
                          ₹{Number(row.totalRevenue || 0).toFixed(2)}
                        </td>
                        <td className="px-5 py-3.5 text-right text-slate-700">
                          {row.wrongOrderCount}
                        </td>
                        <td className="px-5 py-3.5 text-right font-semibold text-amber-600">
                          ₹{Number(row.wrongOrderLoss || 0).toFixed(2)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: ITEM WISE REPORT */}
      {activeTab === 'items' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <p className="text-xs font-bold uppercase text-slate-400">Distinct Items Sold</p>
              <p className="text-2xl font-bold text-slate-900 mt-1">
                {itemData.summary.uniqueItems}
              </p>
            </div>
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <p className="text-xs font-bold uppercase text-slate-400">Total Quantity Sold</p>
              <p className="text-2xl font-bold text-blue-600 mt-1">
                {itemData.summary.totalQuantity}
              </p>
            </div>
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <p className="text-xs font-bold uppercase text-slate-400">Total Item Revenue</p>
              <p className="text-2xl font-bold text-emerald-600 mt-1">
                ₹{Number(itemData.summary.totalRevenue || 0).toFixed(2)}
              </p>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-5 py-3.5">Item Name</th>
                    <th className="px-5 py-3.5">Type</th>
                    <th className="px-5 py-3.5 text-right">Unit Price</th>
                    <th className="px-5 py-3.5 text-right">Bills</th>
                    <th className="px-5 py-3.5 text-right">Qty Sold</th>
                    <th className="px-5 py-3.5 text-right">Total Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr>
                      <td colSpan={6} className="px-5 py-10 text-center text-slate-400">
                        Loading item-wise report...
                      </td>
                    </tr>
                  ) : itemData.items.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-5 py-10 text-center text-slate-400">
                        No sold items found for the selected criteria.
                      </td>
                    </tr>
                  ) : (
                    itemData.items.map((it, idx) => (
                      <tr key={`${it.name}-${it.itemType}-${idx}`} className="hover:bg-slate-50/80">
                        <td className="px-5 py-3.5 font-semibold text-slate-900">
                          {it.name}
                        </td>
                        <td className="px-5 py-3.5">
                          <span
                            className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                              it.itemType === 'Ready-Made'
                                ? 'bg-indigo-100 text-indigo-700'
                                : 'bg-orange-100 text-orange-700'
                            }`}
                          >
                            {it.itemType}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-right text-slate-600">
                          ₹{Number(it.unitPrice || 0).toFixed(2)}
                        </td>
                        <td className="px-5 py-3.5 text-right text-slate-600">
                          {it.billCount}
                        </td>
                        <td className="px-5 py-3.5 text-right font-bold text-slate-900">
                          {it.totalQuantity}
                        </td>
                        <td className="px-5 py-3.5 text-right font-bold text-emerald-700">
                          ₹{Number(it.totalRevenue || 0).toFixed(2)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: WRONG ORDER REPORT */}
      {activeTab === 'wrong' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <p className="text-xs font-bold uppercase text-slate-400">Wrong Orders</p>
              <p className="text-2xl font-bold text-amber-600 mt-1">
                {wrongData.summary.totalWrongOrders}
              </p>
            </div>
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <p className="text-xs font-bold uppercase text-slate-400">Wrong Items Count</p>
              <p className="text-2xl font-bold text-slate-900 mt-1">
                {wrongData.summary.totalItems}
              </p>
            </div>
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <p className="text-xs font-bold uppercase text-slate-400">Total Unbilled Loss</p>
              <p className="text-2xl font-bold text-rose-600 mt-1">
                ₹{Number(wrongData.summary.totalLoss || 0).toFixed(2)}
              </p>
            </div>
          </div>

          {/* Waiter-wise Wrong Order Summary */}
          {wrongData.byWaiter?.length > 0 && (
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500 mb-3">
                Wrong Orders By Waiter
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {wrongData.byWaiter.map((w) => (
                  <div
                    key={w.waiterName}
                    className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 flex items-center justify-between"
                  >
                    <div>
                      <p className="font-bold text-slate-900">{w.waiterName}</p>
                      <p className="text-xs text-slate-600">
                        {w.wrongOrderCount} incident{w.wrongOrderCount !== 1 ? 's' : ''} &bull;{' '}
                        {w.totalItems} item{w.totalItems !== 1 ? 's' : ''}
                      </p>
                    </div>
                    <span className="font-bold text-rose-600 text-sm">
                      ₹{Number(w.totalLoss || 0).toFixed(2)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Detailed Wrong Orders Table */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-5 py-3.5">Date &amp; Time</th>
                    <th className="px-5 py-3.5">Waiter (Taken By)</th>
                    <th className="px-5 py-3.5">Table</th>
                    <th className="px-5 py-3.5">Items</th>
                    <th className="px-5 py-3.5">Status</th>
                    <th className="px-5 py-3.5">Reason</th>
                    <th className="px-5 py-3.5 text-right">Loss Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr>
                      <td colSpan={7} className="px-5 py-10 text-center text-slate-400">
                        Loading wrong-order report...
                      </td>
                    </tr>
                  ) : wrongData.records.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-5 py-10 text-center text-slate-400">
                        No wrong orders recorded.
                      </td>
                    </tr>
                  ) : (
                    wrongData.records.map((rec) => (
                      <tr key={rec._id} className="hover:bg-slate-50/80">
                        <td className="px-5 py-3.5 text-slate-600">
                          {new Date(rec.createdAt).toLocaleString()}
                        </td>
                        <td className="px-5 py-3.5">
                          <p className="font-bold text-slate-900">{rec.waiterName}</p>
                          {rec.markedByName && rec.markedByName !== rec.waiterName && (
                            <p className="text-[11px] text-slate-400">
                              Marked by {rec.markedByName}
                            </p>
                          )}
                        </td>
                        <td className="px-5 py-3.5 font-medium text-slate-800">
                          {rec.tableName}
                        </td>
                        <td className="px-5 py-3.5 text-slate-700">
                          {(rec.items || []).map((it, idx) => (
                            <div key={idx} className="text-xs">
                              {it.name} <span className="font-semibold">x{it.quantity}</span>
                            </div>
                          ))}
                        </td>
                        <td className="px-5 py-3.5">
                          <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800">
                            {rec.orderStatusAtTime}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-xs text-slate-600 max-w-xs">
                          {rec.reason || '—'}
                        </td>
                        <td className="px-5 py-3.5 text-right font-bold text-rose-600">
                          ₹{Number(rec.totalAmount || 0).toFixed(2)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* INVOICE MODAL FOR BILL NO WISE REPORT */}
      {selectedBill && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white p-8 rounded-lg shadow-2xl w-full max-w-sm font-mono text-sm relative">
            <button
              onClick={() => setSelectedBill(null)}
              className="absolute top-3 right-3 text-slate-400 hover:text-slate-700 p-1"
              aria-label="Close invoice"
            >
              <FiX size={18} />
            </button>
            <h2 className="text-center font-bold text-2xl border-b pb-4 mb-4">
              TEA SHOP INVOICE
            </h2>
            <div className="flex justify-between mb-2">
              <span>Table: {selectedBill.tableName}</span>
              <span>{new Date(selectedBill.createdAt).toLocaleDateString()}</span>
            </div>
            <div className="flex justify-between mb-4">
              <span>Bill No: {selectedBill.billNumber}</span>
            </div>
            <hr className="my-3 border-dashed" />
            <div className="space-y-2">
              {(selectedBill.items || []).map((item, i) => (
                <div key={i} className="flex">
                  <span className="flex-1">
                    {item.name} x{item.quantity}
                  </span>
                  <span className="w-20 text-right">
                    ₹{(Number(item.price || 0) * Number(item.quantity || 0)).toFixed(2)}
                  </span>
                </div>
              ))}
            </div>
            <hr className="my-3 border-dashed" />
            <div className="space-y-1">
              <div className="flex justify-between font-bold text-lg pt-1">
                <span>TOTAL:</span>
                <span>₹{Number(selectedBill.total || 0).toFixed(2)}</span>
              </div>
              <p className="text-[11px] text-gray-500 text-center">
                All prices are inclusive of tax
              </p>
            </div>
            <div className="flex gap-4 mt-6">
              <button
                onClick={() => window.print()}
                className="w-full bg-blue-600 text-white py-2 rounded-lg hover:bg-blue-700"
              >
                Print
              </button>
              <button
                onClick={() => setSelectedBill(null)}
                className="w-full bg-gray-200 text-gray-800 py-2 rounded-lg hover:bg-gray-300"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
