import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, formatDate, formatDateTime, formatVnd } from '../services/api';
import { useApp } from '../context/AppContext';
import { COLORS, ORDER_STATUS_META, RADIUS, SHADOWS } from '../theme/tokens';
import {
  BranchDto,
  DashboardSummaryDto,
  GoodsReceiptDto,
  InventoryBatchDto,
  MobileUser,
  OrderDto,
  VoucherDto,
} from '../types/models';

type OpsSubTab = 'overview' | 'orders' | 'inventory' | 'vouchers' | 'staff';

function getNextOrderAction(order: OrderDto): {
  nextStatus: number;
  label: string;
} | null {
  if (order.status === 'Pending') {
    return { nextStatus: 2, label: 'Nhận soạn hàng' };
  }
  if (order.status === 'Preparing') {
    return order.fulfillmentType === 'ClickAndCollect'
      ? { nextStatus: 3, label: 'Sẵn sàng tại quầy' }
      : { nextStatus: 4, label: 'Bàn giao vận chuyển' };
  }
  if (order.status === 'ReadyForPickup' || order.status === 'Shipping') {
    return { nextStatus: 5, label: 'Hoàn tất đơn' };
  }
  return null;
}

export const OperationsScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const { user, branches, activeBranch, switchAccount, showToast } = useApp();

  const isAdmin = user?.role === 'Admin';
  const isManager = user?.role === 'StoreManager';
  const isStaff = user?.role === 'Staff';

  const [selectedBranchFilter, setSelectedBranchFilter] = useState<number | null>(
    isAdmin ? null : user?.branchId || activeBranch?.id || 1
  );
  const [subTab, setSubTab] = useState<OpsSubTab>(
    isStaff ? 'orders' : 'overview'
  );
  const [onlineOnly, setOnlineOnly] = useState(isStaff);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [dashboard, setDashboard] = useState<DashboardSummaryDto | null>(null);
  const [orders, setOrders] = useState<OrderDto[]>([]);
  const [receipts, setReceipts] = useState<GoodsReceiptDto[]>([]);
  const [nearBatches, setNearBatches] = useState<InventoryBatchDto[]>([]);
  const [vouchers, setVouchers] = useState<VoucherDto[]>([]);
  const [staffUsers, setStaffUsers] = useState<MobileUser[]>([]);
  const [allBranches, setAllBranches] = useState<BranchDto[]>(branches);

  useEffect(() => {
    if (!user) return;
    if (user.role === 'Staff') {
      setSubTab('orders');
      setOnlineOnly(true);
      setSelectedBranchFilter(user.branchId || activeBranch?.id || 1);
    } else if (user.role === 'StoreManager') {
      setSubTab('overview');
      setOnlineOnly(false);
      setSelectedBranchFilter(user.branchId || activeBranch?.id || 1);
    } else if (user.role === 'Admin') {
      setSubTab('overview');
      setOnlineOnly(false);
      setSelectedBranchFilter(null);
    }
  }, [user?.id, user?.role, user?.branchId]);

  const effectiveBranchId = isAdmin
    ? selectedBranchFilter ?? undefined
    : user?.branchId ?? activeBranch?.id;

  const loadData = useCallback(async () => {
    if (!user) return;
    try {
      if (subTab === 'overview') {
        const { data } = await api.get<DashboardSummaryDto>('/reports/dashboard', {
          params: { branchId: effectiveBranchId },
        });
        setDashboard(data);
      } else if (subTab === 'orders') {
        const { data } = await api.get<OrderDto[]>('/orders', {
          params: {
            branchId: effectiveBranchId,
            channel: onlineOnly ? 2 : undefined,
          },
        });
        setOrders(data);
      } else if (subTab === 'inventory') {
        const [rRes, bRes] = await Promise.all([
          api.get<GoodsReceiptDto[]>('/inventory/receipts', {
            params: { branchId: effectiveBranchId, status: 1 },
          }),
          api.get<InventoryBatchDto[]>('/inventory/batches', {
            params: { branchId: effectiveBranchId, nearExpiryDays: 14 },
          }),
        ]);
        setReceipts(rRes.data);
        setNearBatches(bRes.data);
      } else if (subTab === 'vouchers') {
        const { data } = await api.get<VoucherDto[]>('/vouchers', {
          params: { branchId: effectiveBranchId, onlyActive: false },
        });
        setVouchers(data);
      } else if (subTab === 'staff' && isAdmin) {
        const [uRes, bRes] = await Promise.all([
          api.get<MobileUser[]>('/auth/users'),
          api.get<BranchDto[]>('/branches', { params: { includeInactive: true } }),
        ]);
        setStaffUsers(uRes.data);
        setAllBranches(bRes.data);
      }
    } catch (err: any) {
      showToast(err.response?.data?.error || 'Không tải được dữ liệu vận hành.', 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user, subTab, effectiveBranchId, onlineOnly, isAdmin, showToast]);

  useEffect(() => {
    setLoading(true);
    loadData();
  }, [loadData]);

  const handleAdvanceOrder = async (order: OrderDto) => {
    const action = getNextOrderAction(order);
    if (!action) return;
    setBusyId(`order-${order.id}`);
    try {
      await api.put(`/orders/${order.id}/status`, {
        status: action.nextStatus,
        note: null,
      });
      showToast(`Đã cập nhật đơn ${order.orderCode}`);
      await loadData();
    } catch (err: any) {
      Alert.alert('Lỗi', err.response?.data?.error || 'Không thể cập nhật đơn hàng.');
    } finally {
      setBusyId(null);
    }
  };

  const handleReceiptAction = async (id: number, approve: boolean) => {
    setBusyId(`receipt-${id}`);
    try {
      await api.post(
        `/inventory/receipts/${id}/${approve ? 'approve' : 'reject'}`,
        { reviewNote: approve ? 'Đã duyệt trên Mobile' : 'Từ chối trên Mobile' }
      );
      showToast(approve ? 'Đã duyệt phiếu nhập kho' : 'Đã từ chối phiếu nhập');
      await loadData();
    } catch (err: any) {
      Alert.alert('Lỗi', err.response?.data?.error || 'Thao tác phiếu nhập thất bại.');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleVoucher = async (id: number) => {
    setBusyId(`voucher-${id}`);
    try {
      await api.patch(`/vouchers/${id}/toggle`);
      showToast('Đã cập nhật trạng thái voucher');
      await loadData();
    } catch (err: any) {
      Alert.alert('Lỗi', err.response?.data?.error || 'Không thể đổi trạng thái voucher.');
    } finally {
      setBusyId(null);
    }
  };

  const headerTitle = isAdmin
    ? 'Quản trị chuỗi'
    : isManager
    ? 'Quản lý chi nhánh'
    : 'Vận hành nhân viên';

  const tabs: Array<{ key: OpsSubTab; label: string }> = isAdmin
    ? [
        { key: 'overview', label: 'Tổng quan' },
        { key: 'orders', label: 'Đơn hàng' },
        { key: 'inventory', label: 'Kho FEFO' },
        { key: 'staff', label: 'Nhân sự' },
      ]
    : isManager
    ? [
        { key: 'overview', label: 'Tổng quan' },
        { key: 'orders', label: 'Đơn hàng' },
        { key: 'inventory', label: 'Kho FEFO' },
        { key: 'vouchers', label: 'Voucher' },
      ]
    : [{ key: 'orders', label: 'Đơn hàng' }];

  return (
    <View style={styles.root}>
      {/* Role Header */}
      <View style={[styles.header, { paddingTop: Math.max(insets.top + 8, 14) }]}>
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>{headerTitle}</Text>
            <Text style={styles.branchTag}>
              {user?.fullName} • {user?.branchName || 'Toàn chuỗi WinMart'}
            </Text>
          </View>
          <TouchableOpacity style={styles.switchBtn} onPress={() => switchAccount('internal')}>
            <Ionicons name="swap-horizontal-outline" size={14} color={COLORS.primary} />
            <Text style={styles.switchText}>Đổi vai trò</Text>
          </TouchableOpacity>
        </View>

        {isAdmin && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8 }}
          >
            <TouchableOpacity
              onPress={() => setSelectedBranchFilter(null)}
              style={[
                styles.filterPill,
                selectedBranchFilter === null && styles.filterPillActive,
              ]}
            >
              <Text
                style={[
                  styles.filterText,
                  selectedBranchFilter === null && styles.filterTextActive,
                ]}
              >
                Toàn chuỗi
              </Text>
            </TouchableOpacity>
            {branches.map((b) => {
              const active = selectedBranchFilter === b.id;
              return (
                <TouchableOpacity
                  key={b.id}
                  onPress={() => setSelectedBranchFilter(b.id)}
                  style={[styles.filterPill, active && styles.filterPillActive]}
                >
                  <Text style={[styles.filterText, active && styles.filterTextActive]}>
                    {b.code}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        )}

        {tabs.length > 1 && (
          <View style={styles.segment}>
            {tabs.map((t) => {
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
        )}

        {subTab === 'orders' && (
          <View style={styles.orderFilterRow}>
            <TouchableOpacity
              style={[styles.channelChip, onlineOnly && styles.channelChipActive]}
              onPress={() => setOnlineOnly(true)}
            >
              <Text
                style={[
                  styles.channelChipText,
                  onlineOnly && styles.channelChipTextActive,
                ]}
              >
                Đơn Online
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.channelChip, !onlineOnly && styles.channelChipActive]}
              onPress={() => setOnlineOnly(false)}
            >
              <Text
                style={[
                  styles.channelChipText,
                  !onlineOnly && styles.channelChipTextActive,
                ]}
              >
                Tất cả (POS & Online)
              </Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadData();
            }}
            tintColor={COLORS.primary}
          />
        }
      >
        {loading && !refreshing ? (
          <ActivityIndicator color={COLORS.primary} style={{ marginTop: 28 }} />
        ) : (
          <>
            {/* TAB 1: OVERVIEW */}
            {subTab === 'overview' && dashboard && (
              <View style={{ gap: 14 }}>
                <View style={styles.kpiGrid}>
                  <View style={[styles.kpiCard, SHADOWS.card]}>
                    <Text style={styles.kpiLabel}>Doanh thu</Text>
                    <Text style={styles.kpiValue}>
                      {formatVnd(dashboard.totalRevenue)}
                    </Text>
                  </View>
                  <View style={[styles.kpiCard, SHADOWS.card]}>
                    <Text style={styles.kpiLabel}>Lợi nhuận ước tính</Text>
                    <Text style={[styles.kpiValue, { color: COLORS.emerald }]}>
                      {formatVnd(dashboard.estimatedProfit)}
                    </Text>
                  </View>
                  <View style={[styles.kpiCard, SHADOWS.card]}>
                    <Text style={styles.kpiLabel}>Tổng đơn hàng</Text>
                    <Text style={styles.kpiValue}>{dashboard.totalOrders}</Text>
                  </View>
                  <View style={[styles.kpiCard, SHADOWS.card]}>
                    <Text style={styles.kpiLabel}>Lô cận date</Text>
                    <Text style={[styles.kpiValue, { color: COLORS.amber }]}>
                      {dashboard.nearExpiryBatchCount}
                    </Text>
                  </View>
                </View>

                {isAdmin && dashboard.branchRevenues?.length > 0 && (
                  <View style={[styles.sectionCard, SHADOWS.card]}>
                    <Text style={styles.sectionTitle}>Doanh thu theo chi nhánh</Text>
                    {dashboard.branchRevenues.map((br) => (
                      <View key={br.branchId} style={styles.rowItem}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.rowTitle}>
                            {br.branchCode} • {br.branchName}
                          </Text>
                          <Text style={styles.rowMeta}>
                            {br.totalOrders} đơn (POS {br.posOrders} / Online {br.onlineOrders})
                          </Text>
                        </View>
                        <Text style={styles.rowValue}>{formatVnd(br.revenue)}</Text>
                      </View>
                    ))}
                  </View>
                )}

                {dashboard.topProducts?.length > 0 && (
                  <View style={[styles.sectionCard, SHADOWS.card]}>
                    <Text style={styles.sectionTitle}>Sản phẩm bán chạy</Text>
                    {dashboard.topProducts.slice(0, 6).map((tp) => (
                      <View key={tp.productId} style={styles.rowItem}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.rowTitle}>{tp.productName}</Text>
                          <Text style={styles.rowMeta}>
                            Đã bán: {tp.totalQuantitySold}
                          </Text>
                        </View>
                        <Text style={styles.rowValue}>{formatVnd(tp.totalRevenue)}</Text>
                      </View>
                    ))}
                  </View>
                )}
              </View>
            )}

            {/* TAB 2: ORDERS */}
            {subTab === 'orders' && (
              <View style={{ gap: 10 }}>
                {orders.length === 0 ? (
                  <View style={styles.emptyCard}>
                    <Text style={styles.emptyText}>Chưa có đơn hàng nào.</Text>
                  </View>
                ) : (
                  orders.map((o) => {
                    const st = ORDER_STATUS_META[o.status] || {
                      label: o.status,
                      bg: COLORS.surfaceSoft,
                      fg: COLORS.ink700,
                    };
                    const nextAction = getNextOrderAction(o);
                    const isBusy = busyId === `order-${o.id}`;
                    return (
                      <View key={o.id} style={[styles.itemCard, SHADOWS.card]}>
                        <View style={styles.cardTop}>
                          <Text style={styles.codeText}>{o.orderCode}</Text>
                          <View style={[styles.statusPill, { backgroundColor: st.bg }]}>
                            <Text style={[styles.statusText, { color: st.fg }]}>
                              {st.label}
                            </Text>
                          </View>
                        </View>

                        <Text style={styles.rowMeta}>
                          {o.branchName} • {o.channel} • {formatDateTime(o.createdAt)}
                        </Text>
                        {!!o.customerPhone && (
                          <Text style={styles.rowMeta}>Khách: {o.customerPhone}</Text>
                        )}

                        <View style={styles.cardBottom}>
                          <Text style={styles.totalPrice}>
                            {formatVnd(o.totalAmount)}
                          </Text>
                          {nextAction && (
                            <TouchableOpacity
                              disabled={isBusy}
                              onPress={() => handleAdvanceOrder(o)}
                              style={styles.actionBtn}
                            >
                              <Text style={styles.actionBtnText}>
                                {isBusy ? 'Đang xử lý...' : nextAction.label}
                              </Text>
                            </TouchableOpacity>
                          )}
                        </View>
                      </View>
                    );
                  })
                )}
              </View>
            )}

            {/* TAB 3: INVENTORY & RECEIPTS */}
            {subTab === 'inventory' && (
              <View style={{ gap: 14 }}>
                <View style={[styles.sectionCard, SHADOWS.card]}>
                  <Text style={styles.sectionTitle}>
                    Phiếu nhập kho chờ duyệt ({receipts.length})
                  </Text>
                  {receipts.length === 0 ? (
                    <Text style={styles.emptyText}>Không có phiếu chờ duyệt.</Text>
                  ) : (
                    receipts.map((r) => {
                      const isBusy = busyId === `receipt-${r.id}`;
                      return (
                        <View key={r.id} style={styles.receiptBox}>
                          <View style={styles.cardTop}>
                            <Text style={styles.codeText}>{r.receiptCode}</Text>
                            <Text style={styles.rowMeta}>{r.branchName}</Text>
                          </View>
                          <Text style={styles.rowTitle}>{r.productName}</Text>
                          <Text style={styles.rowMeta}>
                            Lô {r.batchCode} • SL {r.quantity} • HSD {formatDate(r.expiryDate)}
                          </Text>
                          <View style={styles.receiptActions}>
                            <TouchableOpacity
                              disabled={isBusy}
                              onPress={() => handleReceiptAction(r.id, false)}
                              style={styles.rejectBtn}
                            >
                              <Text style={styles.rejectText}>Từ chối</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                              disabled={isBusy}
                              onPress={() => handleReceiptAction(r.id, true)}
                              style={styles.approveBtn}
                            >
                              <Text style={styles.approveText}>Duyệt nhập kho</Text>
                            </TouchableOpacity>
                          </View>
                        </View>
                      );
                    })
                  )}
                </View>

                <View style={[styles.sectionCard, SHADOWS.card]}>
                  <Text style={styles.sectionTitle}>
                    Lô hàng cận date trong 14 ngày ({nearBatches.length})
                  </Text>
                  {nearBatches.length === 0 ? (
                    <Text style={styles.emptyText}>Không có lô hàng cận date.</Text>
                  ) : (
                    nearBatches.slice(0, 12).map((b) => (
                      <View key={b.id} style={styles.rowItem}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.rowTitle}>{b.productName}</Text>
                          <Text style={styles.rowMeta}>
                            {b.batchCode} • HSD {formatDate(b.expiryDate)} ({b.daysUntilExpiry} ngày)
                          </Text>
                        </View>
                        <Text style={styles.rowValue}>Còn {b.quantityRemaining}</Text>
                      </View>
                    ))
                  )}
                </View>
              </View>
            )}

            {/* TAB 4: VOUCHERS (Manager) */}
            {subTab === 'vouchers' && (
              <View style={{ gap: 10 }}>
                {vouchers.length === 0 ? (
                  <View style={styles.emptyCard}>
                    <Text style={styles.emptyText}>Chưa có mã khuyến mãi.</Text>
                  </View>
                ) : (
                  vouchers.map((v) => {
                    const isBusy = busyId === `voucher-${v.id}`;
                    return (
                      <View key={v.id} style={[styles.itemCard, SHADOWS.card]}>
                        <View style={styles.cardTop}>
                          <Text style={styles.codeText}>{v.code}</Text>
                          <TouchableOpacity
                            disabled={isBusy}
                            onPress={() => handleToggleVoucher(v.id)}
                            style={[
                              styles.statusPill,
                              {
                                backgroundColor: v.isActive
                                  ? COLORS.emeraldSoft
                                  : COLORS.surfaceSoft,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.statusText,
                                {
                                  color: v.isActive ? COLORS.emerald : COLORS.ink500,
                                },
                              ]}
                            >
                              {v.isActive ? 'Đang chạy' : 'Tạm dừng'}
                            </Text>
                          </TouchableOpacity>
                        </View>
                        <Text style={styles.rowTitle}>{v.name}</Text>
                        <Text style={styles.rowMeta}>
                          Đã dùng {v.usedCount}/{v.usageLimit} • HSD {formatDate(v.endDate)}
                        </Text>
                      </View>
                    );
                  })
                )}
              </View>
            )}

            {/* TAB 5: BRANCHES & STAFF (Admin) */}
            {subTab === 'staff' && isAdmin && (
              <View style={{ gap: 14 }}>
                <View style={[styles.sectionCard, SHADOWS.card]}>
                  <Text style={styles.sectionTitle}>
                    Chi nhánh hệ thống ({allBranches.length})
                  </Text>
                  {allBranches.map((b) => (
                    <View key={b.id} style={styles.rowItem}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.rowTitle}>
                          {b.code} • {b.name}
                        </Text>
                        <Text style={styles.rowMeta}>{b.address}</Text>
                      </View>
                      <Text
                        style={[
                          styles.statusText,
                          { color: b.isActive ? COLORS.emerald : COLORS.danger },
                        ]}
                      >
                        {b.isActive ? 'Mở cửa' : 'Tạm ngưng'}
                      </Text>
                    </View>
                  ))}
                </View>

                <View style={[styles.sectionCard, SHADOWS.card]}>
                  <Text style={styles.sectionTitle}>
                    Nhân sự nội bộ ({staffUsers.length})
                  </Text>
                  {staffUsers.map((u) => (
                    <View key={u.id} style={styles.rowItem}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.rowTitle}>{u.fullName}</Text>
                        <Text style={styles.rowMeta}>
                          {u.username || u.phoneNumber} • {u.branchName || 'Toàn chuỗi'}
                        </Text>
                      </View>
                      <View style={styles.rolePill}>
                        <Text style={styles.rolePillText}>{u.role}</Text>
                      </View>
                    </View>
                  ))}
                </View>
              </View>
            )}
          </>
        )}
      </ScrollView>
    </View>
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
    gap: 10,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.ink900,
  },
  branchTag: {
    fontSize: 12,
    color: COLORS.ink500,
    marginTop: 2,
  },
  switchBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: COLORS.primarySoft,
  },
  switchText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
  },
  filterPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: COLORS.surfaceSoft,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  filterPillActive: {
    backgroundColor: COLORS.ink900,
    borderColor: COLORS.ink900,
  },
  filterText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.ink600,
  },
  filterTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  segment: {
    flexDirection: 'row',
    backgroundColor: COLORS.surfaceSoft,
    padding: 4,
    borderRadius: RADIUS.md,
  },
  segBtn: {
    flex: 1,
    paddingVertical: 8,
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
  orderFilterRow: {
    flexDirection: 'row',
    gap: 8,
  },
  channelChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  channelChipActive: {
    backgroundColor: COLORS.primarySoft,
    borderColor: COLORS.primaryBorder,
  },
  channelChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.ink600,
  },
  channelChipTextActive: {
    color: COLORS.primary,
    fontWeight: '700',
  },
  scrollContent: {
    padding: 14,
    paddingBottom: 32,
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  kpiCard: {
    width: '48.5%',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    gap: 4,
  },
  kpiLabel: {
    fontSize: 12,
    color: COLORS.ink500,
    fontWeight: '600',
  },
  kpiValue: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.ink900,
  },
  sectionCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    gap: 10,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.ink900,
  },
  rowItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.surfaceSoft,
  },
  rowTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.ink900,
  },
  rowMeta: {
    fontSize: 11,
    color: COLORS.ink500,
    marginTop: 2,
  },
  rowValue: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.ink900,
  },
  itemCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    gap: 6,
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  codeText: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.ink900,
  },
  statusPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '700',
  },
  cardBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 6,
  },
  totalPrice: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.primary,
  },
  actionBtn: {
    backgroundColor: COLORS.ink900,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: RADIUS.md,
  },
  actionBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  receiptBox: {
    backgroundColor: COLORS.bg,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 12,
    gap: 4,
  },
  receiptActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
  },
  rejectBtn: {
    flex: 1,
    height: 36,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: COLORS.dangerBorder,
    backgroundColor: COLORS.dangerSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rejectText: {
    color: COLORS.danger,
    fontSize: 12,
    fontWeight: '700',
  },
  approveBtn: {
    flex: 2,
    height: 36,
    borderRadius: 9,
    backgroundColor: COLORS.emerald,
    alignItems: 'center',
    justifyContent: 'center',
  },
  approveText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  rolePill: {
    backgroundColor: COLORS.primarySoft,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  rolePillText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.primary,
  },
  emptyCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    padding: 28,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  emptyText: {
    fontSize: 13,
    color: COLORS.ink500,
    textAlign: 'center',
  },
});
