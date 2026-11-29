import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, AppStateStatus } from 'react-native';
import deliveryService, { BackendDelivery, PaginatedResponse } from './delivery.service';
import apiClient from './api';
import { STORAGE_KEYS } from '../constants/api.config';

export type OfflineActionType =
  | 'ACCEPT_TASK'
  | 'PICKUP'
  | 'ON_THE_WAY'
  | 'SUBMIT_QUANTITIES'
  | 'FAIL_DELIVERY';

export type SyncStatus =
  | 'PENDING_SYNC'
  | 'SYNCING'
  | 'SYNCED'
  | 'SYNC_FAILED'
  | 'NEEDS_REVIEW';

export interface OfflineActionPayload {
  status?: BackendDelivery['status'];
  notes?: string;
  items?: Array<{ product_id: number; delivered_quantity: number; discrepancy_notes?: string }>;
}

export interface QueuedDeliveryAction {
  actionId: string;
  deliveryId: number | string;
  partnerId: string | number; // Authenticated partner who created this action
  actionType: OfflineActionType;
  payload: OfflineActionPayload;
  createdAt: string; // ISO
  retryCount: number;
  syncStatus: SyncStatus;
  errorMessage?: string;
}

const OFFLINE_ACTIONS_STORAGE_KEY = '@chaiflow_delivery_offline_actions';
export const DELIVERY_CACHE_STORAGE_KEY = '@chaiflow_delivery_cache';
const MAX_RETRIES = 5;

/** Status a queued action will put the delivery in once synced (shown in the UI meanwhile). */
const ACTION_RESULT_STATUS: Record<OfflineActionType, BackendDelivery['status']> = {
  ACCEPT_TASK: 'accepted',
  PICKUP: 'picked_up',
  ON_THE_WAY: 'on_the_way',
  SUBMIT_QUANTITIES: 'delivered',
  FAIL_DELIVERY: 'failed',
};

export type DeliveryWithSync = BackendDelivery & { pendingSync?: boolean };
type DeliveryList = DeliveryWithSync[] | PaginatedResponse<DeliveryWithSync>;
interface DeliveryCache {
  list?: DeliveryList;
  byId: Record<string, DeliveryWithSync>;
}

const isActive = (a: QueuedDeliveryAction) =>
  a.syncStatus === 'PENDING_SYNC' || a.syncStatus === 'SYNCING';

// Listeners for UI notification on sync state change
type SyncListener = (queue: QueuedDeliveryAction[]) => void;
const syncListeners: Set<SyncListener> = new Set();

class OfflineDeliveryService {
  private isSyncing = false;
  /** True after the last request failed for lack of network; cleared by the next success. */
  isOffline = false;
  private appStateSubscription: any = null;
  private syncIntervalTimer: any = null;

  constructor() {
    this.initAppStateAndReachability();
  }

  /**
   * Monitor AppState transitions (e.g. background to active foreground)
   * to automatically attempt synchronizing pending offline actions.
   */
  private initAppStateAndReachability() {
    try {
      this.appStateSubscription = AppState.addEventListener(
        'change',
        (nextAppState: AppStateStatus) => {
          if (nextAppState === 'active') {
            console.log('[OfflineDeliveryService] App became active; checking pending queue...');
            this.syncQueue().catch(err => {
              console.log('[OfflineDeliveryService] Foreground auto-sync attempt finished:', err?.message || err);
            });
          }
        }
      );

      // Periodic check if there are pending actions in queue
      this.syncIntervalTimer = setInterval(() => {
        this.getQueue().then(queue => {
          const pending = queue.filter(isActive);
          if (pending.length > 0 && !this.isSyncing) {
            this.syncQueue().catch(() => {});
          }
        });
      }, 30000);
    } catch (err) {
      console.log('[OfflineDeliveryService] Failed to initialize AppState listener:', err);
    }
  }

  /**
   * Helper to determine if an error is a genuine network/connectivity outage
   * vs a server-side HTTP rejection (400, 401, 403, 404, 500, etc.)
   */
  isNetworkOutageError(error: any): boolean {
    if (!error) return false;
    if (error.code === 'TIMEOUT' || error.code === 'TIMEOUT_UNKNOWN_RESULT') return true;
    const status = error.status || error.statusCode || error.response?.status;
    // Explicit HTTP responses from the backend mean the device IS online and reaching the server
    if (typeof status === 'number' && status >= 400 && status < 600) {
      return false;
    }
    const msg = (error.message || '').toLowerCase();
    if (
      msg.includes('network request failed') ||
      msg.includes('failed to fetch') ||
      msg.includes('network error') ||
      msg.includes('timed out') ||
      msg.includes('timeout') ||
      msg.includes('connection refused') ||
      msg.includes('aborted')
    ) {
      return true;
    }
    // If no HTTP status is present and it is a TypeError (fetch network drop)
    if (error.name === 'TypeError') {
      return true;
    }
    return false;
  }

