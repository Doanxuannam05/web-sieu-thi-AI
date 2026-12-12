import React, { useState } from 'react';
import { AlertCircle, KeyRound, Lock, Phone, X } from 'lucide-react';
import { api } from '../services/api';

interface ForgotPasswordModalProps {
  initialIdentifier?: string;
  identifierLabel?: string;
  identifierPlaceholder?: string;
  accentButtonClass?: string;
  onClose: () => void;
  onResetSuccess: (identifier: string) => void;
}

export const ForgotPasswordModal: React.FC<ForgotPasswordModalProps> = ({
  initialIdentifier = '',
  identifierLabel = 'Số điện thoại, Email hoặc Tên đăng nhập',
  identifierPlaceholder = 'VD: 0909123456, nam.ql...',
  accentButtonClass = 'bg-slate-900 hover:bg-slate-800',
  onClose,
  onResetSuccess,
}) => {
  const [identifier, setIdentifier] = useState(initialIdentifier);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim()) {
      setError('Vui lòng nhập thông tin tài khoản.');
      return;
    }
    if (newPassword.trim().length < 6) {
      setError('Mật khẩu mới phải có ít nhất 6 ký tự.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Mật khẩu xác nhận không khớp.');
      return;
    }

    setError('');
    setLoading(true);
    try {
      await api.post('/auth/reset-password', {
        identifier: identifier.trim(),
        newPassword: newPassword.trim(),
      });
      onResetSuccess(identifier.trim());
    } catch (err: any) {
      setError(
        err?.response?.data?.error ||
          'Không tìm thấy tài khoản hoặc không thể đặt lại mật khẩu lúc này.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md p-6 relative animate-tab-in">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
          aria-label="Đóng"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2.5 mb-1.5">
          <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-900 flex items-center justify-center shrink-0">
            <KeyRound className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-950">Đặt lại mật khẩu</h2>
            <p className="text-xs text-slate-500">
              Nhập tài khoản và mật khẩu mới để cài đặt lại
            </p>
          </div>
        </div>

        {error && (
          <div className="mt-3 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleResetPassword} className="mt-4 space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              {identifierLabel}
            </label>
            <div className="relative">
              <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
              <input
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder={identifierPlaceholder}
                className="w-full pl-10 pr-3.5 py-2.5 border border-slate-300 rounded-xl text-sm outline-none focus:border-slate-900"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Mật khẩu mới (tối thiểu 6 ký tự)
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
              <input
                type="password"
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="••••••"
                className="w-full pl-10 pr-3.5 py-2.5 border border-slate-300 rounded-xl text-sm outline-none focus:border-slate-900"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Xác nhận mật khẩu mới
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
              <input
                type="password"
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••"
                className="w-full pl-10 pr-3.5 py-2.5 border border-slate-300 rounded-xl text-sm outline-none focus:border-slate-900"
                required
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className={`w-full py-2.5 rounded-xl text-white font-semibold text-sm transition cursor-pointer disabled:opacity-50 ${accentButtonClass}`}
          >
            {loading ? 'Đang cập nhật mật khẩu...' : 'Đặt lại mật khẩu'}
          </button>
        </form>
      </div>
    </div>
  );
};
