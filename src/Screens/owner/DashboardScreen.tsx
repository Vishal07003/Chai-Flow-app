import React, { useCallback, useMemo, useState } from 'react';
import {
  View,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { Text } from '../../components/common/AppText';
import Icon from '../../components/common/Icon';
import ScreenHeader from '../../components/common/ScreenHeader';
import {
  billingService,
  BillingCustomer,
  DashboardStats,
} from '../../services/billing.service';
import { callPhone } from '../../utils/contact';
import { rupees, toNumber } from '../../utils/money';
import deliveryService, {
  BackendDelivery,
} from '../../services/delivery.service';
import { useT } from '../../i18n/LanguageContext';
import { colors } from '../../theme';

const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
    2,
    '0',
  )}-${String(d.getDate()).padStart(2, '0')}`;
};

/** A delivery counts as "today" if it is scheduled today, or unscheduled and created today. */
const isTodays = (d: BackendDelivery, today: string) => {
  const o = d.order_details;
  const date =
    o?.scheduled_delivery_date ||
    o?.delivery_date ||
    o?.created_at?.slice(0, 10);
  return date === today;
};

/** Owner Home: money in, money owed, today's deliveries, and anything that needs a decision. */
export default function DashboardScreen() {
  const navigation = useNavigation<any>();
  const { t, lang, pick } = useT();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [deliveries, setDeliveries] = useState<BackendDelivery[]>([]);
  const [customers, setCustomers] = useState<BillingCustomer[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const [s, d, c] = await Promise.allSettled([
      billingService.getDashboardStats(),
      deliveryService.getDeliveries(),
      billingService.getCustomers(),
    ]);
    if (s.status === 'fulfilled') setStats(s.value);
    if (d.status === 'fulfilled')
      setDeliveries(Array.isArray(d.value) ? d.value : d.value.results || []);
    if (c.status === 'fulfilled')
      setCustomers(Array.isArray(c.value) ? c.value : []);
    setLoading(false);
    setRefreshing(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const today = useMemo(() => {
    const iso = todayISO();
    const list = deliveries.filter(d => isTodays(d, iso));
    const done = list.filter(d => d.status === 'delivered').length;
    const failed = list.filter(d => d.status === 'failed').length;
    const unassigned = list.filter(
      d => !d.driver && d.status !== 'delivered' && d.status !== 'failed',
    ).length;
    return { total: list.length, done, failed, unassigned };
  }, [deliveries]);

  const attention = [
    today.unassigned > 0 && {
      icon: 'person-add-outline',
      text: t('owner.unassigned', { n: today.unassigned }),
      to: 'Orders',
    },
    today.failed > 0 && {
      icon: 'close-circle-outline',
      text: t('owner.failed', { n: today.failed }),
      to: 'Orders',
    },
    (stats?.pending_orders_count ?? 0) > 0 && {
      icon: 'time-outline',
      text: t('owner.waiting', { n: stats!.pending_orders_count! }),
      to: 'Orders',
    },
  ].filter(Boolean) as Array<{ icon: string; text: string; to: string }>;

  const dateLabel = new Date().toLocaleDateString(
    lang === 'hi' ? 'hi-IN' : 'en-IN',
    {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    },
  );
  const overdue = stats?.defaulters_count ?? 0;
  const topDues = [...customers]
    .filter(c => toNumber(c.total_pending_amount) > 0)
    .sort(
      (a, b) =>
        toNumber(b.total_pending_amount) - toNumber(a.total_pending_amount),
    )
    .slice(0, 3);
  const progress = today.total ? today.done / today.total : 0;

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <ScreenHeader
        title={t('tab.today')}
        subtitle={dateLabel}
        showLogo
      />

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
          {/* Money in today, next to what was sold today */}
          <View style={[styles.block, styles.twoCol]}>
            <View style={styles.flex}>
              <Text style={styles.label}>{t('owner.collectedToday')}</Text>
              <Text style={styles.bigMoney}>
                {rupees(stats?.total_received)}
              </Text>
              <Text style={styles.sub}>
                {t('owner.cashUpi', {
                  cash: rupees(stats?.cash_received),
                  online: rupees(stats?.online_received),
                })}
              </Text>
            </View>
            <View style={[styles.flex, styles.colDivider]}>
              <Text style={styles.label}>{t('owner.salesToday')}</Text>
              <Text style={styles.money}>{rupees(stats?.total_sales)}</Text>
              <Text style={styles.sub}>
                {t('owner.billsCount', { n: stats?.invoices_count ?? 0 })}
              </Text>
            </View>
          </View>

          {/* Money owed (tap: who owes) */}
          <TouchableOpacity
            style={[styles.block, styles.row]}
            onPress={() => navigation.navigate('Customers', { filter: 'due' })}
            activeOpacity={0.7}
            accessibilityRole="button"
          >
            <View style={styles.flex}>
              <Text style={styles.label}>{t('owner.totalDue')}</Text>
              <Text style={styles.money}>{rupees(stats?.total_pending)}</Text>
              <Text style={[styles.sub, overdue > 0 && styles.warn]}>
                {overdue > 0
                  ? t('owner.overdue', { n: overdue })
                  : t('owner.noOverdue')}
              </Text>
            </View>
            <Icon name="chevron-forward" size={24} color={colors.textMuted} />
          </TouchableOpacity>

          {/* Today's deliveries */}
          <TouchableOpacity
            style={[styles.block, styles.row]}
            onPress={() => navigation.navigate('Orders')}
            activeOpacity={0.7}
            accessibilityRole="button"
          >
            <View style={styles.flex}>
              <Text style={styles.label}>
                {t('owner.deliveries')} · {t('owner.ordersToday')}{' '}
                {stats?.today_orders_count ?? 0}
              </Text>
              {today.total > 0 ? (
                <>
                  <Text style={styles.money}>
                    {t('owner.deliveredOf', {
                      done: today.done,
                      total: today.total,
                    })}
                  </Text>
                  <View style={styles.track}>
                    <View
                      style={[
                        styles.fill,
                        { width: `${Math.round(progress * 100)}%` },
                      ]}
                    />
                  </View>
                </>
              ) : (
                <Text style={styles.sub}>{t('owner.noDeliveries')}</Text>
              )}
            </View>
            <Icon name="chevron-forward" size={24} color={colors.textMuted} />
          </TouchableOpacity>

          {/* Who owes the most: name, amount, one-tap call */}
          {topDues.length > 0 ? (
            <>
              <View style={styles.sectionRow}>
                <Text style={styles.sectionTitle}>{t('owner.topDues')}</Text>
                <TouchableOpacity
                  onPress={() =>
                    navigation.navigate('Customers', { filter: 'due' })
                  }
                  style={styles.seeAll}
                  accessibilityRole="button"
                >
                  <Text style={styles.seeAllText}>{t('owner.seeAll')}</Text>
                </TouchableOpacity>
              </View>
              <View style={styles.group}>
                {topDues.map((c, i) => (
                  <TouchableOpacity
                    key={c.id}
                    style={[styles.dueRow, i > 0 && styles.divider]}
                    onPress={() =>
                      navigation.navigate('CustomerDetail', {
                        customerId: c.id,
                        customer: c,
                      })
                    }
                    accessibilityRole="button"
                  >
                    <View style={styles.flex}>
                      <Text style={styles.dueName} numberOfLines={1}>
                        {pick(c.name, c.name_hi)}
                      </Text>
                      <Text style={styles.dueAmount}>
                        {rupees(c.total_pending_amount)}
                      </Text>
                    </View>
                    {c.phone ? (
                      <TouchableOpacity
                        style={styles.callButton}
                        onPress={() => callPhone(c.phone)}
                        accessibilityRole="button"
                        accessibilityLabel={`${t('common.call')} ${c.name}`}
                      >
                        <Icon
                          name="call-outline"
                          size={22}
                          color={colors.primary}
                        />
                      </TouchableOpacity>
                    ) : null}
                  </TouchableOpacity>
                ))}
              </View>
            </>
          ) : null}

          {/* Only what needs a decision */}
          <Text style={styles.section}>{t('owner.attention')}</Text>
          {attention.length === 0 ? (
            <View style={styles.allGood}>
              <Icon
                name="checkmark-circle-outline"
                size={22}
                color={colors.primary}
              />
              <Text style={styles.allGoodText}>{t('owner.allGood')}</Text>
            </View>
          ) : (
            <View style={styles.group}>
              {attention.map((a, i) => (
                <TouchableOpacity
                  key={a.text}
                  style={[styles.attentionRow, i > 0 && styles.divider]}
                  onPress={() => navigation.navigate(a.to)}
                  accessibilityRole="button"
                >
                  <View style={styles.attentionIcon}>
                    <Icon name={a.icon} size={22} color="#B45309" />
                  </View>
                  <Text style={styles.attentionText}>{a.text}</Text>
                  <Icon
                    name="chevron-forward"
                    size={20}
                    color={colors.textMuted}
                  />
                </TouchableOpacity>
              ))}
            </View>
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
  flex: { flex: 1 },
  screen: { flex: 1, backgroundColor: colors.white },
  loader: { marginTop: 64 },
  content: { paddingHorizontal: 20, paddingBottom: 112 },
  block: {
    paddingVertical: 18,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  label: { fontSize: 15, fontWeight: '500', color: colors.textSecondary },
  bigMoney: {
    marginTop: 4,
    fontSize: 32,
    lineHeight: 40,
    fontWeight: '700',
    color: colors.primary,
    fontVariant: ['tabular-nums'],
  },
  money: {
    marginTop: 4,
    fontSize: 26,
    lineHeight: 32,
    fontWeight: '700',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  sub: { marginTop: 4, fontSize: 15, color: colors.textSecondary },
  warn: { color: '#B45309', fontWeight: '600' },
  track: {
    height: 6,
    marginTop: 10,
    borderRadius: 3,
    backgroundColor: '#F3F4F6',
    overflow: 'hidden',
  },
  fill: { height: 6, borderRadius: 3, backgroundColor: colors.primary },
  twoCol: { flexDirection: 'row', gap: 16 },
  colDivider: {
    paddingLeft: 16,
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderLeftColor: colors.border,
  },
  sectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 28,
    marginBottom: 10,
  },
  sectionTitle: { fontSize: 18, fontWeight: '600', color: colors.textPrimary },
  seeAll: { minHeight: 44, justifyContent: 'center', paddingLeft: 12 },
  seeAllText: { fontSize: 16, fontWeight: '600', color: colors.primary },
  dueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 64,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  dueName: { fontSize: 16, color: colors.textPrimary },
  dueAmount: {
    marginTop: 2,
    fontSize: 18,
    fontWeight: '700',
    color: '#B45309',
    fontVariant: ['tabular-nums'],
  },
  callButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  section: {
    marginTop: 28,
    marginBottom: 10,
    fontSize: 18,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  allGood: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
  },
  allGoodText: { fontSize: 16, color: colors.textSecondary },
  group: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  attentionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 64,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  divider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  attentionIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFFBEB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  attentionText: {
    flex: 1,
    fontSize: 16,
    lineHeight: 22,
    color: colors.textPrimary,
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
  fabText: { fontSize: 17, fontWeight: '700', color: colors.white },
});