  /**
   * Subscribe to queue changes
   */
  subscribe(listener: SyncListener): () => void {
    syncListeners.add(listener);
    return () => syncListeners.delete(listener);
  }

  private setOffline(offline: boolean) {
    if (this.isOffline === offline) return;
    this.isOffline = offline;
    this.getQueue().then(q => this.notify(q));
  }

  private notify(queue: QueuedDeliveryAction[]) {
    syncListeners.forEach(listener => {
      try {
        listener(queue);
      } catch (err) {
        console.log('[OfflineDeliveryService] Listener error:', err);
      }
    });
  }

  /**
   * Get currently active user profile from storage with robust field checking
   */
  async getCurrentPartnerId(): Promise<string | number | null> {
    try {
      const stored = await AsyncStorage.getItem(STORAGE_KEYS.USER_PROFILE);
      if (stored) {
        const parsed = JSON.parse(stored);
        const pid = parsed.id || parsed.user_id || parsed.phone || parsed.username || null;
        if (pid) return pid;
      }
    } catch {
      // Fallback
    }
    return null;
  }

  /**
   * Check if action's partner matches current user
   */
  isPartnerMatch(actionPartnerId: string | number, currentPartnerId: string | number | null, userProfileRaw?: any): boolean {
    if (!currentPartnerId) return true; // If no profile loaded yet, don't lock out
    const actStr = String(actionPartnerId).toLowerCase();
    const curStr = String(currentPartnerId).toLowerCase();
    if (actStr === curStr || actStr === 'current_user') return true;

    if (userProfileRaw) {
      if (userProfileRaw.id && String(userProfileRaw.id) === actStr) return true;
      if (userProfileRaw.phone && String(userProfileRaw.phone) === actStr) return true;
      if (userProfileRaw.username && String(userProfileRaw.username).toLowerCase() === actStr) return true;
    }
    return false;
  }

  /**
   * Load entire action queue from AsyncStorage
   */
  async getQueue(): Promise<QueuedDeliveryAction[]> {
    try {
      const raw = await AsyncStorage.getItem(OFFLINE_ACTIONS_STORAGE_KEY);
      if (!raw) return [];
      return JSON.parse(raw);
    } catch (err) {
      console.log('[OfflineDeliveryService] Failed to load queue:', err);
      return [];
    }
  }

  /**
   * Save queue to AsyncStorage and notify subscribers
   */
  private async saveQueue(queue: QueuedDeliveryAction[]): Promise<void> {
    try {
      await AsyncStorage.setItem(OFFLINE_ACTIONS_STORAGE_KEY, JSON.stringify(queue));
      this.notify(queue);
    } catch (err) {
      console.log('[OfflineDeliveryService] Failed to save queue:', err);
    }
  }

  /**
   * Get sync status of a specific delivery
   */
  async getDeliverySyncStatus(deliveryId: number | string): Promise<{
    syncStatus: SyncStatus | null;
    pendingActions: QueuedDeliveryAction[];
    latestAction?: QueuedDeliveryAction;
  }> {
    const queue = await this.getQueue();
    const dIdStr = String(deliveryId);
    const pendingActions = queue.filter(
      a => String(a.deliveryId) === dIdStr && a.syncStatus !== 'SYNCED'
    );

    if (pendingActions.length === 0) {
      return { syncStatus: null, pendingActions: [] };
    }

    // Determine aggregate sync state
    const hasFailed = pendingActions.some(a => a.syncStatus === 'SYNC_FAILED');
    const hasNeedsReview = pendingActions.some(a => a.syncStatus === 'NEEDS_REVIEW');
    const hasSyncing = pendingActions.some(a => a.syncStatus === 'SYNCING');

    let syncStatus: SyncStatus = 'PENDING_SYNC';
    if (hasNeedsReview) syncStatus = 'NEEDS_REVIEW';
    else if (hasFailed) syncStatus = 'SYNC_FAILED';
    else if (hasSyncing) syncStatus = 'SYNCING';

    return {
      syncStatus,
      pendingActions,
      latestAction: pendingActions[pendingActions.length - 1],
    };
  }

