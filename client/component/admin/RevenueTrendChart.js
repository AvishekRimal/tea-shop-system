'use client';

import { useState } from 'react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { TrendingUp } from 'lucide-react';

const METRICS = [
  { key: 'totalRevenue', label: 'Revenue', prefix: '₹', color: '#10b981' },
  { key: 'billCount', label: 'Bills', prefix: '', color: '#3b82f6' },
  { key: 'totalItemsSold', label: 'Items', prefix: '', color: '#8b5cf6' },
];

function CustomTooltip({ active, payload, label, metric }) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  return (
    <div className="bg-slate-900/95 text-white px-4 py-3 rounded-xl shadow-xl border border-slate-700/80 text-xs space-y-1.5 backdrop-blur-md">
      <p className="font-semibold text-slate-200 border-b border-slate-700 pb-1">
        {row.fullDate || label}
      </p>
      <div className="flex items-center justify-between gap-5">
        <span className="text-slate-400">Revenue</span>
        <span className="font-bold text-emerald-400">₹{Number(row.totalRevenue || 0).toFixed(2)}</span>
      </div>
      <div className="flex items-center justify-between gap-5">
        <span className="text-slate-400">Bills</span>
        <span className="font-semibold text-blue-300">{row.billCount || 0}</span>
      </div>
      <div className="flex items-center justify-between gap-5">
        <span className="text-slate-400">Items Sold</span>
        <span className="font-semibold text-violet-300">{row.totalItemsSold || 0}</span>
      </div>
      {row.wrongOrderCount > 0 && (
        <div className="flex items-center justify-between gap-5 pt-1 border-t border-slate-700/70">
          <span className="text-rose-300">Wrong Orders</span>
          <span className="font-semibold text-rose-400">
            {row.wrongOrderCount} (₹{Number(row.wrongOrderLoss || 0).toFixed(0)})
          </span>
        </div>
      )}
    </div>
  );
}

export default function RevenueTrendChart({ data = [], loading = false }) {
  const [selectedMetric, setSelectedMetric] = useState('totalRevenue');
  const activeMetric = METRICS.find((m) => m.key === selectedMetric) || METRICS[0];

  const total7DayRevenue = data.reduce((sum, d) => sum + (Number(d.totalRevenue) || 0), 0);
  const total7DayBills = data.reduce((sum, d) => sum + (Number(d.billCount) || 0), 0);
  const hasAnyActivity = data.some(
    (d) => (d.totalRevenue || 0) > 0 || (d.billCount || 0) > 0 || (d.totalItemsSold || 0) > 0
  );

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-6 flex flex-col h-[390px]">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-lg bg-emerald-50 text-emerald-600">
              <TrendingUp className="w-4 h-4" />
            </span>
            <h3 className="font-bold text-slate-900 text-base">7-Day Performance</h3>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            7-day total:{' '}
            <span className="font-semibold text-slate-700">₹{total7DayRevenue.toFixed(2)}</span>{' '}
            across <span className="font-semibold text-slate-700">{total7DayBills}</span> bills
          </p>
        </div>

        <div className="inline-flex bg-slate-100 p-1 rounded-xl self-start sm:self-auto">
          {METRICS.map((metric) => {
            const isActive = metric.key === selectedMetric;
            return (
              <button
                key={metric.key}
                type="button"
                onClick={() => setSelectedMetric(metric.key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  isActive
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {metric.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex-1 min-h-0 relative">
        {loading ? (
          <div className="h-full w-full rounded-xl bg-slate-100 animate-pulse" />
        ) : !hasAnyActivity ? (
          <div className="h-full w-full rounded-xl border border-dashed border-slate-200 bg-slate-50/70 flex flex-col items-center justify-center text-center p-6">
            <div className="w-11 h-11 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mb-3">
              <TrendingUp className="w-5 h-5" />
            </div>
            <p className="text-sm font-semibold text-slate-700">No sales trend data yet</p>
            <p className="text-xs text-slate-500 mt-1 max-w-xs">
              Once tables are billed and orders are completed, your 7-day revenue and order curve will appear here.
            </p>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
              <defs>
                <linearGradient id="trendAreaFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={activeMetric.color} stopOpacity={0.28} />
                  <stop offset="95%" stopColor={activeMetric.color} stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: '#64748b' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 11, fill: '#64748b' }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(val) =>
                  activeMetric.prefix ? `${activeMetric.prefix}${val}` : `${val}`
                }
              />
              <Tooltip content={<CustomTooltip metric={activeMetric} />} />
              <Area
                type="monotone"
                dataKey={activeMetric.key}
                stroke={activeMetric.color}
                strokeWidth={2.5}
                fillOpacity={1}
                fill="url(#trendAreaFill)"
                activeDot={{ r: 5, strokeWidth: 2, stroke: '#fff' }}
              />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}
