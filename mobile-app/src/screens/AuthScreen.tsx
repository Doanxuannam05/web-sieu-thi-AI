import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ScrollView,
} from 'react-native';
import { api } from '../services/api';
import { useApp } from '../context/AppContext';

const PREFERENCE_OPTIONS = ['Eat Clean', 'Gia đình có trẻ nhỏ', 'Nấu ăn nhanh', 'Bữa sáng', 'Salad'];

export const AuthScreen: React.FC = () => {
  const { loginSuccess } = useApp();
  const [isRegister, setIsRegister] = useState(false);
  const [fullName, setFullName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('0909123456');
  const [password, setPassword] = useState('123456');
  const [selectedTags, setSelectedTags] = useState<string[]>(['Eat Clean']);
  const [loading, setLoading] = useState(false);

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const handleSubmit = async () => {
    setLoading(true);
    try {
      if (isRegister) {
        const { data } = await api.post('/auth/register', {
          fullName,
          phoneNumber,
          password,
          branchId: 1,
          preferenceTags: selectedTags.join(','),
        });
        await loginSuccess(data.accessToken, data.refreshToken, data.user);
        if (data.loyaltySynced) {
          Alert.alert(
            'Đồng bộ thẻ thành viên O2O thành công!',
            `Hệ thống đã tự động đồng bộ ${data.syncedPoints} điểm thưởng và lịch sử mua tại quầy từ SĐT ${phoneNumber}.`
          );
        }
      } else {
        const { data } = await api.post('/auth/login', {
          identifier: phoneNumber,
          password,
        });
        await loginSuccess(data.accessToken, data.refreshToken, data.user);
      }
    } catch (err: any) {
      Alert.alert('Lỗi', err.response?.data?.error || 'Không thể kết nối máy chủ.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.logo}>🛒 FreshMart O2O</Text>
      <Text style={styles.subtitle}>Đi chợ thông minh • Tích điểm liên thông • AI Thực đơn</Text>

      <View style={styles.card}>
        <Text style={styles.title}>{isRegister ? 'Đăng ký thành viên' : 'Đăng nhập'}</Text>

        {isRegister && (
          <TextInput
            style={styles.input}
            placeholder="Họ và tên"
            value={fullName}
            onChangeText={setFullName}
          />
        )}

        <TextInput
          style={styles.input}
          placeholder="Số điện thoại (VD: 0909123456)"
          keyboardType="phone-pad"
          value={phoneNumber}
          onChangeText={setPhoneNumber}
        />

        <TextInput
          style={styles.input}
          placeholder="Mật khẩu"
          secureTextEntry
          value={password}
          onChangeText={setPassword}
        />

        {isRegister && (
          <View style={{ marginBottom: 14 }}>
            <Text style={styles.label}>Thẻ nhu cầu mua sắm (AI Cold-Start):</Text>
            <View style={styles.tagWrap}>
              {PREFERENCE_OPTIONS.map((tag) => {
                const active = selectedTags.includes(tag);
                return (
                  <TouchableOpacity
                    key={tag}
                    onPress={() => toggleTag(tag)}
                    style={[styles.tag, active && styles.tagActive]}
                  >
                    <Text style={[styles.tagText, active && styles.tagTextActive]}>{tag}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        )}

        <TouchableOpacity style={styles.btn} onPress={handleSubmit} disabled={loading}>
          <Text style={styles.btnText}>
            {loading ? 'Đang xử lý...' : isRegister ? 'Đăng ký & Đồng bộ SĐT' : 'Đăng nhập'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity onPress={() => setIsRegister(!isRegister)} style={{ marginTop: 14 }}>
          <Text style={styles.switchText}>
            {isRegister ? 'Đã có tài khoản? Đăng nhập' : 'Chưa có tài khoản? Đăng ký (tự đồng bộ điểm POS)'}
          </Text>
        </TouchableOpacity>

        {!isRegister && (
          <View style={styles.demoBox}>
            <Text style={styles.demoTitle}>Tài khoản demo (Mật khẩu: 123456):</Text>
            <TouchableOpacity onPress={() => setPhoneNumber('0909123456')}>
              <Text style={styles.demoItem}>• Khách hàng: 0909123456</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setPhoneNumber('0900000004')}>
              <Text style={styles.demoItem}>• Nhân viên (Chế độ quét mã vạch): 0900000004</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flexGrow: 1, justifyContent: 'center', padding: 20, backgroundColor: '#ecfdf5' },
  logo: { fontSize: 28, fontWeight: '800', textAlign: 'center', color: '#065f46' },
  subtitle: { fontSize: 13, textAlign: 'center', color: '#047857', marginBottom: 24, marginTop: 4 },
  card: { backgroundColor: '#fff', borderRadius: 18, padding: 20, elevation: 3 },
  title: { fontSize: 20, fontWeight: '700', marginBottom: 16, color: '#0f172a' },
  label: { fontSize: 12, fontWeight: '600', color: '#475569', marginBottom: 8 },
  input: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    marginBottom: 12,
    fontSize: 15,
  },
  tagWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tag: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 20, backgroundColor: '#f1f5f9' },
  tagActive: { backgroundColor: '#059669' },
  tagText: { fontSize: 12, color: '#334155' },
  tagTextActive: { color: '#fff', fontWeight: '600' },
  btn: { backgroundColor: '#059669', borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  btnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  switchText: { textAlign: 'center', color: '#059669', fontSize: 13, fontWeight: '600' },
  demoBox: { marginTop: 18, padding: 12, borderRadius: 10, backgroundColor: '#f8fafc' },
  demoTitle: { fontSize: 12, fontWeight: '700', color: '#475569', marginBottom: 4 },
  demoItem: { fontSize: 12, color: '#047857', paddingVertical: 3 },
});
