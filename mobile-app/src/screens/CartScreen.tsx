import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  Alert,
} from 'react-native';
import { api, formatVnd } from '../services/api';
import { useApp } from '../context/AppContext';

export const CartScreen: React.FC = () => {
  const { cart, updateQty, clearCart, branchId, addToCart, user } = useApp();
  const [fulfillment, setFulfillment] = useState<2 | 3>(2); // 2=Delivery, 3=ClickAndCollect
  const [address, setAddress] = useState('45 Bạch Đằng, Quận Hải Châu, TP. Đà Nẵng');
  const [voucherCode, setVoucherCode] = useState('');
  const [pointsToRedeem, setPointsToRedeem] = useState('0');
  const [aprioriRecs, setAprioriRecs] = useState<any[]>([]);
  const [strategy, setStrategy] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const subTotal = cart.reduce((s, i) => s + i.price * i.quantity, 0);

  useEffect(() => {
    if (cart.length === 0) {
      setAprioriRecs([]);
      return;
    }
    api
      .post('/ai/recommend', {
        branchId,
        cartProductIds: cart.map((c) => c.productId),
        preferenceTags: user?.preferenceTags || '',
        topK: 4,
      })
      .then((res) => {
        setAprioriRecs(res.data.recommendations || []);
        setStrategy(res.data.strategy || '');
      })
      .catch(() => setAprioriRecs([]));
  }, [cart.length, branchId]);

  const handlePlaceOrder = async () => {
    if (cart.length === 0) return;
    setSubmitting(true);
    try {
      const { data } = await api.post('/orders', {
        branchId,
        channel: 2, // Online
        fulfillmentType: fulfillment,
        paymentMethod: 4, // EWallet
        shippingAddress: fulfillment === 2 ? address : null,
        voucherCode: voucherCode.trim() || null,
        pointsToRedeem: Number(pointsToRedeem) || 0,
        items: cart.map((c) => ({ productId: c.productId, quantity: c.quantity })),
      });
      clearCart();
      setVoucherCode('');
      setPointsToRedeem('0');
      Alert.alert(
        'Đặt hàng thành công!',
        `Mã đơn: ${data.orderCode}\nTổng thanh toán: ${formatVnd(data.totalAmount)}\nĐiểm tích lũy: +${data.pointsEarned} điểm`
      );
    } catch (err: any) {
      Alert.alert('Đặt hàng thất bại', err.response?.data?.error || 'Vui lòng thử lại.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 30 }}>
      <Text style={styles.title}>Giỏ hàng O2O</Text>

      {cart.length === 0 ? (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyText}>Giỏ hàng đang trống. Hãy chọn sản phẩm hoặc dùng AI Trợ lý đi chợ!</Text>
        </View>
      ) : (
        <>
          {cart.map((item) => (
            <View key={item.productId} style={styles.itemRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.itemName}>{item.name}</Text>
                <Text style={styles.itemPrice}>
                  {formatVnd(item.price)} / {item.unit}
                </Text>
              </View>
              <View style={styles.qtyBox}>
                <TouchableOpacity style={styles.qtyBtn} onPress={() => updateQty(item.productId, -1)}>
                  <Text style={styles.qtyBtnText}>-</Text>
                </TouchableOpacity>
                <Text style={styles.qtyVal}>{item.quantity}</Text>
                <TouchableOpacity style={styles.qtyBtn} onPress={() => updateQty(item.productId, 1)}>
                  <Text style={styles.qtyBtnText}>+</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))}

          {/* Apriori Market Basket Recommendations */}
          {aprioriRecs.length > 0 && (
            <View style={styles.recBox}>
              <Text style={styles.recTitle}>🛒 Thường được mua kèm ({strategy})</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                {aprioriRecs.map((r) => (
                  <TouchableOpacity
                    key={r.productId}
                    style={styles.recCard}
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
                    <Text numberOfLines={1} style={styles.recReason}>
                      {r.reason}
                    </Text>
                    <Text style={styles.recPrice}>+ {formatVnd(r.price)}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
          )}

          {/* Fulfillment & Voucher */}
          <View style={styles.card}>
            <Text style={styles.label}>Hình thức nhận hàng</Text>
            <View style={{ flexDirection: 'row', gap: 10, marginBottom: 12 }}>
              <TouchableOpacity
                style={[styles.modeBtn, fulfillment === 2 && styles.modeBtnActive]}
                onPress={() => setFulfillment(2)}
              >
                <Text style={[styles.modeText, fulfillment === 2 && styles.modeTextActive]}>
                  🚚 Giao tận nơi
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modeBtn, fulfillment === 3 && styles.modeBtnActive]}
                onPress={() => setFulfillment(3)}
              >
                <Text style={[styles.modeText, fulfillment === 3 && styles.modeTextActive]}>
                  🏬 Nhận tại quầy
                </Text>
              </TouchableOpacity>
            </View>

            {fulfillment === 2 && (
              <TextInput
                style={styles.input}
                placeholder="Địa chỉ giao hàng"
                value={address}
                onChangeText={setAddress}
              />
            )}

            <TextInput
              style={styles.input}
              placeholder="Mã giảm giá (VD: CHAOMUNG2026)"
              autoCapitalize="characters"
              value={voucherCode}
              onChangeText={setVoucherCode}
            />

            <TextInput
              style={styles.input}
              placeholder="Số điểm muốn đổi (1 điểm = 1.000đ)"
              keyboardType="numeric"
              value={pointsToRedeem}
              onChangeText={setPointsToRedeem}
            />

            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Tạm tính</Text>
              <Text style={styles.summaryVal}>{formatVnd(subTotal)}</Text>
            </View>

            <TouchableOpacity style={styles.checkoutBtn} onPress={handlePlaceOrder} disabled={submitting}>
              <Text style={styles.checkoutText}>
                {submitting ? 'Đang tạo đơn & giữ kho FEFO...' : 'Đặt hàng ngay'}
              </Text>
            </TouchableOpacity>
          </View>
        </>
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, padding: 14, backgroundColor: '#f8fafc' },
  title: { fontSize: 20, fontWeight: '800', color: '#0f172a', marginBottom: 12 },
  emptyBox: { backgroundColor: '#fff', padding: 28, borderRadius: 16, alignItems: 'center' },
  emptyText: { color: '#64748b', textAlign: 'center', fontSize: 14 },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    padding: 12,
    borderRadius: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  itemName: { fontSize: 14, fontWeight: '700', color: '#0f172a' },
  itemPrice: { fontSize: 12, color: '#059669', marginTop: 2 },
  qtyBox: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  qtyBtn: { width: 28, height: 28, borderRadius: 8, backgroundColor: '#e2e8f0', alignItems: 'center', justifyContent: 'center' },
  qtyBtnText: { fontSize: 16, fontWeight: '700' },
  qtyVal: { fontSize: 15, fontWeight: '700' },
  recBox: { marginVertical: 12 },
  recTitle: { fontSize: 13, fontWeight: '700', color: '#065f46', marginBottom: 8 },
  recCard: {
    width: 150,
    backgroundColor: '#ecfdf5',
    borderColor: '#a7f3d0',
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    marginRight: 8,
  },
  recName: { fontSize: 12, fontWeight: '700', color: '#0f172a' },
  recReason: { fontSize: 10, color: '#047857', marginTop: 2 },
  recPrice: { fontSize: 12, fontWeight: '800', color: '#059669', marginTop: 6 },
  card: { backgroundColor: '#fff', padding: 14, borderRadius: 16, borderWidth: 1, borderColor: '#e2e8f0', marginTop: 6 },
  label: { fontSize: 13, fontWeight: '700', color: '#334155', marginBottom: 8 },
  modeBtn: { flex: 1, paddingVertical: 10, borderRadius: 10, borderWidth: 1, borderColor: '#cbd5e1', alignItems: 'center' },
  modeBtnActive: { backgroundColor: '#059669', borderColor: '#059669' },
  modeText: { fontSize: 13, fontWeight: '600', color: '#334155' },
  modeTextActive: { color: '#fff' },
  input: { borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 10, padding: 10, marginBottom: 10, fontSize: 14 },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', marginVertical: 8 },
  summaryLabel: { fontSize: 15, fontWeight: '600', color: '#334155' },
  summaryVal: { fontSize: 18, fontWeight: '800', color: '#059669' },
  checkoutBtn: { backgroundColor: '#059669', paddingVertical: 14, borderRadius: 12, alignItems: 'center', marginTop: 6 },
  checkoutText: { color: '#fff', fontSize: 15, fontWeight: '700' },
});
