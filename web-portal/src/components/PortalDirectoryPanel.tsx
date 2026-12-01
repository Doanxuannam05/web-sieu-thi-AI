import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ShoppingBag, Store, ShieldCheck, ArrowUpRight } from 'lucide-react';

interface PortalDirectoryPanelProps {
  activePortal: 'admin' | 'store';
}

const listVariants = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: { staggerChildren: 0.08, delayChildren: 0.15 },
  },
};

const cardVariants = {
  hidden: { opacity: 0, y: 18, filter: 'blur(6px)' },
  show: {
    opacity: 1,
    y: 0,
    filter: 'blur(0px)',
    transition: { type: 'spring' as const, stiffness: 260, damping: 24 },
  },
};

export const PortalDirectoryPanel: React.FC<PortalDirectoryPanelProps> = ({ activePortal }) => {
  const portals = [
    {
      key: 'customer',
      title: 'Khách hàng O2O',
      tagline: 'Mua sắm • AI Thực đơn • Thẻ QR',
      path: '/customer',
      icon: ShoppingBag,
      dot: 'bg-rose-500',
      ring: 'hover:border-rose-400/50 hover:bg-white/[0.09]',
    },
    {
      key: 'store',
      title: 'Quản lý & Thu ngân POS',
      tagline: 'Bán hàng • Kho FEFO • Đơn Online',
      path: '/store/login',
      icon: Store,
      dot: 'bg-emerald-400',
      ring: 'hover:border-emerald-400/50 hover:bg-white/[0.09]',
    },
    {
      key: 'admin',
      title: 'Admin Toàn chuỗi',
      tagline: 'Chi nhánh • Master Data • Báo cáo',
      path: '/admin/login',
      icon: ShieldCheck,
      dot: 'bg-indigo-400',
      ring: 'hover:border-indigo-400/50 hover:bg-white/[0.09]',
    },
  ];

  return (
    <motion.div
      variants={listVariants}
      initial="hidden"
      animate="show"
      className="rounded-3xl border border-white/15 bg-white/[0.06] backdrop-blur-2xl p-8 flex flex-col justify-between text-white shadow-[0_24px_80px_rgba(0,0,0,0.45)]"
    >
      <div>
        <div className="flex items-center gap-2 mb-6">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-white/60">
            WinMart Đà Nẵng
          </span>
        </div>

        <h2 className="text-2xl font-bold tracking-tight text-white">Cổng truy cập</h2>
        <p className="text-xs text-white/55 mt-1.5 mb-7">
          Chọn không gian làm việc phù hợp với vai trò của bạn.
        </p>

        <div className="space-y-3">
          {portals.map((p) => {
            const Icon = p.icon;
            const isCurrent = p.key === activePortal;
            return (
              <motion.div key={p.key} variants={cardVariants} whileHover={{ x: 4 }} whileTap={{ scale: 0.99 }}>
                <Link
                  to={p.path}
                  className={`group flex items-center gap-4 p-4 rounded-2xl border transition-all duration-300 ${
                    isCurrent
                      ? 'border-white/35 bg-white/[0.14] shadow-lg'
                      : `border-white/10 bg-white/[0.04] ${p.ring}`
                  }`}
                >
                  <div className="w-11 h-11 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5 text-white" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm text-white">{p.title}</span>
                      {isCurrent && <span className={`w-1.5 h-1.5 rounded-full ${p.dot}`} />}
                    </div>
                    <p className="text-xs text-white/55 mt-0.5 truncate">{p.tagline}</p>
                  </div>
                  <ArrowUpRight className="w-4 h-4 text-white/40 group-hover:text-white group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                </Link>
              </motion.div>
            );
          })}
        </div>
      </div>

      <div className="mt-8 pt-5 border-t border-white/10 flex items-center justify-between text-[11px] text-white/40">
        <span>3 Chi nhánh Đà Nẵng</span>
        <span className="font-mono">O2O • FEFO • AI</span>
      </div>
    </motion.div>
  );
};
