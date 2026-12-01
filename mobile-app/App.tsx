import React, { useState } from 'react';
import { SafeAreaView, View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { AppProvider, useApp } from './src/context/AppContext';
import { AuthScreen } from './src/screens/AuthScreen';
import { HomeScreen } from './src/screens/HomeScreen';
import { AiAssistantScreen } from './src/screens/AiAssistantScreen';
import { CartScreen } from './src/screens/CartScreen';
import { MemberQrScreen } from './src/screens/MemberQrScreen';
import { StaffScannerScreen } from './src/screens/StaffScannerScreen';

type TabKey = 'home' | 'ai' | 'cart' | 'member' | 'scanner';

const MainShell: React.FC = () => {
  const { user, cart } = useApp();
  const [tab, setTab] = useState<TabKey>('home');

  if (!user) return <AuthScreen />;

  const isStaff = user.role !== 'Customer';
  const totalCartItems = cart.reduce((s, c) => s + c.quantity, 0);

  return (
    <SafeAreaView style={styles.root}>
      <StatusBar style="dark" />
      <View style={styles.header}>
        <Text style={styles.headerTitle}>🛒 FreshMart O2O</Text>
        <Text style={styles.headerRole}>{user.fullName} ({user.role})</Text>
      </View>

      <View style={{ flex: 1 }}>
        {tab === 'home' && <HomeScreen />}
        {tab === 'ai' && <AiAssistantScreen />}
        {tab === 'cart' && <CartScreen />}
        {tab === 'member' && <MemberQrScreen />}
        {tab === 'scanner' && <StaffScannerScreen />}
      </View>

      <View style={styles.tabBar}>
        <TouchableOpacity style={styles.tabItem} onPress={() => setTab('home')}>
          <Text style={[styles.tabText, tab === 'home' && styles.tabActive]}>🏪 Mua sắm</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.tabItem} onPress={() => setTab('ai')}>
          <Text style={[styles.tabText, tab === 'ai' && styles.tabActive]}>🤖 AI Thực đơn</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.tabItem} onPress={() => setTab('cart')}>
          <Text style={[styles.tabText, tab === 'cart' && styles.tabActive]}>
            🛒 Giỏ ({totalCartItems})
          </Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.tabItem} onPress={() => setTab('member')}>
          <Text style={[styles.tabText, tab === 'member' && styles.tabActive]}>💳 QR / Đơn</Text>
        </TouchableOpacity>
        {isStaff && (
          <TouchableOpacity style={styles.tabItem} onPress={() => setTab('scanner')}>
            <Text style={[styles.tabText, tab === 'scanner' && styles.tabActive]}>📷 Quét mã</Text>
          </TouchableOpacity>
        )}
      </View>
    </SafeAreaView>
  );
};

export default function App() {
  return (
    <AppProvider>
      <MainShell />
    </AppProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#f8fafc' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#065f46',
  },
  headerTitle: { color: '#fff', fontSize: 17, fontWeight: '800' },
  headerRole: { color: '#a7f3d0', fontSize: 12, fontWeight: '600' },
  tabBar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    backgroundColor: '#fff',
    paddingVertical: 10,
  },
  tabItem: { flex: 1, alignItems: 'center' },
  tabText: { fontSize: 11, fontWeight: '600', color: '#64748b' },
  tabActive: { color: '#059669', fontWeight: '800' },
});
