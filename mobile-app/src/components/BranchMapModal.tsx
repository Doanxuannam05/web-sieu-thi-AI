import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Location from 'expo-location';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../context/AppContext';
import { COLORS, RADIUS, SHADOWS } from '../theme/tokens';
import { BranchDto } from '../types/models';
import {
  buildGoogleMapCoordsEmbedUrl,
  buildGoogleMapRouteEmbedUrl,
  buildGoogleMapUserLocationEmbedUrl,
  buildGoogleMapsDirectionsUrl,
  calcDistanceKm,
  estimateTravelMinutes,
  formatDistance,
} from '../utils/maps';
import { GoogleMapEmbed } from './GoogleMapEmbed';

interface BranchMapModalProps {
  visible: boolean;
  onClose: () => void;
  initialBranchId?: number | null;
}

export const BranchMapModal: React.FC<BranchMapModalProps> = ({
  visible,
  onClose,
  initialBranchId,
}) => {
  const insets = useSafeAreaInsets();
  const { branches, branchId, setBranchId, cart, showToast } = useApp();

  const [focusedBranchId, setFocusedBranchId] = useState<number>(
    initialBranchId || branchId || branches[0]?.id || 1
  );
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number; accuracy?: number } | null>(
    null
  );
  const [userAddress, setUserAddress] = useState<string>('');
  const [mapMode, setMapMode] = useState<'route' | 'me' | 'branch'>('branch');
  const [locating, setLocating] = useState(false);

  useEffect(() => {
    if (visible) {
      setFocusedBranchId(initialBranchId || branchId || branches[0]?.id || 1);
      Location.getForegroundPermissionsAsync()
        .then((perm) => {
          if (perm.status === 'granted' && !userLocation) {
            handleFindNearest(true);
          }
        })
        .catch(() => {});
    }
  }, [visible, initialBranchId, branchId, branches]);

  const enrichedBranches = useMemo(() => {
    const mapped = branches.map((b) => {
      const distanceKm = userLocation
        ? calcDistanceKm(userLocation.lat, userLocation.lng, b.latitude, b.longitude)
        : null;
      return {
        ...b,
        distanceKm,
        travelMin: distanceKm !== null ? estimateTravelMinutes(distanceKm) : null,
      };
    });
    if (userLocation) {
      mapped.sort((a, b) => (a.distanceKm ?? 0) - (b.distanceKm ?? 0));
    }
    return mapped;
  }, [branches, userLocation]);

  const nearestBranchId = userLocation ? enrichedBranches[0]?.id ?? null : null;
  const focusedBranch =
    enrichedBranches.find((b) => b.id === focusedBranchId) ||
    enrichedBranches[0] ||
    null;

  const applyCoords = async (coords: { lat: number; lng: number; accuracy?: number }, silent: boolean) => {
    setUserLocation(coords);
    setMapMode('route');

    if (branches.length > 0) {
      const closest = [...branches].sort(
        (a, b) =>
          calcDistanceKm(coords.lat, coords.lng, a.latitude, a.longitude) -
          calcDistanceKm(coords.lat, coords.lng, b.latitude, b.longitude)
      )[0];
      if (closest) {
        setFocusedBranchId(closest.id);
        if (!silent) showToast(`Gần nhất: ${closest.name}`, 'info');
      }
    }

    try {
      const places = await Location.reverseGeocodeAsync({
        latitude: coords.lat,
        longitude: coords.lng,
      });
      if (places && places[0]) {
        const p = places[0];
        const parts = [p.streetNumber, p.street, p.district || p.subregion, p.city]
          .filter(Boolean)
          .join(', ');
        if (parts) setUserAddress(parts);
      }
    } catch {
      // Ignore reverse geocode failures
    }
  };

  const handleFindNearest = async (silent = false) => {
    setLocating(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        if (!silent) {
          Alert.alert(
            'Cần quyền vị trí',
            'Vui lòng cấp quyền vị trí để tìm siêu thị WinMart gần bạn nhất.'
          );
        }
        return;
      }

      const lastKnown = await Location.getLastKnownPositionAsync();
      if (lastKnown?.coords) {
        await applyCoords(
          {
            lat: lastKnown.coords.latitude,
            lng: lastKnown.coords.longitude,
            accuracy: lastKnown.coords.accuracy ?? undefined,
          },
          true
        );
      }

      let pos;
      try {
        pos = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.High,
        });
      } catch {
        pos = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
      }
      await applyCoords(
        {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy ?? undefined,
        },
        silent
      );
    } catch {
      if (!silent) {
        Alert.alert(
          'Không lấy được GPS',
          'Vui lòng bật dịch vụ định vị và thử lại.'
        );
      }
    } finally {
      setLocating(false);
    }
  };

  const handleSelectBranch = (branch: BranchDto) => {
    if (branch.id === branchId) {
      onClose();
      return;
    }

    const applyBranch = () => {
      setBranchId(branch.id);
      onClose();
      showToast(`Đã chuyển sang ${branch.name}`);
    };

    if (cart.length > 0) {
      if (Platform.OS === 'web') {
        const confirmed =
          typeof window !== 'undefined'
            ? window.confirm(
                `Đổi sang ${branch.name} sẽ làm mới giỏ hàng (${cart.length} sản phẩm) để đồng bộ tồn kho FEFO. Tiếp tục?`
              )
            : true;
        if (confirmed) applyBranch();
        return;
      }
      Alert.alert(
        'Đổi chi nhánh mua sắm?',
        `Giỏ hàng hiện có ${cart.length} sản phẩm. Đổi sang ${branch.name} sẽ làm mới giỏ hàng để đồng bộ tồn kho FEFO.`,
        [
          { text: 'Giữ nguyên', style: 'cancel' },
          { text: 'Đổi chi nhánh', style: 'destructive', onPress: applyBranch },
        ]
      );
      return;
    }

    applyBranch();
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.root}>
        <View style={[styles.header, { paddingTop: Math.max(insets.top + 8, 14) }]}>
          <View style={styles.headerRow}>
            <Text style={styles.title}>Bản đồ WinMart</Text>

            <View style={styles.headerActions}>
              <TouchableOpacity
                style={styles.gpsBtn}
                onPress={() => handleFindNearest(false)}
                disabled={locating}
              >
                {locating ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <Ionicons name="locate" size={14} color="#FFFFFF" />
                    <Text style={styles.gpsBtnText}>Vị trí của tôi</Text>
                  </>
                )}
              </TouchableOpacity>

              <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
                <Ionicons name="close" size={19} color={COLORS.ink700} />
              </TouchableOpacity>
            </View>
          </View>
        </View>

        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Math.max(insets.bottom + 20, 28) },
          ]}
        >
          {userLocation && (
            <View style={styles.locationBanner}>
              <View style={styles.locationInfoRow}>
                <View style={styles.liveDot} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.locationTitle} numberOfLines={2}>
                    Vị trí: {userAddress || `${userLocation.lat.toFixed(5)}, ${userLocation.lng.toFixed(5)}`}
                  </Text>
                  <Text style={styles.locationCoords}>
                    {userLocation.lat.toFixed(5)}, {userLocation.lng.toFixed(5)}
                    {userLocation.accuracy ? ` • ±${Math.round(userLocation.accuracy)}m` : ''}
                  </Text>
                </View>
              </View>
              <View style={styles.modeRow}>
                {(
                  [
                    { key: 'route', label: 'Lộ trình từ tôi' },
                    { key: 'me', label: 'Vị trí của tôi' },
                    { key: 'branch', label: 'Chi nhánh' },
                  ] as const
                ).map((m) => (
                  <TouchableOpacity
                    key={m.key}
                    onPress={() => setMapMode(m.key)}
                    style={[styles.modePill, mapMode === m.key && styles.modePillActive]}
                  >
                    <Text
                      style={[styles.modePillText, mapMode === m.key && styles.modePillTextActive]}
                    >
                      {m.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          )}

          {focusedBranch && (
            <GoogleMapEmbed
              embedUrl={
                userLocation && mapMode === 'me'
                  ? buildGoogleMapUserLocationEmbedUrl(userLocation.lat, userLocation.lng)
                  : userLocation && mapMode === 'route'
                  ? buildGoogleMapRouteEmbedUrl(
                      userLocation.lat,
                      userLocation.lng,
                      focusedBranch.latitude,
                      focusedBranch.longitude
                    )
                  : buildGoogleMapCoordsEmbedUrl(
                      focusedBranch.latitude,
                      focusedBranch.longitude
                    )
              }
              externalUrl={buildGoogleMapsDirectionsUrl(
                focusedBranch.latitude,
                focusedBranch.longitude,
                userLocation
              )}
              height={235}
            />
          )}

          <View style={{ gap: 10 }}>
            {enrichedBranches.map((b) => {
              const isFocused = focusedBranch?.id === b.id;
              const isActive = b.id === branchId;
              const isNearest = nearestBranchId === b.id;

              return (
                <TouchableOpacity
                  key={b.id}
                  activeOpacity={0.85}
                  onPress={() => setFocusedBranchId(b.id)}
                  style={[
                    styles.card,
                    SHADOWS.card,
                    isFocused && styles.cardFocused,
                  ]}
                >
                  <View style={styles.cardTop}>
                    <View style={styles.badgeGroup}>
                      <View
                        style={[
                          styles.codeBadge,
                          isFocused && { backgroundColor: COLORS.ink900 },
                        ]}
                      >
                        <Text
                          style={[
                            styles.codeText,
                            isFocused && { color: '#FFFFFF' },
                          ]}
                        >
                          {b.code}
                        </Text>
                      </View>
                      {isNearest && (
                        <View style={styles.nearestPill}>
                          <Text style={styles.nearestText}>Gần bạn nhất</Text>
                        </View>
                      )}
                      {isActive && (
                        <View style={styles.activePill}>
                          <Text style={styles.activeText}>Đang chọn</Text>
                        </View>
                      )}
                    </View>

                    {b.distanceKm !== null && (
                      <Text style={styles.distanceText}>
                        {formatDistance(b.distanceKm)} • ~{b.travelMin}p
                      </Text>
                    )}
                  </View>

                  <Text style={styles.branchName}>{b.name}</Text>
                  <Text style={styles.branchAddr}>{b.address}</Text>

                  <View style={styles.cardActions}>
                    <TouchableOpacity
                      style={[
                        styles.selectBtn,
                        isActive && styles.selectBtnActive,
                      ]}
                      onPress={() => handleSelectBranch(b)}
                    >
                      <Text
                        style={[
                          styles.selectBtnText,
                          isActive && { color: '#FFFFFF' },
                        ]}
                      >
                        {isActive ? 'Đang mua tại đây' : 'Chọn mua sắm'}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.dirBtn}
                      onPress={() =>
                        Linking.openURL(
                          buildGoogleMapsDirectionsUrl(
                            b.latitude,
                            b.longitude,
                            userLocation
                          )
                        )
                      }
                    >
                      <Ionicons
                        name="navigate-outline"
                        size={14}
                        color={COLORS.primary}
                      />
                      <Text style={styles.dirText}>Chỉ đường</Text>
                    </TouchableOpacity>
                  </View>
                </TouchableOpacity>
              );
            })}

            {branches.length === 0 && (
              <Text style={styles.emptyText}>
                Chưa tải được danh sách chi nhánh từ máy chủ.
              </Text>
            )}
          </View>
        </ScrollView>
      </View>
    </Modal>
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
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  gpsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 12,
    height: 34,
    borderRadius: 999,
  },
  gpsBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 999,
    backgroundColor: COLORS.surfaceSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    padding: 14,
    gap: 14,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    gap: 6,
  },
  cardFocused: {
    borderColor: COLORS.ink900,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  badgeGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  codeBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: COLORS.surfaceSoft,
  },
  codeText: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.ink700,
  },
  nearestPill: {
    backgroundColor: COLORS.emeraldSoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  nearestText: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.emerald,
  },
  activePill: {
    backgroundColor: COLORS.primarySoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  activeText: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.primary,
  },
  distanceText: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.emerald,
  },
  branchName: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.ink900,
  },
  branchAddr: {
    fontSize: 12,
    color: COLORS.ink600,
    lineHeight: 17,
  },
  cardActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 6,
  },
  selectBtn: {
    flex: 1,
    height: 38,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surfaceSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectBtnActive: {
    backgroundColor: COLORS.primary,
  },
  selectBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.ink900,
  },
  dirBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 13,
    height: 38,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  dirText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.ink800,
  },
  emptyText: {
    textAlign: 'center',
    color: COLORS.ink500,
    paddingVertical: 24,
    fontSize: 13,
  },
  locationBanner: {
    backgroundColor: COLORS.emeraldSoft,
    borderWidth: 1,
    borderColor: COLORS.emeraldBorder,
    borderRadius: RADIUS.lg,
    padding: 12,
    gap: 10,
  },
  locationInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  liveDot: {
    width: 9,
    height: 9,
    borderRadius: 999,
    backgroundColor: COLORS.emerald,
  },
  locationTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#064E3B',
  },
  locationCoords: {
    fontSize: 11,
    color: '#047857',
    marginTop: 2,
  },
  modeRow: {
    flexDirection: 'row',
    gap: 6,
  },
  modePill: {
    flex: 1,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: COLORS.emeraldBorder,
    alignItems: 'center',
  },
  modePillActive: {
    backgroundColor: COLORS.ink900,
    borderColor: COLORS.ink900,
  },
  modePillText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.ink700,
  },
  modePillTextActive: {
    color: '#FFFFFF',
  },
});
