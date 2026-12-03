export type PortalScope = 'admin' | 'store' | 'customer';

export interface UserProfile {
  id: number;
  fullName: string;
  username?: string | null;
  email?: string;
  phoneNumber: string;
  role: 'Admin' | 'StoreManager' | 'Staff' | 'Customer';
  branchId?: number | null;
  branchName?: string | null;
  preferenceTags?: string | null;
  isActive: boolean;
}

export const detectPortalScope = (pathname: string = window.location.pathname): PortalScope => {
  if (pathname.startsWith('/admin')) return 'admin';
  if (pathname.startsWith('/store')) return 'store';
  return 'customer';
};

const keyOf = (scope: PortalScope, field: 'access_token' | 'refresh_token' | 'user') =>
  `wm_${scope}_${field}`;

export const getAccessToken = (scope: PortalScope = detectPortalScope()): string | null =>
  localStorage.getItem(keyOf(scope, 'access_token'));

export const getRefreshToken = (scope: PortalScope = detectPortalScope()): string | null =>
  localStorage.getItem(keyOf(scope, 'refresh_token'));

export const getStoredUser = (scope: PortalScope = detectPortalScope()): UserProfile | null => {
  const raw = localStorage.getItem(keyOf(scope, 'user'));
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
};

export const saveAuthSession = (
  scope: PortalScope,
  accessToken: string,
  refreshToken: string,
  user: UserProfile
) => {
  localStorage.setItem(keyOf(scope, 'access_token'), accessToken);
  localStorage.setItem(keyOf(scope, 'refresh_token'), refreshToken);
  localStorage.setItem(keyOf(scope, 'user'), JSON.stringify(user));
};

export const clearAuthSession = (scope: PortalScope = detectPortalScope()) => {
  localStorage.removeItem(keyOf(scope, 'access_token'));
  localStorage.removeItem(keyOf(scope, 'refresh_token'));
  localStorage.removeItem(keyOf(scope, 'user'));
};
