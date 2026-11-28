'use client';

import { useState, useMemo } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Cell,
} from 'recharts';
import { Award } from 'lucide-react';

const BAR_COLORS = ['#10b981', '#0ea5e9', '#6366f1', '#f59e0b', '#ec4899'];

function CustomTooltip({ active, payload, mode }) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0]?.payload;
  if (!item) return null;

  return (
    <div className="bg-slate-900/95 text-white px-4 py-2.5 rounded-xl shadow-xl border border-slate-700/80 text-xs space-y-1">
      <p className="font-semibold text-slate-100">{item.name}</p>
      <div className="flex items-center justify-between gap-4">
        <span className="text-slate-400">Units Sold</span>
        <span className="font-bold text-emerald-400">{item.totalSold}</span>
      </div>
      {item.totalRevenue > 0 && (
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-400">Revenue</span>
          <span className="font-semibold text-sky-300">
            ₹{Number(item.totalRevenue).toFixed(2)}
          </span>
        </div>
      )}
      {mode === 'revenue' && item.totalRevenue === 0 && (
        <p className="text-slate-400">Revenue tracked from finalized bills</p>
      )}
    </div>
  );
}

export default function PopularItemsChart({
  data = [],
  itemSales = [],
  loading = false,
}) {
  const [mode, setMode] = useState('units');

  const chartData = useMemo(() => {
    const source =
      itemSales && itemSales.length > 0
        ? itemSales.map((it) => ({
            name: it.name,
            totalSold: Number(it.totalQuantity) || 0,
            totalRevenue: Number(it.totalRevenue) || 0,
          }))
        : (data || []).map((it) => ({
            name: it._id || it.name || 'Item',
            totalSold: Number(it.totalSold) || 0,
            totalRevenue: 0,
          }));

    const sorted = [...source].sort((a, b) =>
      mode === 'revenue' ? b.totalRevenue - a.totalRevenue : b.totalSold - a.totalSold
    );

    return sorted.slice(0, 5).map((item) => ({
      ...item,
      shortName: item.name.length > 16 ? `${item.name.slice(0, 15)}…` : item.name,
    }));
  }, [data, itemSales, mode]);

  const hasRevenueData = itemSales && itemSales.some((it) => (it.totalRevenue || 0) > 0);
  const dataKey = mode === 'revenue' && hasRevenueData ? 'totalRevenue' : 'totalSold';

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-6 flex flex-col h-[390px]">
      <div className="flex items-center justify-between gap-3 mb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-lg bg-amber-50 text-amber-600">
              <Award className="w-4 h-4" />
            </span>
            <h3 className="font-bold text-slate-900 text-base">Top Selling Items</h3>
          </div>
          <p className="text-xs text-slate-500 mt-1">Best performers from completed orders</p>
        </div>

        {hasRevenueData && (
          <div className="inline-flex bg-slate-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setMode('units')}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all ${
                mode === 'units'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Units
            </button>
            <button
              type="button"
              onClick={() => setMode('revenue')}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all ${
                mode === 'revenue'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Revenue
            </button>
          </div>
        )}
      </div>

      <div className="flex-1 min-h-0">
        {loading ? (
          <div className="h-full w-full rounded-xl bg-slate-100 animate-pulse" />
        ) : chartData.length === 0 ? (
          <div className="h-full w-full rounded-xl border border-dashed border-slate-200 bg-slate-50/70 flex flex-col items-center justify-center text-center p-6">
            <div className="w-11 h-11 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center mb-3">
              <Award className="w-5 h-5" />
            </div>
            <p className="text-sm font-semibold text-slate-700">No popular items yet</p>
            <p className="text-xs text-slate-500 mt-1 max-w-xs">
              Top-ordered teas and snacks will rank here automatically as orders are billed.
            </p>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={chartData}
              layout="vertical"
              margin={{ top: 4, right: 18, left: 6, bottom: 4 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
              <XAxis
                type="number"
                tick={{ fontSize: 11, fill: '#64748b' }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v) => (dataKey === 'totalRevenue' ? `₹${v}` : `${v}`)}
              />
              <YAxis
                type="category"
                dataKey="shortName"
                width={105}
                tick={{ fontSize: 12, fill: '#334155', fontWeight: 500 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: '#f1f5f9' }}
                content={<CustomTooltip mode={mode} />}
              />
              <Bar dataKey={dataKey} radius={[0, 8, 8, 0]} barSize={24}>
                {chartData.map((entry, idx) => (
                  <Cell key={entry.name} fill={BAR_COLORS[idx % BAR_COLORS.length]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}
