import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  api,
  deleteToken,
  getCurrentApiBaseUrl,
  getToken,
  initApiBaseUrl,
  resetApiBaseUrlOverride,
  saveToken,
  setApiBaseUrlOverride,
  setAuthExpiredHandler,
} from '../services/api';
import { triggerHaptic } from '../theme/tokens';
import {
  AiMealIngredientDto,
  BranchDto,
  CartEntry,
  CategoryDto,
  MobileUser,
  TabKey,
} from '../types/models';

export interface ToastState {
  id: number;
  message: string;
  tone: 'success' | 'info' | 'error';
}

interface AppContextType {
  user: MobileUser | null;
  authBootstrapped: boolean;
  branches: BranchDto[];
  categories: CategoryDto[];
  branchId: number;
  activeBranch: BranchDto | null;
  setBranchId: (id: number) => void;
  cart: CartEntry[];
  addToCart: (item: Omit<CartEntry, 'quantity'>, qty?: number, silent?: boolean) => void;
  updateQty: (productId: number, delta: number) => void;
  removeFromCart: (productId: number) => void;
  clearCart: () => void;
  appliedVoucherCode: string;
  setAppliedVoucherCode: (code: string) => void;
  appliedPoints: number;
  setAppliedPoints: (points: number) => void;
  applyAiCartProposal: (
    items: AiMealIngredientDto[],
    voucherCode?: string | null,
    recommendedPoints?: number
  ) => void;
  activeTab: TabKey;
  setActiveTab: (tab: TabKey) => void;
  toast: ToastState | null;
  showToast: (message: string, tone?: ToastState['tone']) => void;
  authModalVisible: boolean;
  setAuthModalVisible: (visible: boolean) => void;
  authPortalMode: 'customer' | 'internal';
  setAuthPortalMode: (mode: 'customer' | 'internal') => void;
  openAuthModal: (mode?: 'customer' | 'internal') => void;
  branchModalVisible: boolean;
  setBranchModalVisible: (visible: boolean) => void;
  serverModalVisible: boolean;
  setServerModalVisible: (visible: boolean) => void;
  apiUrl: string;
  connectionError: string | null;
  updateApiUrl: (url: string) => Promise<void>;
  resetApiUrl: () => Promise<void>;
  reloadMeta: () => Promise<void>;
  loginSuccess: (accessToken: string, refreshToken: string, user: MobileUser) => Promise<void>;
  updateUserState: (user: MobileUser) => void;
  logout: () => Promise<void>;
  switchAccount: (mode?: 'customer' | 'internal') => Promise<void>;
}

