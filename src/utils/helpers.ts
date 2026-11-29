export const formatCurrency = (amount: number): string => {
  return `₹${amount.toLocaleString('en-IN')}`;
};

export const formatDate = (dateString?: string): string => {
  const date = dateString ? new Date(dateString) : new Date();
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
};

/**
 * Formats a time string or Date object into 12-hour "hh:mm AM/PM" format.
 * Examples:
 *   "16:55:00" -> "04:55 PM"
 *   "08:00:00" -> "08:00 AM"
 *   "13:30"    -> "01:30 PM"
 *   "00:15:00" -> "12:15 AM"
 *   "12:00:00" -> "12:00 PM"
 *   "2026-11-28T16:55:00Z" -> "04:55 PM" (or local time)
 */
export const formatTime = (timeInput?: string | Date | null): string => {
  if (!timeInput) return '';

  if (timeInput instanceof Date) {
    if (isNaN(timeInput.getTime())) return '';
    let hours = timeInput.getHours();
    const minutes = String(timeInput.getMinutes()).padStart(2, '0');
    const period = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12 || 12;
    return `${String(hours).padStart(2, '0')}:${minutes} ${period}`;
  }

  const str = String(timeInput).trim();
  if (!str) return '';

  // Case 1: Simple 24-hr time string "HH:MM" or "HH:MM:SS" (or with millis)
  // Match standard time prefix like "16:55", "08:00:00", "0:15"
  const timeRegex = /^(\d{1,2}):(\d{2})(?::(\d{2}))?/;
  const match = str.match(timeRegex);
  if (match) {
    let hours = parseInt(match[1], 10);
    const minutes = match[2];
    if (hours < 0 || hours > 23) return str;
    const period = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12 || 12;
    return `${String(hours).padStart(2, '0')}:${minutes} ${period}`;
  }

  // Case 2: ISO string or full date string (e.g. "2026-11-28T16:55:00" or similar)
  const parsedDate = new Date(str);
  if (!isNaN(parsedDate.getTime())) {
    let hours = parsedDate.getHours();
    const minutes = String(parsedDate.getMinutes()).padStart(2, '0');
    const period = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12 || 12;
    return `${String(hours).padStart(2, '0')}:${minutes} ${period}`;
  }

  return str;
};

/**
 * Formats a date + time value into "DD MMM YYYY, hh:mm AM/PM"
 */
export const formatDateTime = (input?: string | Date | null): string => {
  if (!input) return '';
  const d = input instanceof Date ? input : new Date(input);
  if (isNaN(d.getTime())) return '';
  const dateStr = d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  const timeStr = formatTime(d);
  return `${dateStr}, ${timeStr}`;
};
