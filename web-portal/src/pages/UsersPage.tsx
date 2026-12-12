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
  const [filterBranchId, setFilterBranchId] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [resetTarget, setResetTarget] = useState<any | null>(null);
  const [resetPassword, setResetPassword] = useState('');
  const [resetConfirm, setResetConfirm] = useState('');
  const [resetting, setResetting] = useState(false);

  const [form, setForm] = useState({
    fullName: '',
    username: '',
    phoneNumber: '',
    email: '',
    password: '',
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

  const handleAdminResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    if (resetPassword.trim().length < 6) {
      alert('Mật khẩu mới phải có ít nhất 6 ký tự.');
      return;
    }
    if (resetPassword !== resetConfirm) {
      alert('Mật khẩu xác nhận không khớp.');
      return;
    }
    setResetting(true);
    try {
      const { data } = await api.put(`/auth/users/${resetTarget.id}/reset-password`, {
        newPassword: resetPassword.trim(),
      });
      setResetTarget(null);
      setResetPassword('');
      setResetConfirm('');
      alert(data.message || 'Đã đặt lại mật khẩu thành công.');
    } catch (err: any) {
      alert(err.response?.data?.error || 'Đặt lại mật khẩu thất bại.');
    } finally {
      setResetting(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const cleanUser = form.username.trim().toLowerCase();
      const suffix = Number(form.role) === 2 ? '.ql' : '.nv';
      const normalizedUsername = cleanUser.includes('.') ? cleanUser : `${cleanUser}${suffix}`;
      const baseName = normalizedUsername.split('.')[0];

      await api.post('/auth/users', {
        fullName: form.fullName,
        username: normalizedUsername,
        phoneNumber: form.phoneNumber,
        password: form.password.trim() || `${baseName}1@`,
        email: form.email || null,
        role: Number(form.role),
        branchId: Number(form.role) === 1 ? null : Number(form.branchId),
      });
      setModalOpen(false);
      setForm({
        fullName: '',
        username: '',
        phoneNumber: '',
        email: '',
        password: '',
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

  const staffUsers = users.filter((u) => u.role !== 'Customer');

  const filtered = staffUsers.filter((u) => {
    const matchText =
      u.fullName.toLowerCase().includes(search.toLowerCase()) ||
      (u.username || '').toLowerCase().includes(search.toLowerCase()) ||
      u.phoneNumber.includes(search) ||
      (u.email || '').toLowerCase().includes(search.toLowerCase());
    const matchRole = !filterRole || u.role === filterRole;
    const matchBranch = !filterBranchId || String(u.branchId ?? '') === filterBranchId;
    return matchText && matchRole && matchBranch;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-baseline gap-3">
          <h1 className="text-2xl font-bold tracking-tight text-zinc-950">Nhân sự & Phân quyền</h1>
          <span className="text-xs font-medium text-zinc-400">{staffUsers.length} nhân sự</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm họ tên, username, SĐT..."
            className="h-9 w-52 px-3.5 rounded-lg bg-white border border-zinc-200 text-xs outline-none focus:border-zinc-900"
          />
          <select
            value={filterBranchId}
            onChange={(e) => setFilterBranchId(e.target.value)}
            className="h-9 px-3 rounded-lg bg-white border border-zinc-200 text-xs font-medium text-zinc-700 outline-none"
          >
            <option value="">Tất cả chi nhánh</option>
            {branches.map((b) => (
              <option key={b.id} value={String(b.id)}>
                {b.code} — {b.name}
              </option>
            ))}
          </select>
          <select
            value={filterRole}
            onChange={(e) => setFilterRole(e.target.value)}
            className="h-9 px-3 rounded-lg bg-white border border-zinc-200 text-xs font-medium text-zinc-700 outline-none"
          >
            <option value="">Tất cả vai trò</option>
            <option value="Admin">Admin</option>
            <option value="StoreManager">StoreManager</option>
            <option value="Staff">Staff</option>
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
                <th className="px-4 py-3.5">Tên đăng nhập</th>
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
                  <td className="px-4 py-3.5 font-mono text-xs font-semibold text-zinc-800">{u.username || '—'}</td>
                  <td className="px-4 py-3.5 font-mono text-xs text-zinc-600">{u.phoneNumber}</td>
                  <td className="px-4 py-3.5 text-xs text-zinc-400">{u.email || '—'}</td>
                  <td className="px-4 py-3.5">
                    <select
                      value={ROLE_VALUES[u.role] || 3}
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
                    <div className="inline-flex items-center gap-2 justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          setResetTarget(u);
                          setResetPassword('');
                          setResetConfirm('');
                        }}
                        className="px-2.5 py-1 rounded-lg border border-zinc-200 hover:border-zinc-900 text-[11px] font-semibold text-zinc-700 hover:text-zinc-950 transition cursor-pointer"
                      >
                        Đặt lại MK
                      </button>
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
                    </div>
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
                  <label className="block text-xs font-medium text-zinc-600 mb-1">
                    Tên đăng nhập (.ql / .nv)
                  </label>
                  <input
                    value={form.username}
                    onChange={(e) => {
                      const val = e.target.value;
                      const base = val.trim().toLowerCase().split('.')[0];
                      setForm({
                        ...form,
                        username: val,
                        password: base ? `${base}1@` : '',
                      });
                    }}
                    placeholder={form.role === 2 ? 'binh.ql' : 'binh.nv'}
                    className="w-full px-3 py-2 border border-zinc-200 rounded-lg text-sm font-mono"
                    required
                  />
                </div>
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
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-600 mb-1">Mật khẩu khởi tạo</label>
                  <input
                    type="text"
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    placeholder="tên1@"
                    className="w-full px-3 py-2 border border-zinc-200 rounded-lg text-sm font-mono"
                  />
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

      {/* Admin Reset Password Modal */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleAdminResetPassword}
            className="bg-white rounded-2xl border border-zinc-200 shadow-2xl w-full max-w-sm p-6 space-y-4 animate-tab-in"
          >
            <div>
              <h2 className="text-lg font-bold text-zinc-950">Đặt lại mật khẩu</h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                Tài khoản: <b className="text-zinc-900">{resetTarget.fullName}</b> (
                <span className="font-mono">{resetTarget.username || resetTarget.phoneNumber}</span>)
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">
                Mật khẩu mới (tối thiểu 6 ký tự)
              </label>
              <input
                type="password"
                minLength={6}
                value={resetPassword}
                onChange={(e) => setResetPassword(e.target.value)}
                placeholder="••••••"
                className="w-full px-3 py-2 border border-zinc-200 rounded-lg text-sm"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">
                Xác nhận mật khẩu mới
              </label>
              <input
                type="password"
                minLength={6}
                value={resetConfirm}
                onChange={(e) => setResetConfirm(e.target.value)}
                placeholder="••••••"
                className="w-full px-3 py-2 border border-zinc-200 rounded-lg text-sm"
                required
              />
            </div>

            <div className="pt-3 border-t border-zinc-100 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="px-4 py-2 rounded-lg border border-zinc-200 text-xs font-semibold text-zinc-600 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={resetting}
                className="px-4 py-2 rounded-lg bg-zinc-950 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {resetting ? 'Đang lưu...' : 'Lưu mật khẩu mới'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
