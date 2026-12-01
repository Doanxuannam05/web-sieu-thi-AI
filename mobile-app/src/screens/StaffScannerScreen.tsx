import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Alert } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { api, formatVnd } from '../services/api';
import { useApp } from '../context/AppContext';

export const StaffScannerScreen: React.FC = () => {
  const { branchId } = useApp();
  const [permission, requestPermission] = useCameraPermissions();
  const [scanned, setScanned] = useState(false);
  const [manualCode, setManualCode] = useState('8934563111011');
  const [productInfo, setProductInfo] = useState<any>(null);

  const lookupBarcode = async (code: string) => {
    try {
      const { data } = await api.get(`/products/branch/${branchId}/barcode/${code.trim()}`);
      setProductInfo(data);
    } catch (err: any) {
      Alert.alert('Không tìm thấy', err.response?.data?.error || `Không có mã vạch ${code}`);
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>📷 Quét mã vạch kiểm tra kệ hàng (Staff)</Text>

      <View style={styles.cameraBox}>
        {permission?.granted ? (
          <CameraView
            style={StyleSheet.absoluteFillObject}
            barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'code128', 'qr'] }}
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
        ) : (
          <View style={styles.permBox}>
            <Text style={{ color: '#fff', marginBottom: 10, textAlign: 'center' }}>
              Cần cấp quyền Camera để quét mã vạch sản phẩm trực tiếp tại kệ
            </Text>
            <TouchableOpacity style={styles.permBtn} onPress={requestPermission}>
              <Text style={{ color: '#fff', fontWeight: '700' }}>Cấp quyền Camera</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {scanned && (
        <TouchableOpacity style={styles.rescanBtn} onPress={() => setScanned(false)}>
          <Text style={{ color: '#059669', fontWeight: '700' }}>Quét mã tiếp theo</Text>
        </TouchableOpacity>
      )}

      <View style={styles.manualRow}>
        <TextInput
          style={styles.input}
          value={manualCode}
          onChangeText={setManualCode}
          placeholder="Hoặc nhập tay mã vạch..."
        />
        <TouchableOpacity style={styles.searchBtn} onPress={() => lookupBarcode(manualCode)}>
          <Text style={{ color: '#fff', fontWeight: '700' }}>Tra cứu</Text>
        </TouchableOpacity>
      </View>

      {productInfo && (
        <View style={styles.resultCard}>
          <Text style={styles.prodName}>{productInfo.name}</Text>
          <Text style={styles.meta}>Mã vạch: {productInfo.barcode} • {productInfo.categoryName}</Text>
          <View style={styles.infoRow}>
            <Text style={styles.price}>{formatVnd(productInfo.effectivePrice)} / {productInfo.unit}</Text>
            <Text style={styles.stock}>Tồn kho: {productInfo.totalStock}</Text>
          </View>
          {productInfo.hasNearExpiryBatch && (
            <Text style={styles.warn}>⚠️ Có lô hàng cận date (HSD gần nhất: {new Date(productInfo.nearestExpiryDate).toLocaleDateString('vi-VN')})</Text>
          )}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, padding: 14, backgroundColor: '#f8fafc' },
  title: { fontSize: 18, fontWeight: '800', color: '#0f172a', marginBottom: 10 },
  cameraBox: { height: 220, borderRadius: 16, overflow: 'hidden', backgroundColor: '#0f172a', marginBottom: 12 },
  permBox: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20 },
  permBtn: { backgroundColor: '#059669', paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10 },
  rescanBtn: { alignSelf: 'center', marginBottom: 10 },
  manualRow: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  input: { flex: 1, backgroundColor: '#fff', borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10 },
  searchBtn: { backgroundColor: '#059669', paddingHorizontal: 16, borderRadius: 10, justifyContent: 'center' },
  resultCard: { backgroundColor: '#fff', padding: 16, borderRadius: 16, borderWidth: 1, borderColor: '#e2e8f0' },
  prodName: { fontSize: 16, fontWeight: '800', color: '#0f172a' },
  meta: { fontSize: 12, color: '#64748b', marginTop: 4 },
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12 },
  price: { fontSize: 18, fontWeight: '800', color: '#059669' },
  stock: { fontSize: 15, fontWeight: '700', color: '#1e293b' },
  warn: { marginTop: 10, color: '#b45309', backgroundColor: '#fef3c7', padding: 8, borderRadius: 8, fontSize: 12, fontWeight: '600' },
});
