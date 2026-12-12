import React, { useEffect, useState } from 'react';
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

type InternalRoleOption = 'Admin' | 'StoreManager' | 'Staff';

const ROLE_OPTIONS: Array<{
  key: InternalRoleOption;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}> = [
  { key: 'Admin', label: 'Admin', icon: 'shield-checkmark-outline' },
  { key: 'StoreManager', label: 'Quản lý', icon: 'briefcase-outline' },
  { key: 'Staff', label: 'Nhân viên', icon: 'barcode-outline' },
];

const DEFAULT_BRANCHES = [
  { id: 1, code: 'CN01', name: 'WinMart Vincom Plaza Đà Nẵng' },
  { id: 2, code: 'CN02', name: 'WinMart Hải Châu Đà Nẵng' },
  { id: 3, code: 'CN03', name: 'WinMart+ Nguyễn Văn Linh Đà Nẵng' },
];

const BRANCH_DEMO_MAP: Record<
  string,
  {
    managers: Array<{ username: string; password: string; label: string }>;
    staff: Array<{ username: string; password: string; label: string }>;
  }
> = {
  CN01: {
    managers: [
      { username: 'nam.ql', password: 'nam1@', label: 'nam.ql' },
      { username: 'huy.ql', password: 'huy1@', label: 'huy.ql' },
    ],
    staff: [
      { username: 'lan.nv', password: 'lan1@', label: 'lan.nv' },
      { username: 'minh.nv', password: 'minh1@', label: 'minh.nv' },
      { username: 'trang.nv', password: 'trang1@', label: 'trang.nv' },
    ],
  },
  CN02: {
    managers: [
      { username: 'hung.ql', password: 'hung1@', label: 'hung.ql' },
      { username: 'thao.ql', password: 'thao1@', label: 'thao.ql' },
    ],
    staff: [
      { username: 'tuan.nv', password: 'tuan1@', label: 'tuan.nv' },
      { username: 'vy.nv', password: 'vy1@', label: 'vy.nv' },
      { username: 'dat.nv', password: 'dat1@', label: 'dat.nv' },
    ],
  },
  CN03: {
    managers: [
      { username: 'long.ql', password: 'long1@', label: 'long.ql' },
      { username: 'ngoc.ql', password: 'ngoc1@', label: 'ngoc.ql' },
    ],
    staff: [
      { username: 'phuc.nv', password: 'phuc1@', label: 'phuc.nv' },
      { username: 'linh.nv', password: 'linh1@', label: 'linh.nv' },
      { username: 'khoa.nv', password: 'khoa1@', label: 'khoa.nv' },
    ],
  },
};

interface InternalAuthScreenProps {
  embedded?: boolean;
  onClose?: () => void;
  onSwitchToCustomer: () => void;
}

