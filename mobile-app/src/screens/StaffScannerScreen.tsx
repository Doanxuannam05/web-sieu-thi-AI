import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, formatDate, formatVnd } from '../services/api';
import { useApp } from '../context/AppContext';
import { COLORS, RADIUS, SHADOWS, triggerHaptic } from '../theme/tokens';
import { BranchProductStockDto, InventoryBatchDto } from '../types/models';

const SAMPLE_BARCODES = [
  { code: '8934563111011', label: 'Ức gà 500g' },
  { code: '8934563111059', label: 'Cá hồi Na Uy' },
  { code: '8934563111073', label: 'Sữa tươi 1L' },
];

export const StaffScannerScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const { branchId, activeBranch } = useApp();
  const [permission, requestPermission] = useCameraPermissions();
  const [scanned, setScanned] = useState(false);
  const [torch, setTorch] = useState(false);
  const [manualCode, setManualCode] = useState('8934563111011');
  const [loading, setLoading] = useState(false);
  const [productInfo, setProductInfo] = useState<BranchProductStockDto | null>(null);
  const [batches, setBatches] = useState<InventoryBatchDto[]>([]);

  const lookupBarcode = async (code: string) => {
    const cleaned = code.trim();
    if (!cleaned) return;
    setLoading(true);
    try {
      const { data } = await api.get<BranchProductStockDto>(
        `/products/branch/${branchId}/barcode/${encodeURIComponent(cleaned)}`
      );
      setProductInfo(data);
      triggerHaptic('success');

      try {
        const bRes = await api.get<InventoryBatchDto[]>('/inventory/batches', {
          params: { branchId, productId: data.productId },
        });
        const sorted = [...bRes.data].sort(
          (a, b) =>
            new Date(a.expiryDate).getTime() - new Date(b.expiryDate).getTime()
        );
        setBatches(sorted);
      } catch {
        setBatches([]);
      }
    } catch (err: any) {
      setProductInfo(null);
      setBatches([]);
      Alert.alert(
        'Không tìm thấy',
        err.response?.data?.error || `Không có mã vạch '${cleaned}' tại chi nhánh.`
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.root}>
      <View style={[styles.header, { paddingTop: Math.max(insets.top + 8, 14) }]}>
        <View style={styles.headerRow}>
          <Text style={styles.title}>Kiểm tra kệ hàng FEFO</Text>
          <View style={styles.staffBadge}>
            <Ionicons name="shield-checkmark-outline" size={13} color={COLORS.emerald} />
            <Text style={styles.staffBadgeText}>{activeBranch?.code || 'Kho'}</Text>
          </View>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        {/* Camera Frame */}
        <View style={styles.cameraBox}>
          {Platform.OS === 'web' ? (
            <View style={styles.permBox}>
              <Ionicons name="barcode-outline" size={32} color="#94A3B8" />
              <Text style={styles.permTitle}>
                Camera quét mã hỗ trợ trực tiếp trên Expo Go (iOS / Android)
              </Text>
              <Text style={styles.permSub}>
                Trên trình duyệt Web, vui lòng nhập mã vạch hoặc chọn mã mẫu bên dưới.
              </Text>
            </View>
          ) : permission?.granted ? (
            <>
              <CameraView
                style={StyleSheet.absoluteFill}
                enableTorch={torch}
                barcodeScannerSettings={{
                  barcodeTypes: ['ean13', 'ean8', 'code128', 'qr'],
                }}
                onBarcodeScanned={
                  scanned
                    ? undefined
                    : ({ data }) => {
                        setScanned(true);
                        setManualCode(data);
                        lookupBarcode(data);
                      }
                }
              />
              {/* Targeting Brackets */}
              <View pointerEvents="none" style={styles.reticleWrap}>
                <View style={styles.reticleBox} />
              </View>
              <TouchableOpacity
                style={styles.torchBtn}
                onPress={() => setTorch((t) => !t)}
              >
                <Ionicons
                  name={torch ? 'flashlight' : 'flashlight-outline'}
                  size={18}
                  color="#FFFFFF"
                />
              </TouchableOpacity>
            </>
          ) : (
            <View style={styles.permBox}>
              <Ionicons name="camera-outline" size={32} color="#CBD5E1" />
              <Text style={styles.permTitle}>
                Cấp quyền Camera để quét mã vạch sản phẩm trực tiếp tại kệ
              </Text>
              <TouchableOpacity style={styles.permBtn} onPress={requestPermission}>
                <Text style={styles.permBtnText}>Cấp quyền Camera</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        {scanned && (
          <TouchableOpacity
            style={styles.rescanBtn}
            onPress={() => setScanned(false)}
          >
            <Ionicons name="scan-outline" size={16} color={COLORS.primary} />
            <Text style={styles.rescanText}>Quét mã tiếp theo</Text>
          </TouchableOpacity>
        )}

        {/* Manual Barcode Search */}
        <View style={styles.manualRow}>
          <TextInput
            style={styles.input}
            value={manualCode}
            onChangeText={setManualCode}
            placeholder="Nhập mã vạch EAN..."
            keyboardType="default"
          />
          <TouchableOpacity
            style={styles.searchBtn}
            onPress={() => lookupBarcode(manualCode)}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Text style={styles.searchBtnText}>Tra cứu</Text>
            )}
          </TouchableOpacity>
        </View>

        {/* Quick Sample Barcodes */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8 }}
        >
          {SAMPLE_BARCODES.map((b) => (
            <TouchableOpacity
              key={b.code}
              style={styles.sampleChip}
              onPress={() => {
                setManualCode(b.code);
                lookupBarcode(b.code);
              }}
            >
              <Text style={styles.sampleCode}>{b.code}</Text>
              <Text style={styles.sampleLabel}>{b.label}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {/* Product Result & FEFO Batches */}
        {productInfo && (
          <View style={[styles.resultCard, SHADOWS.card]}>
            <View style={styles.resultTop}>
              <View style={styles.catChip}>
                <Text style={styles.catChipText}>{productInfo.categoryName}</Text>
              </View>
              <Text style={styles.barcodeText}>{productInfo.barcode}</Text>
            </View>

            <Text style={styles.prodName}>{productInfo.name}</Text>

            <View style={styles.metricsRow}>
              <View style={styles.metricBox}>
                <Text style={styles.metricLabel}>Giá tại chi nhánh</Text>
                <Text style={styles.metricPrice}>
                  {formatVnd(productInfo.effectivePrice)} / {productInfo.unit}
                </Text>
              </View>
              <View style={styles.metricBox}>
                <Text style={styles.metricLabel}>Tổng tồn kho</Text>
                <Text style={styles.metricStock}>
                  {productInfo.totalStock} {productInfo.unit}
                </Text>
              </View>
            </View>

            {productInfo.hasNearExpiryBatch && (
              <View style={styles.warnBox}>
                <Ionicons name="warning-outline" size={16} color="#B45309" />
                <Text style={styles.warnText}>
                  Có lô hàng cận date (HSD gần nhất:{' '}
                  {formatDate(productInfo.nearestExpiryDate)}). Ưu tiên xuất/xả trước!
                </Text>
              </View>
            )}

            {batches.length > 0 && (
              <View style={styles.batchSection}>
                <Text style={styles.batchHeading}>
                  Danh sách lô tồn kho (Thứ tự FEFO)
                </Text>
                {batches.map((b, idx) => {
                  const firstAvailableIdx = batches.findIndex(
                    (x) => x.quantityRemaining > 0 && !x.isExpired
                  );
                  const isPriority = idx === firstAvailableIdx;
                  return (
                    <View
                      key={b.id}
                      style={[
                        styles.batchRow,
                        isPriority && styles.batchRowPriority,
                      ]}
                    >
                      <View style={{ flex: 1 }}>
                        <View style={styles.batchTitleRow}>
                          <Text style={styles.batchCode}>{b.batchCode}</Text>
                          {isPriority && (
                            <Text style={styles.priorityTag}>Ưu tiên xuất FEFO</Text>
                          )}
                          {b.isExpired && (
                            <Text style={styles.expiredTag}>Hết hạn</Text>
                          )}
                        </View>
                        <Text style={styles.batchMeta}>
                          HSD: {formatDate(b.expiryDate)} • Còn {b.daysUntilExpiry} ngày
                        </Text>
                      </View>
                      <Text style={styles.batchQty}>
                        {b.quantityRemaining} {b.unit || productInfo.unit}
                      </Text>
                    </View>
                  );
                })}
              </View>
            )}
          </View>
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
  staffBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.emeraldSoft,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  staffBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#065F46',
  },
  scrollContent: {
    padding: 14,
    gap: 12,
    paddingBottom: 32,
  },
  cameraBox: {
    height: 215,
    borderRadius: RADIUS.xl,
    overflow: 'hidden',
    backgroundColor: COLORS.ink900,
    position: 'relative',
  },
  reticleWrap: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reticleBox: {
    width: 220,
    height: 110,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.75)',
    backgroundColor: 'rgba(255,255,255,0.04)',
  },
  torchBtn: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 38,
    height: 38,
    borderRadius: 999,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  permBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    gap: 8,
  },
  permTitle: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
    lineHeight: 19,
  },
  permSub: {
    color: '#94A3B8',
    fontSize: 11,
    textAlign: 'center',
    lineHeight: 16,
  },
  permBtn: {
    marginTop: 4,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 999,
  },
  permBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  rescanBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
  },
  rescanText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.primary,
  },
  manualRow: {
    flexDirection: 'row',
    gap: 8,
  },
  input: {
    flex: 1,
    height: 44,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    fontSize: 14,
    color: COLORS.ink900,
  },
  searchBtn: {
    backgroundColor: COLORS.ink900,
    paddingHorizontal: 18,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  sampleChip: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  sampleCode: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.ink900,
  },
  sampleLabel: {
    fontSize: 11,
    color: COLORS.ink500,
  },
  resultCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 15,
    gap: 10,
  },
  resultTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  catChip: {
    backgroundColor: COLORS.primarySoft,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  catChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.primary,
  },
  barcodeText: {
    fontSize: 11,
    color: COLORS.ink400,
    fontWeight: '600',
  },
  prodName: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.ink900,
  },
  metricsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  metricBox: {
    flex: 1,
    backgroundColor: COLORS.bg,
    borderRadius: RADIUS.md,
    padding: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  metricLabel: {
    fontSize: 11,
    color: COLORS.ink500,
  },
  metricPrice: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.primary,
    marginTop: 2,
  },
  metricStock: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.ink900,
    marginTop: 2,
  },
  warnBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.amberSoft,
    borderWidth: 1,
    borderColor: COLORS.amberBorder,
    borderRadius: RADIUS.md,
    padding: 10,
  },
  warnText: {
    flex: 1,
    fontSize: 12,
    color: '#92400E',
    fontWeight: '600',
    lineHeight: 17,
  },
  batchSection: {
    gap: 8,
    marginTop: 4,
  },
  batchHeading: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.ink900,
  },
  batchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  batchRowPriority: {
    backgroundColor: COLORS.emeraldSoft,
    borderColor: COLORS.emeraldBorder,
  },
  batchTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  batchCode: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.ink900,
  },
  priorityTag: {
    fontSize: 10,
    fontWeight: '800',
    color: '#065F46',
    backgroundColor: '#A7F3D0',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
  },
  expiredTag: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.danger,
    backgroundColor: COLORS.dangerSoft,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
  },
  batchMeta: {
    fontSize: 11,
    color: COLORS.ink500,
    marginTop: 2,
  },
  batchQty: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.ink900,
  },
});
