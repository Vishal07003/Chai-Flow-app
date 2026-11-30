import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Text } from './AppText';
import Icon from './Icon';
import { useT } from '../../i18n/LanguageContext';
import { StringKey } from '../../i18n/strings';

export type StatusKind =
  | 'pending'
  | 'picked_up'
  | 'on_the_way'
  | 'delivered'
  | 'failed'
  | 'cancelled';

/**
 * One look per status: icon + colour + word, so a status is recognisable without reading.
 * Each icon has a different shape, so it also works for colour-blind users.
 */
export const STATUS_LOOK: Record<
  StatusKind,
  { icon: string; color: string; bg: string; label: StringKey }
> = {
  pending: {
    icon: 'time',
    color: '#B45309',
    bg: '#FEF3C7',
    label: 'status.pending',
  },
  picked_up: {
    icon: 'cube',
    color: '#6D28D9', // purple: must stay distinct from green "delivered" and the green brand
    bg: '#EDE9FE',
    label: 'status.picked_up',
  },
  on_the_way: {
    icon: 'bicycle',
    color: '#1D4ED8',
    bg: '#DBEAFE',
    label: 'status.on_the_way',
  },
  delivered: {
    icon: 'checkmark-circle',
    color: '#047857',
    bg: '#D1FAE5',
    label: 'status.delivered',
  },
  failed: {
    icon: 'close-circle',
    color: '#B91C1C',
    bg: '#FEE2E2',
    label: 'status.failed',
  },
  cancelled: {
    icon: 'close',
    color: '#4B5563',
    bg: '#F3F4F6',
    label: 'status.cancelled',
  },
};

/** Map any backend delivery/order status to one of the five looks. */
export function statusKind(status?: string): StatusKind {
  const s = (status || '').toLowerCase();
  if (s === 'picked_up') return 'picked_up';
  if (s === 'on_the_way') return 'on_the_way';
  if (s === 'delivered') return 'delivered';
  if (s === 'failed') return 'failed';
  if (s === 'cancelled') return 'cancelled';
  return 'pending'; // assigned, accepted, pending
}

export default function StatusBadge({
  status,
  large = false,
}: {
  status?: string;
  large?: boolean;
}) {
  const { t } = useT();
  const look = STATUS_LOOK[statusKind(status)];
  return (
    <View
      style={[
        styles.badge,
        large && styles.badgeLarge,
        { backgroundColor: look.bg },
      ]}
      accessible
      accessibilityLabel={t(look.label)}
    >
      <Icon name={look.icon} size={large ? 24 : 18} color={look.color} />
      <Text
        style={[styles.text, large && styles.textLarge, { color: look.color }]}
      >
        {t(look.label)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    alignSelf: 'flex-start',
  },
  badgeLarge: {
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  text: {
    fontSize: 15,
    fontWeight: '700',
  },
  textLarge: {
    fontSize: 18,
  },
});
