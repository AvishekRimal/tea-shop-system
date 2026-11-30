'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import Sidebar from '../../component/admin/Sidebar';

export default function DashboardLayout({ children }) {
  const { user, loading } = useAuth();
  const router = useRouter();

  const role = user?.role?.toLowerCase();
  const isAdmin = role === 'admin' || role === 'shopkeeper';

  useEffect(() => {
    if (loading) return;

    if (!user) {
      router.push('/login');
    } else if (!isAdmin) {
      if (role === 'waiter') router.push('/waiter');
      else if (role === 'kitchen') router.push('/kitchen');
      else if (role === 'reception') router.push('/reception');
      else router.push('/login');
    }
  }, [user, loading, isAdmin, role, router]);

  if (loading || !user || !isAdmin) {
    return (
      <div className="h-screen bg-slate-50 flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <svg
            className="animate-spin h-8 w-8 text-slate-600"
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
          >
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
            />
          </svg>
          <span className="text-lg text-slate-500">Authenticating...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-slate-50">
      <Sidebar />
      <main className="flex-1 lg:ml-64 p-4 sm:p-6 lg:p-8 pt-20 lg:pt-8 min-w-0">
        {children}
      </main>
    </div>
  );
}
