import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { api } from '../services/api';

interface Branch {
  id: number;
  code: string;
  name: string;
  address: string;
  phoneNumber?: string;
  latitude: number;
  longitude: number;
  isActive: boolean;
}

export const BranchesPage: React.FC = () => {
  const [branches, setBranches] = useState<Branch[]>([]);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Branch | null>(null);
  const [form, setForm] = useState({
    code: '',
    name: '',
    address: '',
    phoneNumber: '',
    latitude: 16.0678,
    longitude: 108.2143,
    isActive: true,
  });

  const load = async () => {
    const { data } = await api.get('/branches', { params: { includeInactive: true } });
    setBranches(data);
  };

  useEffect(() => {
    load();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setForm({
      code: `CN0${branches.length + 1}`,
      name: '',
      address: '',
      phoneNumber: '',
      latitude: 16.0678,
      longitude: 108.2143,
      isActive: true,
    });
    setModalOpen(true);
  };

  const openEdit = (b: Branch) => {
    setEditing(b);
    setForm({
      code: b.code,
      name: b.name,
      address: b.address,
      phoneNumber: b.phoneNumber || '',
      latitude: b.latitude,
      longitude: b.longitude,
      isActive: b.isActive,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editing) {
        await api.put(`/branches/${editing.id}`, {
          name: form.name,
          address: form.address,
          phoneNumber: form.phoneNumber || null,
          latitude: Number(form.latitude),
          longitude: Number(form.longitude),
          isActive: form.isActive,
        });
      } else {
        await api.post('/branches', {
          code: form.code,
          name: form.name,
          address: form.address,
          phoneNumber: form.phoneNumber || null,
          latitude: Number(form.latitude),
          longitude: Number(form.longitude),
        });
      }
      setModalOpen(false);
      load();
    } catch (err: any) {
      alert(err.response?.data?.error || 'Lưu thông tin chi nhánh thất bại.');
    }
  };

  const toggleActive = async (b: Branch) => {
    try {
      await api.put(`/branches/${b.id}`, {
        name: b.name,
        address: b.address,
        phoneNumber: b.phoneNumber || null,
        latitude: b.latitude,
        longitude: b.longitude,
        isActive: !b.isActive,
      });
      load();
    } catch (err: any) {
      alert(err.response?.data?.error || 'Không thể cập nhật trạng thái.');
    }
  };

  const filtered = branches.filter(
    (b) =>
      b.name.toLowerCase().includes(search.toLowerCase()) ||
      b.code.toLowerCase().includes(search.toLowerCase()) ||
      b.address.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-baseline gap-3">
          <h1 className="text-2xl font-bold tracking-tight text-zinc-950">Chi nhánh</h1>
          <span className="text-xs font-medium text-zinc-400">{branches.length} cơ sở</span>
        </div>

        <div className="flex items-center gap-2.5">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm mã, tên, địa chỉ..."
            className="h-9 w-56 px-3.5 rounded-lg bg-white border border-zinc-200 text-xs outline-none focus:border-zinc-900"
          />
          <button
            onClick={openCreate}
            className="h-9 px-4 rounded-lg bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-semibold transition cursor-pointer"
          >
            Thêm chi nhánh
          </button>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-zinc-200/80 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wider border-b border-zinc-100">
              <tr>
                <th className="px-6 py-3.5">Mã</th>
                <th className="px-4 py-3.5">Tên chi nhánh</th>
                <th className="px-4 py-3.5">Địa chỉ</th>
                <th className="px-4 py-3.5">Điện thoại</th>
                <th className="px-4 py-3.5">Tọa độ GPS</th>
                <th className="px-4 py-3.5">Trạng thái</th>
                <th className="px-6 py-3.5 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {filtered.map((b) => (
                <tr key={b.id} className="hover:bg-zinc-50/70 transition-colors">
                  <td className="px-6 py-4 font-mono text-xs font-semibold text-zinc-500">{b.code}</td>
                  <td className="px-4 py-4 font-semibold text-zinc-950">{b.name}</td>
                  <td className="px-4 py-4 text-xs text-zinc-600 max-w-xs">{b.address}</td>
                  <td className="px-4 py-4 text-xs font-mono text-zinc-600">{b.phoneNumber || '—'}</td>
                  <td className="px-4 py-4 text-xs font-mono text-zinc-400">
                    {b.latitude.toFixed(4)}, {b.longitude.toFixed(4)}
                  </td>
                  <td className="px-4 py-4">
                    <button
                      onClick={() => toggleActive(b)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer transition ${
                        b.isActive
                          ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                          : 'bg-zinc-100 text-zinc-500 hover:bg-zinc-200'
                      }`}
                    >
                      {b.isActive ? 'Hoạt động' : 'Tạm ngưng'}
                    </button>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <button
                      onClick={() => openEdit(b)}
                      className="text-xs font-semibold text-zinc-600 hover:text-zinc-950 cursor-pointer"
                    >
                      Chỉnh sửa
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
              onSubmit={handleSave}
              className="bg-white rounded-2xl border border-zinc-200 shadow-2xl w-full max-w-lg p-6 space-y-4"
            >
              <h2 className="text-lg font-bold text-zinc-950">
                {editing ? `Chỉnh sửa ${editing.code}` : 'Thêm chi nhánh mới'}
              </h2>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-600 mb-1">Mã CN</label>
                  <input
                    value={form.code}
                    disabled={!!editing}
                    onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                    className="w-full px-3 py-2 border border-zinc-200 rounded-lg text-sm uppercase disabled:bg-zinc-100"
                    required
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-zinc-600 mb-1">Tên chi nhánh</label>
                  <input
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="WinMart Cẩm Lệ Đà Nẵng"
                    className="w-full px-3 py-2 border border-zinc-200 rounded-lg text-sm"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-600 mb-1">Địa chỉ</label>
                <input
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  className="w-full px-3 py-2 border border-zinc-200 rounded-lg text-sm"
                  required
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-600 mb-1">Điện thoại</label>
                  <input
                    value={form.phoneNumber}
                    onChange={(e) => setForm({ ...form, phoneNumber: e.target.value })}
                    placeholder="0236..."
                    className="w-full px-3 py-2 border border-zinc-200 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-600 mb-1">Vĩ độ (Lat)</label>
                  <input
                    type="number"
                    step="0.0001"
                    value={form.latitude}
                    onChange={(e) => setForm({ ...form, latitude: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-zinc-200 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-600 mb-1">Kinh độ (Lng)</label>
                  <input
                    type="number"
                    step="0.0001"
                    value={form.longitude}
                    onChange={(e) => setForm({ ...form, longitude: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-zinc-200 rounded-lg text-sm"
                  />
                </div>
              </div>

              {editing && (
                <label className="inline-flex items-center gap-2 text-xs font-medium text-zinc-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                  />
                  Chi nhánh đang mở cửa hoạt động
                </label>
              )}

              <div className="pt-3 border-t border-zinc-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-zinc-200 text-xs font-semibold text-zinc-600 hover:bg-zinc-50 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-zinc-950 text-white text-xs font-semibold hover:bg-zinc-800 cursor-pointer"
                >
                  Lưu thay đổi
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
