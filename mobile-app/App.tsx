import React from 'react';
import { ActivityIndicator, Modal, StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppProvider, useApp } from './src/context/AppContext';
import { AuthScreen } from './src/screens/AuthScreen';
import { HomeScreen } from './src/screens/HomeScreen';
import { AiAssistantScreen } from './src/screens/AiAssistantScreen';
import { CartScreen } from './src/screens/CartScreen';
import { MemberQrScreen } from './src/screens/MemberQrScreen';
import { StaffScannerScreen } from './src/screens/StaffScannerScreen';
import { OperationsScreen } from './src/screens/OperationsScreen';
import { BottomTabBar } from './src/components/BottomTabBar';
import { BranchPickerModal } from './src/components/BranchPickerModal';
import { ServerConfigModal } from './src/components/ServerConfigModal';
import { ToastBanner } from './src/components/ToastBanner';
import { COLORS } from './src/theme/tokens';

const MainShell: React.FC = () => {
  const {
    user,
    authBootstrapped,
    cart,
    activeTab,
    setActiveTab,
    toast,
    authModalVisible,
    setAuthModalVisible,
  } = useApp();

  if (!authBootstrapped) {
    return (
      <View style={styles.splash}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  const isInternal = !!user && user.role !== 'Customer';
  const totalCartItems = cart.reduce((s, c) => s + c.quantity, 0);

  return (
    <View style={styles.root}>
      <StatusBar style="dark" />

      <View style={styles.screenArea}>
        {activeTab === 'home' && <HomeScreen />}
        {activeTab === 'ai' && <AiAssistantScreen />}
        {activeTab === 'cart' && <CartScreen />}
        {activeTab === 'member' && <MemberQrScreen />}
        {activeTab === 'ops' && isInternal && <OperationsScreen />}
        {activeTab === 'scanner' && isInternal && <StaffScannerScreen />}
      </View>

      <BottomTabBar
        activeTab={activeTab}
        onSelect={setActiveTab}
        cartCount={totalCartItems}
        userRole={user?.role}
      />

      <ToastBanner toast={toast} />
      <BranchPickerModal />
      <ServerConfigModal />

      <Modal
        visible={authModalVisible}
        animationType="slide"
        onRequestClose={() => setAuthModalVisible(false)}
      >
        <AuthScreen onClose={() => setAuthModalVisible(false)} />
      </Modal>
    </View>
  );
};

export default function App() {
  return (
    <SafeAreaProvider>
      <AppProvider>
        <MainShell />
      </AppProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  screenArea: {
    flex: 1,
  },
  splash: {
    flex: 1,
    backgroundColor: COLORS.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
