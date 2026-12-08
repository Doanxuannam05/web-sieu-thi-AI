import React, { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { formatVnd } from '../services/api';
import { COLORS, RADIUS } from '../theme/tokens';

export const BANK_INFO = {
  bankCode: 'TPB',
  bankName: 'TPBank',
  accountNo: '00005757636',
  accountNoDisplay: '0000 5757 636',
  accountName: 'DOAN XUAN NAM',
};

interface VietQrCardProps {
  amount: number;
  transferNote: string;
}

export const VietQrCard: React.FC<VietQrCardProps> = ({ amount, transferNote }) => {
  const [imgError, setImgError] = useState(false);
  const roundedAmount = Math.max(0, Math.round(amount));
  const qrUrl = `https://img.vietqr.io/image/${BANK_INFO.bankCode}-${BANK_INFO.accountNo}-compact2.png?amount=${roundedAmount}&addInfo=${encodeURIComponent(
    transferNote
  )}&accountName=${encodeURIComponent(BANK_INFO.accountName)}`;

  return (
    <View style={styles.box}>
      <View style={styles.header}>
        <Ionicons name="qr-code-outline" size={18} color={COLORS.primary} />
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Thanh toán VietQR — {BANK_INFO.bankName}</Text>
          <Text style={styles.sub}>Quét bằng ứng dụng ngân hàng hoặc ví điện tử</Text>
        </View>
      </View>

      <View style={styles.qrFrame}>
        {!imgError ? (
          <Image
            source={{ uri: qrUrl }}
            onError={() => setImgError(true)}
            style={styles.qrImage}
            resizeMode="contain"
          />
        ) : (
          <View style={styles.fallbackBox}>
            <Ionicons name="card-outline" size={28} color={COLORS.ink500} />
            <Text style={styles.fallbackText}>
              Chuyển khoản thủ công theo thông tin bên dưới
            </Text>
          </View>
        )}
      </View>

      <View style={styles.infoList}>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Ngân hàng</Text>
          <Text style={styles.infoVal}>{BANK_INFO.bankName}</Text>
        </View>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Chủ tài khoản</Text>
          <Text style={styles.infoVal}>{BANK_INFO.accountName}</Text>
        </View>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Số tài khoản</Text>
          <Text style={styles.infoMono}>{BANK_INFO.accountNoDisplay}</Text>
        </View>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Số tiền</Text>
          <Text style={styles.amountVal}>{formatVnd(roundedAmount)}</Text>
        </View>
        <View style={[styles.infoRow, { borderBottomWidth: 0 }]}>
          <Text style={styles.infoLabel}>Nội dung CK</Text>
          <Text style={styles.infoMono}>{transferNote}</Text>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  box: {
    marginTop: 12,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.bg,
    padding: 12,
    gap: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.ink900,
  },
  sub: {
    fontSize: 11,
    color: COLORS.ink500,
  },
  qrFrame: {
    alignSelf: 'center',
    width: 190,
    height: 190,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qrImage: {
    width: '100%',
    height: '100%',
  },
  fallbackBox: {
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
  },
  fallbackText: {
    fontSize: 11,
    color: COLORS.ink500,
    textAlign: 'center',
  },
  infoList: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.surfaceSoft,
  },
  infoLabel: {
    fontSize: 12,
    color: COLORS.ink500,
  },
  infoVal: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.ink900,
  },
  infoMono: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.ink900,
  },
  amountVal: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.primary,
  },
});
