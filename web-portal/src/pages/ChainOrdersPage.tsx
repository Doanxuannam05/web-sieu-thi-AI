import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { api, formatDate, formatVnd } from '../services/api';
import { createRealtimeConnection } from '../services/realtime';

const STATUS_LABELS: Record<string, { label: string; value: number; cls: string }> = {
  Pending: { label: 'Chờ xác nhận', value: 1, cls: 'bg-amber-50 text-amber-700' },
  Preparing: { label: 'Đang soạn', value: 2, cls: 'bg-blue-50 text-blue-700' },
  ReadyForPickup: { label: 'Chờ khách nhận', value: 3, cls: 'bg-indigo-50 text-indigo-700' },
  Shipping: { label: 'Đang giao', value: 4, cls: 'bg-purple-50 text-purple-700' },
  Completed: { label: 'Hoàn thành', value: 5, cls: 'bg-emerald-50 text-emerald-700' },
  Cancelled: { label: 'Đã hủy', value: 6, cls: 'bg-zinc-100 text-zinc-500' },
};

export const ChainOrdersPage: React.FC = () => {
  const [orders, setOrders] = useState<any[]>([]);
  const [branches, setBranches] = useState<any[]>([]);
  const [branchId, setBranchId] = useState<string>('');
  const [channel, setChannel] = useState<string>('');
  const [status, setStatus] = useState<string>('');
  const [selectedOrder, setSelectedOrder] = useState<any | null>(null);

  const load = async () => {
    const [oRes, bRes] = await Promise.all([
      api.get('/orders', {
        params: {
          branchId: branchId ? Number(branchId) : undefined,
          channel: channel ? Number(channel) : undefined,
          status: status ? Number(status) : undefined,
        },
      }),
      api.get('/branches', { params: { includeInactive: true } }),
    ]);
    setOrders(oRes.data);
    setBranches(bRes.data);
  };

  useEffect(() => {
    load();
  }, [branchId, channel, status]);

  useEffect(() => {
    const disconnect = createRealtimeConnection({
      isAdmin: true,
      onOrderCreated: () => load(),
      onOrderStatusUpdated: (updated) => {
        load();
        setSelectedOrder((prev: any) => (prev && prev.id === updated.id ? updated : prev));
      },
    });
    return disconnect;
  }, [branchId, channel, status]);

  const updateOrderStatus = async (orderId: number, nextStatus: number) => {
    try {
      const { data } = await api.put(`/orders/${orderId}/status`, { status: nextStatus });
      setSelectedOrder(data);
      load();
    } catch (err: any) {
      alert(err.response?.data?.error || 'Không thể cập nhật trạng thái đơn.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-baseline gap-3">
          <h1 className="text-2xl font-bold tracking-tight text-zinc-950">Đơn hàng toàn chuỗi</h1>
          <span className="text-xs font-medium text-zinc-400">{orders.length} hóa đơn</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={branchId}
            onChange={(e) => setBranchId(e.target.value)}
            className="h-9 px-3 rounded-lg bg-white border border-zinc-200 text-xs font-medium text-zinc-700 outline-none"
          >
            <option value="">Tất cả chi nhánh</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.code} — {b.name}
              </option>
            ))}
          </select>

          <select
            value={channel}
            onChange={(e) => setChannel(e.target.value)}
            className="h-9 px-3 rounded-lg bg-white border border-zinc-200 text-xs font-medium text-zinc-700 outline-none"
          >
            <option value="">Tất cả kênh</option>
            <option value="1">POS tại quầy</option>
            <option value="2">Online O2O</option>
          </select>

          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="h-9 px-3 rounded-lg bg-white border border-zinc-200 text-xs font-medium text-zinc-700 outline-none"
          >
            <option value="">Tất cả trạng thái</option>
            <option value="1">Chờ xác nhận</option>
            <option value="2">Đang soạn</option>
            <option value="3">Chờ khách nhận</option>
            <option value="4">Đang giao</option>
            <option value="5">Hoàn thành</option>
            <option value="6">Đã hủy</option>
          </select>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-zinc-200/80 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wider border-b border-zinc-100">
              <tr>
                <th className="px-6 py-3.5">Mã đơn</th>
                <th className="px-4 py-3.5">Chi nhánh</th>
                <th className="px-4 py-3.5">Kênh</th>
                <th className="px-4 py-3.5">Khách hàng</th>
                <th className="px-4 py-3.5">Ngày tạo</th>
                <th className="px-4 py-3.5 text-right">Tổng thanh toán</th>
                <th className="px-4 py-3.5">Trạng thái</th>
                <th className="px-6 py-3.5 text-right">Chi tiết</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {orders.map((o) => {
                const st = STATUS_LABELS[o.status] || {
                  label: o.status,
                  value: 1,
                  cls: 'bg-zinc-100 text-zinc-600',
                };
                return (
                  <tr key={o.id} className="hover:bg-zinc-50/70 transition-colors">
                    <td className="px-6 py-4 font-mono text-xs font-semibold text-zinc-950">
                      {o.orderCode}
                    </td>
                    <td className="px-4 py-4 text-xs text-zinc-600">{o.branchName}</td>
                    <td className="px-4 py-4 text-xs font-medium text-zinc-700">{o.channel}</td>
                    <td className="px-4 py-4 text-xs font-mono text-zinc-500">
                      {o.customerPhone || 'Khách lẻ'}
                    </td>
                    <td className="px-4 py-4 text-xs text-zinc-500">{formatDate(o.createdAt)}</td>
                    <td className="px-4 py-4 text-right font-semibold text-zinc-950">
                      {formatVnd(o.totalAmount)}
                    </td>
                    <td className="px-4 py-4">
                      <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${st.cls}`}>
                        {st.label}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <button
                        onClick={() => setSelectedOrder(o)}
                        className="text-xs font-semibold text-zinc-600 hover:text-zinc-950 cursor-pointer"
                      >
                        Xem lô FEFO
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Order Detail & FEFO Traceability Modal */}
      <AnimatePresence>
        {selectedOrder && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              className="bg-white rounded-2xl border border-zinc-200 shadow-2xl w-full max-w-xl p-6 space-y-5"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-lg font-bold font-mono text-zinc-950">
                    {selectedOrder.orderCode}
                  </h2>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    {selectedOrder.branchName} · {selectedOrder.channel} · {selectedOrder.paymentMethod}
                  </p>
                </div>
                <select
                  value={STATUS_LABELS[selectedOrder.status]?.value || 5}
                  onChange={(e) => updateOrderStatus(selectedOrder.id, Number(e.target.value))}
                  className="h-8 px-2.5 rounded-lg border border-zinc-200 text-xs font-semibold text-zinc-800 outline-none"
                >
                  <option value={1}>Chờ xác nhận</option>
                  <option value={2}>Đang soạn</option>
                  <option value={3}>Chờ khách nhận</option>
                  <option value={4}>Đang giao</option>
                  <option value={5}>Hoàn thành</option>
                  <option value={6}>Hủy đơn</option>
                </select>
              </div>

              {selectedOrder.shippingAddress && (
                <p className="text-xs text-zinc-600 bg-zinc-50 px-3.5 py-2.5 rounded-lg">
                  Giao đến: {selectedOrder.shippingAddress}
                </p>
              )}

              <div className="border border-zinc-200/80 rounded-xl overflow-hidden">
                <table className="w-full text-xs text-left">
                  <thead className="bg-zinc-50 text-zinc-500 font-semibold border-b border-zinc-200/80">
                    <tr>
                      <th className="px-4 py-2.5">Sản phẩm</th>
                      <th className="px-3 py-2.5">Lô FEFO</th>
                      <th className="px-3 py-2.5 text-right">SL</th>
                      <th className="px-4 py-2.5 text-right">Thành tiền</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {selectedOrder.items?.map((it: any) => (
                      <tr key={it.id}>
                        <td className="px-4 py-2.5 font-medium text-zinc-900">{it.productName}</td>
                        <td className="px-3 py-2.5 font-mono text-zinc-500">{it.batchCode || '—'}</td>
                        <td className="px-3 py-2.5 text-right">{it.quantity}</td>
                        <td className="px-4 py-2.5 text-right font-semibold text-zinc-950">
                          {formatVnd(it.lineTotal)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="space-y-1 text-xs pt-1">
                <div className="flex justify-between text-zinc-500">
                  <span>Tạm tính</span>
                  <span>{formatVnd(selectedOrder.subTotal)}</span>
                </div>
                {selectedOrder.voucherDiscount > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Giảm Voucher</span>
                    <span>-{formatVnd(selectedOrder.voucherDiscount)}</span>
                  </div>
                )}
                {selectedOrder.pointsDiscount > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Đổi điểm ({selectedOrder.pointsRedeemed} điểm)</span>
                    <span>-{formatVnd(selectedOrder.pointsDiscount)}</span>
                  </div>
                )}
                <div className="flex justify-between text-sm font-bold text-zinc-950 pt-2 border-t border-zinc-100">
                  <span>Tổng cộng</span>
                  <span>{formatVnd(selectedOrder.totalAmount)}</span>
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  onClick={() => setSelectedOrder(null)}
                  className="px-4 py-2 rounded-lg bg-zinc-950 text-white text-xs font-semibold cursor-pointer"
                >
                  Đóng
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
