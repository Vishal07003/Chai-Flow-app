import React, { useCallback, useMemo, useState } from 'react';
import {
  View,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { Text } from '../../components/common/AppText';
import Icon from '../../components/common/Icon';
import ScreenHeader from '../../components/common/ScreenHeader';
import StatusBadge from '../../components/common/StatusBadge';
import { customerName, itemsSummary } from '../../components/delivery/StopCard';
import deliveryService, {
  BackendDelivery,
} from '../../services/delivery.service';
import { useT } from '../../i18n/LanguageContext';
import { AppToast } from '../../utils/toast';
import { colors } from '../../theme';

type Tab = 'today' | 'upcoming' | 'done';

const isoToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
    2,
    '0',
  )}-${String(d.getDate()).padStart(2, '0')}`;
};

/** The day an order is for: its scheduled date, else the day it was placed. */
export const orderDay = (d: BackendDelivery) =>
  d.order_details?.scheduled_delivery_date ||
  d.order_details?.created_at?.slice(0, 10) ||
  '';

/** Order status as the owner thinks of it: a cancelled order wins over its delivery status. */
export const ownerStatus = (d: BackendDelivery) =>
  d.order_details?.status === 'cancelled' ? 'cancelled' : d.status;

const isFinished = (d: BackendDelivery) =>
  ['delivered', 'failed', 'cancelled'].includes(ownerStatus(d));

// Today's list order: needs a partner -> waiting -> on the way -> finished.
const rank = (d: BackendDelivery) =>
  isFinished(d)
    ? 3
    : !d.driver
    ? 0
    : d.status === 'picked_up' || d.status === 'on_the_way'
    ? 2
    : 1;

/** Owner orders: Today / Upcoming / Done. Orders without a delivery partner come first. */
export default function OrdersScreen() {
  const navigation = useNavigation<any>();
  const { t, pick, lang } = useT();
  const [tab, setTab] = useState<Tab>('today');
  const [deliveries, setDeliveries] = useState<BackendDelivery[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await deliveryService.getDeliveries();
      setDeliveries(Array.isArray(res) ? res : res.results || []);
    } catch (err: any) {
      AppToast.error('', err?.message || t('home.loadFailed'));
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

  const { rows, todayCount } = useMemo(() => {
    const today = isoToday();
    const todays = deliveries.filter(d => orderDay(d) === today);
    let list: BackendDelivery[];
    if (tab === 'today') list = [...todays].sort((a, b) => rank(a) - rank(b));
    else if (tab === 'upcoming')
      list = deliveries
        .filter(d => orderDay(d) > today && !isFinished(d))
        .sort((a, b) => orderDay(a).localeCompare(orderDay(b)));
    else
      list = deliveries
        .filter(d => isFinished(d))
        .sort((a, b) =>
          (b.delivered_time || b.updated_at).localeCompare(
            a.delivered_time || a.updated_at,
          ),
        )
        .slice(0, 100);
    return { rows: list, todayCount: todays.length };
  }, [deliveries, tab]);

  const locale = lang === 'hi' ? 'hi-IN' : 'en-IN';
  const dayLabel = (iso: string) =>
    new Date(`${iso}T00:00:00`).toLocaleDateString(locale, {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    });

  const renderRow = ({ item }: { item: BackendDelivery }) => {
    const partner = item.driver_details
      ? `${item.driver_details.first_name || ''} ${
          item.driver_details.last_name || ''
        }`.trim() || item.driver_details.username
      : null;
    const finished = isFinished(item);
    return (
      <TouchableOpacity
        style={styles.row}
        onPress={() =>
          navigation.navigate('OrderDetails', {
            delivery: item,
            orderId: item.order,
          })
        }
        activeOpacity={0.7}
      >
        <View style={styles.rowTop}>
          <Text
            style={[styles.name, finished && styles.muted]}
            numberOfLines={1}
          >
            {customerName(item, t('common.customer'), pick)}
          </Text>
          <StatusBadge status={ownerStatus(item)} />
        </View>
        <Text style={styles.items} numberOfLines={2}>
          {itemsSummary(item, pick)}
        </Text>
        <View style={styles.metaRow}>
          <Icon
            name="bicycle-outline"
            size={18}
            color={partner ? colors.textSecondary : '#B45309'}
          />
          <Text
            style={[styles.meta, !partner && !finished && styles.warn]}
            numberOfLines={1}
          >
            {partner || t('orders.noPartner')}
          </Text>
          {tab === 'upcoming' ? (
            <Text style={styles.meta}>
              · {t('orders.scheduled', { date: dayLabel(orderDay(item)) })}
            </Text>
          ) : null}
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <ScreenHeader
        title={t('tab.orders')}
        subtitle={t('orders.countToday', { n: todayCount })}
      />

      <View style={styles.tabs}>
        {(['today', 'upcoming', 'done'] as Tab[]).map(k => (
          <TouchableOpacity
            key={k}
            style={[styles.chip, tab === k && styles.chipOn]}
            onPress={() => setTab(k)}
            accessibilityRole="button"
            accessibilityState={{ selected: tab === k }}
          >
            <Text style={[styles.chipText, tab === k && styles.chipTextOn]}>
              {t(`orders.${k}`)}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading ? (
        <ActivityIndicator
          style={styles.loader}
          size="large"
          color={colors.primary}
        />
      ) : (
        <FlatList
          data={rows}
          keyExtractor={d => String(d.id)}
          renderItem={renderRow}
          contentContainerStyle={styles.listContent}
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
          ListEmptyComponent={
            <View style={styles.empty}>
              <Icon
                name="file-tray-outline"
                size={44}
                color={colors.textMuted}
              />
              <Text style={styles.emptyText}>{t('orders.none')}</Text>
            </View>
          }
        />
      )}

      <TouchableOpacity
        style={styles.fab}
        onPress={() => navigation.navigate('NewOrder')}
        activeOpacity={0.85}
        accessibilityRole="button"
      >
        <Icon name="add" size={24} color={colors.white} />
        <Text style={styles.fabText}>{t('newOrder.button')}</Text>
      </TouchableOpacity>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.white },
  loader: { marginTop: 48 },
  tabs: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  chip: {
    minHeight: 44,
    paddingHorizontal: 18,
    justifyContent: 'center',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipOn: {
    backgroundColor: colors.textPrimary,
    borderColor: colors.textPrimary,
  },
  chipText: { fontSize: 16, fontWeight: '500', color: colors.textPrimary },
  chipTextOn: { color: colors.white },
  listContent: { paddingBottom: 112 },
  row: {
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  name: { flex: 1, fontSize: 18, fontWeight: '600', color: colors.textPrimary },
  muted: { color: colors.textSecondary },
  items: {
    marginTop: 4,
    fontSize: 16,
    lineHeight: 22,
    color: colors.textPrimary,
  },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
  meta: { fontSize: 15, color: colors.textSecondary },
  warn: { color: '#B45309', fontWeight: '600' },
  empty: { alignItems: 'center', paddingVertical: 56, gap: 12 },
  emptyText: { fontSize: 17, color: colors.textSecondary },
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
  fabText: { fontSize: 17, fontWeight: '700', color: colors.white },
});
