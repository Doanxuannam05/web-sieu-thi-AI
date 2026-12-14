import { HubConnectionBuilder, LogLevel } from '@microsoft/signalr';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const HUB_URL = `${API_BASE.replace(/\/api\/?$/, '')}/hubs/realtime`;

export interface LoyaltyRealtimePayload {
  phoneNumber: string;
  pointsBalance: number;
  totalSpent: number;
  tier: string;
  pointsDelta: number;
  orderCode: string;
  channel: string;
  status: string;
  isPaid: boolean;
  message: string;
}

export interface RealtimeOptions {
  phoneNumber?: string | null;
  branchId?: number | null;
  role?: string | null;
  isAdmin?: boolean;
  onLoyaltyUpdated?: (payload: LoyaltyRealtimePayload) => void;
  onOrderCreated?: (order: any) => void;
  onOrderStatusUpdated?: (order: any) => void;
  onStockUpdated?: (payload: { branchId: number; orderCode: string }) => void;
  onReceiptUpdated?: (payload: any) => void;
  onPushNotification?: (payload: any) => void;
  onStatusChange?: (connected: boolean) => void;
}

export function createRealtimeConnection(options: RealtimeOptions): () => void {
  let disposed = false;
  let startPromise: Promise<void> | null = null;

  const connection = new HubConnectionBuilder()
    .withUrl(HUB_URL)
    .withAutomaticReconnect()
    .configureLogging(LogLevel.None)
    .build();

  if (options.onLoyaltyUpdated) {
    connection.on('LoyaltyUpdated', options.onLoyaltyUpdated);
  }
  if (options.onOrderCreated) {
    connection.on('OrderCreated', options.onOrderCreated);
  }
  if (options.onOrderStatusUpdated) {
    connection.on('OrderStatusUpdated', options.onOrderStatusUpdated);
  }
  if (options.onStockUpdated) {
    connection.on('StockUpdated', options.onStockUpdated);
  }
  if (options.onReceiptUpdated) {
    connection.on('ReceiptUpdated', options.onReceiptUpdated);
  }
  if (options.onPushNotification) {
    connection.on('PushNotification', options.onPushNotification);
  }

  const joinGroups = async () => {
    if (disposed) return;
    try {
      if (options.phoneNumber) {
        await connection.invoke('JoinPhoneGroup', options.phoneNumber);
      }
      if (options.branchId) {
        await connection.invoke('JoinBranchGroup', options.branchId);
        if (options.role === 'StoreManager' || options.role === 'Staff' || options.isAdmin) {
          await connection.invoke('JoinStaffBranchGroup', options.branchId);
        }
      }
      if (options.role) {
        await connection.invoke('JoinRoleGroup', options.role);
      }
      if (options.isAdmin) {
        await connection.invoke('JoinAdminGroup');
      }
    } catch {
      // Ignore group join errors during teardown/reconnect
    }
  };

  connection.onreconnected(async () => {
    options.onStatusChange?.(true);
    await joinGroups();
  });

  connection.onreconnecting(() => {
    options.onStatusChange?.(false);
  });

  connection.onclose(() => {
    options.onStatusChange?.(false);
  });

  // Defer start slightly so initial critical catalog/branch API requests complete first
  const startTimer = window.setTimeout(() => {
    if (disposed) return;
    startPromise = connection
      .start()
      .then(async () => {
        if (disposed) {
          await connection.stop().catch(() => {});
          return;
        }
        options.onStatusChange?.(true);
        await joinGroups();
      })
      .catch(() => {
        options.onStatusChange?.(false);
      });
  }, 1200);

  return () => {
    disposed = true;
    window.clearTimeout(startTimer);
    options.onStatusChange?.(false);
    if (startPromise) {
      startPromise.finally(() => {
        connection.stop().catch(() => {});
      });
    }
  };
}
