export interface PushNotificationItem {
  id: number;
  title: string;
  body: string;
  type: string;
  targetAudience: string;
  targetPhone?: string | null;
  targetBranchId?: number | null;
  actionUrl?: string | null;
  isRead: boolean;
  createdAt: string;
}

const PUSH_PREF_KEY = 'wm_push_enabled';
const INCOMING_PUSH_EVENT = 'winmart:incoming-push';

let swRegistrationPromise: Promise<ServiceWorkerRegistration | null> | null = null;

export function registerNotificationServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return Promise.resolve(null);
  }
  if (!swRegistrationPromise) {
    swRegistrationPromise = navigator.serviceWorker
      .register('/sw.js')
      .then((reg) => reg)
      .catch(() => null);
  }
  return swRegistrationPromise;
}

export function getBrowserPushPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export function isPushEnabledLocally(): boolean {
  try {
    const perm = getBrowserPushPermission();
    if (perm !== 'granted') return false;
    return localStorage.getItem(PUSH_PREF_KEY) !== 'false';
  } catch {
    return false;
  }
}

export function setPushEnabledLocally(enabled: boolean): void {
  try {
    localStorage.setItem(PUSH_PREF_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage errors
  }
}

export async function requestBrowserPushPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  await registerNotificationServiceWorker();
  const result = await Notification.requestPermission();
  if (result === 'granted') {
    setPushEnabledLocally(true);
  }
  return result;
}

function playNotificationChime(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1174.66, ctx.currentTime + 0.08);
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.24);
    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 350);
  } catch {
    // Browser autoplay policies may block sound before interaction
  }
}

export async function triggerBrowserPushNotification(payload: {
  title: string;
  body: string;
  tag?: string;
  url?: string;
}): Promise<void> {
  if (!isPushEnabledLocally()) return;

  playNotificationChime();

  try {
    if ('serviceWorker' in navigator) {
      const reg = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 1200)),
      ]);
      if (reg && 'showNotification' in reg) {
        await reg.showNotification(payload.title, {
          body: payload.body,
          tag: payload.tag || `winmart-${Date.now()}`,
          data: { url: payload.url || '/customer' },
        });
        return;
      }
    }

    if ('Notification' in window && Notification.permission === 'granted') {
      const notif = new Notification(payload.title, {
        body: payload.body,
        tag: payload.tag || `winmart-${Date.now()}`,
      });
      notif.onclick = () => {
        window.focus();
        notif.close();
      };
    }
  } catch {
    // Ignore notification API errors on restricted browsers
  }
}

export function dispatchIncomingPushEvent(item: PushNotificationItem): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<PushNotificationItem>(INCOMING_PUSH_EVENT, { detail: item }));
}

export function subscribeIncomingPushEvent(
  handler: (item: PushNotificationItem) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const listener = (ev: Event) => {
    const custom = ev as CustomEvent<PushNotificationItem>;
    if (custom.detail) {
      handler(custom.detail);
    }
  };
  window.addEventListener(INCOMING_PUSH_EVENT, listener);
  return () => window.removeEventListener(INCOMING_PUSH_EVENT, listener);
}
