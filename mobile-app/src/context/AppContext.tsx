import React, { createContext, useContext, useState } from 'react';
import { deleteToken, saveToken } from '../services/api';

export interface MobileUser {
  id: number;
  fullName: string;
  phoneNumber: string;
  role: 'Admin' | 'StoreManager' | 'Staff' | 'Customer';
  branchId?: number | null;
  branchName?: string | null;
  preferenceTags?: string | null;
}

export interface CartEntry {
  productId: number;
  name: string;
  unit: string;
  price: number;
  stock: number;
  quantity: number;
}

interface AppContextType {
  user: MobileUser | null;
  branchId: number;
  setBranchId: (id: number) => void;
  cart: CartEntry[];
  addToCart: (item: Omit<CartEntry, 'quantity'>, qty?: number) => void;
  updateQty: (productId: number, delta: number) => void;
  clearCart: () => void;
  loginSuccess: (accessToken: string, refreshToken: string, user: MobileUser) => Promise<void>;
  logout: () => Promise<void>;
}

const AppContext = createContext<AppContextType | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<MobileUser | null>(null);
  const [branchId, setBranchId] = useState<number>(1);
  const [cart, setCart] = useState<CartEntry[]>([]);

  const addToCart = (item: Omit<CartEntry, 'quantity'>, qty = 1) => {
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
  };

  const updateQty = (productId: number, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) => (c.productId === productId ? { ...c, quantity: c.quantity + delta } : c))
        .filter((c) => c.quantity > 0)
    );
  };

  const clearCart = () => setCart([]);

  const loginSuccess = async (accessToken: string, refreshToken: string, u: MobileUser) => {
    await saveToken('access_token', accessToken);
    await saveToken('refresh_token', refreshToken);
    setUser(u);
    if (u.branchId) setBranchId(u.branchId);
  };

  const logout = async () => {
    await deleteToken('access_token');
    await deleteToken('refresh_token');
    setUser(null);
    setCart([]);
  };

  return (
    <AppContext.Provider
      value={{
        user,
        branchId,
        setBranchId,
        cart,
        addToCart,
        updateQty,
        clearCart,
        loginSuccess,
        logout,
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
