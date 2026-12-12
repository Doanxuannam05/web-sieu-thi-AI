import React from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { clearAuthSession, UserProfile } from '../../store/authStore';
import { NotificationBell } from '../../components/NotificationBell';

interface AdminLayoutProps {
  user: UserProfile;
  onLogout: () => void;
  children: React.ReactNode;
}

const ADMIN_NAV = [
  { to: '/admin/dashboard', label: 'Tổng quan' },
  { to: '/admin/branches', label: 'Chi nhánh' },
  { to: '/admin/products', label: 'Sản phẩm' },
  { to: '/admin/orders', label: 'Đơn hàng' },
  { to: '/admin/inventory', label: 'Kho FEFO' },
  { to: '/admin/vouchers', label: 'Khuyến mãi' },
  { to: '/admin/ai-agents', label: 'AI Agents' },
  { to: '/admin/users', label: 'Nhân sự' },
  { to: '/admin/customers', label: 'Khách hàng' },
];

export const AdminLayout: React.FC<AdminLayoutProps> = ({ user, onLogout, children }) => {
  const navigate = useNavigate();
  const location = useLocation();

  const handleLogout = () => {
    clearAuthSession('admin');
    onLogout();
    navigate('/admin/login');
  };

  return (
    <div className="min-h-screen bg-[#fafafa] text-zinc-950 flex flex-col overflow-x-clip">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-zinc-200/80 shadow-[0_1px_12px_rgba(15,23,42,0.06)]">
        <div className="max-w-[1360px] mx-auto px-6 h-16 flex items-center justify-between gap-6">
          {/* Brand */}
          <div className="flex items-center gap-8">
            <Link to="/admin/dashboard" className="flex items-baseline gap-2 shrink-0">
              <span className="text-base font-extrabold tracking-tight text-zinc-950">WinMart</span>
              <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-zinc-400">
                Admin
              </span>
            </Link>

            {/* Horizontal Navigation */}
            <nav className="hidden lg:flex items-center gap-0.5">
              {ADMIN_NAV.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `relative px-2.5 py-2 text-[13px] font-medium whitespace-nowrap transition-colors ${
                      isActive ? 'text-zinc-950' : 'text-zinc-500 hover:text-zinc-900'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <span className="relative z-10">{item.label}</span>
                      {isActive && (
                        <motion.span
                          layoutId="admin-top-nav-indicator"
                          transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                          className="absolute left-2 right-2 -bottom-[13px] h-[2px] bg-zinc-950 rounded-full"
                        />
                      )}
                    </>
                  )}
                </NavLink>
              ))}
            </nav>
          </div>

          {/* Right User & Single Logout */}
          <div className="flex items-center gap-4 shrink-0">
            <div className="hidden 2xl:flex items-center gap-4 text-xs font-medium text-zinc-400 border-r border-zinc-200 pr-4 whitespace-nowrap">
              <Link to="/store/login" className="hover:text-zinc-900 transition-colors">
                Cổng POS
              </Link>
              <Link to="/customer" className="hover:text-zinc-900 transition-colors">
                Trang Khách hàng
              </Link>
            </div>

            <div className="flex items-center gap-3.5">
              <NotificationBell
                phoneNumber={user.phoneNumber}
                role="Admin"
                canBroadcast={true}
                manageRealtime={true}
              />
              <span className="hidden sm:inline text-xs font-medium text-zinc-600">
                {user.fullName}
              </span>
              <button
                onClick={handleLogout}
                className="px-3.5 py-1.5 rounded-lg border border-zinc-200 hover:border-zinc-900 hover:bg-zinc-900 text-xs font-semibold text-zinc-700 hover:text-white transition-all cursor-pointer"
              >
                Đăng xuất
              </button>
            </div>
          </div>
        </div>

        {/* Mobile/Tablet Horizontal Scroll Nav */}
        <div className="lg:hidden border-t border-zinc-100 px-4 py-2 flex items-center gap-1.5 overflow-x-auto">
          {ADMIN_NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap transition-colors ${
                  isActive ? 'bg-zinc-950 text-white' : 'text-zinc-500 hover:bg-zinc-100'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1360px] w-full mx-auto px-6 py-8">
        <div key={location.pathname} className="animate-tab-in">
          {children}
        </div>
      </main>

      <footer className="border-t border-zinc-200/80 bg-white mt-auto">
        <div className="max-w-[1360px] mx-auto px-6 py-4 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
          <span>© 2026 WinMart Đà Nẵng HQ · Quản trị Chuỗi Siêu thị O2O</span>
          <span>CN01 Sơn Trà · CN02 Hải Châu · CN03 Nguyễn Văn Linh</span>
        </div>
      </footer>
    </div>
  );
};
