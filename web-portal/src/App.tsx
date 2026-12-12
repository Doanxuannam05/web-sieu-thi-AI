import React, { Suspense, lazy, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { getStoredUser, UserProfile } from './store/authStore';

const AdminLayout = lazy(() =>
  import('./portals/admin/AdminLayout').then((m) => ({ default: m.AdminLayout }))
);
const AdminLoginPage = lazy(() =>
  import('./portals/admin/AdminLoginPage').then((m) => ({ default: m.AdminLoginPage }))
);
const StoreLayout = lazy(() =>
  import('./portals/store/StoreLayout').then((m) => ({ default: m.StoreLayout }))
);
const StoreLoginPage = lazy(() =>
  import('./portals/store/StoreLoginPage').then((m) => ({ default: m.StoreLoginPage }))
);
const CustomerPortal = lazy(() =>
  import('./portals/customer/CustomerPortal').then((m) => ({ default: m.CustomerPortal }))
);
const DashboardPage = lazy(() =>
  import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage }))
);
const BranchesPage = lazy(() =>
  import('./pages/BranchesPage').then((m) => ({ default: m.BranchesPage }))
);
const MasterDataPage = lazy(() =>
  import('./pages/MasterDataPage').then((m) => ({ default: m.MasterDataPage }))
);
const ChainOrdersPage = lazy(() =>
  import('./pages/ChainOrdersPage').then((m) => ({ default: m.ChainOrdersPage }))
);
const PosPage = lazy(() =>
  import('./pages/PosPage').then((m) => ({ default: m.PosPage }))
);
const OnlineOrdersPage = lazy(() =>
  import('./pages/OnlineOrdersPage').then((m) => ({ default: m.OnlineOrdersPage }))
);
const InventoryPage = lazy(() =>
  import('./pages/InventoryPage').then((m) => ({ default: m.InventoryPage }))
);
const VouchersPage = lazy(() =>
  import('./pages/VouchersPage').then((m) => ({ default: m.VouchersPage }))
);
const UsersPage = lazy(() =>
  import('./pages/UsersPage').then((m) => ({ default: m.UsersPage }))
);
const CustomersPage = lazy(() =>
  import('./pages/CustomersPage').then((m) => ({ default: m.CustomersPage }))
);
const AiAgentCenterPage = lazy(() =>
  import('./pages/AiAgentCenterPage').then((m) => ({ default: m.AiAgentCenterPage }))
);

const RouteFallback: React.FC = () => (
  <div className="min-h-screen bg-[#f8f9fb] flex flex-col items-center justify-center gap-3 text-slate-500">
    <div className="w-7 h-7 rounded-full border-2 border-slate-200 border-t-slate-900 animate-spin" />
    <span className="text-xs font-medium tracking-wide">Đang tải...</span>
  </div>
);

export const App: React.FC = () => {
  const [adminUser, setAdminUser] = useState<UserProfile | null>(() => getStoredUser('admin'));
  const [storeUser, setStoreUser] = useState<UserProfile | null>(() => getStoredUser('store'));
  const [customerUser, setCustomerUser] = useState<UserProfile | null>(() => getStoredUser('customer'));

  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <Suspense fallback={<RouteFallback />}>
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
                    <Suspense fallback={<RouteFallback />}>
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
                    </Suspense>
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
                    <Suspense fallback={<RouteFallback />}>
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
                    </Suspense>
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
        </Suspense>
      </BrowserRouter>
    </MotionConfig>
  );
};

export default App;
