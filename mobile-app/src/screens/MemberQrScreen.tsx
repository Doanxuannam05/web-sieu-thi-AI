import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import QRCode from 'react-native-qrcode-svg';
import { api, formatDateTime, formatVnd } from '../services/api';
import { useApp } from '../context/AppContext';
import {
  COLORS,
  FULFILLMENT_LABELS,
  ORDER_STATUS_META,
  PAYMENT_METHOD_LABELS,
  RADIUS,
  SHADOWS,
  TIER_META,
} from '../theme/tokens';
import { LoyaltyDto, OrderDto } from '../types/models';
import { AuthScreen } from './AuthScreen';

const PREF_TAGS = [
  'Eat Clean',
  'Gia đình có trẻ nhỏ',
  'Nấu ăn nhanh',
  'Bữa sáng',
  'Salad',
  'Tiết kiệm',
];

export const MemberQrScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const {
    user,
    branches,
    updateUserState,
    logout,
    switchAccount,
    setServerModalVisible,
    apiUrl,
    showToast,
  } = useApp();

  const [subTab, setSubTab] = useState<'orders' | 'points' | 'profile'>('orders');
  const [loyalty, setLoyalty] = useState<LoyaltyDto | null>(null);
  const [orders, setOrders] = useState<OrderDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<OrderDto | null>(null);

  // Profile form state
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [email, setEmail] = useState(user?.email || '');
  const [prefBranchId, setPrefBranchId] = useState<number>(user?.branchId || 1);
  const [tags, setTags] = useState<string[]>(
    user?.preferenceTags
      ? user.preferenceTags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean)
      : []
  );
  const [savingProfile, setSavingProfile] = useState(false);

  const loadMemberData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [lRes, oRes] = await Promise.all([
        api.get<LoyaltyDto>('/orders/loyalty/me'),
        api.get<OrderDto[]>('/orders'),
      ]);
      setLoyalty(lRes.data);
      setOrders(oRes.data);
    } catch {
      // keep silent; pull-to-refresh can retry
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      loadMemberData();
      setFullName(user.fullName || '');
      setEmail(user.email || '');
      setPrefBranchId(user.branchId || branches[0]?.id || 1);
      setTags(
        user.preferenceTags
          ? user.preferenceTags
              .split(',')
              .map((t) => t.trim())
              .filter(Boolean)
          : []
      );
    }
  }, [user, branches, loadMemberData]);

  if (!user) {
    return <AuthScreen embedded />;
  }

  if (user.role !== 'Customer') {
    const roleLabel =
      user.role === 'Admin'
        ? 'Quản trị chuỗi (Admin)'
        : user.role === 'StoreManager'
        ? 'Quản lý chi nhánh'
        : 'Nhân viên cửa hàng';

    return (
      <View style={styles.root}>
        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            { paddingTop: Math.max(insets.top + 10, 14) },
          ]}
        >
          <LinearGradient
            colors={['#0F172A', '#1E293B']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.memberCard, SHADOWS.floating]}
          >
            <Text style={styles.cardBrand}>TÀI KHOẢN VẬN HÀNH WINMART</Text>
            <Text style={styles.memberName}>{user.fullName}</Text>
            <Text style={styles.memberMeta}>
              {roleLabel} • {user.username || user.phoneNumber}
            </Text>
            <Text style={styles.memberMeta}>
              Cơ sở: {user.branchName || 'Toàn chuỗi WinMart Đà Nẵng'}
            </Text>
          </LinearGradient>

          <TouchableOpacity style={styles.settingRow} onPress={() => switchAccount('internal')}>
            <Ionicons name="swap-horizontal-outline" size={18} color={COLORS.primary} />
            <View style={{ flex: 1 }}>
              <Text style={styles.settingTitle}>Chuyển tài khoản nội bộ</Text>
              <Text style={styles.settingSub}>
                Admin · Quản lý · Nhân viên
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={COLORS.ink400} />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.settingRow}
            onPress={() => setServerModalVisible(true)}
          >
            <Ionicons name="server-outline" size={18} color={COLORS.ink700} />
            <View style={{ flex: 1 }}>
              <Text style={styles.settingTitle}>Cấu hình máy chủ API</Text>
              <Text style={styles.settingSub} numberOfLines={1}>
                {apiUrl}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={COLORS.ink400} />
          </TouchableOpacity>

          <TouchableOpacity style={styles.logoutBtn} onPress={logout}>
            <Ionicons name="log-out-outline" size={18} color={COLORS.danger} />
            <Text style={styles.logoutText}>Đăng xuất tài khoản</Text>
          </TouchableOpacity>
        </ScrollView>
      </View>
    );
  }

  const tierInfo = TIER_META[loyalty?.tier || 'Bronze'] || TIER_META.Bronze;
  const qrValue = loyalty?.memberQrPayload || `FRESHMART:MEMBER:${user.phoneNumber}`;

  const toggleTag = (tag: string) => {
    setTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const handleSaveProfile = async () => {
    if (!fullName.trim()) {
      Alert.alert('Thiếu thông tin', 'Họ và tên không được để trống.');
      return;
    }
    setSavingProfile(true);
    try {
      const { data } = await api.put('/auth/profile', {
        fullName: fullName.trim(),
        email: email.trim() || null,
        branchId: prefBranchId,
        preferenceTags: tags.join(','),
      });
      updateUserState(data);
      showToast('Đã lưu thông tin thành viên');
    } catch (err: any) {
      Alert.alert(
        'Cập nhật thất bại',
        err.response?.data?.error || 'Không thể lưu hồ sơ lúc này.'
      );
    } finally {
      setSavingProfile(false);
    }
  };

  return (
    <View style={styles.root}>
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingTop: Math.max(insets.top + 10, 14) },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadMemberData();
            }}
            tintColor={COLORS.primary}
          />
        }
      >
        {/* Loyalty QR Card */}
        <LinearGradient
          colors={tierInfo.colors}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.memberCard, SHADOWS.floating]}
        >
          <View style={styles.cardTopRow}>
            <View>
              <Text style={styles.cardBrand}>THẺ THÀNH VIÊN WINMART O2O</Text>
              <Text style={styles.memberName}>{user.fullName}</Text>
              <Text style={styles.memberMeta}>
                SĐT {user.phoneNumber} • {user.role}
              </Text>
            </View>
            <View style={[styles.tierBadge, { backgroundColor: tierInfo.badgeBg }]}>
              <Text style={[styles.tierText, { color: tierInfo.badgeFg }]}>
                {tierInfo.label}
              </Text>
            </View>
          </View>

          <View style={styles.qrPanel}>
            <View style={styles.qrWrap}>
              <QRCode value={qrValue} size={136} />
            </View>
            <View style={{ flex: 1, gap: 8 }}>
              <View style={styles.kpiBox}>
                <Text style={styles.kpiLabel}>Điểm tích lũy</Text>
                <Text style={styles.kpiVal}>
                  {loyalty?.pointsBalance ?? 0} điểm
                </Text>
              </View>
              <View style={styles.kpiBox}>
                <Text style={styles.kpiLabel}>Tổng chi tiêu O2O</Text>
                <Text style={styles.kpiVal}>
                  {formatVnd(loyalty?.totalSpent ?? 0)}
                </Text>
              </View>
            </View>
          </View>
        </LinearGradient>

        {/* Sub-tabs */}
        <View style={styles.segment}>
          {[
            { key: 'orders' as const, label: `Đơn hàng (${orders.length})` },
            { key: 'points' as const, label: 'Lịch sử điểm' },
            { key: 'profile' as const, label: 'Hồ sơ' },
          ].map((t) => {
            const active = subTab === t.key;
            return (
              <TouchableOpacity
                key={t.key}
                style={[styles.segBtn, active && styles.segBtnActive]}
                onPress={() => setSubTab(t.key)}
              >
                <Text style={[styles.segText, active && styles.segTextActive]}>
                  {t.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* TAB 1: ORDERS */}
        {subTab === 'orders' && (
          <View style={{ gap: 10 }}>
            {loading && orders.length === 0 ? (
              <ActivityIndicator color={COLORS.primary} style={{ marginTop: 20 }} />
            ) : orders.length === 0 ? (
              <View style={styles.emptyCard}>
                <Ionicons name="receipt-outline" size={28} color={COLORS.ink400} />
                <Text style={styles.emptyText}>Chưa có hóa đơn O2O nào.</Text>
              </View>
            ) : (
              orders.map((o) => {
                const st = ORDER_STATUS_META[o.status] || {
                  label: o.status,
                  bg: COLORS.surfaceSoft,
                  fg: COLORS.ink600,
                };
                const isPos = o.channel === 'POS';
                return (
                  <TouchableOpacity
                    key={o.id}
                    style={[styles.orderCard, SHADOWS.card]}
                    activeOpacity={0.85}
                    onPress={() => setSelectedOrder(o)}
                  >
                    <View style={styles.orderTop}>
                      <Text style={styles.orderCode}>{o.orderCode}</Text>
                      <View style={styles.badgesRow}>
                        <View
                          style={[
                            styles.channelPill,
                            {
                              backgroundColor: isPos
                                ? COLORS.indigoSoft
                                : COLORS.primarySoft,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.channelText,
                              { color: isPos ? COLORS.indigo : COLORS.primary },
                            ]}
                          >
                            {isPos ? 'Tại quầy POS' : 'Online'}
                          </Text>
                        </View>
                        <View style={[styles.statusPill, { backgroundColor: st.bg }]}>
                          <Text style={[styles.statusText, { color: st.fg }]}>
                            {st.label}
                          </Text>
                        </View>
                      </View>
                    </View>

                    <Text style={styles.orderMeta}>
                      {o.branchName} • {formatDateTime(o.createdAt)}
                    </Text>

                    <View style={styles.orderBottom}>
                      <Text style={styles.orderTotal}>{formatVnd(o.totalAmount)}</Text>
                      <View style={styles.orderRight}>
                        <Text style={styles.ptsEarned}>+{o.pointsEarned} điểm</Text>
                        <Ionicons
                          name="chevron-forward"
                          size={15}
                          color={COLORS.ink400}
                        />
                      </View>
                    </View>
                  </TouchableOpacity>
                );
              })
            )}
          </View>
        )}

        {/* TAB 2: POINT TRANSACTIONS */}
        {subTab === 'points' && (
          <View style={[styles.card, SHADOWS.card]}>
            <Text style={styles.sectionHeading}>Biến động điểm thưởng</Text>
            {!loyalty?.recentTransactions?.length ? (
              <Text style={styles.emptyText}>Chưa có giao dịch điểm thưởng.</Text>
            ) : (
              loyalty.recentTransactions.map((tx) => {
                const positive = tx.pointsChange >= 0;
                return (
                  <View key={tx.id} style={styles.txRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.txDesc}>
                        {tx.description || tx.transactionType}
                      </Text>
                      <Text style={styles.txDate}>
                        {formatDateTime(tx.createdAt)} • Số dư: {tx.balanceAfter} điểm
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.txDelta,
                        { color: positive ? COLORS.emerald : COLORS.danger },
                      ]}
                    >
                      {positive ? `+${tx.pointsChange}` : tx.pointsChange}
                    </Text>
                  </View>
                );
              })
            )}
          </View>
        )}

        {/* TAB 3: PROFILE */}
        {subTab === 'profile' && (
          <View style={{ gap: 12 }}>
            <View style={[styles.card, SHADOWS.card]}>
              <Text style={styles.sectionHeading}>Thông tin cá nhân</Text>

              <Text style={styles.label}>Họ và tên</Text>
              <TextInput
                style={styles.input}
                value={fullName}
                onChangeText={setFullName}
              />

              <Text style={styles.label}>Email</Text>
              <TextInput
                style={styles.input}
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                placeholder="email@winmart-dn.vn"
              />

              {branches.length > 0 && (
                <>
                  <Text style={styles.label}>Chi nhánh ưa thích</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      {branches.map((b) => {
                        const active = prefBranchId === b.id;
                        return (
                          <TouchableOpacity
                            key={b.id}
                            onPress={() => setPrefBranchId(b.id)}
                            style={[styles.chip, active && styles.chipActive]}
                          >
                            <Text
                              style={[
                                styles.chipText,
                                active && styles.chipTextActive,
                              ]}
                            >
                              {b.code} • {b.name}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </ScrollView>
                </>
              )}

              <Text style={styles.label}>Sở thích gợi ý AI</Text>
              <View style={styles.tagWrap}>
                {PREF_TAGS.map((tag) => {
                  const active = tags.includes(tag);
                  return (
                    <TouchableOpacity
                      key={tag}
                      onPress={() => toggleTag(tag)}
                      style={[styles.chip, active && styles.chipActive]}
                    >
                      <Text
                        style={[styles.chipText, active && styles.chipTextActive]}
                      >
                        {tag}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <TouchableOpacity
                style={styles.saveBtn}
                onPress={handleSaveProfile}
                disabled={savingProfile}
              >
                <Text style={styles.saveBtnText}>
                  {savingProfile ? 'Đang lưu...' : 'Lưu thay đổi'}
                </Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity style={styles.settingRow} onPress={() => switchAccount('internal')}>
              <Ionicons name="swap-horizontal-outline" size={18} color={COLORS.primary} />
              <View style={{ flex: 1 }}>
                <Text style={styles.settingTitle}>Đăng nhập cổng Nội bộ</Text>
                <Text style={styles.settingSub}>
                  Admin · Quản lý · Nhân viên
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={COLORS.ink400} />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.settingRow}
              onPress={() => setServerModalVisible(true)}
            >
              <Ionicons name="server-outline" size={18} color={COLORS.ink700} />
              <View style={{ flex: 1 }}>
                <Text style={styles.settingTitle}>Cấu hình máy chủ API</Text>
                <Text style={styles.settingSub} numberOfLines={1}>
                  {apiUrl}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={COLORS.ink400} />
            </TouchableOpacity>

            <TouchableOpacity style={styles.logoutBtn} onPress={logout}>
              <Ionicons name="log-out-outline" size={18} color={COLORS.danger} />
              <Text style={styles.logoutText}>Đăng xuất tài khoản</Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>

      {/* Order Detail Modal */}
      <Modal
        visible={!!selectedOrder}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedOrder(null)}
      >
        <View style={styles.modalBackdrop}>
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            onPress={() => setSelectedOrder(null)}
          />
          {selectedOrder && (
            <View style={[styles.modalSheet, SHADOWS.floating]}>
              <View style={styles.modalHeader}>
                <View>
                  <Text style={styles.modalTitle}>{selectedOrder.orderCode}</Text>
                  <Text style={styles.modalSub}>
                    {selectedOrder.branchName} •{' '}
                    {formatDateTime(selectedOrder.createdAt)}
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => setSelectedOrder(null)}
                  style={styles.closeBtn}
                >
                  <Ionicons name="close" size={18} color={COLORS.ink600} />
                </TouchableOpacity>
              </View>

              <ScrollView
                style={{ maxHeight: 400 }}
                contentContainerStyle={{ gap: 10, paddingBottom: 12 }}
              >
                <View style={styles.infoBox}>
                  <Text style={styles.infoLine}>
                    Hình thức:{' '}
                    <Text style={styles.infoBold}>
                      {FULFILLMENT_LABELS[selectedOrder.fulfillmentType] ||
                        selectedOrder.fulfillmentType}
                    </Text>
                  </Text>
                  <Text style={styles.infoLine}>
                    Thanh toán:{' '}
                    <Text style={styles.infoBold}>
                      {PAYMENT_METHOD_LABELS[selectedOrder.paymentMethod] ||
                        selectedOrder.paymentMethod}
                    </Text>
                  </Text>
                  {!!selectedOrder.shippingAddress && (
                    <Text style={styles.infoLine}>
                      Địa chỉ: {selectedOrder.shippingAddress}
                    </Text>
                  )}
                  {!!selectedOrder.note && (
                    <Text style={styles.infoLine}>Ghi chú: {selectedOrder.note}</Text>
                  )}
                </View>

                <Text style={styles.sectionHeading}>Chi tiết sản phẩm & Lô FEFO</Text>
                {selectedOrder.items?.map((it) => (
                  <View key={it.id} style={styles.detailItem}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.detailName}>
                        {it.productName} × {it.quantity}
                      </Text>
                      <Text style={styles.detailBatch}>
                        {it.batchCode ? `Lô xuất FEFO: ${it.batchCode}` : 'Đơn giá: ' + formatVnd(it.unitPrice)}
                      </Text>
                    </View>
                    <Text style={styles.detailTotal}>
                      {formatVnd(it.lineTotal)}
                    </Text>
                  </View>
                ))}

                <View style={styles.infoBox}>
                  <View style={styles.sumRow}>
                    <Text style={styles.sumLabel}>Tạm tính</Text>
                    <Text style={styles.sumVal}>
                      {formatVnd(selectedOrder.subTotal)}
                    </Text>
                  </View>
                  {selectedOrder.voucherDiscount > 0 && (
                    <View style={styles.sumRow}>
                      <Text style={styles.sumLabel}>Giảm voucher</Text>
                      <Text style={[styles.sumVal, { color: COLORS.emerald }]}>
                        -{formatVnd(selectedOrder.voucherDiscount)}
                      </Text>
                    </View>
                  )}
                  {selectedOrder.pointsDiscount > 0 && (
                    <View style={styles.sumRow}>
                      <Text style={styles.sumLabel}>
                        Đổi {selectedOrder.pointsRedeemed} điểm
                      </Text>
                      <Text style={[styles.sumVal, { color: COLORS.emerald }]}>
                        -{formatVnd(selectedOrder.pointsDiscount)}
                      </Text>
                    </View>
                  )}
                  <View style={styles.sumRow}>
                    <Text style={styles.totalLabel}>Tổng cộng</Text>
                    <Text style={styles.totalVal}>
                      {formatVnd(selectedOrder.totalAmount)}
                    </Text>
                  </View>
                </View>
              </ScrollView>
            </View>
          )}
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  scrollContent: {
    paddingHorizontal: 14,
    paddingBottom: 32,
    gap: 14,
  },
  memberCard: {
    borderRadius: RADIUS.xxl,
    padding: 18,
    gap: 14,
  },
  cardTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  cardBrand: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
    color: '#CBD5E1',
  },
  memberName: {
    fontSize: 20,
    fontWeight: '800',
    color: '#FFFFFF',
    marginTop: 2,
  },
  memberMeta: {
    fontSize: 12,
    color: '#E2E8F0',
    marginTop: 2,
  },
  tierBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  tierText: {
    fontSize: 11,
    fontWeight: '800',
  },
  qrPanel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  qrWrap: {
    backgroundColor: '#FFFFFF',
    padding: 10,
    borderRadius: RADIUS.lg,
  },
  kpiBox: {
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: RADIUS.md,
    padding: 10,
  },
  kpiLabel: {
    fontSize: 11,
    color: '#E2E8F0',
  },
  kpiVal: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
    marginTop: 2,
  },
  qrHint: {
    fontSize: 11,
    color: '#E2E8F0',
    lineHeight: 16,
  },
  segment: {
    flexDirection: 'row',
    backgroundColor: COLORS.surfaceSoft,
    padding: 4,
    borderRadius: RADIUS.md,
  },
  segBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 9,
    alignItems: 'center',
  },
  segBtnActive: {
    backgroundColor: COLORS.surface,
  },
  segText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.ink500,
  },
  segTextActive: {
    color: COLORS.ink900,
  },
  emptyCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    padding: 28,
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  emptyText: {
    fontSize: 13,
    color: COLORS.ink500,
    textAlign: 'center',
  },
  orderCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    gap: 6,
  },
  orderTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  orderCode: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.ink900,
  },
  badgesRow: {
    flexDirection: 'row',
    gap: 6,
  },
  channelPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  channelText: {
    fontSize: 10,
    fontWeight: '800',
  },
  statusPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  statusText: {
    fontSize: 10,
    fontWeight: '800',
  },
  orderMeta: {
    fontSize: 12,
    color: COLORS.ink500,
  },
  orderBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  orderTotal: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.ink900,
  },
  orderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  ptsEarned: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.emerald,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    gap: 10,
  },
  sectionHeading: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.ink900,
  },
  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.surfaceSoft,
  },
  txDesc: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.ink900,
  },
  txDate: {
    fontSize: 11,
    color: COLORS.ink400,
    marginTop: 2,
  },
  txDelta: {
    fontSize: 14,
    fontWeight: '800',
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.ink700,
  },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: COLORS.ink900,
    backgroundColor: COLORS.bg,
  },
  tagWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: COLORS.surfaceSoft,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  chipActive: {
    backgroundColor: COLORS.primarySoft,
    borderColor: COLORS.primaryBorder,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.ink600,
  },
  chipTextActive: {
    color: COLORS.primary,
    fontWeight: '700',
  },
  saveBtn: {
    height: 44,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.ink900,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  saveBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
  },
  settingTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.ink900,
  },
  settingSub: {
    fontSize: 11,
    color: COLORS.ink500,
    marginTop: 1,
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 46,
    borderRadius: RADIUS.lg,
    backgroundColor: COLORS.dangerSoft,
    borderWidth: 1,
    borderColor: COLORS.dangerBorder,
  },
  logoutText: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.danger,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: RADIUS.xxl,
    borderTopRightRadius: RADIUS.xxl,
    padding: 18,
    gap: 12,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.ink900,
  },
  modalSub: {
    fontSize: 12,
    color: COLORS.ink500,
    marginTop: 2,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 999,
    backgroundColor: COLORS.surfaceSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoBox: {
    backgroundColor: COLORS.bg,
    borderRadius: RADIUS.md,
    padding: 12,
    gap: 6,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  infoLine: {
    fontSize: 12,
    color: COLORS.ink600,
  },
  infoBold: {
    fontWeight: '700',
    color: COLORS.ink900,
  },
  detailItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.surfaceSoft,
  },
  detailName: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.ink900,
  },
  detailBatch: {
    fontSize: 11,
    color: COLORS.ink500,
    marginTop: 2,
  },
  detailTotal: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.ink900,
  },
  sumRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sumLabel: {
    fontSize: 12,
    color: COLORS.ink600,
  },
  sumVal: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.ink900,
  },
  totalLabel: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.ink900,
  },
  totalVal: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.primary,
  },
});
