import React, { useEffect, useState } from 'react';
import { X, Sparkles, AlertCircle, CheckCircle2, ArrowLeft, KeyRound, ShieldCheck, Lock, Phone } from 'lucide-react';
import { api } from '../../services/api';
import { saveAuthSession, UserProfile } from '../../store/authStore';

const PREF_TAGS = ['Eat Clean', 'Gia đình có trẻ nhỏ', 'Nấu ăn nhanh', 'Bữa sáng', 'Salad'];

interface CustomerAuthModalProps {
  onClose: () => void;
  onSuccess: (user: UserProfile, syncMessage?: string) => void;
}

export const CustomerAuthModal: React.FC<CustomerAuthModalProps> = ({ onClose, onSuccess }) => {
  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>('login');
  const [forgotStep, setForgotStep] = useState<'request' | 'confirm'>('request');
  const [fullName, setFullName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('0909123456');
  const [password, setPassword] = useState('123456');
  const [tags, setTags] = useState<string[]>(['Eat Clean']);

  const [otpCode, setOtpCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [maskedTarget, setMaskedTarget] = useState('');
  const [demoOtp, setDemoOtp] = useState<string | null>(null);
  const [deliveryChannel, setDeliveryChannel] = useState('demo');
  const [countdown, setCountdown] = useState(0);

  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = window.setInterval(() => {
      setCountdown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [countdown]);

  const formatCountdown = (sec: number) => {
    const m = Math.floor(sec / 60).toString().padStart(2, '0');
    const s = (sec % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  const toggleTag = (t: string) =>
    setTags((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setLoading(true);
    try {
      if (mode === 'register') {
        const { data } = await api.post('/auth/register', {
          fullName,
          phoneNumber,
          password,
          branchId: 1,
          preferenceTags: tags.join(','),
        });
        saveAuthSession('customer', data.accessToken, data.refreshToken, data.user);
        const msg = data.loyaltySynced
          ? `🎉 Đã tự động đồng bộ ${data.syncedPoints} điểm thưởng và lịch sử mua tại quầy POS của SĐT ${phoneNumber}!`
          : undefined;
        onSuccess(data.user, msg);
      } else {
        const { data } = await api.post('/auth/login', {
          identifier: phoneNumber,
          password,
        });
        saveAuthSession('customer', data.accessToken, data.refreshToken, data.user);
        onSuccess(data.user);
      }
    } catch (err: any) {
      if (err?.response?.data?.error) {
        setError(err.response.data.error);
      } else if (!err?.response) {
        setError(
          'Máy chủ đang khởi động lại hoặc chưa kết nối được API. Vui lòng thử lại sau giây lát.'
        );
      } else {
        setError('Không thể đăng nhập/đăng ký. Vui lòng kiểm tra lại.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleRequestOtp = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!phoneNumber.trim()) {
      setError('Vui lòng nhập số điện thoại hoặc email tài khoản.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const { data } = await api.post('/auth/forgot-password', {
        identifier: phoneNumber.trim(),
      });
      setMaskedTarget(data.maskedTarget || phoneNumber.trim());
      setDemoOtp(data.demoOtp || null);
      setDeliveryChannel(data.deliveryChannel || 'demo');
      setCountdown(data.expiresInSeconds || 600);
      setForgotStep('confirm');
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Không tìm thấy tài khoản khớp với thông tin này.');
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
    if (newPassword !== confirmNewPassword) {
      setError('Mật khẩu xác nhận không khớp.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      await api.post('/auth/reset-password', {
        identifier: phoneNumber.trim(),
        otpCode: otpCode.trim(),
        newPassword: newPassword.trim(),
      });
      setPassword('');
      setOtpCode('');
      setNewPassword('');
      setConfirmNewPassword('');
      setForgotStep('request');
      setMode('login');
      setSuccessMsg('Đặt lại mật khẩu thành công! Vui lòng đăng nhập bằng mật khẩu mới.');
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Không thể đặt lại mật khẩu. Vui lòng kiểm tra mã OTP.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6 relative animate-tab-in">
        <button
          onClick={onClose}
          className="absolute right-4 top-4 p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        {mode === 'forgot' ? (
          <>
            <div className="flex items-center gap-2.5 mb-1">
              <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                <KeyRound className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900">Quên mật khẩu</h2>
                <p className="text-xs text-slate-500">
                  {forgotStep === 'request'
                    ? 'Bước 1/2: Nhập SĐT hoặc Email để nhận mã OTP'
                    : 'Bước 2/2: Nhập mã OTP 6 số và mật khẩu mới'}
                </p>
              </div>
            </div>

            {error && (
              <div className="mt-3 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {forgotStep === 'request' ? (
              <form onSubmit={handleRequestOtp} className="mt-4 space-y-3.5">
                <div>
                  <label className="text-xs font-medium text-slate-700">Số điện thoại hoặc Email</label>
                  <div className="relative mt-1">
                    <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      value={phoneNumber}
                      onChange={(e) => setPhoneNumber(e.target.value)}
                      placeholder="0909123456"
                      className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:border-slate-900"
                      required
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-sm cursor-pointer disabled:opacity-50"
                >
                  {loading ? 'Đang gửi mã OTP...' : 'Gửi mã xác nhận (OTP)'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleResetPassword} className="mt-4 space-y-3">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1.5">
                  <div className="flex items-center justify-between text-slate-600">
                    <span>
                      Tài khoản: <b className="text-slate-900">{maskedTarget}</b>
                    </span>
                    <span className="font-mono font-semibold text-red-600">
                      {countdown > 0 ? formatCountdown(countdown) : 'Hết hạn'}
                    </span>
                  </div>
                  {deliveryChannel === 'email' ? (
                    <p className="text-emerald-700 font-medium flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      Đã gửi OTP qua email. Vui lòng kiểm tra hộp thư.
                    </p>
                  ) : demoOtp ? (
                    <div className="p-2 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-between gap-2">
                      <span className="text-amber-900">
                        Mã OTP xác thực:{' '}
                        <b className="font-mono text-sm tracking-widest text-slate-950">{demoOtp}</b>
                      </span>
                      <button
                        type="button"
                        onClick={() => setOtpCode(demoOtp)}
                        className="px-2.5 py-1 rounded-md bg-amber-900 text-white text-[11px] font-semibold cursor-pointer"
                      >
                        Điền mã
                      </button>
                    </div>
                  ) : null}
                </div>

                <div>
                  <label className="text-xs font-medium text-slate-700">Mã OTP (6 số)</label>
                  <div className="relative mt-1">
                    <ShieldCheck className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="Nhập 6 chữ số OTP"
                      inputMode="numeric"
                      maxLength={6}
                      className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-sm font-mono tracking-[0.2em]"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-medium text-slate-700">Mật khẩu mới (tối thiểu 6 ký tự)</label>
                  <div className="relative mt-1">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="password"
                      minLength={6}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="••••••"
                      className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-sm"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-medium text-slate-700">Xác nhận mật khẩu mới</label>
                  <div className="relative mt-1">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="password"
                      minLength={6}
                      value={confirmNewPassword}
                      onChange={(e) => setConfirmNewPassword(e.target.value)}
                      placeholder="••••••"
                      className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-sm"
                      required
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-sm cursor-pointer disabled:opacity-50"
                >
                  {loading ? 'Đang cập nhật...' : 'Đặt lại mật khẩu'}
                </button>

                <div className="flex items-center justify-between text-xs pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setForgotStep('request');
                      setOtpCode('');
                      setError('');
                    }}
                    className="text-slate-500 hover:text-slate-900 cursor-pointer"
                  >
                    Đổi SĐT khác
                  </button>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => handleRequestOtp()}
                    className="font-semibold text-red-600 hover:underline cursor-pointer"
                  >
                    Gửi lại mã OTP
                  </button>
                </div>
              </form>
            )}

            <div className="mt-4 pt-3 border-t border-slate-100 text-center">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setForgotStep('request');
                  setError('');
                }}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Quay lại đăng nhập
              </button>
            </div>
          </>
        ) : (
          <>
            <h2 className="text-xl font-bold text-slate-900 mb-1">
              {mode === 'register' ? 'Đăng ký Thành viên WinMart O2O' : 'Đăng nhập Khách hàng'}
            </h2>
            <p className="text-xs text-slate-500 mb-4">
              Liên kết số điện thoại để tích điểm & đồng bộ hóa đơn tại quầy POS Đà Nẵng
            </p>

            {successMsg && (
              <div className="mb-3 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                <span>{successMsg}</span>
              </div>
            )}

            {error && (
              <div className="mb-3 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3">
              {mode === 'register' && (
                <div>
                  <label className="text-xs font-medium text-slate-700">Họ và tên</label>
                  <input
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Nguyễn Văn A"
                    className="w-full mt-1 px-3 py-2 border border-slate-300 rounded-lg text-sm"
                    required
                  />
                </div>
              )}

              <div>
                <label className="text-xs font-medium text-slate-700">Số điện thoại</label>
                <input
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  placeholder="0909123456"
                  className="w-full mt-1 px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  required
                />
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-slate-700">Mật khẩu</label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => {
                        setError('');
                        setSuccessMsg('');
                        setForgotStep('request');
                        setMode('forgot');
                      }}
                      className="text-xs font-semibold text-red-600 hover:underline cursor-pointer"
                    >
                      Quên mật khẩu?
                    </button>
                  )}
                </div>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••"
                  className="w-full mt-1 px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  required
                />
              </div>

              {mode === 'register' && (
                <div>
                  <label className="text-xs font-medium text-slate-700 flex items-center gap-1 mb-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-red-600" /> Thẻ nhu cầu (AI Cold-Start)
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {PREF_TAGS.map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => toggleTag(t)}
                        className={`px-2.5 py-1 rounded-full text-xs font-medium cursor-pointer ${
                          tags.includes(t) ? 'bg-red-600 text-white' : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-sm cursor-pointer disabled:opacity-50"
              >
                {loading ? 'Đang xử lý...' : mode === 'register' ? 'Đăng ký & Đồng bộ SĐT' : 'Đăng nhập'}
              </button>
            </form>

            <div className="mt-4 pt-3 border-t border-slate-100 text-center space-y-2">
              <button
                type="button"
                onClick={() => {
                  setMode(mode === 'register' ? 'login' : 'register');
                  setError('');
                  setSuccessMsg('');
                }}
                className="text-xs font-semibold text-red-600 hover:underline cursor-pointer"
              >
                {mode === 'register'
                  ? 'Đã có tài khoản? Đăng nhập ngay'
                  : 'Chưa có tài khoản? Đăng ký (thử SĐT 0912345678 để đồng bộ 120 điểm POS)'}
              </button>
              {mode === 'login' && (
                <p className="text-[11px] text-slate-400">
                  Demo nhanh: SĐT <b>0909123456</b> • Mật khẩu: <b>123456</b>
                </p>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
