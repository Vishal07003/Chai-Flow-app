/**
 * Daily schedule helpers. Weekdays use the backend's numbering: 0 = Monday ... 6 = Sunday.
 */

/** "0,1,2,3,4,5" -> [0..5], sorted and de-duplicated, invalid entries dropped. */
export const parseDays = (weekdays: string): number[] =>
  [
    ...new Set(
      weekdays
        .split(',')
        .map(d => parseInt(d.trim(), 10))
        .filter(d => d >= 0 && d <= 6),
    ),
  ].sort((a, b) => a - b);

/**
 * Human label for the selected days: "Every day", a range like "Mon–Sat", or a list "Mon, Wed, Fri".
 * names: 7 day names starting Monday (from the translations).
 */
export function daysLabel(
  weekdays: string,
  names: string[],
  everyDay: string,
): string {
  const days = parseDays(weekdays);
  if (days.length === 7) return everyDay;
  if (days.length === 0) return '';
  const consecutive = days.every((d, i) => i === 0 || d === days[i - 1] + 1);
  if (consecutive && days.length >= 3)
    return `${names[days[0]]}–${names[days[days.length - 1]]}`;
  return days.map(d => names[d]).join(', ');
}

/** "06:00:00" -> "6:00 AM" */
export const timeLabel = (hms: string) => {
  const [h = 0, m = 0] = hms.split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${
    h < 12 ? 'AM' : 'PM'
  }`;
};

export interface SlotItem {
  productId: number;
  name: string;
  quantity: number;
}

/** Backend slot rows (one per time+product) -> one entry per delivery time, earliest first. */
export function groupSlots(
  slots: Array<{
    delivery_time: string;
    product: number;
    product_name: string;
    quantity: number;
  }>,
): Array<{ time: string; items: SlotItem[] }> {
  const byTime = new Map<string, SlotItem[]>();
  for (const s of slots) {
    const time = s.delivery_time.slice(0, 5);
    if (!byTime.has(time)) byTime.set(time, []);
    byTime
      .get(time)!
      .push({
        productId: s.product,
        name: s.product_name,
        quantity: s.quantity,
      });
  }
  return [...byTime.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([time, items]) => ({ time, items }));
}
