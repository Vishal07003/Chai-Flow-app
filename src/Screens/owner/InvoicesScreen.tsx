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
import ScreenHeader from '../../components/common/ScreenHeader';
import { billingService, BackendInvoice } from '../../services/billing.service';
import { useT } from '../../i18n/LanguageContext';
import { AppToast } from '../../utils/toast';
import { rupees, toNumber } from '../../utils/money';
import { colors } from '../../theme';

type Filter = 'unpaid' | 'all';

/** All bills across customers. Payments are collected on the customer page (oldest bill first). */
export default function InvoicesScreen() {
  const navigation = useNavigation<any>();
  const { t, lang } = useT();
  const [bills, setBills] = useState<BackendInvoice[]>([]);
  const [filter, setFilter] = useState<Filter>('unpaid');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const list = await billingService.getInvoices();
      setBills(Array.isArray(list) ? list : []);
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

  const { rows, unpaidTotal } = useMemo(() => {
    const unpaid = bills.filter(b => b.status !== 'paid');
    return {
      rows: (filter === 'unpaid' ? unpaid : bills).sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
      ),
      unpaidTotal: unpaid.reduce(
        (sum, b) => sum + toNumber(b.pending_amount),
        0,
      ),
    };
  }, [bills, filter]);

  const locale = lang === 'hi' ? 'hi-IN' : 'en-IN';
  const look = (b: BackendInvoice) =>
    b.status === 'paid'
      ? {
          label: t('cust.billPaid'),
          color: colors.primary,
          bg: colors.primaryBg,
        }
      : b.status === 'partially_paid'
      ? {
          label: t('cust.billLeft', { amount: rupees(b.pending_amount) }),
          color: '#B45309',
          bg: '#FFFBEB',
        }
      : { label: t('cust.billUnpaid'), color: '#B91C1C', bg: '#FEF2F2' };

  const renderRow = ({ item }: { item: BackendInvoice }) => {
    const l = look(item);
    return (
      <TouchableOpacity
        style={styles.row}
        onPress={() =>
          navigation.navigate('InvoiceDetail', {
            invoice: item,
            invoiceId: item.id,
          })
        }
        activeOpacity={0.7}
      >
        <View style={styles.flex}>
          <Text style={styles.name} numberOfLines={1}>
            {item.customer_name || t('common.customer')}
          </Text>
          <Text style={styles.meta}>
            {item.invoice_number} ·{' '}
            {new Date(item.created_at).toLocaleDateString(locale, {
              day: 'numeric',
              month: 'short',
            })}
          </Text>
        </View>
        <View style={styles.right}>
          <Text style={styles.amount}>{rupees(item.grand_total)}</Text>
          <View style={[styles.pill, { backgroundColor: l.bg }]}>
            <Text style={[styles.pillText, { color: l.color }]}>{l.label}</Text>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <ScreenHeader
        title={t('more.bills')}
        subtitle={
          unpaidTotal > 0
            ? t('bills.dueTotal', { amount: rupees(unpaidTotal) })
            : undefined
        }
        showBack
        hideBell
      />
      <View style={styles.filters}>
        {(['unpaid', 'all'] as Filter[]).map(f => (
          <TouchableOpacity
            key={f}
            style={[styles.chip, filter === f && styles.chipOn]}
            onPress={() => setFilter(f)}
            accessibilityRole="button"
            accessibilityState={{ selected: filter === f }}
          >
            <Text style={[styles.chipText, filter === f && styles.chipTextOn]}>
              {f === 'unpaid' ? t('bills.unpaid') : t('cust.all')}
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
          keyExtractor={b => String(b.id)}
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
            <Text style={styles.empty}>{t('bills.none')}</Text>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { flex: 1, backgroundColor: colors.white },
  loader: { marginTop: 48 },
  filters: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 20,
    paddingVertical: 12,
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
  listContent: { paddingBottom: 32 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 76,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  name: { fontSize: 17, fontWeight: '600', color: colors.textPrimary },
  meta: { marginTop: 2, fontSize: 14, color: colors.textSecondary },
  right: { alignItems: 'flex-end', gap: 4 },
  amount: {
    fontSize: 17,
    fontWeight: '700',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  pill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  pillText: { fontSize: 13, fontWeight: '600' },
  empty: {
    textAlign: 'center',
    marginTop: 40,
    fontSize: 17,
    color: colors.textSecondary,
  },
});