const AppContext = createContext<AppContextType | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<MobileUser | null>(null);
  const [authBootstrapped, setAuthBootstrapped] = useState(false);
  const [branches, setBranches] = useState<BranchDto[]>([]);
  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [branchId, setBranchIdState] = useState<number>(1);
  const [cart, setCart] = useState<CartEntry[]>([]);
  const [appliedVoucherCode, setAppliedVoucherCode] = useState('');
  const [appliedPoints, setAppliedPoints] = useState(0);
  const [activeTab, setActiveTab] = useState<TabKey>('home');
  const [toast, setToast] = useState<ToastState | null>(null);
  const [authModalVisible, setAuthModalVisible] = useState(false);
  const [authPortalMode, setAuthPortalMode] = useState<'customer' | 'internal'>('customer');
  const [branchModalVisible, setBranchModalVisible] = useState(false);
  const [serverModalVisible, setServerModalVisible] = useState(false);
  const [apiUrl, setApiUrl] = useState(getCurrentApiBaseUrl());
  const [connectionError, setConnectionError] = useState<string | null>(null);

  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback(
    (message: string, tone: ToastState['tone'] = 'success') => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      setToast({ id: Date.now(), message, tone });
      toastTimerRef.current = setTimeout(() => {
        setToast(null);
      }, 3000);
    },
    []
  );

  const loadMeta = useCallback(async () => {
    try {
      const [bRes, cRes] = await Promise.all([
        api.get<BranchDto[]>('/branches'),
        api.get<CategoryDto[]>('/products/categories'),
      ]);
      setBranches(bRes.data);
      setCategories(cRes.data);
      setConnectionError(null);
      if (bRes.data.length > 0) {
        setBranchIdState((prev) =>
          bRes.data.some((b) => b.id === prev) ? prev : bRes.data[0].id
        );
      }
    } catch (err: any) {
      setConnectionError(
        err?.message || 'Không kết nối được máy chủ API. Kiểm tra IP LAN trong Cài đặt.'
      );
    }
  }, []);

  useEffect(() => {
    setAuthExpiredHandler(() => {
      setUser(null);
      setActiveTab('home');
      showToast('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.', 'info');
    });

    (async () => {
      const resolvedUrl = await initApiBaseUrl();
      setApiUrl(resolvedUrl);

      const token = await getToken('access_token');
      await loadMeta();
      if (token) {
        try {
          const { data } = await api.get<MobileUser>('/auth/me');
          setUser(data);
          if (data.branchId) {
            setBranchIdState(data.branchId);
          }
          if (data.role !== 'Customer') {
            setActiveTab('ops');
          }
        } catch {
          await deleteToken('access_token');
          await deleteToken('refresh_token');
        }
      }
      setAuthBootstrapped(true);
    })();

    return () => {
      setAuthExpiredHandler(null);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, [loadMeta, showToast]);

  const setBranchId = useCallback(
    (id: number) => {
      if (id === branchId) return;
      setBranchIdState(id);
      setCart([]);
      setAppliedVoucherCode('');
      setAppliedPoints(0);
    },
    [branchId]
  );

  const addToCart = useCallback(
    (item: Omit<CartEntry, 'quantity'>, qty = 1, silent = false) => {
      if (item.stock <= 0) {
        showToast('Sản phẩm tạm hết hàng tại chi nhánh này.', 'error');
        return;
      }
      setCart((prev) => {
        const existing = prev.find((c) => c.productId === item.productId);
        if (existing) {
          return prev.map((c) =>
            c.productId === item.productId
              ? { ...c, quantity: Math.min(c.stock, c.quantity + qty) }
              : c
          );
        }
        return [...prev, { ...item, quantity: Math.min(item.stock, qty) }];
      });
      triggerHaptic('light');
      if (!silent) {
        showToast(`Đã thêm ${item.name}`);
      }
    },
    [showToast]
  );

  const updateQty = useCallback((productId: number, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) =>
          c.productId === productId
            ? { ...c, quantity: Math.min(c.stock, c.quantity + delta) }
            : c
        )
        .filter((c) => c.quantity > 0)
    );
    triggerHaptic('light');
  }, []);

  const removeFromCart = useCallback((productId: number) => {
    setCart((prev) => prev.filter((c) => c.productId !== productId));
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
    setAppliedVoucherCode('');
    setAppliedPoints(0);
  }, []);

  const applyAiCartProposal = useCallback(
    (
      items: AiMealIngredientDto[],
      voucherCode?: string | null,
      recommendedPoints?: number
    ) => {
      if (!items.length) return;
      items.forEach((ing) => {
        addToCart(
          {
            productId: ing.productId,
            name: ing.productName,
            unit: ing.unit,
            price: ing.unitPrice,
            stock: ing.stockAvailable,
          },
          ing.quantity,
          true
        );
      });
      if (voucherCode) setAppliedVoucherCode(voucherCode);
      if (recommendedPoints && recommendedPoints > 0) {
        setAppliedPoints(recommendedPoints);
      }
      triggerHaptic('success');
      showToast(
        `Đã thêm ${items.length} sản phẩm${voucherCode ? ` + mã ${voucherCode}` : ''} vào giỏ`
      );
      setActiveTab('cart');
    },
    [addToCart, showToast]
  );

  const loginSuccess = useCallback(
    async (accessToken: string, refreshToken: string, u: MobileUser) => {
      await saveToken('access_token', accessToken);
      await saveToken('refresh_token', refreshToken);
      setUser(u);
      if (u.branchId) {
        setBranchIdState(u.branchId);
      }
      setActiveTab(u.role === 'Customer' ? 'home' : 'ops');
      setAuthModalVisible(false);
      triggerHaptic('success');
      showToast(`Xin chào, ${u.fullName}`);
    },
    [showToast]
  );

  const updateUserState = useCallback((u: MobileUser) => {
    setUser(u);
  }, []);

  const logout = useCallback(async () => {
    await deleteToken('access_token');
    await deleteToken('refresh_token');
    setUser(null);
    setCart([]);
    setAppliedVoucherCode('');
    setAppliedPoints(0);
    setActiveTab('home');
    showToast('Đã đăng xuất tài khoản', 'info');
  }, [showToast]);

  const openAuthModal = useCallback((mode: 'customer' | 'internal' = 'customer') => {
    setAuthPortalMode(mode);
    setAuthModalVisible(true);
  }, []);

  const switchAccount = useCallback(async (mode: 'customer' | 'internal' = 'internal') => {
    await deleteToken('access_token');
    await deleteToken('refresh_token');
    setUser(null);
    setCart([]);
    setAppliedVoucherCode('');
    setAppliedPoints(0);
    setActiveTab('home');
    setAuthPortalMode(mode);
    setAuthModalVisible(true);
  }, []);

  const updateApiUrl = useCallback(
    async (url: string) => {
      const next = await setApiBaseUrlOverride(url);
      setApiUrl(next);
      await loadMeta();
    },
    [loadMeta]
  );

  const resetApiUrl = useCallback(async () => {
    const next = await resetApiBaseUrlOverride();
    setApiUrl(next);
    await loadMeta();
  }, [loadMeta]);

  const activeBranch = branches.find((b) => b.id === branchId) || branches[0] || null;

  return (
    <AppContext.Provider
      value={{
        user,
        authBootstrapped,
        branches,
        categories,
        branchId,
        activeBranch,
        setBranchId,
        cart,
        addToCart,
        updateQty,
        removeFromCart,
        clearCart,
        appliedVoucherCode,
        setAppliedVoucherCode,
        appliedPoints,
        setAppliedPoints,
        applyAiCartProposal,
        activeTab,
        setActiveTab,
        toast,
        showToast,
        authModalVisible,
        setAuthModalVisible,
        authPortalMode,
        setAuthPortalMode,
        openAuthModal,
        branchModalVisible,
        setBranchModalVisible,
        serverModalVisible,
        setServerModalVisible,
        apiUrl,
        connectionError,
        updateApiUrl,
        resetApiUrl,
        reloadMeta: loadMeta,
        loginSuccess,
        updateUserState,
        logout,
        switchAccount,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
};
