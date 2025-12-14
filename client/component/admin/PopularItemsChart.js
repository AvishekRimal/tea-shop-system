'use client';
import { BarChart, Bar, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer } from 'recharts';

const PopularItemsChart = ({ data }) => {
  return (
    <div className="bg-white p-6 rounded-xl shadow-sm border h-96">
      <h3 className="font-bold text-gray-800 mb-4">Most Popular Items</h3>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          margin={{
            top: 5,
            right: 20,
            left: -10,
            bottom: 40,
          }}
        >
          <XAxis dataKey="_id" angle={-45} textAnchor="end" interval={0} />
          <YAxis />
          <Tooltip />
          <Legend />
          <Bar dataKey="totalSold" fill="#16a34a" name="Units Sold" />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
};

export default PopularItemsChart;