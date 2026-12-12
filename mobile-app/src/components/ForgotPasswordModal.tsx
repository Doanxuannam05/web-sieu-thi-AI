import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../services/api';
import { COLORS, RADIUS, SHADOWS } from '../theme/tokens';

interface ForgotPasswordModalProps {
  visible: boolean;
  initialIdentifier?: string;
  identifierLabel?: string;
  identifierPlaceholder?: string;
  accentColor?: string;
  onClose: () => void;
  onSuccess: (identifier: string) => void;
}

export const ForgotPasswordModal: React.FC<ForgotPasswordModalProps> = ({
  visible,
  initialIdentifier = '',
  identifierLabel = 'Số điện thoại, Email hoặc Tên đăng nhập',
  identifierPlaceholder = 'VD: 0909123456',
  accentColor = COLORS.primary,
  onClose,
  onSuccess,
}) => {
  const [step, setStep] = useState<'request' | 'confirm'>('request');
  const [identifier, setIdentifier] = useState(initialIdentifier);
  const [otpCode, setOtpCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [maskedTarget, setMaskedTarget] = useState('');
  const [demoOtp, setDemoOtp] = useState<string | null>(null);
  const [deliveryChannel, setDeliveryChannel] = useState('demo');
  const [countdown, setCountdown] = useState(0);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (visible) {
      setIdentifier(initialIdentifier);
      setStep('request');
      setOtpCode('');
      setNewPassword('');
      setConfirmPassword('');
      setDemoOtp(null);
      setCountdown(0);
    }
  }, [visible, initialIdentifier]);

  useEffect(() => {
    if (!visible || countdown <= 0) return;
    const timer = setInterval(() => {
      setCountdown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [visible, countdown]);

  const formatCountdown = (sec: number) => {
    const m = Math.floor(sec / 60)
      .toString()
      .padStart(2, '0');
    const s = (sec % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  const handleRequestOtp = async () => {
    if (!identifier.trim()) {
      Alert.alert('Thiếu thông tin', 'Vui lòng nhập SĐT, Email hoặc tên đăng nhập.');
      return;
    }
    setLoading(true);
    try {
      const { data } = await api.post('/auth/forgot-password', {
        identifier: identifier.trim(),
      });
      setMaskedTarget(data.maskedTarget || identifier.trim());
      setDemoOtp(data.demoOtp || null);
      setDeliveryChannel(data.deliveryChannel || 'demo');
      setCountdown(data.expiresInSeconds || 600);
      setStep('confirm');
    } catch (err: any) {
      Alert.alert(
        'Không thể gửi OTP',
        err?.response?.data?.error || 'Không tìm thấy tài khoản hoặc không kết nối được máy chủ.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async () => {
    if (otpCode.trim().length !== 6) {
      Alert.alert('OTP không hợp lệ', 'Vui lòng nhập đủ 6 chữ số OTP.');
      return;
    }
    if (newPassword.trim().length < 6) {
      Alert.alert('Mật khẩu quá ngắn', 'Mật khẩu mới phải có ít nhất 6 ký tự.');
      return;
    }
    if (newPassword !== confirmPassword) {
      Alert.alert('Không khớp', 'Mật khẩu xác nhận không khớp.');
      return;
    }
    setLoading(true);
    try {
      await api.post('/auth/reset-password', {
        identifier: identifier.trim(),
        otpCode: otpCode.trim(),
        newPassword: newPassword.trim(),
      });
      onSuccess(identifier.trim());
    } catch (err: any) {
      Alert.alert(
        'Đặt lại mật khẩu thất bại',
        err?.response?.data?.error || 'Mã OTP không chính xác hoặc đã hết hạn.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollCenter}
          keyboardShouldPersistTaps="handled"
        >
          <View style={[styles.card, SHADOWS.floating]}>
            <View style={styles.header}>
              <View style={styles.titleRow}>
                <View style={styles.iconBadge}>
                  <Ionicons name="key-outline" size={18} color={accentColor} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.title}>Quên mật khẩu</Text>
                  <Text style={styles.subtitle}>
                    {step === 'request'
                      ? 'Bước 1/2: Nhập tài khoản để nhận mã OTP'
                      : 'Bước 2/2: Nhập OTP 6 số & mật khẩu mới'}
                  </Text>
                </View>
              </View>
              <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
                <Ionicons name="close" size={20} color={COLORS.ink500} />
              </TouchableOpacity>
            </View>

            {step === 'request' ? (
              <>
                <View style={styles.fieldGroup}>
                  <Text style={styles.label}>{identifierLabel}</Text>
                  <View style={styles.inputRow}>
                    <Ionicons name="person-outline" size={17} color={COLORS.ink400} />
                    <TextInput
                      style={styles.input}
                      placeholder={identifierPlaceholder}
                      autoCapitalize="none"
                      value={identifier}
                      onChangeText={setIdentifier}
                    />
                  </View>
                </View>

                <TouchableOpacity
                  style={[styles.primaryBtn, { backgroundColor: accentColor }, loading && { opacity: 0.7 }]}
                  onPress={handleRequestOtp}
                  disabled={loading}
                  activeOpacity={0.85}
                >
                  {loading ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : (
                    <Text style={styles.primaryBtnText}>Gửi mã xác nhận (OTP)</Text>
                  )}
                </TouchableOpacity>
              </>
            ) : (
              <>
                <View style={styles.infoBox}>
                  <View style={styles.infoTop}>
                    <Text style={styles.infoTarget}>
                      Tài khoản: <Text style={{ fontWeight: '800', color: COLORS.ink900 }}>{maskedTarget}</Text>
                    </Text>
                    <Text style={styles.countdown}>
                      {countdown > 0 ? formatCountdown(countdown) : 'Hết hạn'}
                    </Text>
                  </View>

                  {deliveryChannel === 'email' ? (
                    <Text style={styles.emailNotice}>
                      Đã gửi mã OTP tới email của bạn. Vui lòng kiểm tra hộp thư.
                    </Text>
                  ) : demoOtp ? (
                    <View style={styles.demoOtpBox}>
                      <Text style={styles.demoOtpText}>
                        Mã OTP: <Text style={styles.demoOtpCode}>{demoOtp}</Text>
                      </Text>
                      <TouchableOpacity
                        style={styles.fillOtpBtn}
                        onPress={() => setOtpCode(demoOtp)}
                      >
                        <Text style={styles.fillOtpText}>Điền nhanh OTP</Text>
                      </TouchableOpacity>
                    </View>
                  ) : null}
                </View>

                <View style={styles.fieldGroup}>
                  <Text style={styles.label}>Mã OTP (6 số)</Text>
                  <View style={styles.inputRow}>
                    <Ionicons name="shield-checkmark-outline" size={17} color={COLORS.ink400} />
                    <TextInput
                      style={[styles.input, { letterSpacing: 4, fontWeight: '700' }]}
                      placeholder="123456"
                      keyboardType="number-pad"
                      maxLength={6}
                      value={otpCode}
                      onChangeText={(t) => setOtpCode(t.replace(/\D/g, '').slice(0, 6))}
                    />
                  </View>
                </View>

                <View style={styles.fieldGroup}>
                  <Text style={styles.label}>Mật khẩu mới (tối thiểu 6 ký tự)</Text>
                  <View style={styles.inputRow}>
                    <Ionicons name="lock-closed-outline" size={17} color={COLORS.ink400} />
                    <TextInput
                      style={styles.input}
                      placeholder="••••••"
                      secureTextEntry={!showNew}
                      value={newPassword}
                      onChangeText={setNewPassword}
                    />
                    <TouchableOpacity onPress={() => setShowNew((s) => !s)}>
                      <Ionicons
                        name={showNew ? 'eye-off-outline' : 'eye-outline'}
                        size={18}
                        color={COLORS.ink400}
                      />
                    </TouchableOpacity>
                  </View>
                </View>

                <View style={styles.fieldGroup}>
                  <Text style={styles.label}>Xác nhận mật khẩu mới</Text>
                  <View style={styles.inputRow}>
                    <Ionicons name="lock-closed-outline" size={17} color={COLORS.ink400} />
                    <TextInput
                      style={styles.input}
                      placeholder="••••••"
                      secureTextEntry={!showConfirm}
                      value={confirmPassword}
                      onChangeText={setConfirmPassword}
                    />
                    <TouchableOpacity onPress={() => setShowConfirm((s) => !s)}>
                      <Ionicons
                        name={showConfirm ? 'eye-off-outline' : 'eye-outline'}
                        size={18}
                        color={COLORS.ink400}
                      />
                    </TouchableOpacity>
                  </View>
                </View>

                <TouchableOpacity
                  style={[styles.primaryBtn, { backgroundColor: accentColor }, loading && { opacity: 0.7 }]}
                  onPress={handleResetPassword}
                  disabled={loading}
                  activeOpacity={0.85}
                >
                  {loading ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : (
                    <Text style={styles.primaryBtnText}>Đặt lại mật khẩu</Text>
                  )}
                </TouchableOpacity>

                <View style={styles.footerActions}>
                  <TouchableOpacity
                    onPress={() => {
                      setStep('request');
                      setOtpCode('');
                    }}
                  >
                    <Text style={styles.footerLink}>Đổi tài khoản</Text>
                  </TouchableOpacity>
                  <TouchableOpacity disabled={loading} onPress={handleRequestOtp}>
                    <Text style={[styles.footerLink, { color: accentColor }]}>Gửi lại mã OTP</Text>
                  </TouchableOpacity>
                </View>
              </>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
  },
  scrollCenter: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 18,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    padding: 18,
    gap: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  titleRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconBadge: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: COLORS.surfaceSoft,
    alignItems: 'center',
    justifyContent: 'center',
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
    padding: 4,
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
  infoBox: {
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    padding: 10,
    gap: 8,
  },
  infoTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  infoTarget: {
    fontSize: 12,
    color: COLORS.ink600,
  },
  countdown: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.primary,
  },
  emailNotice: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.emerald,
  },
  demoOtpBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.amberSoft,
    borderColor: COLORS.amberBorder,
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  demoOtpText: {
    fontSize: 12,
    color: '#92400E',
    fontWeight: '600',
  },
  demoOtpCode: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.ink900,
    letterSpacing: 2,
  },
  fillOtpBtn: {
    backgroundColor: '#92400E',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.sm,
  },
  fillOtpText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  primaryBtn: {
    height: 46,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  footerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 4,
  },
  footerLink: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.ink500,
  },
});
