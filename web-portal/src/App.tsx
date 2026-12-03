import React, { useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { AdminLayout } from './portals/admin/AdminLayout';
import { AdminLoginPage } from './portals/admin/AdminLoginPage';
import { StoreLayout } from './portals/store/StoreLayout';
import { StoreLoginPage } from './portals/store/StoreLoginPage';
import { CustomerPortal } from './portals/customer/CustomerPortal';
import { DashboardPage } from './pages/DashboardPage';
import { BranchesPage } from './pages/BranchesPage';
import { MasterDataPage } from './pages/MasterDataPage';
import { ChainOrdersPage } from './pages/ChainOrdersPage';
import { PosPage } from './pages/PosPage';
import { OnlineOrdersPage } from './pages/OnlineOrdersPage';
import { InventoryPage } from './pages/InventoryPage';
import { VouchersPage } from './pages/VouchersPage';
import { UsersPage } from './pages/UsersPage';
import { CustomersPage } from './pages/CustomersPage';
import { AiAgentCenterPage } from './pages/AiAgentCenterPage';
import { getStoredUser, UserProfile } from './store/authStore';

export const App: React.FC = () => {
  const [adminUser, setAdminUser] = useState<UserProfile | null>(() => getStoredUser('admin'));
  const [storeUser, setStoreUser] = useState<UserProfile | null>(() => getStoredUser('store'));
  const [customerUser, setCustomerUser] = useState<UserProfile | null>(() => getStoredUser('customer'));

  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <Routes>
          {/* ================= 1. ADMIN PORTAL (/admin/*) ================= */}
          <Route
            path="/admin/login"
            element={
              adminUser ? <Navigate to="/admin/dashboard" replace /> : <AdminLoginPage onLogin={setAdminUser} />
            }
          />
          <Route
            path="/admin/*"
            element={
              !adminUser ? (
                <Navigate to="/admin/login" replace />
              ) : (
                <AdminLayout user={adminUser} onLogout={() => setAdminUser(null)}>
                  <Routes>
                    <Route path="dashboard" element={<DashboardPage />} />
                    <Route path="branches" element={<BranchesPage />} />
                    <Route path="products" element={<MasterDataPage />} />
                    <Route path="master-data" element={<Navigate to="/admin/products" replace />} />
                    <Route path="orders" element={<ChainOrdersPage />} />
                    <Route path="inventory" element={<InventoryPage user={adminUser} />} />
                    <Route path="vouchers" element={<VouchersPage user={adminUser} />} />
                    <Route path="ai-agents" element={<AiAgentCenterPage user={adminUser} />} />
                    <Route path="users" element={<UsersPage />} />
                    <Route path="customers" element={<CustomersPage />} />
                    <Route path="*" element={<Navigate to="/admin/dashboard" replace />} />
                  </Routes>
                </AdminLayout>
              )
            }
          />

          {/* ================= 2. STORE MANAGER & STAFF PORTAL (/store/*) ================= */}
          <Route
            path="/store/login"
            element={
              storeUser ? (
                <Navigate to={storeUser.role === 'Staff' ? '/store/pos' : '/store/dashboard'} replace />
              ) : (
                <StoreLoginPage onLogin={setStoreUser} />
              )
            }
          />
          <Route
            path="/store/*"
            element={
              !storeUser ? (
                <Navigate to="/store/login" replace />
              ) : (
                <StoreLayout user={storeUser} onLogout={() => setStoreUser(null)}>
                  <Routes>
                    <Route
                      path="dashboard"
                      element={
                        storeUser.role === 'Staff' ? <Navigate to="/store/pos" replace /> : <DashboardPage />
                      }
                    />
                    <Route path="pos" element={<PosPage user={storeUser} />} />
                    <Route path="online-orders" element={<OnlineOrdersPage />} />
                    <Route path="inventory" element={<InventoryPage user={storeUser} />} />
                    <Route path="vouchers" element={<VouchersPage user={storeUser} />} />
                    <Route
                      path="ai-agents"
                      element={
                        storeUser.role === 'Staff' ? (
                          <Navigate to="/store/pos" replace />
                        ) : (
                          <AiAgentCenterPage user={storeUser} />
                        )
                      }
                    />
                    <Route
                      path="*"
                      element={
                        <Navigate to={storeUser.role === 'Staff' ? '/store/pos' : '/store/dashboard'} replace />
                      }
                    />
                  </Routes>
                </StoreLayout>
              )
            }
          />

          {/* ================= 3. CUSTOMER O2O STOREFRONT (/customer) ================= */}
          <Route
            path="/customer/*"
            element={<CustomerPortal user={customerUser} onAuthChange={setCustomerUser} />}
          />
          <Route path="/" element={<Navigate to="/customer" replace />} />
          <Route path="*" element={<Navigate to="/customer" replace />} />
        </Routes>
      </BrowserRouter>
    </MotionConfig>
  );
};

export default App;
