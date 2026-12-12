import React from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { clearAuthSession, UserProfile } from '../../store/authStore';
import { NotificationBell } from '../../components/NotificationBell';

interface StoreLayoutProps {
  user: UserProfile;
  onLogout: () => void;
  children: React.ReactNode;
}

export const StoreLayout: React.FC<StoreLayoutProps> = ({ user, onLogout, children }) => {
  const navigate = useNavigate();
  const location = useLocation();

  const handleLogout = () => {
    clearAuthSession('store');
    onLogout();
    navigate('/store/login');
  };

  const navItems = [
    { to: '/store/dashboard', label: 'Tổng quan', roles: ['StoreManager'] },
    { to: '/store/pos', label: 'Thu ngân POS', roles: ['StoreManager', 'Staff'] },
    { to: '/store/online-orders', label: 'Đơn Online', roles: ['StoreManager', 'Staff'] },
    { to: '/store/inventory', label: 'Kho FEFO', roles: ['StoreManager', 'Staff'] },
    { to: '/store/vouchers', label: 'Khuyến mãi', roles: ['StoreManager'] },
    { to: '/store/ai-agents', label: 'AI Agents', roles: ['StoreManager'] },
  ].filter((item) => item.roles.includes(user.role));

  return (
    <div className="min-h-screen bg-[#fafafa] text-zinc-950 flex flex-col overflow-x-clip">
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-zinc-200/80 shadow-[0_1px_12px_rgba(15,23,42,0.06)]">
        <div className="max-w-[1360px] mx-auto px-6 h-16 flex items-center justify-between gap-6">
          <div className="flex items-center gap-8">
            <div className="flex items-baseline gap-2 shrink-0">
              <span className="text-base font-extrabold tracking-tight text-zinc-950">WinMart</span>
              <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-emerald-700">
                {user.branchName || 'Store'}
              </span>
            </div>

            <nav className="hidden md:flex items-center gap-1">
              {navItems.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `relative px-3.5 py-2 text-[13px] font-medium transition-colors ${
                      isActive ? 'text-zinc-950' : 'text-zinc-500 hover:text-zinc-900'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <span className="relative z-10">{item.label}</span>
                      {isActive && (
                        <motion.span
                          layoutId="store-top-nav-indicator"
                          transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                          className="absolute left-2 right-2 -bottom-[13px] h-[2px] bg-emerald-600 rounded-full"
                        />
                      )}
                    </>
                  )}
                </NavLink>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-5 shrink-0">
            <div className="hidden xl:flex items-center gap-4 text-xs font-medium text-zinc-400 border-r border-zinc-200 pr-5">
              <Link to="/admin/login" className="hover:text-zinc-900 transition-colors">
                Admin
              </Link>
              <Link to="/customer" className="hover:text-zinc-900 transition-colors">
                Trang Khách hàng
              </Link>
            </div>

            <div className="flex items-center gap-3.5">
              <NotificationBell
                phoneNumber={user.phoneNumber}
                branchId={user.branchId}
                role={user.role}
                canBroadcast={user.role === 'StoreManager'}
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
      </header>

      <main className="flex-1 max-w-[1360px] w-full mx-auto px-6 py-8">
        <div key={location.pathname} className="animate-tab-in">
          {children}
        </div>
      </main>

      <footer className="border-t border-zinc-200/80 bg-white mt-auto">
        <div className="max-w-[1360px] mx-auto px-6 py-4 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
          <span>© 2026 WinMart Đà Nẵng Store Ops · POS & Kho FEFO</span>
          <span>{user.branchName || 'Hệ thống WinMart Đà Nẵng'}</span>
        </div>
      </footer>
    </div>
  );
};
