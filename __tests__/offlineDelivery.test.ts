// Offline delivery queue: work done without internet must never be lost or burned.
const store: Record<string, string> = {};
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: async (k: string) => store[k] ?? null,
  setItem: async (k: string, v: string) => {
    store[k] = v;
  },
  removeItem: async (k: string) => {
    delete store[k];
  },
}));

const mockServer: Record<string, any> = {};
let mockOnline = true;
const mockNetErr = () => new TypeError('Network request failed');
jest.mock('../src/services/delivery.service', () => ({
  __esModule: true,
  default: {
    getDeliveries: jest.fn(async () => {
      if (!mockOnline) throw mockNetErr();
      return Object.values(mockServer);
    }),
    getDeliveryById: jest.fn(async (id: number) => {
      if (!mockOnline) throw mockNetErr();
      return mockServer[id];
    }),
    updateStatus: jest.fn(async (id: number, status: string) => {
      if (!mockOnline) throw mockNetErr();
      mockServer[id] = { ...mockServer[id], status };
      return mockServer[id];
    }),
    recordDeliveredQuantities: jest.fn(async () => {
      if (!mockOnline) throw mockNetErr();
      return [];
    }),
  },
}));
jest.mock('../src/services/api', () => ({
  __esModule: true,
  default: { getAccessToken: async () => 'token' },
}));

import svc from '../src/services/offlineDelivery.service';
import deliveryService from '../src/services/delivery.service';
import { STORAGE_KEYS } from '../src/constants/api.config';

// The service starts a 30s auto-sync interval on import; stop it so Jest can exit.
afterAll(() => clearInterval((svc as any).syncIntervalTimer));

beforeEach(() => {
  Object.keys(store).forEach(k => delete store[k]);
  Object.keys(mockServer).forEach(k => delete mockServer[k]);
  mockServer[1] = { id: 1, status: 'assigned' };
  store[STORAGE_KEYS.USER_PROFILE] = JSON.stringify({ id: 7 });
  mockOnline = true;
});

const deliver = () =>
  svc.runOrQueue(1, 'SUBMIT_QUANTITIES', { status: 'delivered' }, () =>
    deliveryService.updateStatus(1, 'delivered'),
  );

test('offline: list opens from cache and shows the queued delivery as delivered', async () => {
  await svc.getDeliveries(); // cache while mockOnline
  mockOnline = false;
  expect(await deliver()).toEqual({ queued: true });
  const list: any = await svc.getDeliveries();
  expect(list[0]).toMatchObject({
    id: 1,
    status: 'delivered',
    pendingSync: true,
  });
  expect(svc.isOffline).toBe(true);
});

test('staying offline through many sync attempts does not use up retries', async () => {
  mockOnline = false;
  await deliver();
  for (let i = 0; i < 10; i++) await svc.syncQueue();
  const [action] = await svc.getQueue();
  expect(action).toMatchObject({ syncStatus: 'PENDING_SYNC', retryCount: 0 });

  mockOnline = true;
  await svc.syncQueue();
  expect(mockServer[1].status).toBe('delivered');
  expect(await svc.getPendingCount()).toBe(0);
});

test("another partner's queued work waits for them instead of being dropped", async () => {
  mockOnline = false;
  await deliver(); // queued by partner 7
  store[STORAGE_KEYS.USER_PROFILE] = JSON.stringify({ id: 99 }); // someone else logs in
  mockOnline = true;
  await svc.syncQueue();
  expect(mockServer[1].status).toBe('assigned');
  expect((await svc.getQueue())[0].syncStatus).toBe('PENDING_SYNC');

  store[STORAGE_KEYS.USER_PROFILE] = JSON.stringify({ id: 7 }); // owner returns
  await svc.syncQueue();
  expect(mockServer[1].status).toBe('delivered');
});

test('mockServer rejections are shown to the user, not silently queued', async () => {
  const rejected = Object.assign(new Error('Invalid status'), { status: 400 });
  await expect(
    svc.runOrQueue(1, 'PICKUP', {}, () => Promise.reject(rejected)),
  ).rejects.toBe(rejected);
  expect(await svc.getQueue()).toEqual([]);
});
