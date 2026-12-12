import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Lock,
  Phone,
  AlertCircle,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
} from 'lucide-react';
import { api } from '../../services/api';
import { saveAuthSession, UserProfile } from '../../store/authStore';
import AuthSectionOne from '../../components/ui/auth-section-1';
import { ForgotPasswordModal } from '../../components/ForgotPasswordModal';

export const AdminLoginPage: React.FC<{ onLogin: (user: UserProfile) => void }> = ({ onLogin }) => {
  const [identifier, setIdentifier] = useState('0900000001');
  const [password, setPassword] = useState('123456');
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [forgotOpen, setForgotOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const submitLogin = async (idValue: string, passValue: string) => {
    setError('');
    setLoading(true);
    try {
      const { data } = await api.post('/auth/login', {
        identifier: idValue,
        password: passValue,
      });
      if (data.user.role !== 'Admin') {
        setError('Cổng này chỉ dành riêng cho Quản trị viên Chuỗi (Admin).');
        return;
      }
      saveAuthSession('admin', data.accessToken, data.refreshToken, data.user);
      onLogin(data.user);
      navigate('/admin/dashboard');
    } catch (err: any) {
      setError(err.response?.data?.error || 'Sai thông tin đăng nhập hoặc máy chủ chưa khởi chạy.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthSectionOne
      title="WinMart HQ Admin"
      subtitle="Quản trị Chuỗi Siêu thị Đà Nẵng O2O"
      gradientColors={['#FFFFFF', '#6366F1', '#FC7819', '#FFFFFF']}
      heroHeading={
        <>
          Quản trị toàn chuỗi,
          <br />
          Tối ưu từng lô hàng
        </>
      }
      leftContent={
        <div>
          {successMsg && (
            <div className="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
              <span>{successMsg}</span>
            </div>
          )}

          {error && (
            <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitLogin(identifier, password);
            }}
            className="space-y-4"
          >
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Tài khoản Admin</label>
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
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-semibold text-slate-600">Mật khẩu</label>
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setSuccessMsg('');
                    setForgotOpen(true);
                  }}
                  className="text-xs font-semibold text-indigo-600 hover:underline cursor-pointer"
                >
                  Quên mật khẩu?
                </button>
              </div>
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
              <span>{loading ? 'Đang xác thực...' : 'Đăng nhập Admin'}</span>
              <ArrowRight className="w-4 h-4" />
            </motion.button>
          </form>

          <div className="mt-6 pt-5 border-t border-black/10">
            <button
              type="button"
              onClick={() => submitLogin('0900000001', '123456')}
              className="w-full py-2.5 px-3 rounded-[10px] border border-black/15 hover:border-black hover:bg-black/[0.03] text-xs font-semibold text-slate-800 transition cursor-pointer"
            >
              Vào nhanh Admin Demo (0900000001 / 123456)
            </button>
          </div>

          {forgotOpen && (
            <ForgotPasswordModal
              initialIdentifier={identifier}
              identifierLabel="Tài khoản Admin (SĐT, Email hoặc admin.ql)"
              identifierPlaceholder="VD: 0900000001 hoặc admin@winmart-dn.vn"
              accentButtonClass="bg-black hover:bg-black/85"
              onClose={() => setForgotOpen(false)}
              onResetSuccess={(resetId) => {
                setForgotOpen(false);
                setIdentifier(resetId);
                setPassword('');
                setError('');
                setSuccessMsg('Đặt lại mật khẩu thành công! Vui lòng đăng nhập bằng mật khẩu mới.');
              }}
            />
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
            className="group flex items-center justify-between gap-2 rounded-xl border border-white/25 bg-black/35 px-4 py-3 backdrop-blur-md hover:bg-black/55 hover:border-white/50 transition"
          >
            <span className="text-xs font-semibold text-white">Cửa hàng & POS</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-white/60 group-hover:text-white" />
          </Link>
          <Link
            to="/admin/login"
            className="flex items-center justify-between gap-2 rounded-xl border border-white/60 bg-white/20 px-4 py-3 backdrop-blur-md"
          >
            <span className="text-xs font-bold text-white">Admin Chuỗi</span>
            <span className="w-2 h-2 rounded-full bg-indigo-300" />
          </Link>
        </div>
      }
    />
  );
};
