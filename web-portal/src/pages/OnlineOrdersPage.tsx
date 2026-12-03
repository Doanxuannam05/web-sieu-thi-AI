import React, { useEffect, useState } from 'react';
import { Truck, CheckCircle, Clock, PackageCheck } from 'lucide-react';
import { api, formatVnd, formatDate } from '../services/api';
import { createRealtimeConnection } from '../services/realtime';
import { getStoredUser } from '../store/authStore';

const STATUS_OPTIONS = [
  { value: 1, key: 'Pending', label: 'Chờ xác nhận', color: 'bg-amber-100 text-amber-800' },
  { value: 2, key: 'Preparing', label: 'Đang soạn hàng', color: 'bg-blue-100 text-blue-800' },
  { value: 3, key: 'ReadyForPickup', label: 'Sẵn sàng nhận tại quầy', color: 'bg-indigo-100 text-indigo-800' },
  { value: 4, key: 'Shipping', label: 'Đang giao hàng', color: 'bg-purple-100 text-purple-800' },
  { value: 5, key: 'Completed', label: 'Hoàn thành', color: 'bg-emerald-100 text-emerald-800' },
  { value: 6, key: 'Cancelled', label: 'Đã hủy', color: 'bg-red-100 text-red-800' },
];

export const OnlineOrdersPage: React.FC = () => {
  const storeUser = getStoredUser('store');
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [liveNotice, setLiveNotice] = useState<string>('');

  const loadOrders = () => {
    setLoading(true);
    api
      .get('/orders', { params: { channel: 2 } })
      .then((res) => setOrders(res.data))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadOrders();
    const disconnect = createRealtimeConnection({
      branchId: storeUser?.branchId || undefined,
      isAdmin: storeUser?.role === 'Admin',
      onOrderCreated: (order) => {
        if (order.channel === 'Online') {
          loadOrders();
          setLiveNotice(`Đơn Online mới: ${order.orderCode} (${formatVnd(order.totalAmount)})`);
          setTimeout(() => setLiveNotice(''), 6000);
        }
      },
      onOrderStatusUpdated: () => {
        loadOrders();
      },
    });
    return disconnect;
  }, [storeUser?.branchId, storeUser?.role]);

  const updateStatus = async (orderId: number, statusValue: number) => {
    await api.put(`/orders/${orderId}/status`, { status: statusValue });
    loadOrders();
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Xử lý đơn hàng Online (O2O)</h1>
          <p className="text-sm text-slate-500">
            Tiếp nhận đơn đặt từ Mobile App, soạn hàng theo lô FEFO & giao tận nơi hoặc Click & Collect
          </p>
        </div>
        <button
          onClick={loadOrders}
          className="px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-medium cursor-pointer"
        >
          Làm mới
        </button>
      </div>

      {liveNotice && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-semibold">
          {liveNotice}
        </div>
      )}

      {loading ? (
        <p className="text-slate-500">Đang tải danh sách đơn Online...</p>
      ) : orders.length === 0 ? (
        <div className="bg-white p-10 rounded-2xl border border-slate-200 text-center text-slate-400">
          Chưa có đơn hàng Online nào.
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => {
            const st = STATUS_OPTIONS.find((s) => s.key === order.status) || STATUS_OPTIONS[0];
            return (
              <div key={order.id} className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-slate-900">{order.orderCode}</span>
                      <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${st.color}`}>
                        {st.label}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-xs">
                        {order.fulfillmentType === 'ClickAndCollect' ? 'Nhận tại quầy' : 'Giao tận nơi'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      Chi nhánh: <b>{order.branchName}</b> • SĐT khách: <b>{order.customerPhone || '—'}</b> •{' '}
                      {formatDate(order.createdAt)}
                    </p>
                    {order.shippingAddress && (
                      <p className="text-xs text-slate-600 mt-0.5">Địa chỉ: {order.shippingAddress}</p>
                    )}
                  </div>
                  <div className="text-right">
                    <p className="text-lg font-bold text-emerald-700">{formatVnd(order.totalAmount)}</p>
                    <p className="text-xs text-slate-500">{order.paymentMethod}</p>
                  </div>
                </div>

                <div className="bg-slate-50 rounded-xl p-3 text-xs space-y-1">
                  {order.items.map((it: any) => (
                    <div key={it.id} className="flex justify-between text-slate-700">
                      <span>
                        {it.productName} × {it.quantity}{' '}
                        {it.batchCode && <span className="font-mono text-emerald-700">({it.batchCode})</span>}
                      </span>
                      <span className="font-semibold">{formatVnd(it.lineTotal)}</span>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  {order.status === 'Pending' && (
                    <button
                      onClick={() => updateStatus(order.id, 2)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-medium cursor-pointer"
                    >
                      <Clock className="w-3.5 h-3.5" /> Bắt đầu soạn hàng
                    </button>
                  )}
                  {order.status === 'Preparing' && (
                    <>
                      <button
                        onClick={() => updateStatus(order.id, 3)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-medium cursor-pointer"
                      >
                        <PackageCheck className="w-3.5 h-3.5" /> Sẵn sàng nhận tại quầy
                      </button>
                      <button
                        onClick={() => updateStatus(order.id, 4)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-purple-600 text-white text-xs font-medium cursor-pointer"
                      >
                        <Truck className="w-3.5 h-3.5" /> Bàn giao shipper
                      </button>
                    </>
                  )}
                  {(order.status === 'ReadyForPickup' || order.status === 'Shipping') && (
                    <button
                      onClick={() => updateStatus(order.id, 5)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-medium cursor-pointer"
                    >
                      <CheckCircle className="w-3.5 h-3.5" /> Xác nhận hoàn thành
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
