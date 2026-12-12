import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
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
import { api } from '../services/api';
import { useApp } from '../context/AppContext';
import { COLORS, RADIUS, SHADOWS } from '../theme/tokens';
import { ForgotPasswordModal } from '../components/ForgotPasswordModal';

const PREFERENCE_OPTIONS = [
  'Eat Clean',
  'Gia đình có trẻ nhỏ',
  'Nấu ăn nhanh',
  'Bữa sáng',
  'Salad',
  'Tiết kiệm',
];

interface CustomerAuthScreenProps {
  embedded?: boolean;
  onClose?: () => void;
  onSwitchToInternal: () => void;
}

export const CustomerAuthScreen: React.FC<CustomerAuthScreenProps> = ({
  embedded = false,
  onClose,
  onSwitchToInternal,
}) => {
  const insets = useSafeAreaInsets();
  const { branches, branchId, loginSuccess, setServerModalVisible, apiUrl, showToast } =
    useApp();

  const [isRegister, setIsRegister] = useState(false);
  const [fullName, setFullName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('0909123456');
  const [password, setPassword] = useState('123456');
  const [showPassword, setShowPassword] = useState(false);
  const [regBranchId, setRegBranchId] = useState<number>(branchId || 1);
  const [selectedTags, setSelectedTags] = useState<string[]>(['Eat Clean', 'Nấu ăn nhanh']);
  const [forgotVisible, setForgotVisible] = useState(false);
  const [loading, setLoading] = useState(false);

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const handleSubmit = async () => {
    if (!phoneNumber.trim() || !password.trim()) {
      Alert.alert('Thiếu thông tin', 'Vui lòng nhập số điện thoại và mật khẩu.');
      return;
    }
    if (isRegister && !fullName.trim()) {
      Alert.alert('Thiếu thông tin', 'Vui lòng nhập họ và tên.');
      return;
    }

    setLoading(true);
    try {
      if (isRegister) {
        const { data } = await api.post('/auth/register', {
          fullName: fullName.trim(),
          phoneNumber: phoneNumber.trim(),
          password,
          branchId: regBranchId,
          preferenceTags: selectedTags.join(','),
        });
        await loginSuccess(data.accessToken, data.refreshToken, data.user);
        onClose?.();
        if (data.loyaltySynced) {
          Alert.alert(
            'Đồng bộ thẻ thành viên O2O',
            `Hệ thống đã tự động đồng bộ ${data.syncedPoints} điểm thưởng và lịch sử mua tại quầy từ SĐT ${phoneNumber.trim()}.`
          );
        }
      } else {
        const { data } = await api.post('/auth/login', {
          identifier: phoneNumber.trim(),
          password,
        });
        if (data.user.role !== 'Customer') {
          Alert.alert(
            'Sai cổng đăng nhập',
            'Tài khoản này thuộc hệ thống nội bộ. Vui lòng chuyển sang cổng Nội bộ (Admin / Quản lý / Nhân viên).',
            [
              { text: 'Hủy', style: 'cancel' },
              { text: 'Sang cổng Nội bộ', onPress: onSwitchToInternal },
            ]
          );
          return;
        }
        await loginSuccess(data.accessToken, data.refreshToken, data.user);
        onClose?.();
      }
    } catch (err: any) {
      Alert.alert(
        'Đăng nhập thất bại',
        err.response?.data?.error ||
          `Không kết nối được máy chủ (${apiUrl}). Kiểm tra Wi-Fi hoặc cấu hình API.`
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: COLORS.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom + 24, 32) },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <LinearGradient
          colors={['#E11D48', '#9F1239']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[
            styles.hero,
            { paddingTop: embedded ? 22 : Math.max(insets.top + 18, 36) },
          ]}
        >
          {onClose && (
            <TouchableOpacity onPress={onClose} style={styles.modalCloseBtn}>
              <Ionicons name="close" size={20} color="#FFFFFF" />
            </TouchableOpacity>
          )}

          <View style={styles.brandBadge}>
            <Ionicons name="bag-handle" size={24} color={COLORS.primary} />
          </View>
          <Text style={styles.heroTitle}>Khách hàng WinMart</Text>
        </LinearGradient>

        <View style={styles.body}>
          <View style={[styles.card, SHADOWS.card]}>
            <View style={styles.segment}>
              <TouchableOpacity
                style={[styles.segBtn, !isRegister && styles.segBtnActive]}
                onPress={() => setIsRegister(false)}
              >
                <Text style={[styles.segText, !isRegister && styles.segTextActive]}>
                  Đăng nhập
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.segBtn, isRegister && styles.segBtnActive]}
                onPress={() => setIsRegister(true)}
              >
                <Text style={[styles.segText, isRegister && styles.segTextActive]}>
                  Đăng ký thành viên
                </Text>
              </TouchableOpacity>
            </View>

            {isRegister && (
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Họ và tên</Text>
                <View style={styles.inputRow}>
                  <Ionicons name="person-outline" size={17} color={COLORS.ink400} />
                  <TextInput
                    style={styles.input}
                    placeholder="Nguyễn Minh Anh"
                    value={fullName}
                    onChangeText={setFullName}
                  />
                </View>
              </View>
            )}

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Số điện thoại hoặc Email</Text>
              <View style={styles.inputRow}>
                <Ionicons name="call-outline" size={17} color={COLORS.ink400} />
                <TextInput
                  style={styles.input}
                  placeholder="0909123456"
                  autoCapitalize="none"
                  keyboardType={isRegister ? 'phone-pad' : 'default'}
                  value={phoneNumber}
                  onChangeText={setPhoneNumber}
                />
              </View>
            </View>

            <View style={styles.fieldGroup}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={styles.label}>Mật khẩu</Text>
                {!isRegister && (
                  <TouchableOpacity onPress={() => setForgotVisible(true)}>
                    <Text style={{ fontSize: 12, fontWeight: '700', color: COLORS.primary }}>
                      Quên mật khẩu?
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
              <View style={styles.inputRow}>
                <Ionicons name="lock-closed-outline" size={17} color={COLORS.ink400} />
                <TextInput
                  style={styles.input}
                  placeholder="Nhập mật khẩu"
                  secureTextEntry={!showPassword}
                  value={password}
                  onChangeText={setPassword}
                />
                <TouchableOpacity onPress={() => setShowPassword((s) => !s)}>
                  <Ionicons
                    name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                    size={18}
                    color={COLORS.ink400}
                  />
                </TouchableOpacity>
              </View>
            </View>

            {isRegister && (
              <>
                <View style={styles.syncInfo}>
                  <Ionicons name="sync-outline" size={16} color={COLORS.emerald} />
                  <Text style={styles.syncText}>
                    Nếu từng đọc SĐT tích điểm tại quầy POS (VD: 0912345678), điểm thưởng & hóa đơn sẽ tự đồng bộ.
                  </Text>
                </View>

                {branches.length > 0 && (
                  <View style={styles.fieldGroup}>
                    <Text style={styles.label}>Chi nhánh mua sắm mặc định</Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        {branches.map((b) => {
                          const active = regBranchId === b.id;
                          return (
                            <TouchableOpacity
                              key={b.id}
                              onPress={() => setRegBranchId(b.id)}
                              style={[styles.chip, active && styles.chipActive]}
                            >
                              <Text
                                style={[styles.chipText, active && styles.chipTextActive]}
                              >
                                {b.code} • {b.name}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    </ScrollView>
                  </View>
                )}

                <View style={styles.fieldGroup}>
                  <Text style={styles.label}>Nhu cầu mua sắm (AI gợi ý)</Text>
                  <View style={styles.tagWrap}>
                    {PREFERENCE_OPTIONS.map((tag) => {
                      const active = selectedTags.includes(tag);
                      return (
                        <TouchableOpacity
                          key={tag}
                          onPress={() => toggleTag(tag)}
                          style={[styles.chip, active && styles.chipActive]}
                        >
                          <Text style={[styles.chipText, active && styles.chipTextActive]}>
                            {tag}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              </>
            )}

            <TouchableOpacity
              style={[styles.submitBtn, loading && { opacity: 0.7 }]}
              onPress={handleSubmit}
              disabled={loading}
              activeOpacity={0.85}
            >
              {loading ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <Text style={styles.submitText}>
                  {isRegister ? 'Tạo tài khoản & Đồng bộ O2O' : 'Đăng nhập Khách hàng'}
                </Text>
              )}
            </TouchableOpacity>

            {!isRegister && (
              <TouchableOpacity
                style={styles.demoChip}
                onPress={() => {
                  setPhoneNumber('0909123456');
                  setPassword('123456');
                  showToast('Đã điền tài khoản khách hàng mẫu', 'info');
                }}
              >
                <Text style={styles.demoLabel}>Điền nhanh tài khoản khách hàng mẫu</Text>
                <Text style={styles.demoSub}>0909123456 / 123456</Text>
              </TouchableOpacity>
            )}
          </View>

          <TouchableOpacity
            style={[styles.portalSwitchBtn, SHADOWS.card]}
            onPress={onSwitchToInternal}
            activeOpacity={0.85}
          >
            <View style={styles.portalSwitchIcon}>
              <Ionicons name="shield-checkmark-outline" size={18} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.portalSwitchTitle}>Đăng nhập cổng Nội bộ</Text>
              <Text style={styles.portalSwitchSub}>
                Dành cho Admin · Quản lý · Nhân viên
              </Text>
            </View>
            <Ionicons name="arrow-forward" size={17} color={COLORS.ink700} />
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => {
              if (onClose) {
                onClose();
                setTimeout(() => setServerModalVisible(true), 320);
              } else {
                setServerModalVisible(true);
              }
            }}
            style={styles.serverLink}
          >
            <Ionicons name="server-outline" size={14} color={COLORS.ink500} />
            <Text style={styles.serverText} numberOfLines={1}>
              API: {apiUrl}
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      <ForgotPasswordModal
        visible={forgotVisible}
        initialIdentifier={phoneNumber}
        identifierLabel="Số điện thoại hoặc Email"
        identifierPlaceholder="0909123456"
        accentColor={COLORS.primary}
        onClose={() => setForgotVisible(false)}
        onSuccess={(resetId) => {
          setForgotVisible(false);
          setPhoneNumber(resetId);
          setPassword('');
          showToast('Đặt lại mật khẩu thành công! Hãy đăng nhập lại.', 'success');
        }}
      />
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  scrollContent: {
    flexGrow: 1,
    backgroundColor: COLORS.bg,
  },
  hero: {
    paddingHorizontal: 20,
    paddingBottom: 34,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    alignItems: 'center',
  },
  modalCloseBtn: {
    position: 'absolute',
    top: 16,
    right: 16,
    width: 36,
    height: 36,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandBadge: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  heroTitle: {
    color: '#FFFFFF',
    fontSize: 21,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  body: {
    paddingHorizontal: 16,
    marginTop: -18,
    gap: 12,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 12,
  },
  segment: {
    flexDirection: 'row',
    backgroundColor: COLORS.surfaceSoft,
    padding: 4,
    borderRadius: RADIUS.md,
  },
  segBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 9,
    alignItems: 'center',
  },
  segBtnActive: {
    backgroundColor: COLORS.surface,
  },
  segText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.ink500,
  },
  segTextActive: {
    color: COLORS.ink900,
  },
  fieldGroup: {
    gap: 6,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.ink700,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    backgroundColor: COLORS.bg,
    height: 46,
  },
  input: {
    flex: 1,
    fontSize: 14,
    color: COLORS.ink900,
  },
  syncInfo: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: COLORS.emeraldSoft,
    borderColor: COLORS.emeraldBorder,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: 10,
  },
  syncText: {
    flex: 1,
    fontSize: 11,
    color: '#065F46',
    lineHeight: 16,
    fontWeight: '600',
  },
  tagWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: COLORS.surfaceSoft,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  chipActive: {
    backgroundColor: COLORS.primarySoft,
    borderColor: COLORS.primaryBorder,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.ink600,
  },
  chipTextActive: {
    color: COLORS.primary,
    fontWeight: '700',
  },
  submitBtn: {
    height: 48,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  submitText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  demoChip: {
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  demoLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.ink800,
  },
  demoSub: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.primary,
  },
  portalSwitchBtn: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.xl,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  portalSwitchIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: COLORS.ink900,
    alignItems: 'center',
    justifyContent: 'center',
  },
  portalSwitchTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.ink900,
  },
  portalSwitchSub: {
    fontSize: 11,
    color: COLORS.ink500,
    marginTop: 2,
  },
  serverLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 6,
  },
  serverText: {
    fontSize: 12,
    color: COLORS.ink500,
    fontWeight: '600',
  },
});
