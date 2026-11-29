import { Platform, PermissionsAndroid } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  getMessaging,
  getToken,
  requestPermission as requestFirebasePermission,
  onTokenRefresh,
  onMessage,
  onNotificationOpenedApp,
  getInitialNotification,
  type RemoteMessage,
} from '@react-native-firebase/messaging';
import Toast from 'react-native-toast-message';
import apiClient from './api';

const FCM_TOKEN_STORAGE_KEY = '@chaiflow_fcm_token';

export interface DeviceTokenPayload {
  token: string;
  platform: 'android' | 'ios' | 'web';
}

export type NotificationNavigationHandler = (screen: string, params?: Record<string, any>) => void;

class NotificationService {
  private navigationHandler: NotificationNavigationHandler | null = null;
  private unsubscribeTokenRefresh: (() => void) | null = null;
  private unsubscribeOnMessage: (() => void) | null = null;
  private unsubscribeOnNotificationOpened: (() => void) | null = null;

  /**
   * Set global navigation callback from NavigationContainer ref or top-level component
   */
  setNavigationHandler(handler: NotificationNavigationHandler) {
    this.navigationHandler = handler;
  }

  /**
   * Request system notification permission (Android 13+ POST_NOTIFICATIONS & iOS)
   */
  async requestPermission(): Promise<boolean> {
    try {
      if (Platform.OS === 'android') {
        if (Platform.Version >= 33) {
          const granted = await PermissionsAndroid.request(
            PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
            {
              title: 'Basant Foods Order Notifications',
              message:
                'Allow Basant Foods to alert you when order statuses change or deliveries are assigned.',
              buttonPositive: 'Allow',
              buttonNegative: 'Deny',
            },
          );
          return granted === PermissionsAndroid.RESULTS.GRANTED;
        }
        return true;
      }

      // iOS permission request via Firebase Messaging
      const messagingInstance = getMessaging();
      const authStatus = await requestFirebasePermission(messagingInstance);
      return authStatus === 1 || authStatus === 2; // Authorized or Provisional
    } catch {
      return false;
    }
  }

  /**
   * Get device FCM registration token
   */
  async getFCMToken(): Promise<string | null> {
    try {
      const messagingInstance = getMessaging();
      return await getToken(messagingInstance);
    } catch (e) {
      console.warn('[FCM] Error obtaining FCM token:', e);
      return null;
    }
  }

  /**
   * Register or update FCM device token with the Django backend
   */
  async registerDeviceToken(fcmToken?: string): Promise<void> {
    const token = fcmToken || (await this.getFCMToken());
    if (!token) return;

    // Only register if user is currently authenticated
    const authToken = await apiClient.getAccessToken();
    if (!authToken) return;

    try {
      await apiClient.post('/notifications/devices/', {
        token,
        platform: Platform.OS === 'ios' ? 'ios' : 'android',
      });
      await AsyncStorage.setItem(FCM_TOKEN_STORAGE_KEY, token);
    } catch {
      // Ignored if offline or non-blocking
    }
  }

  /**
   * Deactivate device token on logout
   */
  async deactivateDeviceToken(): Promise<void> {
    try {
      const storedToken =
        (await AsyncStorage.getItem(FCM_TOKEN_STORAGE_KEY)) ||
        (await this.getFCMToken());

      if (storedToken) {
        const authToken = await apiClient.getAccessToken();
        if (authToken) {
          await apiClient.post('/notifications/devices/deactivate/', {
            token: storedToken,
          });
        }
        await AsyncStorage.removeItem(FCM_TOKEN_STORAGE_KEY);
      }
    } catch {
      // Ignored on logout
    }
  }

  /**
   * Parse notification payload and return target navigation screen & params
   */
  getNavigationTarget(
    data: Record<string, any>,
  ): { screen: string; params?: any } | null {
    if (!data) return null;

    const notifType = data.type;
    if (notifType === 'new_order' || notifType === 'order_status') {
      return {
        screen: 'Orders',
        params: { orderId: data.order_id },
      };
    }
    if (notifType === 'delivery_completed') {
      return {
        screen: 'Orders',
        params: { orderId: data.order_id, deliveryId: data.delivery_id },
      };
    }
    if (notifType === 'delivery_assigned') {
      return {
        screen: 'OrderDetails',
        params: {
          deliveryId: data.delivery_id,
          orderId: data.order_id,
          order: { id: data.order_id, delivery_id: data.delivery_id },
        },
      };
    }
    if (notifType === 'payment_received') {
      return {
        screen: 'Invoices',
        params: { paymentId: data.payment_id },
      };
    }
    if (notifType === 'invoice_generated') {
      return {
        screen: 'InvoiceDetail',
        params: { invoiceId: data.invoice_id },
      };
    }
    if (notifType === 'delivery_reassigned' || notifType === 'delivery_cancelled') {
      return {
        screen: 'Orders',
        params: {
          orderId: data.order_id,
          deliveryId: data.delivery_id,
        },
      };
    }
    if (notifType === 'daily_business_reminder') {
      // Navigation routing based on primary category or screen parameter
      // Options: Pending Payments -> 'PendingPayments', Partial Payments -> 'Invoices', Draft Bills -> 'QuickBilling' (with draft bills modal)
      const targetScreen = data.screen || 'PendingPayments';
      const category = data.category;

      if (category === 'draft_bills' || targetScreen === 'QuickBilling') {
        return {
          screen: 'QuickBilling',
          params: { openDraftsModal: true },
        };
      }
      if (category === 'partial_payments' || targetScreen === 'Invoices') {
        return {
          screen: 'Invoices',
          params: { filter: 'partially_paid' },
        };
      }
      return {
        screen: 'PendingPayments',
        params: { filter: 'unpaid' },
      };
    }
    return null;
  }

