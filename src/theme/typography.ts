// Basant Foods Executive Ledger Design System - Typography

export const fontFamilies = {
  regular: 'Inter-Regular',
  medium: 'Inter-Medium',
  semiBold: 'Inter-SemiBold',
  bold: 'Inter-Bold',
  extraBold: 'Inter-ExtraBold',
  black: 'Inter-Black',
};

export const typography = {
  // Display: 28px / 32px / 800
  display: {
    fontSize: 28,
    lineHeight: 32,
    fontWeight: '800' as const,
    letterSpacing: -0.5,
  },
  // Heading 1: 20px / 26px / 700
  heading1: {
    fontSize: 20,
    lineHeight: 26,
    fontWeight: '700' as const,
    letterSpacing: -0.3,
  },
  // Heading 2: 16px / 22px / 600
  heading2: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '600' as const,
    letterSpacing: -0.2,
  },
  // Metric Label: 13px / 18px / 600
  metricLabel: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600' as const,
    letterSpacing: 0,
  },
  // Body: 14px / 20px / 400
  body: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '400' as const,
    letterSpacing: 0,
  },
  // Caption: 12px / 16px / 400
  caption: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '400' as const,
    letterSpacing: 0.1,
  },
  // Badge: 11px / 14px / 600
  badge: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '600' as const,
    letterSpacing: 0.2,
  },
};

/**
 * Large type for low-literacy users (used by redesigned screens). Never below 16;
 * numbers people act on (counts, money) are big. Respects the phone's font-size setting.
 */
export const largeType = {
  number: { fontSize: 32, lineHeight: 38, fontWeight: '800' as const },
  heading: { fontSize: 22, lineHeight: 28, fontWeight: '700' as const },
  title: { fontSize: 20, lineHeight: 26, fontWeight: '700' as const },
  body: { fontSize: 18, lineHeight: 26, fontWeight: '500' as const },
  label: { fontSize: 16, lineHeight: 22, fontWeight: '600' as const },
};

/** Minimum touch sizes (dp). min: any tappable thing; large: the main action on a screen. */
export const touch = {
  min: 56,
  large: 72,
};

// Backward-compatible fonts export
export const fonts = {
  ...fontFamilies,
  sizes: {
    xs: 11,
    sm: 12,
    md: 14,
    lg: 16,
    xl: 20,
    xxl: 24,
    title: 28,
  },
};

export default typography;
