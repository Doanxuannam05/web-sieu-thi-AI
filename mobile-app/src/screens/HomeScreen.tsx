import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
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
import { api, formatDate, formatVnd } from '../services/api';
import { useApp } from '../context/AppContext';
import { COLORS, RADIUS, SHADOWS } from '../theme/tokens';
import { AiRecommendedItemDto, BranchProductStockDto } from '../types/models';
import { ProductVisual } from '../components/ProductVisual';
import { ProductDetailModal } from '../components/ProductDetailModal';
import { BranchMapModal } from '../components/BranchMapModal';
import { NotificationsModal } from '../components/NotificationsModal';

export const HomeScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const {
    user,
    categories,
    branchId,
    activeBranch,
    cart,
    addToCart,
    updateQty,
    setActiveTab,
    openAuthModal,
    setBranchModalVisible,
    setServerModalVisible,
    apiUrl,
    connectionError,
    reloadMeta,
  } = useApp();

  const [selectedCategory, setSelectedCategory] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const [products, setProducts] = useState<BranchProductStockDto[]>([]);
  const [recs, setRecs] = useState<AiRecommendedItemDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [detailProduct, setDetailProduct] = useState<BranchProductStockDto | null>(null);
  const [mapModalVisible, setMapModalVisible] = useState(false);
  const [notifModalVisible, setNotifModalVisible] = useState(false);
  const [unreadNotifCount, setUnreadNotifCount] = useState(0);

  useEffect(() => {
    api
      .get<Array<{ isRead: boolean }>>('/notifications', {
        params: {
          phone: user?.phoneNumber || undefined,
          branchId: branchId || undefined,
          role: user?.role || 'Customer',
          take: 25,
        },
      })
      .then((res) => {
        const count = Array.isArray(res.data) ? res.data.filter((n) => !n.isRead).length : 0;
        setUnreadNotifCount(count);
      })
      .catch(() => {});
  }, [user?.phoneNumber, user?.role, branchId]);

  const loadCatalog = useCallback(async () => {
    try {
      const [prodRes, recRes] = await Promise.all([
        api.get<BranchProductStockDto[]>(`/products/branch/${branchId}`, {
          params: {
            search: search.trim() || undefined,
            categoryId: selectedCategory || undefined,
          },
        }),
        api
          .post<{ recommendations?: AiRecommendedItemDto[] }>('/ai/recommend', {
            branchId,
            cartProductIds: [],
            preferenceTags: user?.preferenceTags || 'Eat Clean',
            topK: 6,
          })
          .catch(() => ({ data: { recommendations: [] } })),
      ]);
      setProducts(prodRes.data);
      setRecs(recRes.data.recommendations || []);
    } catch {
      // Handled via connectionError banner or empty state
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [branchId, search, selectedCategory, user?.preferenceTags, apiUrl]);

  useEffect(() => {
    setLoading(true);
    const timer = setTimeout(() => {
      loadCatalog();
    }, 180);
    return () => clearTimeout(timer);
  }, [loadCatalog]);

  const onRefresh = async () => {
    setRefreshing(true);
    await reloadMeta();
    await loadCatalog();
  };

  const nearExpiryDeals = useMemo(
    () => products.filter((p) => p.hasNearExpiryBatch && p.totalStock > 0).slice(0, 8),
    [products]
  );

  const cartQtyMap = useMemo(() => {
    const map = new Map<number, number>();
    cart.forEach((c) => map.set(c.productId, c.quantity));
    return map;
  }, [cart]);

  const shortUserName = user?.fullName?.split(' ').slice(-1)[0] || '';

  const renderHeader = () => (
    <View style={{ gap: 14 }}>
      {/* Connection Error Banner */}
      {connectionError && (
        <View style={styles.errorBanner}>
          <Ionicons name="cloud-offline-outline" size={18} color={COLORS.danger} />
          <View style={{ flex: 1 }}>
            <Text style={styles.errorTitle}>Không kết nối được Backend API</Text>
            <Text style={styles.errorSub} numberOfLines={2}>
              {apiUrl} — Chạm "Cài đặt" để đổi IP LAN hoặc thử lại.
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => setServerModalVisible(true)}
            style={styles.errorBtn}
          >
            <Text style={styles.errorBtnText}>Cài đặt</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Hero Promo Card */}
      {!search.trim() && (
        <LinearGradient
          colors={['#0F172A', '#1E293B']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.heroCard}
        >
          <Text style={styles.heroHeading}>Đi chợ thông minh theo tồn kho thực tế</Text>

          <View style={styles.heroActions}>
            <TouchableOpacity
              onPress={() => setActiveTab('ai')}
              style={styles.heroCta}
              activeOpacity={0.85}
            >
              <Ionicons name="sparkles" size={14} color="#FFFFFF" />
              <Text style={styles.heroCtaText}>Mở AI Trợ lý</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => setActiveTab('member')}
              style={styles.heroGhostBtn}
            >
              <Ionicons name="qr-code-outline" size={14} color="#E2E8F0" />
              <Text style={styles.heroGhostText}>Thẻ QR</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => setMapModalVisible(true)}
              style={styles.heroGhostBtn}
            >
              <Ionicons name="map-outline" size={14} color="#E2E8F0" />
              <Text style={styles.heroGhostText}>Bản đồ</Text>
            </TouchableOpacity>
          </View>
        </LinearGradient>
      )}

      {/* Category Filter Pills */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 8, paddingVertical: 2 }}
      >
        <TouchableOpacity
          onPress={() => setSelectedCategory(null)}
          style={[
            styles.catPill,
            selectedCategory === null && styles.catPillActive,
          ]}
        >
          <Text
            style={[
              styles.catText,
              selectedCategory === null && styles.catTextActive,
            ]}
          >
            Tất cả
          </Text>
        </TouchableOpacity>

        {categories.map((cat) => {
          const active = selectedCategory === cat.id;
          return (
            <TouchableOpacity
              key={cat.id}
              onPress={() => setSelectedCategory(cat.id)}
              style={[styles.catPill, active && styles.catPillActive]}
            >
              <Text style={[styles.catText, active && styles.catTextActive]}>
                {cat.name}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* Near Expiry FEFO Strip */}
      {nearExpiryDeals.length > 0 && !search.trim() && (
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Ưu đãi cận date</Text>
            <Text style={styles.sectionCount}>{nearExpiryDeals.length} món</Text>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 10 }}
          >
            {nearExpiryDeals.map((item) => (
              <TouchableOpacity
                key={item.productId}
                style={[styles.dealCard, SHADOWS.card]}
                activeOpacity={0.85}
                onPress={() => setDetailProduct(item)}
              >
                <View style={{ marginBottom: 6 }}>
                  <ProductVisual
                    imageUrl={item.imageUrl}
                    categoryName={item.categoryName}
                    height={76}
                    compact
                  />
                </View>
                <View style={styles.dealBadge}>
                  <Text style={styles.dealBadgeText}>
                    HSD {formatDate(item.nearestExpiryDate)}
                  </Text>
                </View>
                <Text style={styles.dealName} numberOfLines={2}>
                  {item.name}
                </Text>
                <View style={styles.dealFooter}>
                  <Text style={styles.dealPrice}>{formatVnd(item.effectivePrice)}</Text>
                  <TouchableOpacity
                    style={styles.miniAddBtn}
                    onPress={() =>
                      addToCart({
                        productId: item.productId,
                        name: item.name,
                        unit: item.unit,
                        price: item.effectivePrice,
                        stock: item.totalStock,
                        categoryName: item.categoryName,
                        imageUrl: item.imageUrl,
                      })
                    }
                  >
                    <Ionicons name="add" size={16} color="#FFFFFF" />
                  </TouchableOpacity>
                </View>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      )}

      {/* AI Personalized Recommendations */}
      {recs.length > 0 && !search.trim() && (
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Gợi ý AI dành cho bạn</Text>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 10 }}
          >
            {recs.map((r) => {
              const matchedProd = products.find((p) => p.productId === r.productId);
              return (
                <View key={r.productId} style={[styles.recCard, SHADOWS.card]}>
                  <Text style={styles.recName} numberOfLines={2}>
                    {r.name}
                  </Text>
                  <View style={styles.dealFooter}>
                    <Text style={styles.recPrice}>{formatVnd(r.price)}</Text>
                    <TouchableOpacity
                      style={styles.recAddBtn}
                      onPress={() =>
                        addToCart({
                          productId: r.productId,
                          name: r.name,
                          unit: r.unit,
                          price: r.price,
                          stock: r.stockAvailable,
                          categoryName: matchedProd?.categoryName,
                          imageUrl: matchedProd?.imageUrl,
                        })
                      }
                    >
                      <Ionicons name="add" size={16} color={COLORS.primary} />
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })}
          </ScrollView>
        </View>
      )}

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>
          {selectedCategory
            ? categories.find((c) => c.id === selectedCategory)?.name || 'Sản phẩm'
            : 'Kệ hàng tại chi nhánh'}
        </Text>
        <Text style={styles.sectionCount}>{products.length} sản phẩm</Text>
      </View>
    </View>
  );

  return (
    <View style={styles.root}>
      {/* Sticky Top Storefront Header */}
      <View
        style={[
          styles.topBar,
          { paddingTop: Math.max(insets.top + 6, 12) },
        ]}
      >
        <View style={styles.topRow}>
          <TouchableOpacity
            onPress={() => setBranchModalVisible(true)}
            style={styles.branchSelector}
            activeOpacity={0.8}
          >
            <View style={styles.logoMark}>
              <Ionicons name="bag-handle" size={16} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.brandTitle}>WinMart Đà Nẵng</Text>
              <View style={styles.branchLine}>
                <Ionicons name="location" size={11} color={COLORS.primary} />
                <Text style={styles.branchNameText} numberOfLines={1}>
                  {activeBranch?.name || 'Chọn chi nhánh'}
                </Text>
                <Ionicons name="chevron-down" size={12} color={COLORS.ink500} />
              </View>
            </View>
          </TouchableOpacity>

          <View style={styles.topActions}>
            <TouchableOpacity
              onPress={() => setNotifModalVisible(true)}
              style={styles.iconCircle}
              accessibilityLabel="Thông báo đẩy"
            >
              <Ionicons name="notifications-outline" size={17} color={COLORS.ink800} />
              {unreadNotifCount > 0 && (
                <View style={styles.notifBadge}>
                  <Text style={styles.notifBadgeText}>
                    {unreadNotifCount > 9 ? '9+' : unreadNotifCount}
                  </Text>
                </View>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => setMapModalVisible(true)}
              style={styles.iconCircle}
              accessibilityLabel="Bản đồ chi nhánh"
            >
              <Ionicons name="map-outline" size={17} color={COLORS.primary} />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => setServerModalVisible(true)}
              style={styles.iconCircle}
              accessibilityLabel="Cấu hình máy chủ API"
            >
              <Ionicons name="options-outline" size={17} color={COLORS.ink700} />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => {
                if (user) setActiveTab('member');
                else openAuthModal('customer');
              }}
              style={[styles.userPill, user && styles.userPillSigned]}
            >
              <Ionicons
                name={user ? 'person-circle' : 'log-in-outline'}
                size={16}
                color={user ? '#FFFFFF' : COLORS.ink800}
              />
              <Text style={[styles.userPillText, user && { color: '#FFFFFF' }]}>
                {user ? shortUserName : 'Đăng nhập'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Search Input */}
        <View style={styles.searchBar}>
          <Ionicons name="search-outline" size={17} color={COLORS.ink400} />
          <TextInput
            style={styles.searchInput}
            placeholder="Tìm thịt, rau củ, sữa, mã vạch..."
            placeholderTextColor={COLORS.ink400}
            value={search}
            onChangeText={setSearch}
          />
          {!!search && (
            <TouchableOpacity onPress={() => setSearch('')}>
              <Ionicons name="close-circle" size={17} color={COLORS.ink400} />
            </TouchableOpacity>
          )}
        </View>
      </View>

      <FlatList
        data={products}
        keyExtractor={(item) => String(item.productId)}
        numColumns={2}
        columnWrapperStyle={{ gap: 10 }}
        contentContainerStyle={styles.listContent}
        ListHeaderComponent={renderHeader}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={COLORS.primary}
          />
        }
        ListEmptyComponent={
          loading ? (
            <View style={styles.emptyBox}>
              <ActivityIndicator size="small" color={COLORS.primary} />
              <Text style={styles.emptyText}>Đang tải kệ hàng tại chi nhánh...</Text>
            </View>
          ) : (
            <View style={styles.emptyBox}>
              <Ionicons name="basket-outline" size={32} color={COLORS.ink400} />
              <Text style={styles.emptyText}>
                Không tìm thấy sản phẩm phù hợp tại chi nhánh này.
              </Text>
              {(search || selectedCategory) && (
                <TouchableOpacity
                  onPress={() => {
                    setSearch('');
                    setSelectedCategory(null);
                  }}
                  style={styles.resetFilterBtn}
                >
                  <Text style={styles.resetFilterText}>Xóa bộ lọc</Text>
                </TouchableOpacity>
              )}
            </View>
          )
        }
        renderItem={({ item }) => {
          const inCartQty = cartQtyMap.get(item.productId) || 0;
          const outOfStock = item.totalStock <= 0;
          return (
            <TouchableOpacity
              style={[styles.prodCard, SHADOWS.card]}
              activeOpacity={0.86}
              onPress={() => setDetailProduct(item)}
            >
              <ProductVisual
                imageUrl={item.imageUrl}
                categoryName={item.categoryName}
                unit={item.unit}
                hasNearExpiryBatch={item.hasNearExpiryBatch}
                height={102}
              />

              <View style={styles.prodBody}>
                <Text style={styles.prodName} numberOfLines={2}>
                  {item.name}
                </Text>
                {outOfStock && (
                  <Text style={[styles.prodStock, { color: COLORS.danger }]}>
                    Hết hàng
                  </Text>
                )}
              </View>

              <View style={styles.prodFooter}>
                <View>
                  <Text style={styles.prodPrice}>
                    {formatVnd(item.effectivePrice)}
                  </Text>
                  {item.effectivePrice < item.basePrice && (
                    <Text style={styles.prodStrike}>
                      {formatVnd(item.basePrice)}
                    </Text>
                  )}
                </View>

                {inCartQty > 0 ? (
                  <View style={styles.inlineStepper}>
                    <TouchableOpacity
                      style={styles.stepMini}
                      onPress={() => updateQty(item.productId, -1)}
                    >
                      <Ionicons name="remove" size={13} color={COLORS.ink900} />
                    </TouchableOpacity>
                    <Text style={styles.stepMiniVal}>{inCartQty}</Text>
                    <TouchableOpacity
                      style={[
                        styles.stepMini,
                        { backgroundColor: COLORS.primary },
                      ]}
                      disabled={inCartQty >= item.totalStock}
                      onPress={() => updateQty(item.productId, 1)}
                    >
                      <Ionicons name="add" size={13} color="#FFFFFF" />
                    </TouchableOpacity>
                  </View>
                ) : (
                  <TouchableOpacity
                    style={[
                      styles.addCircle,
                      outOfStock && styles.addCircleDisabled,
                    ]}
                    disabled={outOfStock}
                    onPress={() =>
                      addToCart({
                        productId: item.productId,
                        name: item.name,
                        unit: item.unit,
                        price: item.effectivePrice,
                        stock: item.totalStock,
                        categoryName: item.categoryName,
                        imageUrl: item.imageUrl,
                      })
                    }
                  >
                    <Ionicons name="add" size={18} color="#FFFFFF" />
                  </TouchableOpacity>
                )}
              </View>
            </TouchableOpacity>
          );
        }}
      />

      <ProductDetailModal
        product={detailProduct}
        onClose={() => setDetailProduct(null)}
        onAddToCart={(prod, qty) =>
          addToCart(
            {
              productId: prod.productId,
              name: prod.name,
              unit: prod.unit,
              price: prod.effectivePrice,
              stock: prod.totalStock,
              categoryName: prod.categoryName,
              imageUrl: prod.imageUrl,
            },
            qty
          )
        }
      />

      <BranchMapModal
        visible={mapModalVisible}
        onClose={() => setMapModalVisible(false)}
      />

      <NotificationsModal
        visible={notifModalVisible}
        onClose={() => setNotifModalVisible(false)}
        onUnreadCountChange={setUnreadNotifCount}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  topBar: {
    backgroundColor: COLORS.surface,
    paddingHorizontal: 14,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: 10,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  branchSelector: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  logoMark: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.ink900,
    letterSpacing: -0.2,
  },
  branchLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 1,
  },
  branchNameText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.ink600,
    flexShrink: 1,
  },
  topActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  iconCircle: {
    width: 34,
    height: 34,
    borderRadius: 999,
    backgroundColor: COLORS.surfaceSoft,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  notifBadge: {
    position: 'absolute',
    top: -2,
    right: -2,
    minWidth: 15,
    height: 15,
    paddingHorizontal: 3,
    borderRadius: 999,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notifBadgeText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '800',
  },
  userPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    height: 34,
    borderRadius: 999,
    backgroundColor: COLORS.surfaceSoft,
  },
  userPillSigned: {
    backgroundColor: COLORS.ink900,
  },
  userPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.ink800,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    height: 42,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: COLORS.ink900,
  },
  listContent: {
    padding: 14,
    paddingBottom: 32,
    gap: 12,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.dangerSoft,
    borderWidth: 1,
    borderColor: COLORS.dangerBorder,
    borderRadius: RADIUS.lg,
    padding: 12,
  },
  errorTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#991B1B',
  },
  errorSub: {
    fontSize: 11,
    color: '#B91C1C',
    marginTop: 2,
  },
  errorBtn: {
    backgroundColor: COLORS.danger,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  errorBtnText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  heroCard: {
    borderRadius: RADIUS.xl,
    padding: 16,
    gap: 8,
  },
  heroTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  heroPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(225, 29, 72, 0.22)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  heroPillText: {
    color: '#FECDD3',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  heroBranchCode: {
    color: '#94A3B8',
    fontSize: 11,
    fontWeight: '700',
  },
  heroHeading: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '800',
    lineHeight: 23,
  },
  heroDesc: {
    color: '#CBD5E1',
    fontSize: 12,
    lineHeight: 17,
  },
  heroActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  heroCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
  },
  heroCtaText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  heroGhostBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.1)',
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 999,
  },
  heroGhostText: {
    color: '#E2E8F0',
    fontSize: 12,
    fontWeight: '700',
  },
  catPill: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  catPillActive: {
    backgroundColor: COLORS.ink900,
    borderColor: COLORS.ink900,
  },
  catText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.ink600,
  },
  catTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  sectionBlock: {
    gap: 8,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.ink900,
  },
  sectionCount: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.ink400,
  },
  sectionTag: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.primary,
    backgroundColor: COLORS.primarySoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  dealCard: {
    width: 162,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.amberBorder,
    padding: 11,
    justifyContent: 'space-between',
    gap: 8,
  },
  dealBadge: {
    alignSelf: 'flex-start',
    backgroundColor: COLORS.amberSoft,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  dealBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#B45309',
  },
  dealName: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.ink900,
    lineHeight: 18,
  },
  dealFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dealPrice: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.ink900,
  },
  miniAddBtn: {
    width: 28,
    height: 28,
    borderRadius: 999,
    backgroundColor: COLORS.amber,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recCard: {
    width: 166,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
    padding: 11,
    justifyContent: 'space-between',
    gap: 5,
  },
  recName: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.ink900,
    lineHeight: 17,
  },
  recReason: {
    fontSize: 11,
    color: COLORS.primary,
    fontWeight: '600',
  },
  recPrice: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.ink900,
  },
  recAddBtn: {
    width: 28,
    height: 28,
    borderRadius: 999,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  prodCard: {
    flex: 1,
    maxWidth: '48.5%',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 10,
    justifyContent: 'space-between',
  },
  prodBody: {
    marginTop: 8,
    gap: 3,
  },
  prodCat: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.ink400,
    textTransform: 'uppercase',
  },
  prodName: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.ink900,
    lineHeight: 18,
    minHeight: 36,
  },
  prodStock: {
    fontSize: 11,
    color: COLORS.ink500,
    fontWeight: '600',
  },
  prodFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
  },
  prodPrice: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.primary,
  },
  prodStrike: {
    fontSize: 11,
    color: COLORS.ink400,
    textDecorationLine: 'line-through',
  },
  addCircle: {
    width: 32,
    height: 32,
    borderRadius: 999,
    backgroundColor: COLORS.ink900,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addCircleDisabled: {
    backgroundColor: '#CBD5E1',
  },
  inlineStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.surfaceSoft,
    borderRadius: 999,
    padding: 2,
  },
  stepMini: {
    width: 24,
    height: 24,
    borderRadius: 999,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepMiniVal: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.ink900,
    minWidth: 14,
    textAlign: 'center',
  },
  emptyBox: {
    paddingVertical: 40,
    alignItems: 'center',
    gap: 10,
  },
  emptyText: {
    fontSize: 13,
    color: COLORS.ink500,
    textAlign: 'center',
  },
  resetFilterBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: COLORS.ink900,
  },
  resetFilterText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
});
