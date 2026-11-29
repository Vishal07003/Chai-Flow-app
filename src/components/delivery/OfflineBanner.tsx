import React, { useEffect, useState } from 'react';
import {
  StyleSheet,
  TouchableOpacity,
} from 'react-native';
import { Text } from '../common/AppText';
import Icon from '../common/Icon';
import offlineDeliveryService, {
  QueuedDeliveryAction,
} from '../../services/offlineDelivery.service';
import { colors } from '../../theme';
import { useT } from '../../i18n/LanguageContext';

/**
 * Shows, with a big icon and a number, whether the phone is offline and how many
 * deliveries are saved on the phone waiting to be sent. Tap to try sending now.
 */
export default function OfflineBanner() {
  const [queue, setQueue] = useState<QueuedDeliveryAction[]>([]);
  const [offline, setOffline] = useState(offlineDeliveryService.isOffline);
  const { t } = useT();

  useEffect(() => {
    let alive = true;
    const update = (q: QueuedDeliveryAction[]) => {
      if (!alive) return;
      setQueue(q);
      setOffline(offlineDeliveryService.isOffline);
    };
    offlineDeliveryService.getQueue().then(update);
    const unsubscribe = offlineDeliveryService.subscribe(update);
    return () => {
      alive = false;
      unsubscribe();
    };
  }, []);

  const waiting = queue.filter(
    a => a.syncStatus === 'PENDING_SYNC' || a.syncStatus === 'SYNCING',
  ).length;
  const stuck = queue.filter(
    a => a.syncStatus === 'NEEDS_REVIEW' || a.syncStatus === 'SYNC_FAILED',
  );

  if (stuck.length > 0) {
    return (
      <TouchableOpacity
        style={[styles.bar, styles.stuck]}
        activeOpacity={0.8}
        onPress={() =>
          stuck.forEach(a => offlineDeliveryService.retryAction(a.actionId))
        }
        accessibilityRole="button"
        accessibilityLabel={t('offline.stuckA11y', { n: stuck.length })}
      >
        <Icon name="alert-circle" size={22} color="#B91C1C" />
        <Text style={styles.count}>{stuck.length}</Text>
        <Text style={styles.text}>{t('offline.stuck')}</Text>
      </TouchableOpacity>
    );
  }

  if (!offline && waiting === 0) return null;

  return (
    <TouchableOpacity
      style={[styles.bar, styles.offline]}
      activeOpacity={0.8}
      onPress={() => offlineDeliveryService.syncQueue().catch(() => {})}
      accessibilityRole="button"
      accessibilityLabel={
        waiting > 0
          ? t('offline.waitingA11y', { n: waiting })
          : t('offline.noInternet')
      }
    >
      <Icon
        name={offline ? 'cloud-offline' : 'cloud-upload'}
        size={22}
        color={offline ? '#B45309' : colors.primary}
      />
      {waiting > 0 ? <Text style={styles.count}>{waiting}</Text> : null}
      <Text style={styles.text}>
        {waiting > 0 ? t('offline.waiting') : t('offline.noInternet')}
      </Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 52,
    paddingHorizontal: 20,
    paddingVertical: 8,
    gap: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  offline: {
    backgroundColor: '#FFFBEB',
    borderBottomColor: '#FDE68A',
  },
  stuck: {
    backgroundColor: '#FEF2F2',
    borderBottomColor: '#FECACA',
  },
  count: {
    fontSize: 18,
    fontWeight: '700',
    color: '#111827',
    fontVariant: ['tabular-nums'],
  },
  text: {
    flex: 1,
    fontSize: 15,
    lineHeight: 20,
    color: '#374151',
  },
});
