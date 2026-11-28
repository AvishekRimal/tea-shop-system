// 'use client';
// import Link from 'next/link';
// import { usePathname } from 'next/navigation';
// import { useAuth } from '@/context/AuthContext';
// import { FaHome, FaChair, FaUtensils, FaClipboardList, FaSignOutAlt } from 'react-icons/fa';

// const Sidebar = () => {
//   const pathname = usePathname();
//   const { logout } = useAuth();

//   const navItems = [
//     { name: 'Overview', href: '/dashboard', icon: <FaHome /> },
//     { name: 'Table Management', href: '/dashboard/tables', icon: <FaChair /> },
//     { name: 'Menu Items', href: '/dashboard/menu', icon: <FaUtensils /> },
//     { name: 'Live Orders', href: '/dashboard/orders', icon: <FaClipboardList /> },
//   ];

//   return (
//     <div className="w-64 bg-gray-900 text-white min-h-screen flex flex-col fixed left-0 top-0">
//       <div className="p-6 text-2xl font-bold text-center border-b border-gray-700">
//         ☕ Tea Admin
//       </div>
      
//       <nav className="flex-1 p-4 space-y-2">
//         {navItems.map((item) => (
//           <Link 
//             key={item.href} 
//             href={item.href}
//             className={`flex items-center gap-3 p-3 rounded-xl transition-all ${
//               pathname === item.href 
//                 ? 'bg-green-600 shadow-lg text-white' 
//                 : 'text-gray-400 hover:bg-gray-800 hover:text-white'
//             }`}
//           >
//             {item.icon}
//             <span className="font-medium">{item.name}</span>
//           </Link>
//         ))}
//       </nav>

//       <div className="p-4 border-t border-gray-700">
//         <button 
//           onClick={logout}
//           className="flex items-center gap-3 w-full p-3 text-red-400 hover:bg-gray-800 rounded-xl transition"
//         >
//           <FaSignOutAlt />
//           <span>Logout</span>
//         </button>
//       </div>
//     </div>
//   );
// };

// export default Sidebar;


'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import {
  FiGrid,
  FiLayout,
  FiCoffee,
  FiClipboard,
  FiBell,
  FiBarChart2,
  FiUsers,
  FiLogOut,
} from 'react-icons/fi';

const Sidebar = () => {
  const pathname = usePathname();
  const { logout, user } = useAuth(); // Get user for personalization

  const navItems = [
    { name: 'Overview', href: '/dashboard', icon: <FiGrid /> },
    { name: 'Tables', href: '/dashboard/tables', icon: <FiLayout /> },
    { name: 'Menu', href: '/dashboard/menu', icon: <FiCoffee /> },
    { name: 'Orders', href: '/dashboard/orders', icon: <FiClipboard /> },
    { name: 'Waiter', href: '/dashboard/waiter', icon: <FiBell /> },
    { name: 'Reports', href: '/dashboard/reports', icon: <FiBarChart2 /> },
    { name: 'Users', href: '/dashboard/users', icon: <FiUsers /> },
  ];

  return (
    <aside className="w-64 bg-white min-h-screen flex flex-col fixed left-0 top-0 border-r border-slate-200">
      {/* Branding Section */}
      <div className="p-6 flex items-center gap-3 border-b border-slate-200">
        <div className="bg-slate-800 p-2 rounded-lg">
          <FiCoffee className="text-white" size={24} />
        </div>
        <h1 className="text-xl font-bold text-slate-800">Admin Panel</h1>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 p-4 space-y-2">
        {navItems.map((item) => {
          const isActive = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-3 p-3 rounded-lg transition-all text-sm font-medium relative ${
                isActive
                  ? 'bg-blue-50 text-blue-600'
                  : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {/* Active link indicator bar */}
              {isActive && (
                <span className="absolute left-0 top-1/2 -translate-y-1/2 h-6 w-1 bg-blue-600 rounded-r-full"></span>
              )}
              <span className="text-lg">{item.icon}</span>
              <span>{item.name}</span>
            </Link>
          );
        })}
      </nav>

      {/* Footer / User Section */}
      <div className="p-4 border-t border-slate-200">
        <div className="flex items-center gap-3">
          {user?.image ? (
            <img
              src={user.image}
              alt={user.name || 'Admin'}
              className="w-10 h-10 rounded-full object-cover border border-slate-200"
            />
          ) : (
            <div className="w-10 h-10 rounded-full bg-slate-200 flex items-center justify-center">
              <span className="font-bold text-slate-600">
                {user?.name ? user.name.charAt(0).toUpperCase() : 'A'}
              </span>
            </div>
          )}
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-sm text-slate-800 truncate">{user?.name || 'Admin'}</p>
            <p className="text-xs text-slate-500">{user?.role || 'Administrator'}</p>
          </div>
          <button
            onClick={logout}
            title="Logout"
            className="text-slate-500 hover:text-red-500 p-2 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <FiLogOut size={20} />
          </button>
        </div>
      </div>
    </aside>
  );
};

export default Sidebar;