  /**
   * Enqueue a new delivery operational action when offline or network fails
   */
  async enqueueAction(
    deliveryId: number | string,
    actionType: OfflineActionType,
    payload: OfflineActionPayload
  ): Promise<QueuedDeliveryAction> {
    const partnerId = (await this.getCurrentPartnerId()) || 'current_user';
    const queue = await this.getQueue();

    // Check for identical pending action to prevent rapid duplicate taps
    const existingIndex = queue.findIndex(
      a =>
        String(a.deliveryId) === String(deliveryId) &&
        a.actionType === actionType &&
        a.syncStatus === 'PENDING_SYNC'
    );

    if (existingIndex >= 0) {
      // Update payload of existing pending action
      queue[existingIndex].payload = payload;
      queue[existingIndex].partnerId = partnerId;
      queue[existingIndex].createdAt = new Date().toISOString();
      await this.saveQueue(queue);
      return queue[existingIndex];
    }

    const newAction: QueuedDeliveryAction = {
      actionId: `action_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
      deliveryId,
      partnerId,
      actionType,
      payload,
      createdAt: new Date().toISOString(),
      retryCount: 0,
      syncStatus: 'PENDING_SYNC',
    };

    queue.push(newAction);
    await this.saveQueue(queue);
    console.log(`[OfflineDeliveryService] Enqueued ${actionType} for delivery #${deliveryId}`);
    return newAction;
  }

  /**
   * Synchronize queued actions with backend
   * Validates partner isolation, chronological order, and server state.
   */
  async syncQueue(): Promise<{
    processed: number;
    succeeded: number;
    failed: number;
    skipped: number;
  }> {
    if (this.isSyncing) {
      console.log('[OfflineDeliveryService] Sync already in progress, skipping duplicate cycle.');
      return { processed: 0, succeeded: 0, failed: 0, skipped: 0 };
    }

    let userProfileRaw: any = null;
    try {
      const stored = await AsyncStorage.getItem(STORAGE_KEYS.USER_PROFILE);
      if (stored) userProfileRaw = JSON.parse(stored);
    } catch {}

    const currentPartnerId = await this.getCurrentPartnerId();
    // Logged out: nothing can sync. Keep the queue so the partner's work is sent after they log back in.
    if (!currentPartnerId || !(await apiClient.getAccessToken())) {
      return { processed: 0, succeeded: 0, failed: 0, skipped: 0 };
    }

    this.isSyncing = true;
    let processed = 0;
    let succeeded = 0;
    let failed = 0;
    let skipped = 0;

    try {
      const queue = await this.getQueue();
      if (queue.length === 0) {
        return { processed, succeeded, failed, skipped };
      }

      // Sort chronologically ascending
      queue.sort(
        (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      );

      for (let i = 0; i < queue.length; i++) {
        const item = queue[i];

        // 1. Only pending work (SYNCING = interrupted by an app kill). Review/failed items wait for a manual retry.
        if (!isActive(item)) continue;

        // 2. Partner Isolation Security Rule:
        // Validate with robust profile matching
        if (!this.isPartnerMatch(item.partnerId, currentPartnerId, userProfileRaw)) {
          // Another partner's work on a shared phone: leave it queued until that partner logs in again.
          skipped++;
          continue;
        }

        // 3. Max retry limit guard
        if (item.retryCount >= MAX_RETRIES) {
          item.syncStatus = 'NEEDS_REVIEW';
          item.errorMessage = 'Exceeded maximum retry limit.';
          skipped++;
          continue;
        }

        processed++;
        item.syncStatus = 'SYNCING';
        await this.saveQueue(queue);

        try {
          // Fetch current backend state of the delivery to avoid replaying stale actions
          let currentDelivery: BackendDelivery | null = null;
          try {
            currentDelivery = await deliveryService.getDeliveryById(item.deliveryId);
          } catch (fetchErr: any) {
            // Check HTTP status code
            if (fetchErr?.status === 404 || fetchErr?.message?.includes('404')) {
              item.syncStatus = 'SYNC_FAILED';
              item.errorMessage = 'Delivery record no longer exists on server.';
              failed++;
              continue;
            } else if (fetchErr?.status === 403 || fetchErr?.message?.includes('403')) {
              item.syncStatus = 'NEEDS_REVIEW';
              item.errorMessage = 'Permission denied for this delivery.';
              failed++;
              continue;
            } else {
              // Network connectivity likely dropped
              throw fetchErr;
            }
          }

          // If delivery reached terminal status, discard stale non-terminal actions
          if (
            currentDelivery &&
            (currentDelivery.status === 'delivered' || currentDelivery.status === 'failed') &&
            item.actionType !== 'SUBMIT_QUANTITIES'
          ) {
            console.log(
              `[OfflineDeliveryService] Delivery #${item.deliveryId} is already in terminal state '${currentDelivery.status}'. Marking action ${item.actionType} as SYNCED.`
            );
            item.syncStatus = 'SYNCED';
            succeeded++;
            continue;
          }

          // Replay action based on type
          switch (item.actionType) {
            case 'ACCEPT_TASK': {
              if (currentDelivery && currentDelivery.status !== 'assigned') {
                // Already accepted or progressed
                item.syncStatus = 'SYNCED';
              } else {
                await deliveryService.updateStatus(item.deliveryId, 'accepted');
                item.syncStatus = 'SYNCED';
              }
              succeeded++;
              break;
            }

            case 'PICKUP': {
              if (currentDelivery && ['picked_up', 'on_the_way', 'delivered'].includes(currentDelivery.status)) {
                item.syncStatus = 'SYNCED';
              } else {
                await deliveryService.updateStatus(item.deliveryId, 'picked_up', item.payload.notes);
                item.syncStatus = 'SYNCED';
              }
              succeeded++;
              break;
            }

            case 'ON_THE_WAY': {
              if (currentDelivery && ['on_the_way', 'delivered'].includes(currentDelivery.status)) {
                item.syncStatus = 'SYNCED';
              } else {
                await deliveryService.updateStatus(item.deliveryId, 'on_the_way', item.payload.notes);
                item.syncStatus = 'SYNCED';
              }
              succeeded++;
              break;
            }

            case 'SUBMIT_QUANTITIES': {
              // 1. Submit reconciled delivered items
              if (item.payload.items && item.payload.items.length > 0) {
                await deliveryService.recordDeliveredQuantities(
                  item.deliveryId,
                  item.payload.items
                );
              }
              // 2. Mark delivered on backend (or if already delivered, consider synced)
              if (currentDelivery?.status !== 'delivered') {
                await deliveryService.updateStatus(
                  item.deliveryId,
                  'delivered',
                  item.payload.notes
                );
              }
              item.syncStatus = 'SYNCED';
              succeeded++;
              break;
            }

            case 'FAIL_DELIVERY': {
              if (currentDelivery?.status === 'failed') {
                item.syncStatus = 'SYNCED';
              } else {
                await deliveryService.updateStatus(
                  item.deliveryId,
                  'failed',
                  item.payload.notes
                );
              }
              item.syncStatus = 'SYNCED';
              succeeded++;
              break;
            }

            default:
              item.syncStatus = 'NEEDS_REVIEW';
              item.errorMessage = `Unknown action type: ${item.actionType}`;
              skipped++;
          }
        } catch (execErr: any) {
          console.log(`[OfflineDeliveryService] Error executing action ${item.actionId}:`, execErr);
          // Being offline is not the action's fault: only real server rejections use up retries.
          if (this.isNetworkOutageError(execErr)) {
            item.syncStatus = 'PENDING_SYNC';
            failed++;
            this.setOffline(true);
            break;
          }
          item.retryCount += 1;

          // Differentiate network error vs 4xx validation rejection
          const statusCode = execErr?.status || execErr?.statusCode;
          const msg = execErr?.message || '';

          if (statusCode === 400 || statusCode === 409 || msg.includes('400') || msg.includes('Invalid status')) {
            // Check if backend already has this status or further
            try {
              const latest = await deliveryService.getDeliveryById(item.deliveryId);
              if (latest && item.payload.status && latest.status === item.payload.status) {
                item.syncStatus = 'SYNCED';
                succeeded++;
                continue;
              }
            } catch {}

            item.syncStatus = 'NEEDS_REVIEW';
            item.errorMessage = msg || 'Server rejected status transition.';
            failed++;
          } else if (statusCode === 403 || msg.includes('403') || msg.includes('permission')) {
            item.syncStatus = 'NEEDS_REVIEW';
            item.errorMessage = 'Delivery is no longer assigned to your account.';
            failed++;
          } else if (statusCode === 404 || msg.includes('404')) {
            item.syncStatus = 'SYNC_FAILED';
            item.errorMessage = 'Delivery record not found on server.';
            failed++;
          } else {
            // General network / timeout failure: keep as PENDING_SYNC for next retry
            item.syncStatus = 'PENDING_SYNC';
            failed++;
            // Stop executing remaining actions to preserve ordering
            break;
          }
        }
      }

      if (succeeded > 0) this.setOffline(false);

      // Clean up successfully synced actions to keep storage lightweight
      const remainingQueue = queue.filter(item => item.syncStatus !== 'SYNCED');
      await this.saveQueue(remainingQueue);

      return { processed, succeeded, failed, skipped };
    } finally {
      this.isSyncing = false;
    }
  }

  /** Number of actions on this phone still waiting to reach the server. */
  async getPendingCount(): Promise<number> {
    const queue = await this.getQueue();
    return queue.filter(isActive).length;
  }

  /**
   * Run a delivery action online; if there is no network, save it on the phone and
   * send it later. Server rejections (4xx/5xx) still throw so the user sees them.
   */
  async runOrQueue<T>(
    deliveryId: number | string,
    actionType: OfflineActionType,
    payload: OfflineActionPayload,
    online: () => Promise<T>,
  ): Promise<{ queued: false; result: T } | { queued: true }> {
    try {
      const result = await online();
      this.setOffline(false);
      return { queued: false, result };
    } catch (err) {
      if (!this.isNetworkOutageError(err)) throw err;
      this.setOffline(true);
      await this.enqueueAction(deliveryId, actionType, payload);
      return { queued: true };
    }
  }

  /* ---------- Offline read cache (so the day's list opens without internet) ---------- */

  private async readCache(): Promise<DeliveryCache> {
    try {
      const raw = await AsyncStorage.getItem(DELIVERY_CACHE_STORAGE_KEY);
      return raw ? JSON.parse(raw) : { byId: {} };
    } catch {
      return { byId: {} };
    }
  }

  private async writeCache(update: (c: DeliveryCache) => void): Promise<void> {
    try {
      const cache = await this.readCache();
      update(cache);
      await AsyncStorage.setItem(DELIVERY_CACHE_STORAGE_KEY, JSON.stringify(cache));
    } catch (err) {
      console.log('[OfflineDeliveryService] Failed to write cache:', err);
    }
  }

  /** Overlay queued (not yet synced) actions so the UI shows what the partner already did. */
  private async applyPending<D extends BackendDelivery>(d: D): Promise<D & { pendingSync?: boolean }> {
    const queue = (await this.getQueue()).filter(isActive);
    const mine = queue.filter(a => String(a.deliveryId) === String(d.id));
    if (mine.length === 0) return d;
    const last = mine[mine.length - 1];
    return { ...d, status: ACTION_RESULT_STATUS[last.actionType], pendingSync: true };
  }

  private async applyPendingList(list: DeliveryList): Promise<DeliveryList> {
    if (Array.isArray(list)) return Promise.all(list.map(d => this.applyPending(d)));
    return { ...list, results: await Promise.all(list.results.map(d => this.applyPending(d))) };
  }

  /** Today's deliveries list: live when possible, last saved copy when offline. */
  async getDeliveries(): Promise<DeliveryList> {
    try {
      const live = await deliveryService.getDeliveries();
      this.setOffline(false);
      await this.writeCache(c => {
        c.list = live;
        (Array.isArray(live) ? live : live.results).forEach(d => (c.byId[String(d.id)] = d));
      });
      return this.applyPendingList(live);
    } catch (err) {
      if (!this.isNetworkOutageError(err)) throw err;
      this.setOffline(true);
      const cached = (await this.readCache()).list;
      if (!cached) throw err;
      return this.applyPendingList(cached);
    }
  }

  async getDeliveryById(id: number | string): Promise<DeliveryWithSync> {
    try {
      const live = await deliveryService.getDeliveryById(id);
      this.setOffline(false);
      await this.writeCache(c => {
        c.byId[String(id)] = live;
      });
      return this.applyPending(live);
    } catch (err) {
      if (!this.isNetworkOutageError(err)) throw err;
      this.setOffline(true);
      const cached = (await this.readCache()).byId[String(id)];
      if (!cached) throw err;
      return this.applyPending(cached);
    }
  }

  /** Remove cached delivery data (customer names, addresses) on logout. The action queue is kept. */
  async clearCache(): Promise<void> {
    await AsyncStorage.removeItem(DELIVERY_CACHE_STORAGE_KEY).catch(() => {});
  }

  /**
   * Retry a specific failed or needs_review action
   */
  async retryAction(actionId: string): Promise<boolean> {
    const queue = await this.getQueue();
    const action = queue.find(a => a.actionId === actionId);
    if (!action) return false;

    action.syncStatus = 'PENDING_SYNC';
    action.retryCount = 0;
    action.errorMessage = undefined;
    await this.saveQueue(queue);

    // Trigger sync cycle immediately
    this.syncQueue().catch(err => console.log('[OfflineDeliveryService] Retry sync failed:', err));
    return true;
  }
}

export const offlineDeliveryService = new OfflineDeliveryService();
export default offlineDeliveryService;

