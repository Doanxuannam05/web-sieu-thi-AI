import axios from 'axios';
import {
  clearAuthSession,
  detectPortalScope,
  getAccessToken,
  getRefreshToken,
  saveAuthSession,
} from '../store/authStore';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
export const API_ORIGIN = API_BASE_URL.replace(/\/api\/?$/i, '');

export const resolveMediaUrl = (url?: string | null): string | null => {
  const trimmed = url?.trim();
  if (!trimmed) return null;
  if (/^(https?:|data:|blob:)/i.test(trimmed)) return trimmed;
  return `${API_ORIGIN}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`;
};

export const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const scope = detectPortalScope();
  const token = getAccessToken(scope);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (res) => res,
  async (err) => {
    const original = err.config;
    const scope = detectPortalScope();
    if (err.response?.status === 401 && !original._retry) {
      original._retry = true;
      const refreshToken = getRefreshToken(scope);
      if (refreshToken) {
        try {
          const { data } = await axios.post(`${API_BASE_URL}/auth/refresh`, { refreshToken });
          saveAuthSession(scope, data.accessToken, data.refreshToken, data.user);
          original.headers.Authorization = `Bearer ${data.accessToken}`;
          return api(original);
        } catch {
          clearAuthSession(scope);
          if (scope === 'admin') window.location.href = '/admin/login';
          else if (scope === 'store') window.location.href = '/store/login';
        }
      }
    }
    return Promise.reject(err);
  }
);

export const formatVnd = (amount: number) =>
  new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(amount || 0);

export const formatDate = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleDateString('vi-VN') : '—';