  /**
   * Start lifecycle listeners (token refresh, foreground messages, tap handling)
   */
  initializeListeners(navHandler?: NotificationNavigationHandler): () => void {
    if (navHandler) {
      this.navigationHandler = navHandler;
    }

    const messagingInstance = getMessaging();

    // 1. Listen for Token Refreshes
    this.unsubscribeTokenRefresh = onTokenRefresh(
      messagingInstance,
      async (newToken: string) => {
        await this.registerDeviceToken(newToken);
      },
    );

    // 2. Foreground Message Listener: Show Toast and prevent duplicate sound/dialog
    this.unsubscribeOnMessage = onMessage(
      messagingInstance,
      async (remoteMessage: RemoteMessage) => {
        const title =
          remoteMessage.notification?.title ||
          remoteMessage.data?.title ||
          'Basant Foods Update';
        const body =
          remoteMessage.notification?.body ||
          remoteMessage.data?.body ||
          'You have a new update.';

        Toast.show({
          type: 'info',
          text1: String(title),
          text2: String(body),
          onPress: () => {
            Toast.hide();
            if (remoteMessage.data) {
              const target = this.getNavigationTarget(remoteMessage.data);
              if (target && this.navigationHandler) {
                this.navigationHandler(target.screen, target.params);
              }
            }
          },
        });
      },
    );

    // 3. Notification opened from Background
    this.unsubscribeOnNotificationOpened = onNotificationOpenedApp(
      messagingInstance,
      (remoteMessage: RemoteMessage) => {
        if (remoteMessage.data) {
          const target = this.getNavigationTarget(remoteMessage.data);
          if (target && this.navigationHandler) {
            this.navigationHandler(target.screen, target.params);
          }
        }
      },
    );

    // 4. Notification opened from Terminated State
    getInitialNotification(messagingInstance)
      .then((remoteMessage: RemoteMessage | null) => {
        if (remoteMessage?.data) {
          const target = this.getNavigationTarget(remoteMessage.data);
          if (target && this.navigationHandler) {
            this.navigationHandler(target.screen, target.params);
          }
        }
      })
      .catch(() => {});

    // Return cleanup function
    return () => {
      if (this.unsubscribeTokenRefresh) this.unsubscribeTokenRefresh();
      if (this.unsubscribeOnMessage) this.unsubscribeOnMessage();
      if (this.unsubscribeOnNotificationOpened)
        this.unsubscribeOnNotificationOpened();
    };
  }

  // Compatibility methods for AppContext notification state management
  async getNotifications(initialData?: any[]): Promise<any[]> {
    try {
      const logs = await apiClient.get<any[]>('/notifications/history/');
      if (Array.isArray(logs)) {
        return logs.map((item: any) => {
          let timeDisplay = 'Just now';
          if (item.created_at) {
            try {
              const diffMs = Date.now() - new Date(item.created_at).getTime();
              const diffMins = Math.floor(diffMs / 60000);
              if (diffMins < 1) timeDisplay = 'Just now';
              else if (diffMins < 60) timeDisplay = `${diffMins}m ago`;
              else {
                const diffHours = Math.floor(diffMins / 60);
                if (diffHours < 24) timeDisplay = `${diffHours}h ago`;
                else timeDisplay = new Date(item.created_at).toLocaleDateString();
              }
            } catch {
              timeDisplay = 'Recently';
            }
          }
          return {
            id: String(item.id),
            title: item.title,
            message: item.body,
            time: timeDisplay,
            type: item.data_payload?.type || (item.target_role === 'delivery' ? 'order' : 'system'),
            isRead: Boolean(item.is_read),
            data: item.data_payload || {},
          };
        });
      }
    } catch (e) {
      console.log('[NotificationService] Fetching history fallback:', e);
    }
    return apiClient.get<any[]>('/notifications', initialData || []);
  }

  async addNotification(item: {
    title: string;
    message: string;
    type: string;
    data?: any;
  }): Promise<any> {
    const newNotif = {
      ...item,
      id: `notif-${Date.now()}`,
      time: 'Just now',
      isRead: false,
    };
    return apiClient.post<any>('/notifications', item, newNotif);
  }

  async markAllAsRead(): Promise<{ success: boolean }> {
    try {
      await apiClient.post('/notifications/history/mark_all_read/', {});
    } catch {
      await apiClient.put('/notifications/mark-read', {}, { success: true }).catch(() => ({}));
    }
    return { success: true };
  }

  async markAsRead(id: string): Promise<{ success: boolean }> {
    if (/^\d+$/.test(id)) {
      try {
        await apiClient.post(`/notifications/history/${id}/mark_read/`, {});
      } catch {}
    }
    return { success: true };
  }

  async deleteNotification(id: string): Promise<{ success: boolean }> {
    // If id is numeric (backend NotificationLog id), call authenticated backend endpoint
    if (/^\d+$/.test(id)) {
      try {
        await apiClient.delete(`/notifications/history/${id}/`);
        return { success: true };
      } catch (err) {
        console.log('Failed to delete notification from backend:', err);
        throw err;
      }
    }
    // For local mock ids (e.g. notif-1234, n-1234), fallback to client-level deletion
    return apiClient.delete(`/notifications/${id}`, { success: true }).catch(() => ({ success: true }));
  }

  async clearAll(): Promise<{ success: boolean }> {
    try {
      await apiClient.post('/notifications/history/clear-all/', {});
    } catch {
      // Fallback to compatibility endpoint
      await apiClient.delete('/notifications', { success: true }).catch(() => ({}));
    }
    return { success: true };
  }
}

export const notificationService = new NotificationService();
export default notificationService;
