import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '../services/api';
import { useApp } from '../context/AppContext';
import { COLORS, RADIUS, SHADOWS, triggerHaptic } from '../theme/tokens';

export interface MobileNotificationItem {
  id: number;
  title: string;
  body: string;
  type: string;
  targetAudience: string;
  isRead: boolean;
  createdAt: string;
}

interface NotificationsModalProps {
  visible: boolean;
  onClose: () => void;
  onUnreadCountChange?: (count: number) => void;
}

const TYPE_META: Record<string, { label: string; bg: string; fg: string }> = {
  Order: { label: 'Đơn hàng', bg: '#EFF6FF', fg: '#1D4ED8' },
  Loyalty: { label: 'Điểm thưởng', bg: '#ECFDF5', fg: '#047857' },
  Promotion: { label: 'Ưu đãi', bg: '#FFF1F2', fg: '#BE123C' },
  System: { label: 'Hệ thống', bg: '#F1F5F9', fg: '#334155' },
};

function formatRelative(iso: string): string {
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Vừa xong';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}p trước`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}g trước`;
  return `${Math.floor(diffHr / 24)} ngày trước`;
}

export const NotificationsModal: React.FC<NotificationsModalProps> = ({
  visible,
  onClose,
  onUnreadCountChange,
}) => {
  const insets = useSafeAreaInsets();
  const { user, branchId, showToast } = useApp();
  const [items, setItems] = useState<MobileNotificationItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get<MobileNotificationItem[]>('/notifications', {
        params: {
          phone: user?.phoneNumber || undefined,
          branchId: branchId || undefined,
          role: user?.role || 'Customer',
          take: 30,
        },
      });
      const list = Array.isArray(data) ? data : [];
      setItems(list);
      onUnreadCountChange?.(list.filter((i) => !i.isRead).length);
    } catch {
      // Keep existing list when offline
    } finally {
      setLoading(false);
    }
  }, [user?.phoneNumber, user?.role, branchId, onUnreadCountChange]);

  useEffect(() => {
    if (visible) {
      loadNotifications();
    }
  }, [visible, loadNotifications]);

  const markRead = async (id: number) => {
    setItems((prev) => {
      const next = prev.map((x) => (x.id === id ? { ...x, isRead: true } : x));
      onUnreadCountChange?.(next.filter((i) => !i.isRead).length);
      return next;
    });
    try {
      await api.put(`/notifications/${id}/read`);
    } catch {
      // Ignore transient failures
    }
  };

  const markAllRead = async () => {
    setItems((prev) => prev.map((x) => ({ ...x, isRead: true })));
    onUnreadCountChange?.(0);
    try {
      await api.put('/notifications/read-all', null, {
        params: {
          phone: user?.phoneNumber || undefined,
          branchId: branchId || undefined,
          role: user?.role || 'Customer',
        },
      });
    } catch {
      // Ignore transient failures
    }
  };

  const handleSendTest = async () => {
    setSendingTest(true);
    try {
      const { data } = await api.post<MobileNotificationItem>('/notifications/test', {
        phoneNumber: user?.phoneNumber || null,
        branchId: branchId || null,
        role: user?.role || 'Customer',
      });
      await triggerHaptic('success');
      setItems((prev) => {
        const next = [data, ...prev.filter((x) => x.id !== data.id)];
        onUnreadCountChange?.(next.filter((i) => !i.isRead).length);
        return next;
      });
      showToast(`${data.title}: ${data.body}`, 'info');
    } catch {
      showToast('Không thể gửi thông báo thử lúc này.', 'error');
    } finally {
      setSendingTest(false);
    }
  };

  const unreadCount = items.filter((i) => !i.isRead).length;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.root}>
        <View style={[styles.header, { paddingTop: Math.max(insets.top + 8, 14) }]}>
          <View style={styles.headerRow}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Ionicons name="notifications" size={20} color={COLORS.primary} />
              <Text style={styles.title}>Thông báo ({unreadCount})</Text>
            </View>

            <View style={styles.headerActions}>
              <TouchableOpacity
                style={styles.testBtn}
                onPress={handleSendTest}
                disabled={sendingTest}
              >
                {sendingTest ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.testBtnText}>Gửi thử</Text>
                )}
              </TouchableOpacity>

              {unreadCount > 0 && (
                <TouchableOpacity onPress={markAllRead} style={styles.readAllBtn}>
                  <Text style={styles.readAllText}>Đọc hết</Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
                <Ionicons name="close" size={19} color={COLORS.ink700} />
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {loading && items.length === 0 ? (
          <View style={styles.center}>
            <ActivityIndicator size="small" color={COLORS.primary} />
            <Text style={styles.emptyText}>Đang tải thông báo...</Text>
          </View>
        ) : (
          <FlatList
            data={items}
            keyExtractor={(item) => String(item.id)}
            contentContainerStyle={[
              styles.listContent,
              { paddingBottom: Math.max(insets.bottom + 20, 28) },
            ]}
            ListEmptyComponent={
              <View style={styles.center}>
                <Ionicons name="notifications-off-outline" size={32} color={COLORS.ink400} />
                <Text style={styles.emptyText}>
                  Chưa có thông báo nào. Bấm "Gửi thử" để kiểm tra.
                </Text>
              </View>
            }
            renderItem={({ item }) => {
              const meta = TYPE_META[item.type] || TYPE_META.System;
              return (
                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={() => markRead(item.id)}
                  style={[
                    styles.card,
                    SHADOWS.card,
                    !item.isRead && styles.cardUnread,
                  ]}
                >
                  <View style={styles.cardTop}>
                    <View style={[styles.typeBadge, { backgroundColor: meta.bg }]}>
                      <Text style={[styles.typeText, { color: meta.fg }]}>{meta.label}</Text>
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text style={styles.timeText}>{formatRelative(item.createdAt)}</Text>
                      {!item.isRead && <View style={styles.unreadDot} />}
                    </View>
                  </View>
                  <Text style={styles.itemTitle}>{item.title}</Text>
                  <Text style={styles.itemBody}>{item.body}</Text>
                </TouchableOpacity>
              );
            }}
          />
        )}
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  header: {
    backgroundColor: COLORS.surface,
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  title: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.ink900,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  testBtn: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 11,
    height: 32,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  testBtnText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  readAllBtn: {
    paddingHorizontal: 10,
    height: 32,
    borderRadius: 999,
    backgroundColor: COLORS.surfaceSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  readAllText: {
    color: COLORS.ink700,
    fontSize: 11,
    fontWeight: '700',
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 999,
    backgroundColor: COLORS.surfaceSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listContent: {
    padding: 14,
    gap: 10,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 48,
    gap: 8,
  },
  emptyText: {
    fontSize: 13,
    color: COLORS.ink500,
    textAlign: 'center',
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    gap: 6,
  },
  cardUnread: {
    borderColor: COLORS.primaryBorder,
    backgroundColor: '#FFF9FA',
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  typeBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  typeText: {
    fontSize: 10,
    fontWeight: '700',
  },
  timeText: {
    fontSize: 11,
    color: COLORS.ink400,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 999,
    backgroundColor: COLORS.primary,
  },
  itemTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.ink900,
  },
  itemBody: {
    fontSize: 12,
    color: COLORS.ink600,
    lineHeight: 18,
  },
});
