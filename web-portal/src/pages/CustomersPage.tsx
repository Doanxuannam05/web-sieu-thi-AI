import React, { useEffect, useState } from 'react';
import { api, formatDate, formatVnd } from '../services/api';

interface AdminCustomer {
  userId: number | null;
  fullName: string;
  phoneNumber: string;
  email?: string | null;
  preferenceTags?: string | null;
  hasAccount: boolean;
  isActive: boolean;
  pointsBalance: number;
  totalSpent: number;
  tier: string;
  orderCount: number;
  createdAt: string;
}

export const CustomersPage: React.FC = () => {
  const [customers, setCustomers] = useState<AdminCustomer[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterTier, setFilterTier] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'account' | 'walkin'>('all');

  const load = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/auth/customers');
      setCustomers(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const toggleStatus = async (c: AdminCustomer) => {
    if (!c.hasAccount || !c.userId) return;
    try {
      await api.put(`/auth/users/${c.userId}/role`, {
        role: 4, // Customer
        branchId: null,
        isActive: !c.isActive,
      });
      load();
    } catch (err: any) {
      alert(err.response?.data?.error || 'Cập nhật trạng thái khách hàng thất bại.');
    }
  };

  const filtered = customers.filter((c) => {
    const q = search.trim().toLowerCase();
    const matchText =
      !q ||
      c.fullName.toLowerCase().includes(q) ||
      c.phoneNumber.includes(q) ||
      (c.email || '').toLowerCase().includes(q);
    const matchTier = !filterTier || c.tier === filterTier;
    const matchType =
      filterType === 'all' ||
      (filterType === 'account' && c.hasAccount) ||
      (filterType === 'walkin' && !c.hasAccount);
    return matchText && matchTier && matchType;
  });

  const registeredCount = customers.filter((c) => c.hasAccount).length;
  const totalPoints = customers.reduce((sum, c) => sum + c.pointsBalance, 0);
  const totalSpent = customers.reduce((sum, c) => sum + c.totalSpent, 0);

  const tierStyle = (tier: string) => {
    if (tier === 'Gold') return 'bg-amber-50 text-amber-700 border-amber-200';
    if (tier === 'Silver') return 'bg-zinc-100 text-zinc-800 border-zinc-300';
    return 'bg-orange-50/70 text-orange-800 border-orange-200';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-baseline gap-3">
          <h1 className="text-2xl font-bold tracking-tight text-zinc-950">Khách hàng & Thành viên O2O</h1>
          <span className="text-xs font-medium text-zinc-400">{customers.length} hồ sơ</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm họ tên, SĐT, email..."
            className="h-9 w-52 px-3.5 rounded-lg bg-white border border-zinc-200 text-xs outline-none focus:border-zinc-900"
          />
          <select
            value={filterTier}
            onChange={(e) => setFilterTier(e.target.value)}
            className="h-9 px-3 rounded-lg bg-white border border-zinc-200 text-xs font-medium text-zinc-700 outline-none"
          >
            <option value="">Tất cả hạng thẻ</option>
            <option value="Gold">Gold</option>
            <option value="Silver">Silver</option>
            <option value="Bronze">Bronze</option>
          </select>
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value as 'all' | 'account' | 'walkin')}
            className="h-9 px-3 rounded-lg bg-white border border-zinc-200 text-xs font-medium text-zinc-700 outline-none"
          >
            <option value="all">Tất cả loại khách</option>
            <option value="account">Đã có tài khoản O2O</option>
            <option value="walkin">Khách tích điểm POS</option>
          </select>
        </div>
      </div>

      {/* Typographic Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-zinc-200/80">
          <p className="text-xs font-medium text-zinc-500">Tổng hồ sơ thành viên</p>
          <p className="text-2xl font-bold tracking-tight text-zinc-950 mt-1.5">{customers.length}</p>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-zinc-200/80">
          <p className="text-xs font-medium text-zinc-500">Đã kích hoạt tài khoản O2O</p>
          <p className="text-2xl font-bold tracking-tight text-zinc-950 mt-1.5">{registeredCount}</p>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-zinc-200/80">
          <p className="text-xs font-medium text-zinc-500">Tổng điểm đang lưu hành</p>
          <p className="text-2xl font-bold tracking-tight text-emerald-700 mt-1.5">
            {totalPoints.toLocaleString('vi-VN')} điểm
          </p>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-zinc-200/80">
          <p className="text-xs font-medium text-zinc-500">Tổng chi tiêu tích lũy</p>
          <p className="text-2xl font-bold tracking-tight text-zinc-950 mt-1.5">{formatVnd(totalSpent)}</p>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-zinc-200/80 overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-xs text-zinc-400">Đang tải danh sách khách hàng...</div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center text-xs text-zinc-400">Không tìm thấy khách hàng phù hợp.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wider border-b border-zinc-100">
                <tr>
                  <th className="px-6 py-3.5">Khách hàng</th>
                  <th className="px-4 py-3.5">Số điện thoại</th>
                  <th className="px-4 py-3.5">Loại hồ sơ</th>
                  <th className="px-4 py-3.5">Hạng thẻ</th>
                  <th className="px-4 py-3.5 text-right">Điểm thưởng</th>
                  <th className="px-4 py-3.5 text-right">Đơn hàng</th>
                  <th className="px-4 py-3.5 text-right">Tổng chi tiêu</th>
                  <th className="px-4 py-3.5">Thẻ nhu cầu AI</th>
                  <th className="px-6 py-3.5 text-right">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {filtered.map((c, idx) => (
                  <tr key={`${c.phoneNumber}-${idx}`} className="hover:bg-zinc-50/70 transition-colors">
                    <td className="px-6 py-3.5">
                      <p className="font-medium text-zinc-950">{c.fullName}</p>
                      <p className="text-[11px] text-zinc-400">
                        {c.email || `Tham gia ${formatDate(c.createdAt)}`}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs font-semibold text-zinc-700">
                      {c.phoneNumber}
                    </td>
                    <td className="px-4 py-3.5 text-xs">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                          c.hasAccount ? 'bg-zinc-900 text-white' : 'bg-zinc-100 text-zinc-600'
                        }`}
                      >
                        {c.hasAccount ? 'Tài khoản O2O' : 'Khách POS SĐT'}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${tierStyle(
                          c.tier
                        )}`}
                      >
                        {c.tier}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono font-bold text-emerald-700 text-xs">
                      {c.pointsBalance.toLocaleString('vi-VN')}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-xs text-zinc-600">
                      {c.orderCount}
                    </td>
                    <td className="px-4 py-3.5 text-right font-semibold text-zinc-950 text-xs">
                      {formatVnd(c.totalSpent)}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-zinc-500 max-w-[180px] truncate">
                      {c.preferenceTags || '—'}
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      {c.hasAccount && c.userId ? (
                        <button
                          onClick={() => toggleStatus(c)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer transition ${
                            c.isActive
                              ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                              : 'bg-red-50 text-red-600 hover:bg-red-100'
                          }`}
                        >
                          {c.isActive ? 'Hoạt động' : 'Đã khóa'}
                        </button>
                      ) : (
                        <span className="text-[11px] text-zinc-400">Đồng bộ SĐT</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
