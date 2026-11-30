'use client';
import { useAuth } from '@/context/AuthContext';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { FiLogOut, FiCoffee } from 'react-icons/fi';

export default function WaiterLayout({ children }) {
  const { user, loading, logout } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading) return; // Wait until loading is complete before checking user status

    const role = user?.role?.toLowerCase();
    if (!user) {
      router.push('/login'); // Not logged in
    } else if (role !== 'waiter') {
      if (role === 'kitchen') router.push('/kitchen');
      else if (role === 'reception') router.push('/reception');
      else router.push('/dashboard'); // Admin or Shopkeeper
    }
  }, [user, loading, router]);

  // Consistent, professional loading state
  if (loading || !user || user.role?.toLowerCase() !== 'waiter') {
    return (
      <div className="h-screen bg-slate-50 flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <svg className="animate-spin h-8 w-8 text-slate-600" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
          <span className="text-lg text-slate-500">Authenticating...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 font-sans">
      {/* Modern, Sticky Navbar */}
      <header className="bg-white/80 backdrop-blur-lg sticky top-0 z-20 border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            
            {/* Left Side: Branding */}
            <div className="flex items-center gap-3">
              <FiCoffee className="text-blue-600" size={24} />
              <h1 className="text-xl font-bold text-slate-800">Waiter Panel</h1>
            </div>

            {/* Right Side: User Actions */}
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2.5">
                {user.image ? (
                  <img
                    src={user.image}
                    alt={user.name || 'Waiter'}
                    className="w-8 h-8 rounded-full object-cover border border-slate-200"
                  />
                ) : (
                  <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center text-xs font-bold">
                    {user.name ? user.name.charAt(0).toUpperCase() : 'W'}
                  </div>
                )}
                <span className="text-sm text-slate-600 hidden sm:block">
                  Hello, {user.name || 'Waiter'}
                </span>
              </div>
              <button
                onClick={logout}
                title="Logout"
                className="flex items-center gap-2 text-slate-500 hover:text-slate-900 transition-colors text-sm font-medium p-2 rounded-md hover:bg-slate-100"
              >
                <FiLogOut size={18} />
                <span className="hidden md:inline">Logout</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="max-w-7xl mx-auto p-4 sm:p-6 lg:p-8">
        {children}
      </main>
    </div>
  );
}