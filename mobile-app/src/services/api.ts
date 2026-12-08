import axios, { AxiosRequestConfig } from 'axios';
import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { RUNTIME_API_URL, RUNTIME_NETWORK_MODE } from '../config/runtimeConfig';

const API_OVERRIDE_KEY = 'api_base_url_override';
const API_ENV_SNAPSHOT_KEY = 'api_env_url_snapshot';
const API_TIMEOUT_MS = Number(process.env.EXPO_PUBLIC_API_TIMEOUT_MS) || 25000;

function extractExpoHost(): string | null {
  const hostUri =
    Constants.expoConfig?.hostUri ||
    (Constants as unknown as { manifest2?: { extra?: { expoGo?: { debuggerHost?: string } } } })
      ?.manifest2?.extra?.expoGo?.debuggerHost ||
    (Constants as unknown as { manifest?: { debuggerHost?: string } })?.manifest?.debuggerHost;

  if (!hostUri || typeof hostUri !== 'string') return null;
  const cleaned = hostUri.replace(/^https?:\/\//i, '').split('/')[0];
  const host = cleaned.split(':')[0]?.trim();
  if (!host || host === 'localhost' || host === '127.0.0.1') return null;
  // Reject Expo/ngrok tunnel domains (*.on.expo.app, *.exp.direct, etc.) because they only forward Metro port 8081, not Backend port 5000.
  if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return null;
  return host;
}

function getConfiguredStartupUrl(): string {
  return (RUNTIME_API_URL || process.env.EXPO_PUBLIC_API_URL || '').trim();
}

export function getDefaultApiBaseUrl(): string {
  const configured = getConfiguredStartupUrl();
  if (configured) return normalizeApiUrl(configured);

  if (Platform.OS === 'web') {
    return 'http://localhost:5000/api';
  }

  const lanHost = extractExpoHost();
  if (lanHost) {
    return `http://${lanHost}:5000/api`;
  }

  if (Platform.OS === 'android') {
    return 'http://10.0.2.2:5000/api';
  }

  return 'http://localhost:5000/api';
}

let currentApiBaseUrl = getDefaultApiBaseUrl();
let onAuthExpiredCallback: (() => void) | null = null;

export function setAuthExpiredHandler(handler: (() => void) | null) {
  onAuthExpiredCallback = handler;
}

export function getCurrentApiBaseUrl(): string {
  return currentApiBaseUrl;
}

export function resolveMediaUrl(url?: string | null): string | null {
  const trimmed = url?.trim();
  if (!trimmed) return null;
  if (/^(https?:|data:|blob:)/i.test(trimmed)) return trimmed;
  const origin = currentApiBaseUrl.replace(/\/api\/?$/i, '');
  return `${origin}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`;
}

export function getActiveNetworkMode(): 'tunnel' | 'lan' | 'auto' {
  if (RUNTIME_NETWORK_MODE === 'tunnel' || RUNTIME_NETWORK_MODE === 'lan') {
    return RUNTIME_NETWORK_MODE;
  }
  const envMode = process.env.EXPO_PUBLIC_NETWORK_MODE?.trim().toLowerCase();
  if (envMode === 'tunnel' || envMode === 'lan') {
    return envMode;
  }
  if (/^https:\/\//i.test(currentApiBaseUrl)) {
    return 'tunnel';
  }
  if (/^http:\/\/\d{1,3}(\.\d{1,3}){3}/i.test(currentApiBaseUrl)) {
    return 'lan';
  }
  return 'auto';
}

export const api = axios.create({
  baseURL: currentApiBaseUrl,
  headers: {
    'Content-Type': 'application/json',
    'ngrok-skip-browser-warning': 'true',
    'bypass-tunnel-reminder': 'true',
  },
  timeout: API_TIMEOUT_MS,
});

export async function saveToken(key: string, value: string) {
  if (Platform.OS === 'web') {
    localStorage.setItem(key, value);
    return;
  }
  await SecureStore.setItemAsync(key, value);
}

export async function getToken(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    return localStorage.getItem(key);
  }
  return SecureStore.getItemAsync(key);
}

export async function deleteToken(key: string) {
  if (Platform.OS === 'web') {
    localStorage.removeItem(key);
    return;
  }
  await SecureStore.deleteItemAsync(key);
}

function normalizeApiUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return getDefaultApiBaseUrl();
  let withScheme = trimmed;
  if (!/^https?:\/\//i.test(trimmed)) {
    const hostPart = trimmed.split('/')[0]?.split(':')[0] || '';
    const isLocalOrIp =
      hostPart === 'localhost' ||
      hostPart === '127.0.0.1' ||
      /^\d{1,3}(\.\d{1,3}){3}$/.test(hostPart);
    withScheme = isLocalOrIp ? `http://${trimmed}` : `https://${trimmed}`;
  }
  return withScheme.endsWith('/api') ? withScheme : `${withScheme}/api`;
}

