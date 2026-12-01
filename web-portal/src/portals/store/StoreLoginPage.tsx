import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Lock,
  Phone,
  AlertCircle,
  ArrowRight,
  ChevronDown,
  MapPin,
  ArrowUpRight,
} from 'lucide-react';
import { api } from '../../services/api';
import { saveAuthSession, UserProfile } from '../../store/authStore';
import AuthSectionOne from '../../components/ui/auth-section-1';

interface BranchItem {
  id: number;
  code: string;
  name: string;
  address: string;
}

const DEFAULT_BRANCHES: BranchItem[] = [
  {
    id: 1,
    code: 'CN01',
    name: 'WinMart Vincom Plaza Đà Nẵng',
    address: '910A Ngô Quyền, Phường An Hải Bắc, Quận Sơn Trà, TP. Đà Nẵng',
  },
  {
    id: 2,
    code: 'CN02',
    name: 'WinMart Hải Châu Đà Nẵng',
    address: '255–257 Hùng Vương, Phường Vĩnh Trung, Quận Hải Châu, TP. Đà Nẵng',
  },
  {
    id: 3,
    code: 'CN03',
    name: 'WinMart+ Nguyễn Văn Linh Đà Nẵng',
    address: '128 Nguyễn Văn Linh, Phường Nam Dương, Quận Hải Châu, TP. Đà Nẵng',
  },
];

const BRANCH_DEMO_MAP: Record<string, { manager: string; staff: string }> = {
  CN01: { manager: '0900000002', staff: '0900000004' },
  CN02: { manager: '0900000003', staff: '0900000006' },
  CN03: { manager: '0900000005', staff: '0900000007' },
};

