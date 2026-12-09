import React, { useState } from 'react';
import { X, Sparkles, AlertCircle } from 'lucide-react';
import { api } from '../../services/api';
import { saveAuthSession, UserProfile } from '../../store/authStore';

const PREF_TAGS = ['Eat Clean', 'Gia đình có trẻ nhỏ', 'Nấu ăn nhanh', 'Bữa sáng', 'Salad'];

interface CustomerAuthModalProps {
  onClose: () => void;
  onSuccess: (user: UserProfile, syncMessage?: string) => void;
}

export const CustomerAuthModal: React.FC<CustomerAuthModalProps> = ({ onClose, onSuccess }) => {
  const [isRegister, setIsRegister] = useState(false);
  const [fullName, setFullName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('0909123456');
  const [password, setPassword] = useState('123456');
  const [tags, setTags] = useState<string[]>(['Eat Clean']);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const toggleTag = (t: string) =>
    setTags((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (isRegister) {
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
          'Không kết nối được tới máy chủ Backend API. Vui lòng kiểm tra biến VITE_API_URL trên Vercel hoặc trạng thái server.'
        );
      } else {
        setError('Không thể đăng nhập/đăng ký. Vui lòng kiểm tra lại.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6 relative">
        <button
          onClick={onClose}
          className="absolute right-4 top-4 p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <h2 className="text-xl font-bold text-slate-900 mb-1">
          {isRegister ? 'Đăng ký Thành viên WinMart O2O' : 'Đăng nhập Khách hàng'}
        </h2>
        <p className="text-xs text-slate-500 mb-4">
          Liên kết số điện thoại để tích điểm & đồng bộ hóa đơn tại quầy POS Đà Nẵng
        </p>

        {error && (
          <div className="mb-3 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          {isRegister && (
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
            <label className="text-xs font-medium text-slate-700">Mật khẩu</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••"
              className="w-full mt-1 px-3 py-2 border border-slate-300 rounded-lg text-sm"
              required
            />
          </div>

          {isRegister && (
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
            {loading ? 'Đang xử lý...' : isRegister ? 'Đăng ký & Đồng bộ SĐT' : 'Đăng nhập'}
          </button>
        </form>

        <div className="mt-4 pt-3 border-t border-slate-100 text-center space-y-2">
          <button
            type="button"
            onClick={() => {
              setIsRegister(!isRegister);
              setError('');
            }}
            className="text-xs font-semibold text-red-600 hover:underline cursor-pointer"
          >
            {isRegister ? 'Đã có tài khoản? Đăng nhập ngay' : 'Chưa có tài khoản? Đăng ký (thử SĐT 0912345678 để đồng bộ 120 điểm POS)'}
          </button>
          {!isRegister && (
            <p className="text-[11px] text-slate-400">
              Demo nhanh: SĐT <b>0909123456</b> • Mật khẩu: <b>123456</b>
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
