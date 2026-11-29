import { STRINGS, translate } from '../src/i18n/strings';

test('every English string has a Hindi version (no English leaks to Hindi users)', () => {
  const missing = Object.keys(STRINGS.en).filter(k => !(STRINGS.hi as any)[k]);
  expect(missing).toEqual([]);
});

test('placeholders are filled and every one is replaced', () => {
  expect(translate('hi', 'home.todayOrders', { n: 3 })).toBe('आज के ऑर्डर (3)');
  expect(translate('en', 'logout.unsent', { n: 2 })).toMatch(/^2 deliveries/);
});

test('same placeholders exist in both languages', () => {
  const holes = (s?: string) => (s?.match(/\{\w+\}/g) || []).sort().join();
  for (const k of Object.keys(STRINGS.en) as Array<keyof typeof STRINGS.en>) {
    expect([k, holes(STRINGS.hi[k])]).toEqual([k, holes(STRINGS.en[k])]);
  }
});
