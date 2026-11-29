/** "₹1,23,450" (Indian grouping, no paise unless needed). Accepts API decimal strings. */
export const rupees = (v?: string | number | null) => {
  const n = typeof v === 'string' ? parseFloat(v) || 0 : v || 0;
  return `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
};

export const toNumber = (v?: string | number | null) =>
  typeof v === 'string' ? parseFloat(v) || 0 : v || 0;
