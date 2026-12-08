import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import {
  getActiveNetworkMode,
  getDefaultApiBaseUrl,
  testApiHealth,
} from '../services/api';
import { COLORS, RADIUS, SHADOWS } from '../theme/tokens';

export const ServerConfigModal: React.FC = () => {
  const {
    serverModalVisible,
    setServerModalVisible,
    apiUrl,
    updateApiUrl,
    resetApiUrl,
    showToast,
  } = useApp();

  const [inputUrl, setInputUrl] = useState(apiUrl);
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  useEffect(() => {
    if (serverModalVisible) {
      setInputUrl(apiUrl);
      setStatusMsg(null);
    }
  }, [serverModalVisible, apiUrl]);

  const handleTest = async () => {
    setTesting(true);
    setStatusMsg(null);
    const res = await testApiHealth(inputUrl);
    setTesting(false);
    if (res.ok) {
      setStatusMsg({
        ok: true,
        text: `Kết nối thành công (${res.latencyMs}ms) tới ${res.resolvedUrl}`,
      });
    } else {
      setStatusMsg({
        ok: false,
        text: `Không kết nối được (${res.resolvedUrl}): ${res.error}. Đảm bảo điện thoại & PC dùng chung Wi-Fi và Backend mở cổng 5000.`,
      });
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await updateApiUrl(inputUrl);
      setServerModalVisible(false);
      showToast('Đã cập nhật địa chỉ API máy chủ');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setSaving(true);
    try {
      await resetApiUrl();
      setInputUrl(getDefaultApiBaseUrl());
      setStatusMsg({
        ok: true,
        text: `Đã khôi phục mặc định: ${getDefaultApiBaseUrl()}`,
      });
    } finally {
      setSaving(false);
    }
  };

  const activeMode = getActiveNetworkMode();
  const modeLabel =
    activeMode === 'tunnel'
      ? 'Tunnel (Quán cafe / 5G)'
      : activeMode === 'lan'
      ? 'LAN / Hotspot'
      : 'Tự động';

  return (
    <Modal
      visible={serverModalVisible}
      transparent
      animationType="fade"
      onRequestClose={() => setServerModalVisible(false)}
    >
      <View style={styles.backdrop}>
        <View style={[styles.card, SHADOWS.floating]}>
          <View style={styles.header}>
            <View style={styles.iconBox}>
              <Ionicons name="server-outline" size={20} color={COLORS.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>Kết nối Backend API</Text>
              <Text style={styles.subtitle}>
                Chế độ: {modeLabel}
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => setServerModalVisible(false)}
              style={styles.closeBtn}
            >
              <Ionicons name="close" size={18} color={COLORS.ink600} />
            </TouchableOpacity>
          </View>

          <Text style={styles.label}>URL máy chủ (.NET 10 API)</Text>
          <TextInput
            value={inputUrl}
            onChangeText={setInputUrl}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="https://xxxx.trycloudflare.com/api"
            style={styles.input}
          />

          <Text style={styles.hint}>
            Wi-Fi quán cafe / 5G: chạy npm run cafe hoặc dán link HTTPS tunnel. Hotspot iPhone: chạy npm run lan. Mặc định: {getDefaultApiBaseUrl()}
          </Text>

          {statusMsg && (
            <View
              style={[
                styles.statusBox,
                statusMsg.ok ? styles.statusOk : styles.statusErr,
              ]}
            >
              <Ionicons
                name={statusMsg.ok ? 'checkmark-circle' : 'alert-circle'}
                size={16}
                color={statusMsg.ok ? COLORS.emerald : COLORS.danger}
              />
              <Text
                style={[
                  styles.statusText,
                  { color: statusMsg.ok ? '#065F46' : '#991B1B' },
                ]}
              >
                {statusMsg.text}
              </Text>
            </View>
          )}

          <View style={styles.actionsRow}>
            <TouchableOpacity
              style={styles.secondaryBtn}
              onPress={handleTest}
              disabled={testing || saving}
            >
              {testing ? (
                <ActivityIndicator size="small" color={COLORS.ink800} />
              ) : (
                <Text style={styles.secondaryText}>Kiểm tra /health</Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.secondaryBtn}
              onPress={handleReset}
              disabled={testing || saving}
            >
              <Text style={styles.secondaryText}>Tự động</Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={styles.primaryBtn}
            onPress={handleSave}
            disabled={testing || saving}
          >
            <Text style={styles.primaryText}>
              {saving ? 'Đang lưu...' : 'Lưu & Kết nối lại'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    padding: 18,
    gap: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 4,
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.ink900,
  },
  subtitle: {
    fontSize: 12,
    color: COLORS.ink500,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 999,
    backgroundColor: COLORS.surfaceSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.ink700,
  },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: COLORS.ink900,
    backgroundColor: COLORS.bg,
  },
  hint: {
    fontSize: 11,
    color: COLORS.ink500,
    lineHeight: 16,
  },
  statusBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  statusOk: {
    backgroundColor: COLORS.emeraldSoft,
    borderColor: COLORS.emeraldBorder,
  },
  statusErr: {
    backgroundColor: COLORS.dangerSoft,
    borderColor: COLORS.dangerBorder,
  },
  statusText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 17,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  secondaryBtn: {
    flex: 1,
    height: 40,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.surface,
  },
  secondaryText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.ink800,
  },
  primaryBtn: {
    height: 44,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.ink900,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