export const StoreLoginPage: React.FC<{ onLogin: (user: UserProfile) => void }> = ({ onLogin }) => {
  const [branches, setBranches] = useState<BranchItem[]>(DEFAULT_BRANCHES);
  const [selectedBranch, setSelectedBranch] = useState<BranchItem | null>(DEFAULT_BRANCHES[0]);
  const [branchMenuOpen, setBranchMenuOpen] = useState(false);
  const [identifier, setIdentifier] = useState('0900000002');
  const [password, setPassword] = useState('123456');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    api
      .get('/branches')
      .then((res) => {
        if (Array.isArray(res.data) && res.data.length > 0) {
          setBranches(res.data);
          setSelectedBranch(res.data[0]);
        }
      })
      .catch(() => {});
  }, []);

  const submitLogin = async (idValue: string, passValue: string) => {
    setError('');
    setLoading(true);
    try {
      const { data } = await api.post('/auth/login', {
        identifier: idValue,
        password: passValue,
      });
      if (data.user.role !== 'StoreManager' && data.user.role !== 'Staff') {
        setError('Cổng này chỉ dành cho Quản lý chi nhánh và Thu ngân POS.');
        return;
      }
      saveAuthSession('store', data.accessToken, data.refreshToken, data.user);
      onLogin(data.user);
      navigate(data.user.role === 'Staff' ? '/store/pos' : '/store/dashboard');
    } catch (err: any) {
      setError(err.response?.data?.error || 'Sai thông tin đăng nhập hoặc máy chủ chưa khởi chạy.');
    } finally {
      setLoading(false);
    }
  };

  const handleSelectBranch = (b: BranchItem) => {
    setSelectedBranch(b);
    setBranchMenuOpen(false);
    const demo = BRANCH_DEMO_MAP[b.code];
    if (demo) setIdentifier(demo.manager);
  };

  const currentDemo = selectedBranch ? BRANCH_DEMO_MAP[selectedBranch.code] : null;

  return (
    <AuthSectionOne
      title="WinMart Store Ops"
      subtitle="Đăng nhập Quản lý chi nhánh & Thu ngân POS"
      gradientColors={['#FFFFFF', '#10B981', '#059669', '#FFFFFF']}
      heroHeading={
        <>
          Tươi ngon mỗi ngày,
          <br />
          Vận hành thông minh
        </>
      }
      leftContent={
        <div>
          {error && (
            <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Branch Selector Dropdown */}
          <div className="mb-4 relative">
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              Chi nhánh WinMart Đà Nẵng ({branches.length || 3} cơ sở)
            </label>
            <button
              type="button"
              onClick={() => setBranchMenuOpen((o) => !o)}
              className="w-full flex items-center justify-between gap-2 px-4 py-3 bg-white hover:bg-slate-50 border border-black/20 rounded-[10px] text-left transition cursor-pointer"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <MapPin className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="text-sm font-semibold text-slate-800 truncate">
                  {selectedBranch ? `${selectedBranch.code} — ${selectedBranch.name}` : 'Chọn chi nhánh'}
                </span>
              </div>
              <ChevronDown
                className={`w-4 h-4 text-slate-400 shrink-0 transition-transform duration-200 ${
                  branchMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            <AnimatePresence>
              {branchMenuOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -6, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.98 }}
                  transition={{ duration: 0.16 }}
                  className="absolute left-0 right-0 mt-1.5 z-30 bg-white rounded-xl border border-black/15 shadow-2xl overflow-hidden divide-y divide-slate-100"
                >
                  {branches.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => handleSelectBranch(b)}
                      className={`w-full px-4 py-3 text-left transition cursor-pointer ${
                        selectedBranch?.id === b.id ? 'bg-emerald-50' : 'hover:bg-slate-50'
                      }`}
                    >
                      <p className="text-xs font-bold text-slate-900">
                        <span className="font-mono text-emerald-700 mr-1.5">{b.code}</span>
                        {b.name}
                      </p>
                      <p className="text-[11px] text-slate-400 truncate mt-0.5">{b.address}</p>
                    </button>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitLogin(identifier, password);
            }}
            className="space-y-4"
          >
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Số điện thoại</label>
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                <input
                  type="text"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  className="w-full pl-10 pr-4 py-3 bg-white border border-black/20 rounded-[10px] text-sm focus:border-black outline-none transition"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Mật khẩu</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-10 pr-4 py-3 bg-white border border-black/20 rounded-[10px] text-sm focus:border-black outline-none transition"
                  required
                />
              </div>
            </div>

            <motion.button
              whileHover={{ scale: 1.01 }}
              whileTap={{ scale: 0.98 }}
              type="submit"
              disabled={loading}
              className="mt-2 flex h-12 w-full items-center justify-center gap-2 rounded-[10px] bg-black text-base font-semibold text-white transition-colors hover:bg-black/85 disabled:opacity-50 cursor-pointer"
            >
              <span>{loading ? 'Đang đăng nhập...' : 'Đăng nhập'}</span>
              <ArrowRight className="w-4 h-4" />
            </motion.button>
          </form>

          {currentDemo && (
            <div className="mt-6 pt-5 border-t border-black/10">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-black/40 mb-2.5">
                Vào nhanh tại {selectedBranch?.code}
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setIdentifier(currentDemo.manager);
                    setPassword('123456');
                    submitLogin(currentDemo.manager, '123456');
                  }}
                  className="py-2.5 px-3 rounded-[10px] border border-black/15 hover:border-black hover:bg-black/[0.03] text-xs font-semibold text-slate-800 transition cursor-pointer"
                >
                  Quản lý ({currentDemo.manager})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIdentifier(currentDemo.staff);
                    setPassword('123456');
                    submitLogin(currentDemo.staff, '123456');
                  }}
                  className="py-2.5 px-3 rounded-[10px] border border-black/15 hover:border-black hover:bg-black/[0.03] text-xs font-semibold text-slate-800 transition cursor-pointer"
                >
                  Thu ngân POS ({currentDemo.staff})
                </button>
              </div>
            </div>
          )}
        </div>
      }
      rightFooter={
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <Link
            to="/customer"
            className="group flex items-center justify-between gap-2 rounded-xl border border-white/25 bg-black/35 px-4 py-3 backdrop-blur-md hover:bg-black/55 hover:border-white/50 transition"
          >
            <span className="text-xs font-semibold text-white">Khách hàng</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-white/60 group-hover:text-white" />
          </Link>
          <Link
            to="/store/login"
            className="flex items-center justify-between gap-2 rounded-xl border border-white/60 bg-white/20 px-4 py-3 backdrop-blur-md"
          >
            <span className="text-xs font-bold text-white">Cửa hàng & POS</span>
            <span className="w-2 h-2 rounded-full bg-emerald-300" />
          </Link>
          <Link
            to="/admin/login"
            className="group flex items-center justify-between gap-2 rounded-xl border border-white/25 bg-black/35 px-4 py-3 backdrop-blur-md hover:bg-black/55 hover:border-white/50 transition"
          >
            <span className="text-xs font-semibold text-white">Admin Chuỗi</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-white/60 group-hover:text-white" />
          </Link>
        </div>
      }
    />
  );
};
