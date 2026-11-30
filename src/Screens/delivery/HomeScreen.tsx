import React, { useCallback, useMemo, useState } from 'react';
import {
  View,
  ScrollView,
  RefreshControl,
  ActivityIndicator,
  TouchableOpacity,
  StyleSheet,
  Linking,
} from 'react-native';
import { Text } from '../../components/common/AppText';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import Icon from '../../components/common/Icon';
import DeliveryHeader from '../../components/common/ScreenHeader';
import OfflineBanner from '../../components/delivery/OfflineBanner';
import StopCard from '../../components/delivery/StopCard';
import { statusKind, STATUS_LOOK } from '../../components/common/StatusBadge';
import deliveryService, {
  BackendDelivery,
} from '../../services/delivery.service';
import offlineDeliveryService, {
  DeliveryWithSync,
} from '../../services/offlineDelivery.service';
import { useT } from '../../i18n/LanguageContext';
import { AppToast } from '../../utils/toast';
import { colors } from '../../theme';

import { appAlert } from '../../components/common/Dialog';
const isToday = (iso?: string | null) => {
  if (!iso) return false;
  const d = new Date(iso);
  const now = new Date();
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
};

/** Partner "Today": everything still to deliver (any date) + what was finished today. */
export default function HomeScreen() {
  const navigation = useNavigation<any>();
  const { t, lang } = useT();
  const [deliveries, setDeliveries] = useState<DeliveryWithSync[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const res = await offlineDeliveryService.getDeliveries();
      setDeliveries(Array.isArray(res) ? res : res.results || []);
    } catch (err: any) {
      setError(err?.message || t('home.loadFailed'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [t]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const { active, done, counts } = useMemo(() => {
    const act: DeliveryWithSync[] = [];
    const fin: DeliveryWithSync[] = [];
    let pending = 0;
    let picked = 0;
    for (const d of deliveries) {
      const k = statusKind(d.status);
      if (k === 'delivered' || k === 'failed') {
        if (isToday(d.delivered_time || d.updated_at)) fin.push(d);
      } else {
        act.push(d);
        if (k === 'pending') pending++;
        else picked++;
      }
    }
    // Picked-up stops first: they are on the bike right now.
    act.sort(
      (a, b) =>
        Number(statusKind(a.status) === 'pending') -
        Number(statusKind(b.status) === 'pending'),
    );
    return {
      active: act,
      done: fin,
      counts: {
        pending,
        picked,
        delivered: fin.filter(d => statusKind(d.status) === 'delivered').length,
      },
    };
  }, [deliveries]);

  const call = (d: BackendDelivery) => {
    const phone = d.order_details?.customer_phone;
    if (!phone) {
      appAlert('', t('home.noPhone'));
      return;
    }
    Linking.openURL(`tel:${phone}`).catch(() =>
      appAlert('', t('home.callFailed')),
    );
  };

  const open = (d: BackendDelivery, openDeliver = false) =>
    navigation.navigate('OrderDetails', {
      delivery: d,
      deliveryId: d.id,
      openDeliver,
    });

  const pickUp = async (d: DeliveryWithSync) => {
    setBusyId(d.id);
    try {
      const outcome = await offlineDeliveryService.runOrQueue(
        d.id,
        'PICKUP',
        { status: 'picked_up' },
        () => deliveryService.updateStatus(d.id, 'picked_up'),
      );
      setDeliveries(list =>
        list.map(x =>
          x.id === d.id
            ? outcome.queued
              ? { ...x, status: 'picked_up', pendingSync: true }
              : outcome.result
            : x,
        ),
      );
      AppToast.success(
        outcome.queued ? t('toast.savedOffline') : t('toast.pickedUp'),
      );
    } catch (err: any) {
      AppToast.error('', err?.message || t('toast.failed'));
    } finally {
      setBusyId(null);
    }
  };

  const today = new Date().toLocaleDateString(
    lang === 'hi' ? 'hi-IN' : 'en-IN',
    {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    },
  );

  const stats = [
    { kind: 'pending' as const, value: counts.pending },
    { kind: 'picked_up' as const, value: counts.picked },
    { kind: 'delivered' as const, value: counts.delivered },
  ];

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <DeliveryHeader title={t('tab.today')} subtitle={today} showLogo />
      <OfflineBanner />

      {loading ? (
        <ActivityIndicator
          style={styles.loader}
          size="large"
          color={colors.primary}
        />
      ) : (
        <ScrollView
          contentContainerStyle={styles.content}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                load();
              }}
              colors={[colors.primary]}
              tintColor={colors.primary}
            />
          }
        >
          <View style={styles.stats}>
            {stats.map((s, i) => (
              <View
                key={s.kind}
                style={[styles.stat, i > 0 && styles.statDivider]}
                accessible
                accessibilityLabel={`${t(STATUS_LOOK[s.kind].label)}: ${
                  s.value
                }`}
              >
                {/* Icon beside the number, so the word below gets the full width */}
                <View style={styles.statLabelRow}>
                  <Text style={styles.statValue}>{s.value}</Text>
                  <Icon
                    name={STATUS_LOOK[s.kind].icon}
                    size={20}
                    color={STATUS_LOOK[s.kind].color}
                  />
                </View>
                <Text style={styles.statLabel} numberOfLines={2}>
                  {t(STATUS_LOOK[s.kind].label)}
                </Text>
              </View>
            ))}
          </View>

          {error && deliveries.length === 0 ? (
            <View style={styles.empty}>
              <Icon
                name="cloud-offline-outline"
                size={44}
                color={colors.textMuted}
              />
              <Text style={styles.emptyTitle}>{t('home.loadFailed')}</Text>
              <TouchableOpacity
                style={styles.retry}
                onPress={load}
                accessibilityRole="button"
              >
                <Text style={styles.retryText}>{t('common.retry')}</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <>
              <Text style={styles.section}>
                {t('today.toDo')}{' '}
                <Text style={styles.sectionCount}>{active.length}</Text>
              </Text>

              {active.length === 0 ? (
                <View style={styles.empty}>
                  <Icon
                    name="checkmark-done-circle-outline"
                    size={48}
                    color={colors.primary}
                  />
                  <Text style={styles.emptyTitle}>{t('today.allDone')}</Text>
                  <Text style={styles.emptySub}>{t('today.allDoneSub')}</Text>
                </View>
              ) : (
                active.map(d => (
                  <StopCard
                    key={d.id}
                    delivery={d}
                    busy={busyId === d.id}
                    onOpen={() => open(d)}
                    onCall={() => call(d)}
                    onPickedUp={() => pickUp(d)}
                    onDelivered={() => open(d, true)}
                  />
                ))
              )}

              {done.length > 0 ? (
                <>
                  <Text style={[styles.section, styles.sectionDone]}>
                    {t('today.done')}{' '}
                    <Text style={styles.sectionCount}>{done.length}</Text>
                  </Text>
                  {done.map(d => (
                    <StopCard
                      key={d.id}
                      delivery={d}
                      onOpen={() => open(d)}
                      onCall={() => call(d)}
                      onPickedUp={() => {}}
                      onDelivered={() => {}}
                    />
                  ))}
                </>
              ) : null}
            </>
          )}
        </ScrollView>
      )}

      <TouchableOpacity
        style={styles.fab}
        onPress={() => navigation.navigate('NewOrder')}
        activeOpacity={0.85}
        accessibilityRole="button"
        accessibilityLabel={t('newOrder.button')}
      >
        <Icon name="add" size={24} color={colors.white} />
        <Text style={styles.fabText}>{t('newOrder.button')}</Text>
      </TouchableOpacity>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.white,
  },
  loader: {
    marginTop: 64,
  },
  content: {
    paddingBottom: 112, // room for the New order button
  },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 20,
    height: 56,
    paddingHorizontal: 20,
    borderRadius: 28,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.primary,
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },
  fabText: {
    fontSize: 17,
    fontWeight: '700',
    color: colors.white,
  },
  stats: {
    flexDirection: 'row',
    marginHorizontal: 20,
    marginTop: 4,
    marginBottom: 8,
    paddingVertical: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  stat: {
    flex: 1,
    paddingHorizontal: 12,
  },
  statDivider: {
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderLeftColor: colors.border,
  },
  statValue: {
    fontSize: 28,
    fontWeight: '700',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  statLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  statLabel: {
    marginTop: 2,
    fontSize: 14,
    color: colors.textSecondary,
  },
  section: {
    marginTop: 20,
    marginBottom: 12,
    marginHorizontal: 20,
    fontSize: 18,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  sectionDone: {
    marginTop: 28,
    marginBottom: 4,
  },
  sectionCount: {
    color: colors.textSecondary,
    fontWeight: '500',
  },
  empty: {
    alignItems: 'center',
    paddingVertical: 40,
    paddingHorizontal: 32,
  },
  emptyTitle: {
    marginTop: 12,
    fontSize: 18,
    fontWeight: '600',
    color: colors.textPrimary,
    textAlign: 'center',
  },
  emptySub: {
    marginTop: 4,
    fontSize: 16,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  retry: {
    marginTop: 16,
    minHeight: 52,
    paddingHorizontal: 24,
    justifyContent: 'center',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.primary,
  },
  retryText: {
    fontSize: 17,
    fontWeight: '600',
    color: colors.primary,
  },
});