export async function initApiBaseUrl(): Promise<string> {
  const configured = getConfiguredStartupUrl();
  if (configured) {
    const normalizedConfigured = normalizeApiUrl(configured);
    const lastEnv = await getToken(API_ENV_SNAPSHOT_KEY);
    if (lastEnv !== normalizedConfigured) {
      await deleteToken(API_OVERRIDE_KEY);
      await saveToken(API_ENV_SNAPSHOT_KEY, normalizedConfigured);
    }
  }

  const saved = await getToken(API_OVERRIDE_KEY);
  currentApiBaseUrl = saved ? normalizeApiUrl(saved) : getDefaultApiBaseUrl();
  api.defaults.baseURL = currentApiBaseUrl;
  return currentApiBaseUrl;
}

export async function setApiBaseUrlOverride(url: string): Promise<string> {
  const normalized = normalizeApiUrl(url);
  await saveToken(API_OVERRIDE_KEY, normalized);
  currentApiBaseUrl = normalized;
  api.defaults.baseURL = normalized;
  return normalized;
}

export async function resetApiBaseUrlOverride(): Promise<string> {
  await deleteToken(API_OVERRIDE_KEY);
  currentApiBaseUrl = getDefaultApiBaseUrl();
  api.defaults.baseURL = currentApiBaseUrl;
  return currentApiBaseUrl;
}

export async function testApiHealth(
  candidateUrl?: string
): Promise<{ ok: boolean; latencyMs: number; resolvedUrl: string; error?: string }> {
  const base = candidateUrl ? normalizeApiUrl(candidateUrl) : currentApiBaseUrl;
  const origin = base.replace(/\/api$/i, '');
  const started = Date.now();
  try {
    await axios.get(`${origin}/health`, {
      timeout: 8000,
      headers: {
        'ngrok-skip-browser-warning': 'true',
        'bypass-tunnel-reminder': 'true',
      },
    });
    return {
      ok: true,
      latencyMs: Date.now() - started,
      resolvedUrl: base,
    };
  } catch (err: any) {
    return {
      ok: false,
      latencyMs: Date.now() - started,
      resolvedUrl: base,
      error: err?.message || 'Không thể kết nối máy chủ.',
    };
  }
}

api.interceptors.request.use(async (config) => {
  config.baseURL = currentApiBaseUrl;
  if (config.url?.includes('/ai/')) {
    config.timeout = Math.max(API_TIMEOUT_MS, 60000);
  }
  const token = await getToken('access_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

type RetryableConfig = AxiosRequestConfig & { _retry?: boolean };

let refreshPromise: Promise<string | null> | null = null;

async function tryRefreshAccessToken(): Promise<string | null> {
  if (refreshPromise) return refreshPromise;
  refreshPromise = (async () => {
    try {
      const refreshToken = await getToken('refresh_token');
      if (!refreshToken) return null;
      const { data } = await axios.post(
        `${currentApiBaseUrl}/auth/refresh`,
        { refreshToken },
        { timeout: 10000 }
      );
      await saveToken('access_token', data.accessToken);
      await saveToken('refresh_token', data.refreshToken);
      return data.accessToken as string;
    } catch {
      await deleteToken('access_token');
      await deleteToken('refresh_token');
      onAuthExpiredCallback?.();
      return null;
    } finally {
      refreshPromise = null;
    }
  })();
  return refreshPromise;
}

api.interceptors.response.use(
  (res) => res,
  async (err) => {
    const original = err.config as RetryableConfig | undefined;
    if (
      err.response?.status === 401 &&
      original &&
      !original._retry &&
      !original.url?.includes('/auth/login') &&
      !original.url?.includes('/auth/register') &&
      !original.url?.includes('/auth/refresh')
    ) {
      original._retry = true;
      const nextToken = await tryRefreshAccessToken();
      if (nextToken) {
        original.headers = {
          ...(original.headers || {}),
          Authorization: `Bearer ${nextToken}`,
        };
        return api(original);
      }
    }
    return Promise.reject(err);
  }
);

export const formatVnd = (amount?: number | null) =>
  `${Math.round(amount || 0).toLocaleString('vi-VN')}đ`;

export const formatDate = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleDateString('vi-VN') : '—';

export const formatDateTime = (iso?: string | null) =>
  iso
    ? new Date(iso).toLocaleString('vi-VN', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '—';
