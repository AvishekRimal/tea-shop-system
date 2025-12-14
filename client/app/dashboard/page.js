'use client';
import { useAuth } from '@/context/AuthContext';
import { useEffect, useState } from 'react';
import api from '@/utils/api';
import PopularItemsChart from '../../component/admin/PopularItemsChart';

export default function DashboardHome() {
  const { user } = useAuth();
  const [stats, setStats] = useState({ dailyRevenue: 0, activeOrders: 0, occupiedTables: 0 });
  const [popularItems, setPopularItems] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchAnalytics = async () => {
      try {
        const [summaryRes, popularRes] = await Promise.all([
          api.get('/analytics/summary'),
          api.get('/analytics/popular-items')
        ]);
        setStats(summaryRes.data);
        setPopularItems(popularRes.data);
      } catch (err) {
        console.error("Failed to fetch analytics", err);
      }
      setLoading(false);
    };

    fetchAnalytics();
  }, []);

  return (
    <div>
      <h1 className="text-3xl font-bold text-gray-800">Hello, {user?.name} 👋</h1>
      <p className="text-gray-500 mt-2">Here's a summary of your shop's activity today.</p>

      {/* Live Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-8">
        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
          <h3 className="text-gray-500 text-sm font-bold uppercase">Today's Revenue</h3>
          <p className="text-3xl font-bold text-gray-800 mt-2">
            {loading ? '...' : `₹${stats.dailyRevenue.toFixed(2)}`}
          </p>
        </div>
        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
          <h3 className="text-gray-500 text-sm font-bold uppercase">Active Orders</h3>
          <p className="text-3xl font-bold text-blue-600 mt-2">
            {loading ? '...' : stats.activeOrders}
          </p>
        </div>
        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
          <h3 className="text-gray-500 text-sm font-bold uppercase">Tables Occupied</h3>
          <p className="text-3xl font-bold text-green-600 mt-2">
            {loading ? '...' : stats.occupiedTables}
          </p>
        </div>
      </div>

      {/* Popular Items Chart */}
      <div className="mt-8">
        {loading ? (
          <div className="bg-white p-6 rounded-xl h-96 flex items-center justify-center">Loading chart...</div>
        ) : (
          <PopularItemsChart data={popularItems} />
        )}
      </div>
    </div>
  );
}