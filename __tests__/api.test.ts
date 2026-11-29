// Guards the API client behaviours that protect money/session paths.
const store: Record<string, string> = {};
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: async (k: string) => store[k] ?? null,
  setItem: async (k: string, v: string) => {
    store[k] = v;
  },
  setMany: async (e: Record<string, string>) => {
    Object.assign(store, e);
  },
  removeItem: async (k: string) => {
    delete store[k];
  },
  removeMany: async (ks: string[]) => {
    ks.forEach(k => delete store[k]);
  },
}));

import { apiClient } from '../src/services/api';
import { STORAGE_KEYS } from '../src/constants/api.config';

const res = (status: number, body: any = {}) =>
  ({
    status,
    ok: status >= 200 && status < 300,
    json: async () => body,
  } as Response);

beforeEach(() => {
  Object.keys(store).forEach(k => delete store[k]);
  store[STORAGE_KEYS.ACCESS_TOKEN] = 'old';
  store[STORAGE_KEYS.REFRESH_TOKEN] = 'refresh';
});

test('rejected refresh fails queued requests and fires onSessionExpired (no hang)', async () => {
  const expired = jest.fn();
  apiClient.onSessionExpired = expired;
  globalThis.fetch = jest.fn(async () => res(401)) as any;

  const results = await Promise.allSettled([
    apiClient.get('/a/'),
    apiClient.get('/b/'),
  ]);
  expect(results.every(r => r.status === 'rejected')).toBe(true);
  expect(expired).toHaveBeenCalled();
  expect(store[STORAGE_KEYS.ACCESS_TOKEN]).toBeUndefined();
});

test('stalled write times out with an "unknown result" error', async () => {
  jest.useFakeTimers();
  globalThis.fetch = jest.fn(
    (_url: string, opts: RequestInit) =>
      new Promise((_r, reject) =>
        opts.signal!.addEventListener('abort', () =>
          reject(Object.assign(new Error('aborted'), { name: 'AbortError' })),
        ),
      ),
  ) as any;

  const p = apiClient.post('/billing/invoices/1/payments/', { amount: 10 });
  const check = expect(p).rejects.toMatchObject({
    code: 'TIMEOUT_UNKNOWN_RESULT',
  });
  await jest.advanceTimersByTimeAsync(20001);
  await check;
  jest.useRealTimers();
});

test('backend field names are not shown to users', async () => {
  globalThis.fetch = jest.fn(async () =>
    res(400, { non_field_errors: ['Amount too high'] }),
  ) as any;
  await expect(apiClient.post('/x/', {})).rejects.toThrow(/^Amount too high$/);
});
