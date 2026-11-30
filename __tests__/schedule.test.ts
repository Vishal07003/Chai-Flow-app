import {
  daysLabel,
  groupSlots,
  parseDays,
  timeLabel,
} from '../src/utils/schedule';

const names = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

test('day labels: every day, ranges, lists (0 = Monday)', () => {
  expect(daysLabel('0,1,2,3,4,5,6', names, 'Every day')).toBe('Every day');
  expect(daysLabel('0,1,2,3,4,5', names, 'Every day')).toBe('Mon–Sat');
  expect(daysLabel('0,2,4', names, 'Every day')).toBe('Mon, Wed, Fri');
  expect(daysLabel('5,6', names, 'Every day')).toBe('Sat, Sun');
  expect(daysLabel('', names, 'Every day')).toBe('');
});

test('parseDays cleans input', () => {
  expect(parseDays('3, 1,1,9,x,0')).toEqual([0, 1, 3]);
});

test('slots group by time, earliest first', () => {
  const grouped = groupSlots([
    {
      delivery_time: '16:00:00',
      product: 2,
      product_name: 'Coffee',
      quantity: 4,
    },
    { delivery_time: '06:00:00', product: 1, product_name: 'Tea', quantity: 3 },
    {
      delivery_time: '06:00:00',
      product: 3,
      product_name: 'Samosa',
      quantity: 6,
    },
  ]);
  expect(grouped.map(g => g.time)).toEqual(['06:00', '16:00']);
  expect(grouped[0].items.map(i => i.name)).toEqual(['Tea', 'Samosa']);
});

test('timeLabel', () => {
  expect(timeLabel('06:05:00')).toBe('6:05 AM');
  expect(timeLabel('00:00')).toBe('12:00 AM');
  expect(timeLabel('13:30')).toBe('1:30 PM');
});
