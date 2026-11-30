import React from 'react';
import { View, Image, TouchableOpacity, StyleSheet } from 'react-native';
import { Text } from '../common/AppText';
import Icon from '../common/Icon';
import { useNavigation } from '@react-navigation/native';
import { useApp } from '../../context/AppContext';
import { colors } from '../../theme';

const LOGO = require('../../assets/images/basant-logo.png');

interface ScreenHeaderProps {
  title?: string;
  subtitle?: string;
  showBack?: boolean;
  /** Hide the notification bell (e.g. on the notifications screen itself). */
  hideBell?: boolean;
  /** Show the Basant Foods logo before the title (home tabs). */
  showLogo?: boolean;
}

/**
 * Partner app header. Tab screens: large left-aligned title + small subtitle.
 * Pushed screens (showBack): compact bar with back arrow and title.
 */
export default function ScreenHeader({
  title = '',
  subtitle,
  showBack = false,
  hideBell = false,
  showLogo = false,
}: ScreenHeaderProps) {
  const navigation = useNavigation<any>();
  const { unreadNotificationsCount } = useApp();

  const bell = hideBell ? null : (
    <TouchableOpacity
      style={styles.iconButton}
      onPress={() => navigation.navigate('Notifications')}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel="Notifications"
    >
      <Icon name="notifications-outline" size={26} color={colors.textPrimary} />
      {unreadNotificationsCount > 0 ? <View style={styles.dot} /> : null}
    </TouchableOpacity>
  );

  if (showBack) {
    return (
      <View style={styles.compact}>
        <TouchableOpacity
          style={[styles.iconButton, styles.back]}
          onPress={() => navigation.goBack()}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Back"
        >
          <Icon name="arrow-back" size={26} color={colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.compactTitle} numberOfLines={1}>
          {title}
        </Text>
        {bell}
      </View>
    );
  }

  return (
    <View style={[styles.large, showLogo && styles.centered]}>
      {showLogo ? (
        <Image
          source={LOGO}
          style={styles.logo}
          resizeMode="contain"
          accessibilityLabel="Basant Foods"
        />
      ) : null}
      <View style={styles.flex}>
        <Text style={styles.largeTitle} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
      {bell}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  large: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 12,
    backgroundColor: colors.white,
  },
  centered: { alignItems: 'center' },
  logo: { width: 61, height: 52, marginRight: 12 },
  largeTitle: {
    fontSize: 30,
    lineHeight: 36,
    fontWeight: '700',
    letterSpacing: -0.4,
    color: colors.textPrimary,
  },
  subtitle: {
    marginTop: 2,
    fontSize: 16,
    color: colors.textSecondary,
  },
  compact: {
    height: 60,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    backgroundColor: colors.white,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  compactTitle: {
    flex: 1,
    fontSize: 19,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  iconButton: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  back: {
    marginRight: 4,
  },
  dot: {
    position: 'absolute',
    top: 11,
    right: 12,
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: colors.danger,
    borderWidth: 1.5,
    borderColor: colors.white,
  },
});
