import { StyleSheet } from 'react-native';
import { colors } from '../../theme';

// Shared layout for the login + code screens: flat, left-aligned, one primary action pinned at the bottom.
export const authStyles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  flex: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 24,
    paddingBottom: 24,
  },
  title: {
    marginTop: 32,
    fontSize: 30,
    lineHeight: 36,
    fontWeight: '700',
    letterSpacing: -0.4,
    color: colors.textPrimary,
  },
  subtitle: {
    marginTop: 8,
    fontSize: 17,
    lineHeight: 24,
    color: colors.textSecondary,
  },
  labelRow: {
    marginTop: 36,
    marginBottom: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  label: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  field: {
    height: 64,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.borderDark,
    backgroundColor: colors.white,
  },
  fieldFocused: {
    borderColor: colors.primary,
    borderWidth: 2,
  },
  footer: {
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: 16,
  },
  primary: {
    height: 60,
    borderRadius: 12,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryDisabled: {
    backgroundColor: colors.primaryBorder,
  },
  primaryText: {
    fontSize: 19,
    fontWeight: '700',
    color: colors.white,
  },
});