export const InternalAuthScreen: React.FC<InternalAuthScreenProps> = ({
  embedded = false,
  onClose,
  onSwitchToCustomer,
}) => {
  const insets = useSafeAreaInsets();
  const { branches, loginSuccess, setServerModalVisible, apiUrl, showToast } =
    useApp();

  const branchList = branches.length > 0 ? branches : DEFAULT_BRANCHES;

  const [selectedRole, setSelectedRole] = useState<InternalRoleOption>('Admin');
  const [selectedBranchId, setSelectedBranchId] = useState<number>(branchList[0].id);
  const [identifier, setIdentifier] = useState('0900000001');
  const [password, setPassword] = useState('123456');
  const [showPassword, setShowPassword] = useState(false);
  const [forgotVisible, setForgotVisible] = useState(false);
  const [loading, setLoading] = useState(false);

  const selectedBranch =
    branchList.find((b) => b.id === selectedBranchId) || branchList[0];

  const applyDefaultsForRole = (role: InternalRoleOption, branchCode: string) => {
    if (role === 'Admin') {
      setIdentifier('0900000001');
      setPassword('123456');
      return;
    }
    const demo = BRANCH_DEMO_MAP[branchCode] || BRANCH_DEMO_MAP.CN01;
    if (role === 'StoreManager' && demo.managers[0]) {
      setIdentifier(demo.managers[0].username);
      setPassword(demo.managers[0].password);
    } else if (role === 'Staff' && demo.staff[0]) {
      setIdentifier(demo.staff[0].username);
      setPassword(demo.staff[0].password);
    }
  };

  useEffect(() => {
    applyDefaultsForRole(selectedRole, selectedBranch.code);
  }, [selectedRole, selectedBranch.code]);

  const handleSubmit = async () => {
    if (!identifier.trim() || !password.trim()) {
      Alert.alert('Thiếu thông tin', 'Vui lòng nhập tài khoản và mật khẩu.');
      return;
    }

    setLoading(true);
    try {
      const payload =
        selectedRole === 'Admin'
          ? { identifier: identifier.trim(), password }
          : {
              identifier: identifier.trim().toLowerCase(),
              password,
              branchId: selectedBranch.id,
            };

      const { data } = await api.post('/auth/login', payload);

      if (data.user.role !== selectedRole) {
        const actualLabel =
          data.user.role === 'Admin'
            ? 'Admin'
            : data.user.role === 'StoreManager'
            ? 'Quản lý'
            : data.user.role === 'Staff'
            ? 'Nhân viên'
            : 'Khách hàng';
        Alert.alert(
          'Sai vai trò đã chọn',
          `Tài khoản này có vai trò ${actualLabel}. Vui lòng chọn đúng tab vai trò trước khi đăng nhập.`
        );
        return;
      }

      await loginSuccess(data.accessToken, data.refreshToken, data.user);
      onClose?.();
    } catch (err: any) {
      Alert.alert(
        'Đăng nhập nội bộ thất bại',
        err.response?.data?.error ||
          `Không kết nối được máy chủ (${apiUrl}). Kiểm tra Wi-Fi hoặc cấu hình API.`
      );
    } finally {
      setLoading(false);
    }
  };

  const currentDemo = BRANCH_DEMO_MAP[selectedBranch.code] || BRANCH_DEMO_MAP.CN01;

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
          colors={['#0F172A', '#1E293B']}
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
            <Ionicons name="shield-checkmark" size={24} color="#FFFFFF" />
          </View>
          <Text style={styles.heroTitle}>Cổng Nội bộ WinMart</Text>
        </LinearGradient>

        <View style={styles.body}>
          <View style={[styles.card, SHADOWS.card]}>
            <Text style={styles.label}>Chọn vai trò đăng nhập</Text>
            <View style={styles.roleSegment}>
              {ROLE_OPTIONS.map((role) => {
                const active = selectedRole === role.key;
                return (
                  <TouchableOpacity
                    key={role.key}
                    style={[styles.roleBtn, active && styles.roleBtnActive]}
                    onPress={() => setSelectedRole(role.key)}
                  >
                    <Ionicons
                      name={role.icon}
                      size={15}
                      color={active ? '#FFFFFF' : COLORS.ink600}
                    />
                    <Text
                      style={[styles.roleText, active && styles.roleTextActive]}
                    >
                      {role.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {selectedRole !== 'Admin' && (
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Chi nhánh công tác</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    {branchList.map((b) => {
                      const active = selectedBranch.id === b.id;
                      return (
                        <TouchableOpacity
                          key={b.id}
                          onPress={() => setSelectedBranchId(b.id)}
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
              <Text style={styles.label}>
                {selectedRole === 'Admin'
                  ? 'Tài khoản Admin (SĐT hoặc Email)'
                  : selectedRole === 'StoreManager'
                  ? 'Tên đăng nhập Quản lý (.ql)'
                  : 'Tên đăng nhập Nhân viên (.nv)'}
              </Text>
              <View style={styles.inputRow}>
                <Ionicons name="person-outline" size={17} color={COLORS.ink400} />
                <TextInput
                  style={styles.input}
                  placeholder={
                    selectedRole === 'Admin'
                      ? '0900000001'
                      : selectedRole === 'StoreManager'
                      ? 'nam.ql'
                      : 'lan.nv'
                  }
                  autoCapitalize="none"
                  value={identifier}
                  onChangeText={setIdentifier}
                />
              </View>
            </View>

            <View style={styles.fieldGroup}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={styles.label}>Mật khẩu</Text>
                <TouchableOpacity onPress={() => setForgotVisible(true)}>
                  <Text style={{ fontSize: 12, fontWeight: '700', color: COLORS.ink900 }}>
                    Quên mật khẩu?
                  </Text>
                </TouchableOpacity>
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
                  {selectedRole === 'Admin'
                    ? 'Đăng nhập Admin chuỗi'
                    : selectedRole === 'StoreManager'
                    ? `Đăng nhập Quản lý ${selectedBranch.code}`
                    : `Đăng nhập Nhân viên ${selectedBranch.code}`}
                </Text>
              )}
            </TouchableOpacity>

            <View style={styles.demoBox}>
              <Text style={styles.demoTitle}>Tài khoản demo nhanh</Text>

              {selectedRole === 'Admin' ? (
                <TouchableOpacity
                  style={styles.demoFullBtn}
                  onPress={() => {
                    setIdentifier('0900000001');
                    setPassword('123456');
                    showToast('Đã điền tài khoản Admin (0900000001)', 'info');
                  }}
                >
                  <Text style={styles.demoLabel}>Admin chuỗi WinMart</Text>
                  <Text style={styles.demoSub}>0900000001 / 123456</Text>
                </TouchableOpacity>
              ) : (
                <View style={styles.demoRow}>
                  {(selectedRole === 'StoreManager'
                    ? currentDemo.managers
                    : currentDemo.staff
                  ).map((acc) => (
                    <TouchableOpacity
                      key={acc.username}
                      style={styles.demoChip}
                      onPress={() => {
                        setIdentifier(acc.username);
                        setPassword(acc.password);
                        showToast(`Đã điền ${acc.username}`, 'info');
                      }}
                    >
                      <Text style={styles.demoLabel}>{acc.label}</Text>
                      <Text style={styles.demoSub}>{acc.password}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </View>
          </View>

          <TouchableOpacity
            style={[styles.portalSwitchBtn, SHADOWS.card]}
            onPress={onSwitchToCustomer}
            activeOpacity={0.85}
          >
            <Ionicons name="arrow-back" size={17} color={COLORS.primary} />
            <Text style={styles.portalSwitchTitle}>
              Quay lại đăng nhập Khách hàng
            </Text>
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
        initialIdentifier={identifier}
        identifierLabel="Tên đăng nhập (.ql / .nv), SĐT hoặc Email"
        identifierPlaceholder="VD: nam.ql hoặc 0900000001"
        accentColor={COLORS.ink900}
        onClose={() => setForgotVisible(false)}
        onSuccess={(resetId) => {
          setForgotVisible(false);
          setIdentifier(resetId);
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
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandBadge: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: COLORS.primary,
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
  roleSegment: {
    flexDirection: 'row',
    gap: 8,
  },
  roleBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surfaceSoft,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  roleBtnActive: {
    backgroundColor: COLORS.ink900,
    borderColor: COLORS.ink900,
  },
  roleText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.ink600,
  },
  roleTextActive: {
    color: '#FFFFFF',
  },
  fieldGroup: {
    gap: 6,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.ink700,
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
    backgroundColor: COLORS.ink900,
    borderColor: COLORS.ink900,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.ink600,
  },
  chipTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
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
  submitBtn: {
    height: 48,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.ink900,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  submitText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  demoBox: {
    marginTop: 2,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceSoft,
    gap: 8,
  },
  demoTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.ink500,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  demoFullBtn: {
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  demoRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  demoChip: {
    flexGrow: 1,
    minWidth: '28%',
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  demoLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.ink900,
  },
  demoSub: {
    fontSize: 11,
    color: COLORS.ink500,
    marginTop: 1,
  },
  portalSwitchBtn: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
    borderRadius: RADIUS.xl,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  portalSwitchTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.primary,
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
