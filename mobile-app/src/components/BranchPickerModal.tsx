import React from 'react';
import {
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
import { Ionicons } from '@expo/vector-icons';
import { COLORS, RADIUS, SHADOWS } from '../theme/tokens';
import { useApp } from '../context/AppContext';
import { BranchDto } from '../types/models';
import { buildGoogleMapsDirectionsUrl } from '../utils/maps';

export const BranchPickerModal: React.FC = () => {
  const {
    branches,
    branchId,
    setBranchId,
    cart,
    branchModalVisible,
    setBranchModalVisible,
    showToast,
  } = useApp();

  const handleSelect = (branch: BranchDto) => {
    if (branch.id === branchId) {
      setBranchModalVisible(false);
      return;
    }

    const applyBranch = () => {
      setBranchId(branch.id);
      setBranchModalVisible(false);
      showToast(`Đã chuyển sang ${branch.name}`);
    };

    if (cart.length > 0) {
      if (Platform.OS === 'web') {
        const confirmed =
          typeof window !== 'undefined'
            ? window.confirm(
                `Đổi sang ${branch.name} sẽ làm mới giỏ hàng hiện tại (${cart.length} sản phẩm) để đồng bộ giá & tồn kho FEFO. Tiếp tục?`
              )
            : true;
        if (confirmed) applyBranch();
        return;
      }
      Alert.alert(
        'Đổi chi nhánh mua sắm?',
        `Giỏ hàng hiện có ${cart.length} sản phẩm. Đổi sang ${branch.name} sẽ làm mới giỏ hàng để đồng bộ tồn kho FEFO và giá tại chi nhánh mới.`,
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
    <Modal
      visible={branchModalVisible}
      transparent
      animationType="slide"
      onRequestClose={() => setBranchModalVisible(false)}
    >
      <View style={styles.backdrop}>
        <TouchableOpacity
          style={StyleSheet.absoluteFill}
          activeOpacity={1}
          onPress={() => setBranchModalVisible(false)}
        />
        <View style={[styles.sheet, SHADOWS.floating]}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <Text style={styles.title}>Chọn chi nhánh WinMart</Text>
            <TouchableOpacity
              onPress={() => setBranchModalVisible(false)}
              style={styles.closeBtn}
            >
              <Ionicons name="close" size={20} color={COLORS.ink600} />
            </TouchableOpacity>
          </View>

          <ScrollView
            style={{ maxHeight: 380 }}
            contentContainerStyle={{ gap: 10, paddingBottom: 12 }}
          >
            {branches.map((b) => {
              const active = b.id === branchId;
              return (
                <TouchableOpacity
                  key={b.id}
                  onPress={() => handleSelect(b)}
                  style={[styles.branchCard, active && styles.branchCardActive]}
                  activeOpacity={0.8}
                >
                  <View style={styles.branchTop}>
                    <View style={[styles.codeBadge, active && styles.codeBadgeActive]}>
                      <Text style={[styles.codeText, active && styles.codeTextActive]}>
                        {b.code}
                      </Text>
                    </View>
                    <Text style={styles.branchName} numberOfLines={1}>
                      {b.name}
                    </Text>
                    {active && (
                      <Ionicons
                        name="checkmark-circle"
                        size={20}
                        color={COLORS.primary}
                      />
                    )}
                  </View>
                  <View style={styles.metaRow}>
                    <Ionicons
                      name="location-outline"
                      size={14}
                      color={COLORS.ink500}
                    />
                    <Text style={styles.branchAddress}>{b.address}</Text>
                  </View>
                  {!!b.phoneNumber && (
                    <View style={styles.metaRow}>
                      <Ionicons
                        name="call-outline"
                        size={14}
                        color={COLORS.ink500}
                      />
                      <Text style={styles.branchPhone}>{b.phoneNumber}</Text>
                    </View>
                  )}
                  <TouchableOpacity
                    onPress={() =>
                      Linking.openURL(
                        buildGoogleMapsDirectionsUrl(b.latitude, b.longitude)
                      )
                    }
                    style={styles.mapDirLink}
                  >
                    <Ionicons
                      name="navigate-outline"
                      size={13}
                      color={COLORS.primary}
                    />
                    <Text style={styles.mapDirText}>Chỉ đường Google Maps</Text>
                  </TouchableOpacity>
                </TouchableOpacity>
              );
            })}
            {branches.length === 0 && (
              <Text style={styles.emptyText}>
                Chưa tải được danh sách chi nhánh từ máy chủ.
              </Text>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: RADIUS.xxl,
    borderTopRightRadius: RADIUS.xxl,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 24,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 999,
    backgroundColor: '#CBD5E1',
    alignSelf: 'center',
    marginBottom: 12,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 14,
  },
  title: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.ink900,
  },
  subtitle: {
    fontSize: 12,
    color: COLORS.ink500,
    marginTop: 2,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 999,
    backgroundColor: COLORS.surfaceSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  branchCard: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.lg,
    padding: 14,
    backgroundColor: COLORS.surface,
    gap: 6,
  },
  branchCardActive: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primarySoft,
  },
  branchTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  codeBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: COLORS.surfaceSoft,
  },
  codeBadgeActive: {
    backgroundColor: COLORS.primary,
  },
  codeText: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.ink700,
  },
  codeTextActive: {
    color: '#FFFFFF',
  },
  branchName: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.ink900,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
  },
  branchAddress: {
    flex: 1,
    fontSize: 12,
    color: COLORS.ink600,
    lineHeight: 17,
  },
  branchPhone: {
    fontSize: 12,
    color: COLORS.ink600,
    fontWeight: '600',
  },
  mapDirLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 4,
    alignSelf: 'flex-start',
  },
  mapDirText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
  },
  emptyText: {
    textAlign: 'center',
    color: COLORS.ink500,
    paddingVertical: 24,
    fontSize: 13,
  },
});
