import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ToastState } from '../context/AppContext';
import { COLORS, RADIUS, SHADOWS } from '../theme/tokens';

export const ToastBanner: React.FC<{ toast: ToastState | null }> = ({ toast }) => {
  if (!toast) return null;

  const iconName =
    toast.tone === 'error'
      ? 'alert-circle'
      : toast.tone === 'info'
      ? 'information-circle'
      : 'checkmark-circle';
  const iconColor =
    toast.tone === 'error'
      ? '#FCA5A5'
      : toast.tone === 'info'
      ? '#93C5FD'
      : '#34D399';

  return (
    <View pointerEvents="none" style={styles.wrap}>
      <View style={[styles.pill, SHADOWS.floating]}>
        <Ionicons name={iconName} size={17} color={iconColor} />
        <Text style={styles.text} numberOfLines={2}>
          {toast.message}
        </Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 84,
    zIndex: 99,
    alignItems: 'center',
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(15, 23, 42, 0.94)',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: RADIUS.full,
    maxWidth: 420,
  },
  text: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
    flexShrink: 1,
  },
});
