import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, formatDate, formatVnd } from '../services/api';
import { useApp } from '../context/AppContext';
import { COLORS, RADIUS, SHADOWS, triggerHaptic } from '../theme/tokens';
import { AiRecommendedItemDto, LoyaltyDto, VoucherDto } from '../types/models';
import { ProductVisual } from '../components/ProductVisual';
import { VietQrCard } from '../components/VietQrCard';
import { GoogleMapEmbed } from '../components/GoogleMapEmbed';
import {
  buildGoogleMapAddressEmbedUrl,
  buildGoogleMapCoordsEmbedUrl,
  buildGoogleMapsDirectionsUrl,
  buildGoogleMapsSearchUrl,
} from '../utils/maps';

export const CartScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const {
    user,
    cart,
    updateQty,
    removeFromCart,
    clearCart,
    addToCart,
    branchId,
    activeBranch,
    appliedVoucherCode,
    setAppliedVoucherCode,
    appliedPoints,
    setAppliedPoints,
    setActiveTab,
    setAuthModalVisible,
    showToast,
  } = useApp();

  const [fulfillment, setFulfillment] = useState<2 | 3>(2); // 2=Delivery, 3=ClickAndCollect
  const [paymentMethod, setPaymentMethod] = useState<3 | 1 | 4>(3); // 3=BankTransfer(VietQR), 1=Cash, 4=EWallet
  const [recipientName, setRecipientName] = useState(user?.fullName || '');
  const [recipientPhone, setRecipientPhone] = useState(user?.phoneNumber || '');
  const [address, setAddress] = useState('45 Bạch Đằng, Phường Hải Châu 1');
  const [district, setDistrict] = useState('Quận Hải Châu, TP. Đà Nẵng');
  const [deliveryNote, setDeliveryNote] = useState('');
  const [paymentRefCode] = useState(
    () => `WINMART ${Date.now().toString().slice(-6)}`
  );

  const [vouchers, setVouchers] = useState<VoucherDto[]>([]);
  const [voucherModalVisible, setVoucherModalVisible] = useState(false);
  const [showCartMap, setShowCartMap] = useState(false);
  const [loyalty, setLoyalty] = useState<LoyaltyDto | null>(null);
  const [aprioriRecs, setAprioriRecs] = useState<AiRecommendedItemDto[]>([]);
  const [strategy, setStrategy] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (user) {
      setRecipientName((prev) => prev || user.fullName);
      setRecipientPhone((prev) => prev || user.phoneNumber);
      api
        .get<LoyaltyDto>('/orders/loyalty/me')
        .then((res) => setLoyalty(res.data))
        .catch(() => setLoyalty(null));
    } else {
      setLoyalty(null);
    }
  }, [user]);

  const loadAvailableVouchers = useCallback(async () => {
    try {
      const res = await api.get<VoucherDto[]>('/vouchers/available', {
        params: { branchId },
      });
      setVouchers(res.data);
    } catch (err: any) {
      if (err.response?.status === 404) {
        api
          .get<VoucherDto[]>('/vouchers', { params: { branchId, onlyActive: true } })
          .then((res) => setVouchers(res.data))
          .catch(() => setVouchers([]));
      } else {
        setVouchers([]);
      }
    }
  }, [branchId]);

  useEffect(() => {
    loadAvailableVouchers();
  }, [loadAvailableVouchers, user?.id]);

  useEffect(() => {
    if (cart.length === 0) {
      setAprioriRecs([]);
      return;
    }
    api
      .post<{ strategy?: string; recommendations?: AiRecommendedItemDto[] }>(
        '/ai/recommend',
        {
          branchId,
          cartProductIds: cart.map((c) => c.productId),
          preferenceTags: user?.preferenceTags || '',
          topK: 5,
        }
      )
      .then((res) => {
        setAprioriRecs(res.data.recommendations || []);
        setStrategy(res.data.strategy || '');
      })
      .catch(() => setAprioriRecs([]));
  }, [cart, branchId, user?.preferenceTags]);

  const subTotal = useMemo(
    () => cart.reduce((s, item) => s + item.price * item.quantity, 0),
    [cart]
  );

  const evaluateVoucher = useCallback(
    (v: VoucherDto) => {
      const meetsMin = subTotal >= (v.minOrderAmount || 0);
      const meetsTarget =
        !v.targetProductId || cart.some((c) => c.productId === v.targetProductId);
      let d =
        v.discountType === 'Percentage'
          ? Math.round((subTotal * v.discountValue) / 100)
          : v.discountValue;
      if (v.maxDiscountAmount) {
        d = Math.min(d, v.maxDiscountAmount);
      }
      d = Math.min(subTotal, Math.max(0, d));
      return {
        eligible: meetsMin && meetsTarget,
        meetsMin,
        meetsTarget,
        shortfall: Math.max(0, (v.minOrderAmount || 0) - subTotal),
        estimatedDiscount: d,
      };
    },
    [subTotal, cart]
  );

  const selectedVoucher = useMemo(
    () =>
      vouchers.find(
        (v) => v.code.toUpperCase() === appliedVoucherCode.trim().toUpperCase()
      ) || null,
    [vouchers, appliedVoucherCode]
  );

  const selectedVoucherEval = useMemo(
    () => (selectedVoucher ? evaluateVoucher(selectedVoucher) : null),
    [selectedVoucher, evaluateVoucher]
  );

  const voucherDiscount =
    selectedVoucher && selectedVoucherEval?.eligible
      ? selectedVoucherEval.estimatedDiscount
      : 0;

  const maxRedeemablePoints = useMemo(() => {
    if (!loyalty) return 0;
    const afterVoucher = Math.max(0, subTotal - voucherDiscount);
    return Math.min(loyalty.pointsBalance, Math.floor(afterVoucher / 1000));
  }, [loyalty, subTotal, voucherDiscount]);

  const effectivePoints = Math.min(appliedPoints, maxRedeemablePoints);
  const pointsDiscount = effectivePoints * 1000;
  const finalTotal = Math.max(0, subTotal - voucherDiscount - pointsDiscount);

  const handlePlaceOrder = async () => {
    if (!user) {
      setAuthModalVisible(true);
      return;
    }
    if (cart.length === 0) return;
    if (fulfillment === 2 && !address.trim()) {
      Alert.alert('Thiếu địa chỉ', 'Vui lòng nhập địa chỉ giao hàng.');
      return;
    }

    setSubmitting(true);
    try {
      const fullShippingAddress =
        fulfillment === 2
          ? `${recipientName || user.fullName} (${recipientPhone || user.phoneNumber}) - ${address.trim()}, ${district}`
          : null;

      const { data } = await api.post('/orders', {
        branchId,
        channel: 2, // Online
        fulfillmentType: fulfillment,
        paymentMethod,
        customerPhone: recipientPhone.trim() || user.phoneNumber,
        shippingAddress: fullShippingAddress,
        voucherCode: appliedVoucherCode.trim() || null,
        pointsToRedeem: effectivePoints,
        note:
          [
            paymentMethod === 3 ? `VietQR TPBank (${paymentRefCode})` : null,
            deliveryNote.trim() || null,
          ]
            .filter(Boolean)
            .join(' · ') || null,
        items: cart.map((c) => ({ productId: c.productId, quantity: c.quantity })),
      });

      clearCart();
      setDeliveryNote('');
      loadAvailableVouchers();
      triggerHaptic('success');
      showToast(`Đặt đơn ${data.orderCode} thành công`);
      Alert.alert(
        'Đặt hàng thành công!',
        `Mã đơn: ${data.orderCode}\nThanh toán: ${formatVnd(data.totalAmount)}\nĐiểm thưởng: +${data.pointsEarned} điểm`
      );
      setActiveTab('member');
    } catch (err: any) {
      Alert.alert(
        'Đặt hàng thất bại',
        err.response?.data?.error || 'Vui lòng kiểm tra tồn kho hoặc thử lại.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={styles.root}>
      <View style={[styles.header, { paddingTop: Math.max(insets.top + 8, 14) }]}>
        <View style={styles.headerRow}>
          <Text style={styles.title}>Giỏ hàng O2O</Text>
          {cart.length > 0 && (
            <TouchableOpacity onPress={clearCart} style={styles.clearBtn}>
              <Text style={styles.clearText}>Xóa hết</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      {cart.length === 0 ? (
        <View style={styles.emptyWrap}>
          <View style={styles.emptyIcon}>
            <Ionicons name="bag-handle-outline" size={38} color={COLORS.primary} />
          </View>
          <Text style={styles.emptyTitle}>Giỏ hàng đang trống</Text>
          <Text style={styles.emptyDesc}>
            Chọn sản phẩm tươi sống tại chi nhánh hoặc để AI Trợ lý lên thực đơn và thêm nguyên liệu giúp bạn.
          </Text>
          <View style={styles.emptyActions}>
            <TouchableOpacity
              style={styles.emptyPrimaryBtn}
              onPress={() => setActiveTab('home')}
            >
              <Text style={styles.emptyPrimaryText}>Khám phá kệ hàng</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.emptySecondaryBtn}
              onPress={() => setActiveTab('ai')}
            >
              <Ionicons name="sparkles-outline" size={15} color={COLORS.primary} />
              <Text style={styles.emptySecondaryText}>Mở AI Trợ lý</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <>
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
          >
            {/* Cart Items */}
            <View style={{ gap: 10 }}>
              {cart.map((item) => (
                <View key={item.productId} style={[styles.itemCard, SHADOWS.card]}>
                  <View style={styles.thumbWrap}>
                    <ProductVisual
                      imageUrl={item.imageUrl}
                      categoryName={item.categoryName}
                      height={58}
                      compact
                    />
                  </View>

                  <View style={{ flex: 1 }}>
                    <Text style={styles.itemName} numberOfLines={2}>
                      {item.name}
                    </Text>
                    <Text style={styles.itemUnitPrice}>
                      {formatVnd(item.price)} / {item.unit}
                    </Text>
                    <Text style={styles.itemLineTotal}>
                      {formatVnd(item.price * item.quantity)}
                    </Text>
                  </View>

                  <View style={styles.rightControls}>
                    <TouchableOpacity
                      onPress={() => removeFromCart(item.productId)}
                      style={styles.trashBtn}
                    >
                      <Ionicons name="trash-outline" size={15} color={COLORS.ink400} />
                    </TouchableOpacity>

                    <View style={styles.stepper}>
                      <TouchableOpacity
                        style={styles.stepBtn}
                        onPress={() => updateQty(item.productId, -1)}
                      >
                        <Ionicons name="remove" size={14} color={COLORS.ink900} />
                      </TouchableOpacity>
                      <Text style={styles.stepVal}>{item.quantity}</Text>
                      <TouchableOpacity
                        style={[styles.stepBtn, { backgroundColor: COLORS.ink900 }]}
                        disabled={item.quantity >= item.stock}
                        onPress={() => updateQty(item.productId, 1)}
                      >
                        <Ionicons name="add" size={14} color="#FFFFFF" />
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>
              ))}
            </View>

            {/* Apriori Recommendations */}
            {aprioriRecs.length > 0 && (
              <View style={styles.recSection}>
                <View style={styles.recHeader}>
                  <Ionicons name="sparkles" size={14} color={COLORS.primary} />
                  <Text style={styles.recTitle}>
                    Thường được mua kèm {strategy ? `(${strategy})` : ''}
                  </Text>
                </View>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 10 }}
                >
                  {aprioriRecs.map((r) => (
                    <TouchableOpacity
                      key={r.productId}
                      style={[styles.recCard, SHADOWS.card]}
                      onPress={() =>
                        addToCart({
                          productId: r.productId,
                          name: r.name,
                          unit: r.unit,
                          price: r.price,
                          stock: r.stockAvailable,
                        })
                      }
                    >
                      <Text numberOfLines={2} style={styles.recName}>
                        {r.name}
                      </Text>
                      <View style={styles.recFoot}>
                        <Text style={styles.recPrice}>{formatVnd(r.price)}</Text>
                        <Ionicons
                          name="add-circle"
                          size={22}
                          color={COLORS.primary}
                        />
                      </View>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>
            )}

            {/* Fulfillment */}
            <View style={[styles.sectionCard, SHADOWS.card]}>
              <Text style={styles.cardHeading}>Hình thức nhận hàng</Text>
              <View style={styles.modeRow}>
                <TouchableOpacity
                  style={[styles.modeBtn, fulfillment === 2 && styles.modeBtnActive]}
                  onPress={() => setFulfillment(2)}
                >
                  <Ionicons
                    name="bicycle-outline"
                    size={16}
                    color={fulfillment === 2 ? '#FFFFFF' : COLORS.ink700}
                  />
                  <Text
                    style={[
                      styles.modeText,
                      fulfillment === 2 && styles.modeTextActive,
                    ]}
                  >
                    Giao tận nơi
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.modeBtn, fulfillment === 3 && styles.modeBtnActive]}
                  onPress={() => setFulfillment(3)}
                >
                  <Ionicons
                    name="storefront-outline"
                    size={16}
                    color={fulfillment === 3 ? '#FFFFFF' : COLORS.ink700}
                  />
                  <Text
                    style={[
                      styles.modeText,
                      fulfillment === 3 && styles.modeTextActive,
                    ]}
                  >
                    Nhận tại quầy
                  </Text>
                </TouchableOpacity>
              </View>

              {fulfillment === 2 ? (
                <View style={{ gap: 8 }}>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <TextInput
                      style={[styles.input, { flex: 1 }]}
                      placeholder="Người nhận"
                      value={recipientName}
                      onChangeText={setRecipientName}
                    />
                    <TextInput
                      style={[styles.input, { flex: 1 }]}
                      placeholder="Số điện thoại"
                      keyboardType="phone-pad"
                      value={recipientPhone}
                      onChangeText={setRecipientPhone}
                    />
                  </View>
                  <TextInput
                    style={styles.input}
                    placeholder="Số nhà, tên đường"
                    value={address}
                    onChangeText={setAddress}
                  />
                  <TextInput
                    style={styles.input}
                    placeholder="Quận / Thành phố"
                    value={district}
                    onChangeText={setDistrict}
                  />

                  <View style={styles.mapActionsRow}>
                    <TouchableOpacity
                      onPress={() => setShowCartMap((v) => !v)}
                      style={styles.mapToggleBtn}
                    >
                      <Ionicons name="map-outline" size={14} color={COLORS.primary} />
                      <Text style={styles.mapToggleText}>
                        {showCartMap ? 'Ẩn bản đồ' : 'Xem địa chỉ trên Google Maps'}
                      </Text>
                    </TouchableOpacity>
                    {!!address.trim() && (
                      <TouchableOpacity
                        onPress={() =>
                          Linking.openURL(
                            buildGoogleMapsSearchUrl(`${address.trim()}, ${district}`)
                          )
                        }
                      >
                        <Text style={styles.mapExtText}>Mở Maps</Text>
                      </TouchableOpacity>
                    )}
                  </View>

                  {showCartMap && !!address.trim() && (
                    <GoogleMapEmbed
                      embedUrl={buildGoogleMapAddressEmbedUrl(
                        `${address.trim()}, ${district}`
                      )}
                      externalUrl={buildGoogleMapsSearchUrl(
                        `${address.trim()}, ${district}`
                      )}
                      height={180}
                    />
                  )}
                </View>
              ) : (
                <View style={{ gap: 8 }}>
                  <View style={styles.pickupBanner}>
                    <Ionicons
                      name="storefront-outline"
                      size={16}
                      color={COLORS.emerald}
                    />
                    <Text style={styles.pickupText}>
                      Nhận trực tiếp tại quầy Click & Collect của {activeBranch?.name || 'chi nhánh'}.
                    </Text>
                  </View>

                  {activeBranch && (
                    <>
                      <View style={styles.mapActionsRow}>
                        <TouchableOpacity
                          onPress={() => setShowCartMap((v) => !v)}
                          style={styles.mapToggleBtn}
                        >
                          <Ionicons name="map-outline" size={14} color={COLORS.primary} />
                          <Text style={styles.mapToggleText}>
                            {showCartMap ? 'Ẩn bản đồ quầy' : 'Xem bản đồ tới quầy'}
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() =>
                            Linking.openURL(
                              buildGoogleMapsDirectionsUrl(
                                activeBranch.latitude,
                                activeBranch.longitude
                              )
                            )
                          }
                        >
                          <Text style={styles.mapExtText}>Chỉ đường Google Maps</Text>
                        </TouchableOpacity>
                      </View>

                      {showCartMap && (
                        <GoogleMapEmbed
                          embedUrl={buildGoogleMapCoordsEmbedUrl(
                            activeBranch.latitude,
                            activeBranch.longitude
                          )}
                          externalUrl={buildGoogleMapsDirectionsUrl(
                            activeBranch.latitude,
                            activeBranch.longitude
                          )}
                          height={185}
                        />
                      )}
                    </>
                  )}
                </View>
              )}

              <TextInput
                style={styles.input}
                placeholder="Ghi chú đơn hàng (VD: Giao trước 17h30)"
                value={deliveryNote}
                onChangeText={setDeliveryNote}
              />
            </View>

            {/* Voucher & Loyalty Points */}
            <View style={[styles.sectionCard, SHADOWS.card]}>
              <View style={styles.voucherHeaderRow}>
                <Text style={styles.cardHeading}>Ưu đãi & Điểm thành viên</Text>
                <TouchableOpacity
                  onPress={() => {
                    loadAvailableVouchers();
                    setVoucherModalVisible(true);
                  }}
                  style={styles.voucherPickLink}
                >
                  <Ionicons name="pricetag-outline" size={13} color={COLORS.primary} />
                  <Text style={styles.voucherPickText}>
                    Chọn voucher ({vouchers.length})
                  </Text>
                </TouchableOpacity>
              </View>

              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => {
                  loadAvailableVouchers();
                  setVoucherModalVisible(true);
                }}
                style={styles.voucherInputTrigger}
              >
                <Ionicons name="ticket-outline" size={16} color={COLORS.primary} />
                <TextInput
                  style={styles.voucherField}
                  placeholder="Chạm để chọn hoặc nhập mã voucher"
                  autoCapitalize="characters"
                  value={appliedVoucherCode}
                  onFocus={() => {
                    loadAvailableVouchers();
                    setVoucherModalVisible(true);
                  }}
                  onChangeText={setAppliedVoucherCode}
                />
                {appliedVoucherCode ? (
                  <TouchableOpacity onPress={() => setAppliedVoucherCode('')}>
                    <Ionicons name="close-circle" size={17} color={COLORS.ink400} />
                  </TouchableOpacity>
                ) : (
                  <Ionicons name="chevron-down" size={16} color={COLORS.ink400} />
                )}
              </TouchableOpacity>

              {selectedVoucher && selectedVoucherEval && (
                <Text
                  style={[
                    styles.voucherStatusText,
                    {
                      color: selectedVoucherEval.eligible
                        ? COLORS.emerald
                        : COLORS.amber,
                    },
                  ]}
                >
                  {selectedVoucherEval.eligible
                    ? `Đã áp dụng ${selectedVoucher.code}: giảm ${formatVnd(voucherDiscount)}`
                    : !selectedVoucherEval.meetsMin
                    ? `Cần mua thêm ${formatVnd(selectedVoucherEval.shortfall)} để dùng ${selectedVoucher.code}`
                    : `Cần thêm "${selectedVoucher.targetProductName || 'sản phẩm chỉ định'}" để dùng ${selectedVoucher.code}`}
                </Text>
              )}

              {user && (
                <View style={styles.loyaltyBox}>
                  <View style={styles.loyaltyTop}>
                    <Text style={styles.loyaltyLabel}>
                      Đổi điểm thưởng ({loyalty?.pointsBalance ?? 0} điểm khả dụng)
                    </Text>
                    <Text style={styles.loyaltyHint}>1 điểm = 1.000đ</Text>
                  </View>
                  <View style={styles.pointsChipRow}>
                    {[0, 10, 25, 50, maxRedeemablePoints]
                      .filter((v, idx, arr) => arr.indexOf(v) === idx && v <= maxRedeemablePoints)
                      .map((pts) => {
                        const active = effectivePoints === pts;
                        return (
                          <TouchableOpacity
                            key={pts}
                            style={[styles.ptChip, active && styles.ptChipActive]}
                            onPress={() => setAppliedPoints(pts)}
                          >
                            <Text
                              style={[
                                styles.ptChipText,
                                active && styles.ptChipTextActive,
                              ]}
                            >
                              {pts === 0
                                ? 'Không dùng'
                                : pts === maxRedeemablePoints && pts > 50
                                ? `Tối đa (${pts})`
                                : `${pts} điểm`}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                  </View>
                </View>
              )}
            </View>

            {/* Payment Method */}
            <View style={[styles.sectionCard, SHADOWS.card]}>
              <Text style={styles.cardHeading}>Phương thức thanh toán</Text>
              <View style={styles.payList}>
                {[
                  {
                    id: 3 as const,
                    label: 'Chuyển khoản VietQR TPBank',
                    icon: 'qr-code-outline' as const,
                  },
                  {
                    id: 1 as const,
                    label: 'Tiền mặt khi nhận hàng (COD)',
                    icon: 'cash-outline' as const,
                  },
                  {
                    id: 4 as const,
                    label: 'Ví điện tử (MoMo / ZaloPay)',
                    icon: 'wallet-outline' as const,
                  },
                ].map((pm) => {
                  const active = paymentMethod === pm.id;
                  return (
                    <TouchableOpacity
                      key={pm.id}
                      style={[styles.payRow, active && styles.payRowActive]}
                      onPress={() => setPaymentMethod(pm.id)}
                    >
                      <Ionicons
                        name={pm.icon}
                        size={18}
                        color={active ? COLORS.primary : COLORS.ink500}
                      />
                      <Text style={[styles.payLabel, { flex: 1 }]}>{pm.label}</Text>
                      <Ionicons
                        name={active ? 'radio-button-on' : 'radio-button-off'}
                        size={18}
                        color={active ? COLORS.primary : COLORS.ink400}
                      />
                    </TouchableOpacity>
                  );
                })}
              </View>

              {paymentMethod === 3 && (
                <VietQrCard amount={finalTotal} transferNote={paymentRefCode} />
              )}
            </View>

            {/* Cost Breakdown */}
            <View style={[styles.sectionCard, SHADOWS.card]}>
              <View style={styles.sumRow}>
                <Text style={styles.sumLabel}>Tạm tính</Text>
                <Text style={styles.sumVal}>{formatVnd(subTotal)}</Text>
              </View>
              {voucherDiscount > 0 && (
                <View style={styles.sumRow}>
                  <Text style={styles.sumLabel}>Giảm voucher</Text>
                  <Text style={[styles.sumVal, { color: COLORS.emerald }]}>
                    -{formatVnd(voucherDiscount)}
                  </Text>
                </View>
              )}
              {pointsDiscount > 0 && (
                <View style={styles.sumRow}>
                  <Text style={styles.sumLabel}>
                    Đổi {effectivePoints} điểm thưởng
                  </Text>
                  <Text style={[styles.sumVal, { color: COLORS.emerald }]}>
                    -{formatVnd(pointsDiscount)}
                  </Text>
                </View>
              )}
              <View style={[styles.sumRow, styles.sumTotalRow]}>
                <Text style={styles.totalLabel}>Tổng thanh toán</Text>
                <Text style={styles.totalVal}>{formatVnd(finalTotal)}</Text>
              </View>
            </View>
          </ScrollView>

          {/* Sticky Checkout Footer */}
          <View style={styles.checkoutBar}>
            <View>
              <Text style={styles.footerCaption}>Tổng cộng</Text>
              <Text style={styles.footerPrice}>{formatVnd(finalTotal)}</Text>
            </View>
            <TouchableOpacity
              style={[styles.checkoutBtn, submitting && { opacity: 0.7 }]}
              onPress={handlePlaceOrder}
              disabled={submitting}
            >
              {submitting ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <Text style={styles.checkoutBtnText}>
                    {user ? 'Đặt hàng ngay' : 'Đăng nhập để đặt'}
                  </Text>
                  <Ionicons name="arrow-forward" size={16} color="#FFFFFF" />
                </>
              )}
            </TouchableOpacity>
          </View>
        </>
      )}
      {/* Available Vouchers Modal */}
      <Modal
        visible={voucherModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setVoucherModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            onPress={() => setVoucherModalVisible(false)}
          />
          <View style={[styles.modalSheet, SHADOWS.floating]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                Voucher khả dụng ({vouchers.length})
              </Text>
              <TouchableOpacity
                onPress={() => setVoucherModalVisible(false)}
                style={styles.modalCloseBtn}
              >
                <Ionicons name="close" size={18} color={COLORS.ink600} />
              </TouchableOpacity>
            </View>

            <ScrollView
              style={{ maxHeight: 380 }}
              contentContainerStyle={{ gap: 10, paddingBottom: 12 }}
            >
              {vouchers.length === 0 ? (
                <Text style={styles.modalEmptyText}>
                  Không còn voucher khả dụng cho tài khoản của bạn tại chi nhánh này.
                </Text>
              ) : (
                vouchers.map((v) => {
                  const ev = evaluateVoucher(v);
                  const selected =
                    appliedVoucherCode.trim().toUpperCase() === v.code.toUpperCase();
                  const remaining = Math.max(0, v.usageLimit - v.usedCount);
                  return (
                    <TouchableOpacity
                      key={v.id}
                      disabled={!ev.eligible}
                      onPress={() => {
                        setAppliedVoucherCode(selected ? '' : v.code);
                        setVoucherModalVisible(false);
                      }}
                      style={[
                        styles.voucherModalCard,
                        selected && styles.voucherModalCardActive,
                        !ev.eligible && { opacity: 0.6 },
                      ]}
                    >
                      <View style={styles.voucherModalTop}>
                        <View style={styles.voucherBadge}>
                          <Text style={styles.voucherBadgeText}>{v.code}</Text>
                        </View>
                        <Text style={styles.voucherDiscountText}>
                          {v.discountType === 'Percentage'
                            ? `Giảm ${v.discountValue}%`
                            : `Giảm ${formatVnd(v.discountValue)}`}
                        </Text>
                      </View>
                      <Text style={styles.voucherName}>{v.name}</Text>
                      <Text style={styles.voucherCond}>
                        Đơn tối thiểu {formatVnd(v.minOrderAmount)}
                        {v.maxDiscountAmount
                          ? ` • Tối đa ${formatVnd(v.maxDiscountAmount)}`
                          : ''}{' '}
                        • HSD {formatDate(v.endDate)} • Còn {remaining} lượt
                      </Text>
                      <Text
                        style={[
                          styles.voucherHint,
                          { color: ev.eligible ? COLORS.emerald : COLORS.amber },
                        ]}
                      >
                        {ev.eligible
                          ? selected
                            ? `Đang chọn (tiết kiệm ${formatVnd(ev.estimatedDiscount)})`
                            : `Tiết kiệm ${formatVnd(ev.estimatedDiscount)} — Chạm để áp dụng`
                          : !ev.meetsMin
                          ? `Mua thêm ${formatVnd(ev.shortfall)} để dùng mã`
                          : `Cần có "${v.targetProductName || 'sản phẩm chỉ định'}" trong giỏ`}
                      </Text>
                    </TouchableOpacity>
                  );
                })
              )}
            </ScrollView>
          </View>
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
    gap: 10,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.ink900,
  },
  subtitle: {
    fontSize: 12,
    color: COLORS.ink500,
    marginTop: 2,
  },
  clearBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: COLORS.dangerSoft,
  },
  clearText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.danger,
  },
  emptyWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
    gap: 10,
  },
  emptyIcon: {
    width: 76,
    height: 76,
    borderRadius: 24,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.ink900,
  },
  emptyDesc: {
    fontSize: 13,
    color: COLORS.ink500,
    textAlign: 'center',
    lineHeight: 19,
  },
  emptyActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 8,
  },
  emptyPrimaryBtn: {
    backgroundColor: COLORS.ink900,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 999,
  },
  emptyPrimaryText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  emptySecondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.primarySoft,
    paddingHorizontal: 15,
    paddingVertical: 11,
    borderRadius: 999,
  },
  emptySecondaryText: {
    color: COLORS.primary,
    fontSize: 13,
    fontWeight: '700',
  },
  scrollContent: {
    padding: 14,
    gap: 12,
    paddingBottom: 28,
  },
  itemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 10,
  },
  thumbWrap: {
    width: 62,
  },
  itemName: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.ink900,
  },
  itemUnitPrice: {
    fontSize: 11,
    color: COLORS.ink500,
    marginTop: 2,
  },
  itemLineTotal: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.primary,
    marginTop: 4,
  },
  rightControls: {
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 10,
  },
  trashBtn: {
    padding: 4,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.surfaceSoft,
    borderRadius: 999,
    padding: 3,
  },
  stepBtn: {
    width: 24,
    height: 24,
    borderRadius: 999,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepVal: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.ink900,
    minWidth: 16,
    textAlign: 'center',
  },
  recSection: {
    gap: 8,
  },
  recHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  recTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.ink900,
  },
  recCard: {
    width: 158,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
    padding: 10,
    justifyContent: 'space-between',
    gap: 5,
  },
  recName: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.ink900,
  },
  recReason: {
    fontSize: 10,
    color: COLORS.primary,
    fontWeight: '600',
  },
  recFoot: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  recPrice: {
    fontSize: 13,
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
  cardHeading: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.ink900,
  },
  modeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  modeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.bg,
  },
  modeBtnActive: {
    backgroundColor: COLORS.ink900,
    borderColor: COLORS.ink900,
  },
  modeText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.ink700,
  },
  modeTextActive: {
    color: '#FFFFFF',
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
  pickupBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.emeraldSoft,
    borderWidth: 1,
    borderColor: COLORS.emeraldBorder,
    borderRadius: RADIUS.md,
    padding: 10,
  },
  pickupText: {
    flex: 1,
    fontSize: 12,
    color: '#065F46',
    fontWeight: '600',
  },
  mapActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 2,
  },
  mapToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  mapToggleText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
  },
  mapExtText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.ink700,
  },
  voucherChip: {
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.bg,
    maxWidth: 210,
  },
  voucherHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  voucherPickLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  voucherPickText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
  },
  voucherInputTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    height: 44,
    backgroundColor: COLORS.bg,
  },
  voucherField: {
    flex: 1,
    fontSize: 13,
    color: COLORS.ink900,
    fontWeight: '700',
  },
  voucherStatusText: {
    fontSize: 11,
    fontWeight: '700',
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
    gap: 10,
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
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 999,
    backgroundColor: COLORS.surfaceSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalEmptyText: {
    textAlign: 'center',
    color: COLORS.ink500,
    paddingVertical: 24,
    fontSize: 13,
  },
  voucherModalCard: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.lg,
    padding: 12,
    backgroundColor: COLORS.bg,
    gap: 4,
  },
  voucherModalCardActive: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primarySoft,
  },
  voucherModalTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  voucherBadge: {
    backgroundColor: COLORS.ink900,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  voucherBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  voucherDiscountText: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.primary,
  },
  voucherName: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.ink900,
    marginTop: 2,
  },
  voucherCond: {
    fontSize: 11,
    color: COLORS.ink500,
  },
  voucherHint: {
    fontSize: 11,
    fontWeight: '700',
    marginTop: 2,
  },
  voucherChipActive: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primarySoft,
  },
  voucherCode: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.ink900,
  },
  voucherMeta: {
    fontSize: 11,
    color: COLORS.ink500,
    marginTop: 2,
  },
  loyaltyBox: {
    gap: 8,
    paddingTop: 4,
  },
  loyaltyTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  loyaltyLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.ink700,
  },
  loyaltyHint: {
    fontSize: 11,
    color: COLORS.ink400,
  },
  pointsChipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  ptChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: COLORS.surfaceSoft,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  ptChipActive: {
    backgroundColor: COLORS.ink900,
    borderColor: COLORS.ink900,
  },
  ptChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.ink600,
  },
  ptChipTextActive: {
    color: '#FFFFFF',
  },
  payList: {
    gap: 8,
  },
  payRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 11,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.bg,
  },
  payRowActive: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primarySoft,
  },
  payLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.ink900,
  },
  paySub: {
    fontSize: 11,
    color: COLORS.ink500,
    marginTop: 1,
  },
  sumRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sumLabel: {
    fontSize: 13,
    color: COLORS.ink600,
  },
  sumVal: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.ink900,
  },
  sumTotalRow: {
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceSoft,
  },
  totalLabel: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.ink900,
  },
  totalVal: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.primary,
  },
  checkoutBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  footerCaption: {
    fontSize: 11,
    color: COLORS.ink500,
    fontWeight: '600',
  },
  footerPrice: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.primary,
  },
  checkoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 20,
    height: 46,
    borderRadius: RADIUS.md,
  },
  checkoutBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
});
