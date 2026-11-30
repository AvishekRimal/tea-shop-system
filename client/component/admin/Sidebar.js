'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import {
  FiGrid,
  FiLayout,
  FiCoffee,
  FiClipboard,
  FiBell,
  FiCreditCard,
  FiBarChart2,
  FiUsers,
  FiLogOut,
  FiMenu,
  FiX,
} from 'react-icons/fi';

const NAV_ITEMS = [
  { name: 'Overview', href: '/dashboard', icon: FiGrid },
  { name: 'Tables', href: '/dashboard/tables', icon: FiLayout },
  { name: 'Menu', href: '/dashboard/menu', icon: FiCoffee },
  { name: 'Orders', href: '/dashboard/orders', icon: FiClipboard },
  { name: 'Waiter', href: '/dashboard/waiter', icon: FiBell },
  { name: 'Reception', href: '/dashboard/reception', icon: FiCreditCard },
  { name: 'Reports', href: '/dashboard/reports', icon: FiBarChart2 },
  { name: 'Users', href: '/dashboard/users', icon: FiUsers },
];

export default function Sidebar() {
  const pathname = usePathname();
  const { logout, user } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const sidebarContent = (
    <>
      {/* Branding Section */}
      <div className="p-6 flex items-center justify-between border-b border-slate-200/80">
        <div className="flex items-center gap-3">
          <div className="bg-gradient-to-br from-slate-900 to-emerald-800 p-2.5 rounded-xl shadow-sm">
            <FiCoffee className="text-white" size={20} />
          </div>
          <div>
            <h1 className="text-base font-bold text-slate-900 leading-tight">Tea Lounge</h1>
            <p className="text-[11px] font-medium text-slate-400">Admin Console</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
          aria-label="Close navigation"
        >
          <FiX size={20} />
        </button>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 p-4 space-y-1.5 overflow-y-auto">
        {NAV_ITEMS.map((item) => {
          const isActive = pathname === item.href;
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl transition-all text-sm font-medium relative ${
                isActive
                  ? 'bg-emerald-50 text-emerald-700 font-semibold'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {isActive && (
                <span className="absolute left-0 top-1/2 -translate-y-1/2 h-6 w-1 bg-emerald-600 rounded-r-full" />
              )}
              <Icon className="text-lg shrink-0" />
              <span>{item.name}</span>
            </Link>
          );
        })}
      </nav>

      {/* Footer / User Section */}
      <div className="p-4 border-t border-slate-200/80 bg-slate-50/70">
        <div className="flex items-center gap-3">
          {user?.image ? (
            <img
              src={user.image}
              alt={user.name || 'Admin'}
              className="w-10 h-10 rounded-full object-cover border border-slate-200"
            />
          ) : (
            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-slate-800 to-emerald-700 text-white flex items-center justify-center shrink-0">
              <span className="font-bold text-sm">
                {user?.name ? user.name.charAt(0).toUpperCase() : 'A'}
              </span>
            </div>
          )}
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-sm text-slate-800 truncate">{user?.name || 'Admin'}</p>
            <p className="text-xs text-slate-500">{user?.role || 'Administrator'}</p>
          </div>
          <button
            type="button"
            onClick={logout}
            title="Logout"
            className="text-slate-500 hover:text-red-600 p-2 rounded-lg hover:bg-red-50 transition-colors"
          >
            <FiLogOut size={18} />
          </button>
        </div>
      </div>
    </>
  );

  return (
    <>
      {/* Mobile Top Bar */}
      <div className="lg:hidden fixed top-0 left-0 right-0 h-14 bg-white/90 backdrop-blur-md border-b border-slate-200 px-4 flex items-center justify-between z-30">
        <div className="flex items-center gap-2.5">
          <div className="bg-gradient-to-br from-slate-900 to-emerald-800 p-1.5 rounded-lg">
            <FiCoffee className="text-white" size={16} />
          </div>
          <span className="font-bold text-slate-900 text-sm">Tea Lounge Admin</span>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          className="p-2 rounded-lg text-slate-700 hover:bg-slate-100"
          aria-label="Open navigation"
        >
          <FiMenu size={20} />
        </button>
      </div>

      {/* Mobile Backdrop */}
      {mobileOpen && (
        <div
          className="lg:hidden fixed inset-0 bg-slate-900/40 backdrop-blur-xs z-40"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Mobile Drawer */}
      <aside
        className={`lg:hidden fixed left-0 top-0 bottom-0 w-64 bg-white z-50 flex flex-col border-r border-slate-200 transform transition-transform duration-200 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {sidebarContent}
      </aside>

      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-64 bg-white min-h-screen flex-col fixed left-0 top-0 border-r border-slate-200/80 z-20">
        {sidebarContent}
      </aside>
    </>
  );
}
