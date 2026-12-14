import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, BellOff, BellRing, CheckCheck, Megaphone, Send, Sparkles, X } from 'lucide-react';
import { api } from '../services/api';
import {
  getBrowserPushPermission,
  isPushEnabledLocally,
  PushNotificationItem,
  registerNotificationServiceWorker,
  requestBrowserPushPermission,
  setPushEnabledLocally,
  subscribeIncomingPushEvent,
  triggerBrowserPushNotification,
} from '../services/notifications';
import { createRealtimeConnection } from '../services/realtime';

interface NotificationBellProps {
  phoneNumber?: string | null;
  branchId?: number | null;
  role?: string | null;
  canBroadcast?: boolean;
  manageRealtime?: boolean;
  branches?: Array<{ id: number; code: string; name: string }>;
  onNotificationToast?: (msg: string) => void;
}

function formatRelativeTime(iso: string): string {
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Vừa xong';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} phút trước`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} giờ trước`;
  const diffDay = Math.floor(diffHour / 24);
  return `${diffDay} ngày trước`;
}

const TYPE_BADGE: Record<string, { label: string; cls: string }> = {
  Order: { label: 'Đơn hàng', cls: 'bg-sky-50 text-sky-700 border-sky-200' },
  Loyalty: { label: 'Điểm thưởng', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  Promotion: { label: 'Ưu đãi', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  System: { label: 'Hệ thống', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
};

export const NotificationBell: React.FC<NotificationBellProps> = ({
  phoneNumber,
  branchId,
  role,
  canBroadcast = false,
  manageRealtime = false,
  branches = [],
  onNotificationToast,
}) => {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<PushNotificationItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [pushPerm, setPushPerm] = useState<NotificationPermission | 'unsupported'>(() =>
    getBrowserPushPermission()
  );
  const [pushActive, setPushActive] = useState<boolean>(() => isPushEnabledLocally());
  const [sendingTest, setSendingTest] = useState(false);

  const [broadcastOpen, setBroadcastOpen] = useState(false);
  const [bcTitle, setBcTitle] = useState('');
  const [bcBody, setBcBody] = useState('');
  const [bcType, setBcType] = useState<'Promotion' | 'System' | 'Order'>('Promotion');
  const [bcAudience, setBcAudience] = useState<'All' | 'Customer' | 'Internal' | 'Branch'>('All');
  const [bcBranchId, setBcBranchId] = useState<number>(branchId || branches[0]?.id || 1);
  const [branchOptions, setBranchOptions] = useState<Array<{ id: number; code: string; name: string }>>(branches);
  const [sendingBc, setSendingBc] = useState(false);

  const boxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (branches.length > 0) setBranchOptions(branches);
  }, [branches]);

  useEffect(() => {
    if (canBroadcast && broadcastOpen && role === 'Admin' && branchOptions.length === 0) {
      api
        .get('/branches')
        .then((res) => {
          if (Array.isArray(res.data) && res.data.length > 0) {
            setBranchOptions(res.data);
            setBcBranchId((prev) => prev || res.data[0].id);
          }
        })
        .catch(() => {});
    }
  }, [canBroadcast, broadcastOpen, role, branchOptions.length]);

  useEffect(() => {
    registerNotificationServiceWorker();
    setPushPerm(getBrowserPushPermission());
    setPushActive(isPushEnabledLocally());
  }, []);

  useEffect(() => {
    if (branchId) setBcBranchId(branchId);
    else if (branches[0]?.id) setBcBranchId(branches[0].id);
  }, [branchId, branches]);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get<PushNotificationItem[]>('/notifications', {
        params: {
          phone: phoneNumber || undefined,
          branchId: branchId || undefined,
          role: role || undefined,
          take: 25,
        },
      });
      setItems(Array.isArray(data) ? data : []);
    } catch {
      // Keep current list on transient offline state
    } finally {
      setLoading(false);
    }
  }, [phoneNumber, branchId, role]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  const handleIncoming = useCallback(
    (incoming: PushNotificationItem) => {
      if (!incoming || !incoming.id) return;
      setItems((prev) => {
        if (prev.some((x) => x.id === incoming.id)) return prev;
        return [incoming, ...prev].slice(0, 30);
      });
      onNotificationToast?.(`${incoming.title}: ${incoming.body}`);
      triggerBrowserPushNotification({
        title: incoming.title,
        body: incoming.body,
        tag: `wm-${incoming.id}`,
        url: incoming.actionUrl || '/customer',
      });
    },
    [onNotificationToast]
  );

  useEffect(() => {
    return subscribeIncomingPushEvent(handleIncoming);
  }, [handleIncoming]);

  useEffect(() => {
    if (!manageRealtime) return;
    const disconnect = createRealtimeConnection({
      phoneNumber,
      branchId,
      role,
      isAdmin: role === 'Admin',
      onPushNotification: handleIncoming,
    });
    return disconnect;
  }, [manageRealtime, phoneNumber, branchId, role, handleIncoming]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const unreadCount = items.filter((i) => !i.isRead).length;

  const handleEnablePush = async () => {
    const current = getBrowserPushPermission();
    if (current === 'unsupported') {
      alert('Trình duyệt hiện tại không hỗ trợ Web Push Notifications.');
      return;
    }
    if (current === 'granted') {
      const next = !pushActive;
      setPushEnabledLocally(next);
      setPushActive(next);
      return;
    }
    const result = await requestBrowserPushPermission();
    setPushPerm(result);
    setPushActive(result === 'granted');
    if (result === 'denied') {
      alert(
        'Bạn đã chặn quyền Thông báo. Hãy bấm biểu tượng ổ khóa trên thanh địa chỉ trình duyệt để bật lại.'
      );
    } else if (result === 'granted') {
      triggerBrowserPushNotification({
        title: 'Đã bật thông báo đẩy WinMart!',
        body: 'Bạn sẽ nhận được thông báo tức thì khi có cập nhật đơn hàng và ưu đãi.',
      });
    }
  };

  const handleSendTest = async () => {
    if (getBrowserPushPermission() === 'default') {
      const res = await requestBrowserPushPermission();
      setPushPerm(res);
      setPushActive(res === 'granted');
    }
    setSendingTest(true);
    try {
      const { data } = await api.post<PushNotificationItem>('/notifications/test', {
        phoneNumber: phoneNumber || null,
        branchId: branchId || null,
        role: role || null,
      });
      handleIncoming(data);
    } catch {
      alert('Không gửi được thông báo thử. Kiểm tra kết nối máy chủ.');
    } finally {
      setSendingTest(false);
    }
  };

  const handleBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bcTitle.trim() || !bcBody.trim()) return;
    setSendingBc(true);
    try {
      await api.post('/notifications/broadcast', {
        title: bcTitle.trim(),
        body: bcBody.trim(),
        type: bcType,
        targetAudience: bcAudience,
        targetBranchId: bcAudience === 'Branch' ? bcBranchId : null,
        actionUrl: bcAudience === 'Internal' || bcAudience === 'Branch' ? '/store/online-orders' : '/customer',
      });
      setBcTitle('');
      setBcBody('');
      setBroadcastOpen(false);
      await loadNotifications();
      onNotificationToast?.('Đã phát thông báo đẩy tới các thiết bị!');
    } catch (err: any) {
      alert(err?.response?.data?.error || 'Không thể gửi thông báo.');
    } finally {
      setSendingBc(false);
    }
  };

  const markRead = async (id: number) => {
    setItems((prev) => prev.map((x) => (x.id === id ? { ...x, isRead: true } : x)));
    try {
      await api.put(`/notifications/${id}/read`);
    } catch {
      // Ignore transient error
    }
  };

  const markAllRead = async () => {
    setItems((prev) => prev.map((x) => ({ ...x, isRead: true })));
    try {
      await api.put('/notifications/read-all', null, {
        params: {
          phone: phoneNumber || undefined,
          branchId: branchId || undefined,
          role: role || undefined,
        },
      });
    } catch {
      // Ignore transient error
    }
  };

  return (
    <div ref={boxRef} className="relative">
      <button
        type="button"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) loadNotifications();
        }}
        title="Thông báo đẩy"
        aria-label="Thông báo đẩy"
        className="relative w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center transition cursor-pointer"
      >
        {pushActive ? <BellRing className="w-4 h-4 text-rose-600" /> : <Bell className="w-4 h-4" />}
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-[16px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center shadow-xs">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed sm:absolute left-3 right-3 sm:left-auto sm:right-0 top-16 sm:top-full sm:mt-2 sm:w-[390px] z-50 bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden animate-tab-in">
          {/* Header */}
          <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2 bg-slate-50/70">
            <div className="flex items-center gap-2">
              <BellRing className="w-4 h-4 text-rose-600" />
              <span className="text-xs font-bold text-slate-900">
                {`Thông báo đẩy (${unreadCount} chưa đọc)`}
              </span>
            </div>
            <div className="flex items-center gap-2">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={markAllRead}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 hover:text-slate-950 cursor-pointer"
                >
                  <CheckCheck className="w-3.5 h-3.5" /> Đọc hết
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:bg-slate-200/70 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Push Controls Bar */}
          <div className="px-4 py-2.5 border-b border-slate-100 bg-white flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleEnablePush}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-semibold transition cursor-pointer ${
                pushActive
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : pushPerm === 'denied'
                  ? 'bg-amber-50 text-amber-800 border border-amber-200'
                  : 'bg-slate-900 text-white hover:bg-rose-600'
              }`}
            >
              {pushActive ? (
                <>
                  <BellRing className="w-3 h-3" /> Đang bật thông báo đẩy
                </>
              ) : pushPerm === 'denied' ? (
                <>
                  <BellOff className="w-3 h-3" /> Trình duyệt đang chặn
                </>
              ) : (
                <>
                  <Bell className="w-3 h-3" /> Bật thông báo đẩy
                </>
              )}
            </button>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleSendTest}
                disabled={sendingTest}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full border border-slate-200 hover:border-slate-900 text-[11px] font-semibold text-slate-700 cursor-pointer disabled:opacity-50"
              >
                <Sparkles className="w-3 h-3 text-rose-600" />
                {sendingTest ? 'Đang gửi...' : 'Gửi thử'}
              </button>

              {canBroadcast && (
                <button
                  type="button"
                  onClick={() => setBroadcastOpen((v) => !v)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold cursor-pointer"
                >
                  <Megaphone className="w-3 h-3" /> Phát tin
                </button>
              )}
            </div>
          </div>

          {/* Admin / StoreManager Broadcast Form */}
          {canBroadcast && broadcastOpen && (
            <form
              onSubmit={handleBroadcast}
              className="p-3.5 border-b border-slate-200 bg-slate-50 space-y-2.5 text-xs"
            >
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={bcAudience}
                  onChange={(e) => setBcAudience(e.target.value as any)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold text-slate-700"
                >
                  <option value="All">Tất cả người dùng</option>
                  <option value="Customer">Khách hàng</option>
                  <option value="Internal">Nhân sự nội bộ</option>
                  <option value="Branch">Theo chi nhánh</option>
                </select>
                <select
                  value={bcType}
                  onChange={(e) => setBcType(e.target.value as any)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold text-slate-700"
                >
                  <option value="Promotion">Khuyến mãi / Cận date</option>
                  <option value="Order">Đơn hàng</option>
                  <option value="System">Thông báo hệ thống</option>
                </select>
              </div>

              {bcAudience === 'Branch' && branchOptions.length > 0 && role === 'Admin' && (
                <select
                  value={bcBranchId}
                  onChange={(e) => setBcBranchId(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold text-slate-700"
                >
                  {branchOptions.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.code} — {b.name}
                    </option>
                  ))}
                </select>
              )}

              <input
                value={bcTitle}
                onChange={(e) => setBcTitle(e.target.value)}
                placeholder="Tiêu đề thông báo (VD: Giảm 30% thực phẩm tươi sống tối nay)"
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white outline-none focus:border-slate-900"
                required
              />
              <textarea
                rows={2}
                value={bcBody}
                onChange={(e) => setBcBody(e.target.value)}
                placeholder="Nội dung chi tiết..."
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white outline-none focus:border-slate-900 resize-none"
                required
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setBroadcastOpen(false)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 font-semibold cursor-pointer"
                >
                  Đóng
                </button>
                <button
                  type="submit"
                  disabled={sendingBc}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-3 h-3" /> {sendingBc ? 'Đang phát...' : 'Gửi ngay'}
                </button>
              </div>
            </form>
          )}

          {/* Notifications List */}
          <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
            {loading && items.length === 0 ? (
              <p className="py-10 text-center text-xs text-slate-400">Đang tải thông báo...</p>
            ) : items.length === 0 ? (
              <p className="py-10 text-center text-xs text-slate-400">
                Chưa có thông báo nào. Bấm "Gửi thử" để kiểm tra thông báo đẩy.
              </p>
            ) : (
              items.map((item) => {
                const badge = TYPE_BADGE[item.type] || TYPE_BADGE.System;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => markRead(item.id)}
                    className={`w-full text-left px-4 py-3 hover:bg-slate-50 transition cursor-pointer flex items-start gap-2.5 ${
                      !item.isRead ? 'bg-rose-50/35' : 'bg-white'
                    }`}
                  >
                    <span
                      className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${
                        !item.isRead ? 'bg-rose-600' : 'bg-transparent'
                      }`}
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                        <span className="text-[10px] text-slate-400 shrink-0">
                          {formatRelativeTime(item.createdAt)}
                        </span>
                      </div>
                      <p className="text-xs font-bold text-slate-900 leading-snug">{item.title}</p>
                      <p className="text-[11px] text-slate-600 leading-relaxed">{item.body}</p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
