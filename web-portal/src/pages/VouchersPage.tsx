import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { api, formatDate, formatVnd } from '../services/api';
import { UserProfile } from '../store/authStore';

export const VouchersPage: React.FC<{ user: UserProfile }> = ({ user }) => {
  const [vouchers, setVouchers] = useState<any[]>([]);
  const [branches, setBranches] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [modalOpen, setModalOpen] = useState(false);

  const [form, setForm] = useState({
    code: '',
    name: '',
    branchId: user.branchId ? String(user.branchId) : '',
    voucherType: 3, // 1=General, 2=Holiday, 3=NearExpiryClearance
    discountType: 1, // 1=Percentage, 2=FixedAmount
    discountValue: 25,
    minOrderAmount: 50000,
    maxDiscountAmount: 50000,
    targetProductId: '',
    usageLimit: 100,
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
  });

  const load = async () => {
    const [vRes, bRes, pRes] = await Promise.all([
      api.get('/vouchers', { params: { onlyActive: false } }),
      api.get('/branches'),
      api.get('/products'),
    ]);
    setVouchers(vRes.data);
    setBranches(bRes.data);
    setProducts(pRes.data);
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/vouchers', {
        code: form.code,
        name: form.name,
        branchId: user.role === 'Admin' ? (form.branchId ? Number(form.branchId) : null) : user.branchId,
        voucherType: Number(form.voucherType),
        discountType: Number(form.discountType),
        discountValue: Number(form.discountValue),
        minOrderAmount: Number(form.minOrderAmount),
        maxDiscountAmount:
          Number(form.discountType) === 1 && form.maxDiscountAmount
            ? Number(form.maxDiscountAmount)
            : null,
        targetProductId: form.targetProductId ? Number(form.targetProductId) : null,
        startDate: form.startDate,
        endDate: form.endDate,
        usageLimit: Number(form.usageLimit),
      });
      setModalOpen(false);
      setForm({ ...form, code: '', name: '' });
      load();
    } catch (err: any) {
      alert(err.response?.data?.error || 'Không thể phát hành mã khuyến mãi.');
    }
  };

  const toggleActive = async (id: number) => {
    await api.patch(`/vouchers/${id}/toggle`);
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-baseline gap-3">
          <h1 className="text-2xl font-bold tracking-tight text-zinc-950">Khuyến mãi & Voucher</h1>
          <span className="text-xs font-medium text-zinc-400">{vouchers.length} chương trình</span>
        </div>

        <button
          onClick={() => setModalOpen(true)}
          className="h-9 px-4 rounded-lg bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-semibold transition cursor-pointer"
        >
          Phát hành Voucher
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-zinc-200/80 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wider border-b border-zinc-100">
              <tr>
                <th className="px-6 py-3.5">Mã</th>
                <th className="px-4 py-3.5">Chương trình</th>
                <th className="px-4 py-3.5">Phạm vi</th>
                <th className="px-4 py-3.5">Loại</th>
                <th className="px-4 py-3.5 text-right">Mức giảm</th>
                <th className="px-4 py-3.5 text-right">Đơn tối thiểu</th>
                <th className="px-4 py-3.5">Lượt dùng</th>
                <th className="px-4 py-3.5">Hiệu lực đến</th>
                <th className="px-6 py-3.5 text-right">Trạng thái</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {vouchers.map((v) => (
                <tr key={v.id} className="hover:bg-zinc-50/70 transition-colors">
                  <td className="px-6 py-4 font-mono text-xs font-bold text-zinc-950">{v.code}</td>
                  <td className="px-4 py-4 font-medium text-zinc-900">{v.name}</td>
                  <td className="px-4 py-4 text-xs text-zinc-500">{v.branchName}</td>
                  <td className="px-4 py-4 text-xs text-zinc-500">
                    {v.voucherType === 'NearExpiryClearance'
                      ? 'Xả cận hạn'
                      : v.voucherType === 'Holiday'
                      ? 'Dịp lễ'
                      : 'Chung'}
                  </td>
                  <td className="px-4 py-4 text-right font-semibold text-zinc-950">
                    {v.discountType === 'Percentage'
                      ? `${v.discountValue}%`
                      : formatVnd(v.discountValue)}
                  </td>
                  <td className="px-4 py-4 text-right text-xs text-zinc-500">
                    {formatVnd(v.minOrderAmount)}
                  </td>
                  <td className="px-4 py-4 text-xs font-mono text-zinc-500">
                    {v.usedCount}/{v.usageLimit}
                  </td>
                  <td className="px-4 py-4 text-xs text-zinc-500">{formatDate(v.endDate)}</td>
                  <td className="px-6 py-4 text-right">
                    <button
                      onClick={() => toggleActive(v.id)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer transition ${
                        v.isActive
                          ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                          : 'bg-zinc-100 text-zinc-500 hover:bg-zinc-200'
                      }`}
                    >
                      {v.isActive ? 'Đang chạy' : 'Tạm dừng'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <AnimatePresence>
        {modalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <motion.form
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              onSubmit={handleCreate}
              className="bg-white rounded-2xl border border-zinc-200 shadow-2xl w-full max-w-lg p-6 space-y-4"
            >
              <h2 className="text-lg font-bold text-zinc-950">Phát hành Voucher mới</h2>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-600 mb-1">Mã Voucher</label>
                  <input
                    value={form.code}
                    onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                    placeholder="WINMART30"
                    className="w-full px-3 py-2 border border-zinc-200 rounded-lg text-sm font-mono uppercase"
                    required
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-zinc-600 mb-1">Tên chương trình</label>
                  <input
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="Ưu đãi cuối tuần..."
                    className="w-full px-3 py-2 border border-zinc-200 rounded-lg text-sm"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {user.role === 'Admin' && (
                  <div>
                    <label className="block text-xs font-medium text-zinc-600 mb-1">Phạm vi áp dụng</label>
                    <select
                      value={form.branchId}
                      onChange={(e) => setForm({ ...form, branchId: e.target.value })}
                      className="w-full px-3 py-2 border border-zinc-200 rounded-lg text-sm"
                    >
                      <option value="">Toàn chuỗi WinMart ĐN</option>
                      {branches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.code} — {b.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div>
                  <label className="block text-xs font-medium text-zinc-600 mb-1">Phân loại</label>
                  <select
                    value={form.voucherType}
                    onChange={(e) => setForm({ ...form, voucherType: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-zinc-200 rounded-lg text-sm"
                  >
                    <option value={3}>Xả hàng cận date</option>
                    <option value={2}>Dịp lễ / Sự kiện</option>
                    <option value={1}>Khuyến mãi chung</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-600 mb-1">Kiểu giảm</label>
                  <select
                    value={form.discountType}
                    onChange={(e) => setForm({ ...form, discountType: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-zinc-200 rounded-lg text-sm"
                  >
                    <option value={1}>Theo %</option>
                    <option value={2}>Số tiền VND</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-600 mb-1">Giá trị giảm</label>
                  <input
                    type="number"
                    min={1}
                    value={form.discountValue}
                    onChange={(e) => setForm({ ...form, discountValue: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-zinc-200 rounded-lg text-sm"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-600 mb-1">Đơn tối thiểu</label>
                  <input
                    type="number"
                    min={0}
                    value={form.minOrderAmount}
                    onChange={(e) => setForm({ ...form, minOrderAmount: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-zinc-200 rounded-lg text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-600 mb-1">
                    Sản phẩm chỉ định (tùy chọn)
                  </label>
                  <select
                    value={form.targetProductId}
                    onChange={(e) => setForm({ ...form, targetProductId: e.target.value })}
                    className="w-full px-3 py-2 border border-zinc-200 rounded-lg text-sm"
                  >
                    <option value="">Áp dụng mọi sản phẩm</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-600 mb-1">Giới hạn lượt</label>
                  <input
                    type="number"
                    min={1}
                    value={form.usageLimit}
                    onChange={(e) => setForm({ ...form, usageLimit: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-zinc-200 rounded-lg text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-600 mb-1">Từ ngày</label>
                  <input
                    type="date"
                    value={form.startDate}
                    onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                    className="w-full px-3 py-2 border border-zinc-200 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-600 mb-1">Đến ngày</label>
                  <input
                    type="date"
                    value={form.endDate}
                    onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                    className="w-full px-3 py-2 border border-zinc-200 rounded-lg text-sm"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-zinc-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-zinc-200 text-xs font-semibold text-zinc-600 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-zinc-950 text-white text-xs font-semibold cursor-pointer"
                >
                  Phát hành
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
