import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { api } from '../services/api';

const ROLE_VALUES: Record<string, number> = {
  Admin: 1,
  StoreManager: 2,
  Staff: 3,
  Customer: 4,
};

export const UsersPage: React.FC = () => {
  const [users, setUsers] = useState<any[]>([]);
  const [branches, setBranches] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [filterRole, setFilterRole] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [creating, setCreating] = useState(false);

  const [form, setForm] = useState({
    fullName: '',
    phoneNumber: '',
    email: '',
    password: '123456',
    role: 3, // Staff
    branchId: 1,
  });

  const load = async () => {
    const [u, b] = await Promise.all([
      api.get('/auth/users'),
      api.get('/branches', { params: { includeInactive: true } }),
    ]);
    setUsers(u.data);
    setBranches(b.data);
    if (b.data.length > 0) {
      setForm((f) => ({ ...f, branchId: f.branchId || b.data[0].id }));
    }
  };

  useEffect(() => {
    load();
  }, []);

  const updateUser = async (
    userId: number,
    role: number,
    branchId: number | null,
    isActive: boolean
  ) => {
    try {
      await api.put(`/auth/users/${userId}/role`, {
        role,
        branchId: role === 1 ? null : branchId,
        isActive,
      });
      load();
    } catch (err: any) {
      alert(err.response?.data?.error || 'Cập nhật phân quyền thất bại.');
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const regRes = await api.post('/auth/register', {
        fullName: form.fullName,
        phoneNumber: form.phoneNumber,
        password: form.password,
        email: form.email || null,
        branchId: form.role === 1 ? null : Number(form.branchId),
        preferenceTags: null,
      });
      const createdId = regRes.data.user.id;
      if (Number(form.role) !== 4) {
        await api.put(`/auth/users/${createdId}/role`, {
          role: Number(form.role),
          branchId: Number(form.role) === 1 ? null : Number(form.branchId),
          isActive: true,
        });
      }
      setModalOpen(false);
      setForm({
        fullName: '',
        phoneNumber: '',
        email: '',
        password: '123456',
        role: 3,
        branchId: branches[0]?.id || 1,
      });
      load();
    } catch (err: any) {
      alert(err.response?.data?.error || 'Tạo tài khoản thất bại.');
    } finally {
      setCreating(false);
    }
  };

  const filtered = users.filter((u) => {
    const matchText =
      u.fullName.toLowerCase().includes(search.toLowerCase()) ||
      u.phoneNumber.includes(search) ||
      (u.email || '').toLowerCase().includes(search.toLowerCase());
    const matchRole = !filterRole || u.role === filterRole;
    return matchText && matchRole;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-baseline gap-3">
          <h1 className="text-2xl font-bold tracking-tight text-zinc-950">Nhân sự & Phân quyền</h1>
          <span className="text-xs font-medium text-zinc-400">{users.length} tài khoản</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm họ tên, SĐT, email..."
            className="h-9 w-52 px-3.5 rounded-lg bg-white border border-zinc-200 text-xs outline-none focus:border-zinc-900"
          />
          <select
            value={filterRole}
            onChange={(e) => setFilterRole(e.target.value)}
            className="h-9 px-3 rounded-lg bg-white border border-zinc-200 text-xs font-medium text-zinc-700 outline-none"
          >
            <option value="">Tất cả vai trò</option>
            <option value="Admin">Admin</option>
            <option value="StoreManager">StoreManager</option>
            <option value="Staff">Staff</option>
            <option value="Customer">Customer</option>
          </select>
          <button
            onClick={() => setModalOpen(true)}
            className="h-9 px-4 rounded-lg bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-semibold transition cursor-pointer"
          >
            Thêm nhân sự
          </button>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-zinc-200/80 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wider border-b border-zinc-100">
              <tr>
                <th className="px-6 py-3.5">Họ và tên</th>
                <th className="px-4 py-3.5">Số điện thoại</th>
                <th className="px-4 py-3.5">Email</th>
                <th className="px-4 py-3.5">Vai trò (RBAC)</th>
                <th className="px-4 py-3.5">Chi nhánh công tác</th>
                <th className="px-6 py-3.5 text-right">Trạng thái</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {filtered.map((u) => (
                <tr key={u.id} className="hover:bg-zinc-50/70 transition-colors">
                  <td className="px-6 py-3.5 font-medium text-zinc-950">{u.fullName}</td>
                  <td className="px-4 py-3.5 font-mono text-xs text-zinc-600">{u.phoneNumber}</td>
                  <td className="px-4 py-3.5 text-xs text-zinc-400">{u.email || '—'}</td>
                  <td className="px-4 py-3.5">
                    <select
                      value={ROLE_VALUES[u.role] || 4}
                      onChange={(e) =>
                        updateUser(
                          u.id,
                          Number(e.target.value),
                          u.branchId || branches[0]?.id || null,
                          u.isActive
                        )
                      }
                      className="h-8 px-2.5 border border-zinc-200 rounded-lg text-xs font-medium text-zinc-800 bg-white outline-none focus:border-zinc-900"
                    >
                      <option value={1}>Admin</option>
                      <option value={2}>StoreManager</option>
                      <option value={3}>Staff</option>
                      <option value={4}>Customer</option>
                    </select>
                  </td>
                  <td className="px-4 py-3.5">
                    <select
                      value={u.branchId ?? ''}
                      disabled={u.role === 'Admin'}
                      onChange={(e) =>
                        updateUser(
                          u.id,
                          ROLE_VALUES[u.role],
                          e.target.value ? Number(e.target.value) : null,
                          u.isActive
                        )
                      }
                      className="h-8 px-2.5 border border-zinc-200 rounded-lg text-xs text-zinc-700 bg-white outline-none disabled:bg-zinc-50 disabled:text-zinc-400"
                    >
                      <option value="">Toàn chuỗi</option>
                      {branches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.code} — {b.name}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-6 py-3.5 text-right">
                    <button
                      onClick={() =>
                        updateUser(u.id, ROLE_VALUES[u.role], u.branchId, !u.isActive)
                      }
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer transition ${
                        u.isActive
                          ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                          : 'bg-red-50 text-red-600 hover:bg-red-100'
                      }`}
                    >
                      {u.isActive ? 'Hoạt động' : 'Đã khóa'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Staff/Manager Account Modal */}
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
              onSubmit={handleCreateUser}
              className="bg-white rounded-2xl border border-zinc-200 shadow-2xl w-full max-w-md p-6 space-y-4"
            >
              <h2 className="text-lg font-bold text-zinc-950">Tạo tài khoản nhân sự</h2>

              <div>
                <label className="block text-xs font-medium text-zinc-600 mb-1">Họ và tên</label>
                <input
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  placeholder="Nguyễn Văn B"
                  className="w-full px-3 py-2 border border-zinc-200 rounded-lg text-sm"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-600 mb-1">Số điện thoại</label>
                  <input
                    value={form.phoneNumber}
                    onChange={(e) => setForm({ ...form, phoneNumber: e.target.value })}
                    placeholder="0905..."
                    className="w-full px-3 py-2 border border-zinc-200 rounded-lg text-sm font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-600 mb-1">Mật khẩu khởi tạo</label>
                  <input
                    type="text"
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    className="w-full px-3 py-2 border border-zinc-200 rounded-lg text-sm font-mono"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-600 mb-1">Email (tùy chọn)</label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="nhanvien@winmart-dn.vn"
                  className="w-full px-3 py-2 border border-zinc-200 rounded-lg text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-600 mb-1">Vai trò</label>
                  <select
                    value={form.role}
                    onChange={(e) => setForm({ ...form, role: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-zinc-200 rounded-lg text-sm"
                  >
                    <option value={2}>Quản lý chi nhánh</option>
                    <option value={3}>Thu ngân / Nhân viên</option>
                    <option value={1}>Admin Toàn chuỗi</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-600 mb-1">Chi nhánh</label>
                  <select
                    value={form.branchId}
                    disabled={form.role === 1}
                    onChange={(e) => setForm({ ...form, branchId: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-zinc-200 rounded-lg text-sm disabled:bg-zinc-100"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.code} — {b.name}
                      </option>
                    ))}
                  </select>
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
                  disabled={creating}
                  className="px-4 py-2 rounded-lg bg-zinc-950 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {creating ? 'Đang tạo...' : 'Tạo tài khoản'}
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
