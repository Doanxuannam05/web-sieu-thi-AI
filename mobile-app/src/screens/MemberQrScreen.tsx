import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { api, formatVnd } from '../services/api';
import { useApp } from '../context/AppContext';

export const MemberQrScreen: React.FC = () => {
  const { user, logout } = useApp();
  const [loyalty, setLoyalty] = useState<any>(null);
  const [orders, setOrders] = useState<any[]>([]);

  const load = async () => {
    try {
      const [lRes, oRes] = await Promise.all([api.get('/orders/loyalty/me'), api.get('/orders')]);
      setLoyalty(lRes.data);
      setOrders(oRes.data);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const qrValue = loyalty?.memberQrPayload || `FRESHMART:MEMBER:${user?.phoneNumber}`;

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 30 }}>
      {/* Member QR Card */}
      <View style={styles.qrCard}>
        <Text style={styles.cardHeader}>THẺ THÀNH VIÊN O2O</Text>
        <Text style={styles.memberName}>{user?.fullName}</Text>
        <Text style={styles.memberPhone}>
          SĐT: {user?.phoneNumber} • Hạng: {loyalty?.tier || 'Bronze'}
        </Text>

        <View style={styles.qrWrap}>
          <QRCode value={qrValue} size={160} />
        </View>
        <Text style={styles.qrHint}>Đưa mã QR này cho Thu ngân POS để tích & đổi điểm ngay tại quầy</Text>

        <View style={styles.statsRow}>
          <View style={styles.statBox}>
            <Text style={styles.statVal}>{loyalty?.pointsBalance ?? 0}</Text>
            <Text style={styles.statLabel}>Điểm thưởng</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statVal}>{formatVnd(loyalty?.totalSpent ?? 0)}</Text>
            <Text style={styles.statLabel}>Tổng chi tiêu O2O</Text>
          </View>
        </View>
      </View>

      {/* Unified O2O Order History (POS + Online) */}
      <Text style={styles.sectionTitle}>🧾 Lịch sử mua hàng O2O (Tại quầy & Online)</Text>
      {orders.length === 0 ? (
        <Text style={{ color: '#64748b', textAlign: 'center', marginTop: 12 }}>Chưa có hóa đơn nào.</Text>
      ) : (
        orders.map((o) => (
          <View key={o.id} style={styles.orderCard}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={styles.orderCode}>{o.orderCode}</Text>
              <Text style={styles.channelBadge}>{o.channel === 'POS' ? '🏪 Tại quầy' : '📱 Online'}</Text>
            </View>
            <Text style={styles.orderMeta}>
              {o.branchName} • Trạng thái: {o.status}
            </Text>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 }}>
              <Text style={styles.orderTotal}>{formatVnd(o.totalAmount)}</Text>
              <Text style={{ fontSize: 12, color: '#059669', fontWeight: '600' }}>+{o.pointsEarned} điểm</Text>
            </View>
          </View>
        ))
      )}

      <TouchableOpacity style={styles.logoutBtn} onPress={logout}>
        <Text style={styles.logoutText}>Đăng xuất</Text>
      </TouchableOpacity>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, padding: 14, backgroundColor: '#f8fafc' },
  qrCard: {
    backgroundColor: '#065f46',
    borderRadius: 20,
    padding: 20,
    alignItems: 'center',
    marginBottom: 18,
  },
  cardHeader: { color: '#a7f3d0', fontSize: 11, fontWeight: '800', letterSpacing: 1.2 },
  memberName: { color: '#fff', fontSize: 20, fontWeight: '800', marginTop: 4 },
  memberPhone: { color: '#d1fae5', fontSize: 13, marginTop: 2 },
  qrWrap: { backgroundColor: '#fff', padding: 14, borderRadius: 16, marginVertical: 16 },
  qrHint: { color: '#d1fae5', fontSize: 11, textAlign: 'center' },
  statsRow: { flexDirection: 'row', gap: 12, marginTop: 14, width: '100%' },
  statBox: { flex: 1, backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: 12, padding: 10, alignItems: 'center' },
  statVal: { color: '#fff', fontSize: 16, fontWeight: '800' },
  statLabel: { color: '#a7f3d0', fontSize: 11, marginTop: 2 },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: '#0f172a', marginBottom: 10 },
  orderCard: {
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  orderCode: { fontWeight: '700', color: '#0f172a', fontSize: 13 },
  channelBadge: { fontSize: 11, fontWeight: '700', color: '#047857', backgroundColor: '#ecfdf5', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8 },
  orderMeta: { fontSize: 12, color: '#64748b', marginTop: 3 },
  orderTotal: { fontSize: 15, fontWeight: '800', color: '#0f172a' },
  logoutBtn: { marginTop: 16, paddingVertical: 12, borderRadius: 12, backgroundColor: '#fee2e2', alignItems: 'center' },
  logoutText: { color: '#b91c1c', fontWeight: '700' },
});
