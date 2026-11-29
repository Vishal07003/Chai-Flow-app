import React from 'react';
import {
  View,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { Text } from '../common/AppText';
import Icon from '../common/Icon';
import StatusBadge, { statusKind } from '../common/StatusBadge';
import SpeakButton from '../common/SpeakButton';
import { canSpeak } from '../../i18n/speak';
import { useT } from '../../i18n/LanguageContext';
import { BackendDelivery } from '../../services/delivery.service';
import { OrderItemDetail } from '../../services/order.service';
import { colors } from '../../theme';

type Delivery = BackendDelivery & { pendingSync?: boolean };

/** Picks the Hindi copy of a value when Hindi is chosen and it exists (from useT().pick). */
export type Pick = (english?: string | null, hindi?: string | null) => string;

export function productLabel(it: OrderItemDetail, pick: Pick): string {
  return (
    pick(
      it.product_name || it.product_details?.name,
      it.product_name_hi || it.product_details?.name_hi,
    ) || `#${it.product}`
  );
}

/** "4 × समोसा · 2 × पाव भाजी" */
export function itemsSummary(d: BackendDelivery, pick: Pick): string {
  return (d.order_details?.items || [])
    .map(it => `${it.quantity} × ${productLabel(it, pick)}`)
    .join(' · ');
}

export function customerName(
  d: BackendDelivery,
  fallback: string,
  pick: Pick,
): string {
  const o = d.order_details;
  return (
    pick(o?.customer_name, o?.customer_name_hi) || o?.company_name || fallback
  );
}

export function deliveryAddress(d: BackendDelivery, pick: Pick): string {
  return pick(
    d.order_details?.delivery_address,
    d.order_details?.delivery_address_hi,
  );
}

/** One stop on today's route. Done stops render as a compact, muted row. */
export default function StopCard({
  delivery,
  busy,
  onOpen,
  onCall,
  onPickedUp,
  onDelivered,
}: {
  delivery: Delivery;
  busy?: boolean;
  onOpen: () => void;
  onCall: () => void;
  onPickedUp: () => void;
  onDelivered: () => void;
}) {
  const { t, pick } = useT();
  const kind = statusKind(delivery.status);
  const name = customerName(delivery, t('common.customer'), pick);
  const address = deliveryAddress(delivery, pick) || t('home.noAddress');
  const items = itemsSummary(delivery, pick);
  const done = kind === 'delivered' || kind === 'failed';

  if (done) {
    return (
      <TouchableOpacity
        style={styles.doneRow}
        onPress={onOpen}
        activeOpacity={0.7}
      >
        <View style={styles.flex}>
          <Text style={styles.doneName} numberOfLines={1}>
            {name}
          </Text>
          <Text style={styles.doneAddress} numberOfLines={1}>
            {address}
          </Text>
        </View>
        <StatusBadge status={delivery.status} />
      </TouchableOpacity>
    );
  }

  const next =
    kind === 'pending'
      ? {
          label: t('action.pickedUp'),
          icon: 'cube-outline',
          onPress: onPickedUp,
        }
      : {
          label: t('action.delivered'),
          icon: 'checkmark',
          onPress: onDelivered,
        };

  return (
    <TouchableOpacity style={styles.card} onPress={onOpen} activeOpacity={0.9}>
      <View style={styles.topRow}>
        <Text style={styles.name} numberOfLines={1}>
          {name}
        </Text>
        {delivery.pendingSync ? (
          <Icon
            name="cloud-upload-outline"
            size={20}
            color={colors.textSecondary}
          />
        ) : null}
        <StatusBadge status={delivery.status} />
      </View>

      <Text style={styles.address} numberOfLines={2}>
        {address}
      </Text>
      {items ? (
        <Text style={styles.items} numberOfLines={2}>
          {items}
        </Text>
      ) : null}

      <View style={styles.actions}>
        <TouchableOpacity
          style={styles.iconAction}
          onPress={onCall}
          accessibilityRole="button"
          accessibilityLabel={t('common.call')}
        >
          <Icon name="call-outline" size={24} color={colors.primary} />
        </TouchableOpacity>
        {canSpeak ? (
          <View style={styles.iconAction}>
            <SpeakButton text={`${name}. ${address}. ${items}`} />
          </View>
        ) : null}
        <TouchableOpacity
          style={[styles.primary, busy && styles.primaryBusy]}
          onPress={next.onPress}
          disabled={busy}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel={next.label}
        >
          {busy ? (
            <ActivityIndicator color={colors.white} />
          ) : (
            <>
              <Icon name={next.icon} size={22} color={colors.white} />
              <Text style={styles.primaryText}>{next.label}</Text>
            </>
          )}
        </TouchableOpacity>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: {
    marginHorizontal: 20,
    marginBottom: 12,
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  name: {
    flex: 1,
    fontSize: 19,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  address: {
    marginTop: 6,
    fontSize: 16,
    lineHeight: 22,
    color: colors.textSecondary,
  },
  items: {
    marginTop: 6,
    fontSize: 16,
    lineHeight: 22,
    color: colors.textPrimary,
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  iconAction: {
    width: 56,
    height: 56,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primary: {
    flex: 1,
    height: 56,
    borderRadius: 12,
    backgroundColor: colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryBusy: {
    opacity: 0.7,
  },
  primaryText: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.white,
  },
  doneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 64,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  doneName: {
    fontSize: 17,
    fontWeight: '500',
    color: colors.textPrimary,
  },
  doneAddress: {
    marginTop: 2,
    fontSize: 15,
    color: colors.textSecondary,
  },
});
