// Basant Foods Theme Tokens - colours taken from the Basant Foods logo
// green = wordmark & shield, gold = frame & wheat, red = 'FOODS' ribbon, cream = plate/ribbon text

export const colors = {
  // Primary brand green (Single Source of Truth)
  primary: '#0E6B2C',
  primaryLight: '#2E8B3E',
  primaryDark: '#014D07',
  primaryBg: '#E8F3E5',
  primaryBorder: '#B9DDB3',
  primaryContainer: '#014D07',
  onPrimary: '#FFFFFF',

  // Logo accents. Gold for highlights/frames; red only for brand ribbons, never for status
  // (red means error/failed elsewhere in the app).
  gold: '#D4A017',
  goldLight: '#F9C500',
  goldBg: '#FFF6D6',
  brandRed: '#A3120E',
  cream: '#FAF4DA',

  // Accent & Brand Colors
  accent: '#013700',
  chaiAccent: '#0E6B2C',
  brandChai: '#0E6B2C',
  brandChaiLight: '#2E8B3E',
  brandChaiDark: '#014D07',
  brandChaiBg: '#E8F3E5',
  brandChaiBorder: '#B9DDB3',

  // Surfaces & Backgrounds (Warm light off-white and pure white cards)
  surface: '#FFFFFF',
  surfaceContainer: '#FFFFFF',
  surfaceContainerLow: '#FFFFFF',
  surfaceDim: '#E4E5E9',
  background: '#FFFFFF',
  cardBackground: '#FFFFFF',
  border: '#E4E5E9',
  borderLight: '#FFFFFF',
  borderDark: '#CECFD3',

  // Typography & Neutrals
  textPrimary: '#1E1E1E',
  textSecondary: '#5F6064',
  secondaryText: '#5F6064',
  textMuted: '#6E6F73',
  textInverse: '#FFFFFF',
  white: '#FFFFFF',
  black: '#1E1E1E',

  gray50: '#FFFFFF',
  gray100: '#FFFFFF',
  gray200: '#E4E5E9',
  gray300: '#CECFD3',
  gray400: '#6E6F73',
  gray500: '#5F6064',
  gray600: '#3F4044',
  gray700: '#242529',
  gray800: '#17181C',
  gray900: '#0B0C10',

  // Status Colors (Preserved semantics across Owner & Delivery Partner)
  approved: '#047857',
  approvedBackground: '#ECFDF5',
  success: '#059669',
  successBg: '#ECFDF5',

  pending: '#D97706',
  pendingBackground: '#FFFBEB',
  warning: '#D97706',
  warningBg: '#FFFBEB',

  correction: '#DC2626',
  correctionBackground: '#FEF2F2',
  danger: '#DC2626',
  dangerBg: '#FEF2F2',

  info: '#0284C7',
  infoBackground: '#F0F9FF',
};

// Admin / Owner Theme Tokens
export const adminTheme = {
  primary: '#0E6B2C',
  primaryLight: '#2E8B3E',
  primaryDark: '#014D07',
  primaryBg: '#E8F3E5',
  primaryBorder: '#B9DDB3',
  badgeBg: '#FFFFFF',
  accent: '#013700',
  text: '#013700',
  chaiAccent: '#0E6B2C',
};

// Delivery Partner Theme Tokens (Unified with Basant Foods Brand - Bright Light Theme)
export const deliveryTheme = {
  // Brand & Accents
  primary: '#0E6B2C',
  primaryAccent: '#2E8B3E',
  primaryLight: '#2E8B3E',
  primaryDark: '#014D07',
  primaryBg: '#FFFFFF',
  primaryBorder: '#E8EDF2',

  // Surfaces & Backgrounds
  background: '#FFFFFF',
  cardBackground: '#FFFFFF',
  border: '#E8EDF2',
  borderLight: '#F0F4F8',

  // Typography & Neutrals
  mainText: '#253247',
  secondaryText: '#718096',
  text: '#253247',
  textPrimary: '#253247',
  textSecondary: '#718096',
  textMuted: '#A0AEC0',

  // Status Badges (Soft Backgrounds)
  pending: '#D97706',
  pendingBg: '#FEF3C7', // soft amber
  pendingText: '#92400E',

  pickedUp: '#2563EB',
  pickedUpBg: '#EFF6FF', // soft blue
  pickedUpText: '#1D4ED8',

  delivered: '#059669',
  deliveredBg: '#ECFDF5', // soft green
  deliveredText: '#047857',

  // Operational status indicators
  deliverySuccess: '#059669',
  deliverySuccessBg: '#ECFDF5',
};

export default colors;
