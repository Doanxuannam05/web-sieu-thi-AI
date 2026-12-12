import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  KeyRound,
  Lock,
  Phone,
  ShieldCheck,
  X,
} from 'lucide-react';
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
  const [step, setStep] = useState<'request' | 'confirm'>('request');
  const [identifier, setIdentifier] = useState(initialIdentifier);
  const [otpCode, setOtpCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [maskedTarget, setMaskedTarget] = useState('');
  const [demoOtp, setDemoOtp] = useState<string | null>(null);
  const [deliveryChannel, setDeliveryChannel] = useState<string>('demo');
  const [countdown, setCountdown] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = window.setInterval(() => {
      setCountdown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [countdown]);

  const formatCountdown = (sec: number) => {
    const m = Math.floor(sec / 60)
      .toString()
      .padStart(2, '0');
    const s = (sec % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  const handleRequestOtp = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!identifier.trim()) {
      setError('Vui lòng nhập thông tin tài khoản.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const { data } = await api.post('/auth/forgot-password', {
        identifier: identifier.trim(),
      });
      setMaskedTarget(data.maskedTarget || identifier.trim());
      setDemoOtp(data.demoOtp || null);
      setDeliveryChannel(data.deliveryChannel || 'demo');
      setCountdown(data.expiresInSeconds || 600);
      setStep('confirm');
    } catch (err: any) {
      setError(
        err?.response?.data?.error ||
          'Không tìm thấy tài khoản hoặc không thể gửi mã OTP lúc này.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (otpCode.trim().length !== 6) {
      setError('Mã OTP phải gồm đúng 6 chữ số.');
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
        otpCode: otpCode.trim(),
        newPassword: newPassword.trim(),
      });
      onResetSuccess(identifier.trim());
    } catch (err: any) {
      setError(
        err?.response?.data?.error ||
          'Không thể đặt lại mật khẩu. Vui lòng kiểm tra mã OTP.'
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
            <h2 className="text-lg font-bold text-slate-950">Quên mật khẩu</h2>
            <p className="text-xs text-slate-500">
              {step === 'request'
                ? 'Bước 1/2: Nhập tài khoản để nhận mã xác nhận OTP'
                : 'Bước 2/2: Nhập mã OTP 6 số và mật khẩu mới'}
            </p>
          </div>
        </div>

        {error && (
          <div className="mt-3 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {step === 'request' ? (
          <form onSubmit={handleRequestOtp} className="mt-4 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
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

            <button
              type="submit"
              disabled={loading}
              className={`w-full py-2.5 rounded-xl text-white font-semibold text-sm transition cursor-pointer disabled:opacity-50 ${accentButtonClass}`}
            >
              {loading ? 'Đang tạo mã OTP...' : 'Gửi mã xác nhận (OTP)'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleResetPassword} className="mt-4 space-y-3.5">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1.5">
              <div className="flex items-center justify-between text-slate-600">
                <span>
                  Tài khoản: <b className="text-slate-900">{maskedTarget}</b>
                </span>
                <span className="font-mono font-semibold text-rose-600">
                  {countdown > 0 ? formatCountdown(countdown) : 'Hết hạn'}
                </span>
              </div>

              {deliveryChannel === 'email' ? (
                <p className="text-emerald-700 font-medium flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  Đã gửi OTP tới email của bạn. Vui lòng kiểm tra hộp thư.
                </p>
              ) : demoOtp ? (
                <div className="mt-1 p-2.5 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-between gap-2">
                  <span className="text-amber-900">
                    Mã OTP xác thực:{' '}
                    <b className="font-mono text-sm tracking-widest text-slate-950">{demoOtp}</b>
                  </span>
                  <button
                    type="button"
                    onClick={() => setOtpCode(demoOtp)}
                    className="px-2.5 py-1 rounded-lg bg-amber-900 text-white text-[11px] font-semibold hover:bg-amber-800 cursor-pointer shrink-0"
                  >
                    Điền mã
                  </button>
                </div>
              ) : null}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Mã OTP (6 số)
              </label>
              <div className="relative">
                <ShieldCheck className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Nhập 6 chữ số OTP"
                  inputMode="numeric"
                  maxLength={6}
                  className="w-full pl-10 pr-3.5 py-2.5 border border-slate-300 rounded-xl text-sm font-mono tracking-[0.2em] outline-none focus:border-slate-900"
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

            <div className="flex items-center justify-between pt-1 text-xs">
              <button
                type="button"
                onClick={() => {
                  setStep('request');
                  setError('');
                  setOtpCode('');
                }}
                className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-900 font-medium cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Đổi tài khoản
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => handleRequestOtp()}
                className="font-semibold text-rose-600 hover:underline cursor-pointer disabled:opacity-50"
              >
                Gửi lại mã OTP
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
