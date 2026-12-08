import React from 'react';
import { Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS, SHADOWS } from '../theme/tokens';
import { TabKey, UserRole } from '../types/models';

interface BottomTabBarProps {
  activeTab: TabKey;
  onSelect: (tab: TabKey) => void;
  cartCount: number;
  userRole?: UserRole | null;
}

interface TabItemDef {
  key: TabKey;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  activeIcon: keyof typeof Ionicons.glyphMap;
  badge?: number;
}

export const BottomTabBar: React.FC<BottomTabBarProps> = ({
  activeTab,
  onSelect,
  cartCount,
  userRole,
}) => {
  const insets = useSafeAreaInsets();
  const isInternal = !!userRole && userRole !== 'Customer';

  const items: TabItemDef[] = isInternal
    ? [
        {
          key: 'ops',
          label:
            userRole === 'Admin'
              ? 'Quản trị'
              : userRole === 'StoreManager'
              ? 'Quản lý'
              : 'Đơn hàng',
          icon: 'grid-outline',
          activeIcon: 'grid',
        },
        {
          key: 'scanner',
          label: 'Quét mã',
          icon: 'barcode-outline',
          activeIcon: 'barcode',
        },
        {
          key: 'home',
          label: 'Cửa hàng',
          icon: 'storefront-outline',
          activeIcon: 'storefront',
        },
        {
          key: 'member',
          label: 'Tài khoản',
          icon: 'person-outline',
          activeIcon: 'person',
        },
      ]
    : [
        {
          key: 'home',
          label: 'Mua sắm',
          icon: 'storefront-outline',
          activeIcon: 'storefront',
        },
        {
          key: 'ai',
          label: 'AI Trợ lý',
          icon: 'sparkles-outline',
          activeIcon: 'sparkles',
        },
        {
          key: 'cart',
          label: 'Giỏ hàng',
          icon: 'bag-handle-outline',
          activeIcon: 'bag-handle',
          badge: cartCount,
        },
        {
          key: 'member',
          label: 'Thành viên',
          icon: 'qr-code-outline',
          activeIcon: 'qr-code',
        },
      ];

  return (
    <View
      style={[
        styles.bar,
        SHADOWS.floating,
        {
          paddingBottom: Math.max(insets.bottom, Platform.OS === 'web' ? 10 : 8),
        },
      ]}
    >
      {items.map((item) => {
        const active = activeTab === item.key;
        return (
          <TouchableOpacity
            key={item.key}
            style={styles.tabBtn}
            activeOpacity={0.75}
            onPress={() => onSelect(item.key)}
          >
            <View style={[styles.pill, active && styles.pillActive]}>
              <Ionicons
                name={active ? item.activeIcon : item.icon}
                size={20}
                color={active ? COLORS.primary : COLORS.ink500}
              />
              {!!item.badge && item.badge > 0 && (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>
                    {item.badge > 99 ? '99+' : item.badge}
                  </Text>
                </View>
              )}
            </View>
            <Text
              numberOfLines={1}
              style={[styles.label, active && styles.labelActive]}
            >
              {item.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: 8,
    paddingHorizontal: 6,
  },
  tabBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pill: {
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: 999,
    position: 'relative',
  },
  pillActive: {
    backgroundColor: COLORS.primarySoft,
  },
  label: {
    marginTop: 2,
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.ink500,
  },
  labelActive: {
    color: COLORS.primary,
    fontWeight: '700',
  },
  badge: {
    position: 'absolute',
    top: -1,
    right: 4,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 999,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: COLORS.surface,
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
});
