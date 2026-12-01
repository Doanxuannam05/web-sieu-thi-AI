import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
} from 'react-native';
import { api, formatVnd } from '../services/api';
import { useApp } from '../context/AppContext';

export const HomeScreen: React.FC = () => {
  const { branchId, setBranchId, addToCart, user } = useApp();
  const [branches, setBranches] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [recs, setRecs] = useState<any[]>([]);
  const [search, setSearch] = useState('');

  useEffect(() => {
    api.get('/branches').then((res) => setBranches(res.data)).catch(console.error);
  }, []);

  useEffect(() => {
    api
      .get(`/products/branch/${branchId}`, { params: { search: search || undefined } })
      .then((res) => setProducts(res.data))
      .catch(console.error);

    api
      .post('/ai/recommend', {
        branchId,
        cartProductIds: [],
        preferenceTags: user?.preferenceTags || 'Eat Clean',
        topK: 4,
      })
      .then((res) => setRecs(res.data.recommendations || []))
      .catch(() => setRecs([]));
  }, [branchId, search, user?.preferenceTags]);

  return (
    <View style={styles.container}>
      {/* Branch selector */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.branchRow}>
        {branches.map((b) => (
          <TouchableOpacity
            key={b.id}
            onPress={() => setBranchId(b.id)}
            style={[styles.branchPill, branchId === b.id && styles.branchPillActive]}
          >
            <Text style={[styles.branchText, branchId === b.id && styles.branchTextActive]}>
              📍 {b.name}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <TextInput
        style={styles.searchInput}
        placeholder="Tìm sản phẩm tươi sống, gia vị..."
        value={search}
        onChangeText={setSearch}
      />

      {recs.length > 0 && (
        <View style={styles.recBox}>
          <Text style={styles.sectionTitle}>✨ Gợi ý AI dành riêng cho bạn</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {recs.map((r) => (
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
                <Text style={styles.recReason} numberOfLines={1}>
                  {r.reason}
                </Text>
                <Text style={styles.recPrice}>{formatVnd(r.price)}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      )}

      <FlatList
        data={products}
        keyExtractor={(item) => String(item.productId)}
        numColumns={2}
        columnWrapperStyle={{ gap: 10 }}
        contentContainerStyle={{ paddingBottom: 24, gap: 10 }}
        renderItem={({ item }) => (
          <View style={styles.prodCard}>
            <View>
              {item.hasNearExpiryBatch && (
                <Text style={styles.nearBadge}>⚡ Xả hàng cận date</Text>
              )}
              <Text style={styles.prodName} numberOfLines={2}>
                {item.name}
              </Text>
              <Text style={styles.prodMeta}>
                {item.categoryName} • Còn {item.totalStock} {item.unit}
              </Text>
            </View>
            <View style={styles.prodFooter}>
              <Text style={styles.prodPrice}>{formatVnd(item.effectivePrice)}</Text>
              <TouchableOpacity
                style={styles.addBtn}
                disabled={item.totalStock <= 0}
                onPress={() =>
                  addToCart({
                    productId: item.productId,
                    name: item.name,
                    unit: item.unit,
                    price: item.effectivePrice,
                    stock: item.totalStock,
                  })
                }
              >
                <Text style={styles.addBtnText}>+ Thêm</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, padding: 12, backgroundColor: '#f8fafc' },
  branchRow: { maxHeight: 42, marginBottom: 10 },
  branchPill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#e2e8f0',
    marginRight: 8,
  },
  branchPillActive: { backgroundColor: '#059669' },
  branchText: { fontSize: 13, fontWeight: '600', color: '#334155' },
  branchTextActive: { color: '#fff' },
  searchInput: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 12,
    fontSize: 14,
  },
  recBox: { marginBottom: 14 },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: '#065f46', marginBottom: 8 },
  recCard: {
    width: 155,
    backgroundColor: '#ecfdf5',
    borderColor: '#a7f3d0',
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    marginRight: 10,
  },
  recName: { fontSize: 13, fontWeight: '700', color: '#0f172a' },
  recReason: { fontSize: 11, color: '#047857', marginTop: 3 },
  recPrice: { fontSize: 13, fontWeight: '800', color: '#059669', marginTop: 6 },
  prodCard: {
    flex: 1,
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    justifyContent: 'space-between',
  },
  nearBadge: {
    fontSize: 10,
    fontWeight: '700',
    color: '#b45309',
    backgroundColor: '#fef3c7',
    alignSelf: 'flex-start',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    marginBottom: 4,
  },
  prodName: { fontSize: 14, fontWeight: '700', color: '#0f172a' },
  prodMeta: { fontSize: 11, color: '#64748b', marginTop: 4 },
  prodFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12 },
  prodPrice: { fontSize: 14, fontWeight: '800', color: '#059669' },
  addBtn: { backgroundColor: '#059669', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
  addBtnText: { color: '#fff', fontSize: 12, fontWeight: '700' },
});
