import { Platform } from 'react-native';
import * as Haptics from 'expo-haptics';

export const COLORS = {
  primary: '#E11D48',
  primaryDark: '#BE123C',
  primarySoft: '#FFF1F2',
  primaryBorder: '#FECDD3',

  ink900: '#0F172A',
  ink800: '#1E293B',
  ink700: '#334155',
  ink600: '#475569',
  ink500: '#64748B',
  ink400: '#94A3B8',

  bg: '#F7F8FA',
  surface: '#FFFFFF',
  surfaceSoft: '#F1F5F9',
  border: '#E8ECF2',

  emerald: '#059669',
  emeraldSoft: '#ECFDF5',
  emeraldBorder: '#A7F3D0',

  amber: '#D97706',
  amberSoft: '#FFFBEB',
  amberBorder: '#FDE68A',

  indigo: '#4F46E5',
  indigoSoft: '#EEF2FF',
  indigoBorder: '#C7D2FE',

  danger: '#DC2626',
  dangerSoft: '#FEF2F2',
  dangerBorder: '#FECACA',
} as const;

export const RADIUS = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  full: 999,
} as const;

export const SHADOWS = {
  card: Platform.select({
    ios: {
      shadowColor: '#0F172A',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.06,
      shadowRadius: 12,
    },
    android: {
      elevation: 2,
    },
    default: {
      shadowColor: '#0F172A',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.06,
      shadowRadius: 12,
    },
  }),
  floating: Platform.select({
    ios: {
      shadowColor: '#0F172A',
      shadowOffset: { width: 0, height: 10 },
      shadowOpacity: 0.14,
      shadowRadius: 20,
    },
    android: {
      elevation: 8,
    },
    default: {
      shadowColor: '#0F172A',
      shadowOffset: { width: 0, height: 10 },
      shadowOpacity: 0.14,
      shadowRadius: 20,
    },
  }),
};

export type IoniconName =
  | 'leaf-outline'
  | 'fish-outline'
  | 'nutrition-outline'
  | 'basket-outline'
  | 'cafe-outline'
  | 'ice-cream-outline'
  | 'snow-outline'
  | 'home-outline'
  | 'heart-outline'
  | 'cube-outline';

export function getCategoryStyle(categoryName?: string | null): {
  bg: string;
  fg: string;
  icon: IoniconName;
} {
  const n = (categoryName || '').toLowerCase();
  if (n.includes('trái cây')) {
    return { bg: '#F7FEE7', fg: '#65A30D', icon: 'nutrition-outline' };
  }
  if (n.includes('rau') || n.includes('củ') || n.includes('quả')) {
    return { bg: '#ECFDF5', fg: '#059669', icon: 'leaf-outline' };
  }
  if (n.includes('thịt') || n.includes('hải sản') || n.includes('cá')) {
    return { bg: '#FFF1F2', fg: '#E11D48', icon: 'fish-outline' };
  }
  if (n.includes('sữa') || n.includes('trứng')) {
    return { bg: '#EFF6FF', fg: '#2563EB', icon: 'nutrition-outline' };
  }
  if (n.includes('khô') || n.includes('gia vị') || n.includes('gạo')) {
    return { bg: '#FFFBEB', fg: '#D97706', icon: 'basket-outline' };
  }
  if (n.includes('uống') || n.includes('nước') || n.includes('cà phê')) {
    return { bg: '#ECFEFF', fg: '#0891B2', icon: 'cafe-outline' };
  }
  if (n.includes('bánh') || n.includes('kẹo') || n.includes('ăn vặt')) {
    return { bg: '#FAF5FF', fg: '#9333EA', icon: 'ice-cream-outline' };
  }
  if (n.includes('đông lạnh') || n.includes('lạnh')) {
    return { bg: '#EEF2FF', fg: '#4F46E5', icon: 'snow-outline' };
  }
  if (n.includes('hóa mỹ phẩm') || n.includes('gia dụng')) {
    return { bg: '#F0FDFA', fg: '#0D9488', icon: 'home-outline' };
  }
  if (n.includes('chăm sóc') || n.includes('mẹ') || n.includes('bé')) {
    return { bg: '#FDF2F8', fg: '#DB2777', icon: 'heart-outline' };
  }
  return { bg: '#F1F5F9', fg: '#475569', icon: 'cube-outline' };
}

export const ORDER_STATUS_META: Record<
  string,
  { label: string; bg: string; fg: string }
> = {
  Pending: { label: 'Chờ xác nhận', bg: '#FFFBEB', fg: '#B45309' },
  Confirmed: { label: 'Đã xác nhận', bg: '#EFF6FF', fg: '#1D4ED8' },
  Preparing: { label: 'Đang soạn hàng', bg: '#EEF2FF', fg: '#4338CA' },
  ReadyForPickup: { label: 'Sẵn sàng tại quầy', bg: '#ECFDF5', fg: '#047857' },
  Shipping: { label: 'Đang giao hàng', bg: '#ECFEFF', fg: '#0E7490' },
  Completed: { label: 'Hoàn tất', bg: '#ECFDF5', fg: '#059669' },
  Cancelled: { label: 'Đã hủy', bg: '#FEF2F2', fg: '#DC2626' },
};

export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  Cash: 'Tiền mặt (COD)',
  Card: 'Thẻ ngân hàng',
  BankTransfer: 'Chuyển khoản VietQR',
  EWallet: 'Ví điện tử',
};

export const FULFILLMENT_LABELS: Record<string, string> = {
  InStore: 'Mua tại quầy (POS)',
  Delivery: 'Giao tận nơi',
  ClickAndCollect: 'Nhận tại quầy (Click & Collect)',
};

export const TIER_META: Record<
  string,
  { label: string; colors: [string, string]; badgeBg: string; badgeFg: string }
> = {
  Gold: {
    label: 'Hạng Vàng',
    colors: ['#B45309', '#78350F'],
    badgeBg: 'rgba(254, 243, 199, 0.2)',
    badgeFg: '#FEF3C7',
  },
  Silver: {
    label: 'Hạng Bạc',
    colors: ['#1E293B', '#0F172A'],
    badgeBg: 'rgba(226, 232, 240, 0.18)',
    badgeFg: '#F1F5F9',
  },
  Bronze: {
    label: 'Hạng Đồng',
    colors: ['#881337', '#4C0519'],
    badgeBg: 'rgba(255, 228, 230, 0.2)',
    badgeFg: '#FFE4E6',
  },
};

export async function triggerHaptic(style: 'light' | 'medium' | 'success' = 'light') {
  if (Platform.OS === 'web') return;
  try {
    if (style === 'success') {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } else if (style === 'medium') {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } else {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  } catch {
    // Ignore haptic failures on unsupported simulators
  }
}
