import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  useFocusEffect,
  useNavigation,
  useRoute,
} from '@react-navigation/native';
import { Text, TextInput } from '../../components/common/AppText';
import Icon from '../../components/common/Icon';
import ScreenHeader from '../../components/common/ScreenHeader';
import Sheet from '../../components/common/Sheet';
import {
  billingService,
  BillingCustomer,
} from '../../services/billing.service';
import { useT } from '../../i18n/LanguageContext';
import { AppToast } from '../../utils/toast';
import { rupees, toNumber } from '../../utils/money';
import { colors } from '../../theme';

type Filter = 'all' | 'due';

const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .map(w => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

/** Owner customer list: who owes what, biggest dues first. */
export default function CustomersScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { t, pick } = useT();
  const [customers, setCustomers] = useState<BillingCustomer[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [addOpen, setAddOpen] = useState(false);
  const [form, setForm] = useState({ name: '', phone: '', address: '' });
  const [saving, setSaving] = useState(false);

  // Home's "Total due" opens this tab already filtered to customers who owe money.
  useEffect(() => {
    if (route.params?.filter === 'due') setFilter('due');
  }, [route.params?.filter]);

  const load = useCallback(async () => {
    try {
      const list = await billingService.getCustomers();
      setCustomers(Array.isArray(list) ? list : []);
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

  const { rows, totalDue, dueCount } = useMemo(() => {
    const q = query.trim().toLowerCase();
    let total = 0;
    let count = 0;
    for (const c of customers) {
      const due = toNumber(c.total_pending_amount);
      if (due > 0) {
        total += due;
        count++;
      }
    }
    const list = customers
      .filter(c => filter === 'all' || toNumber(c.total_pending_amount) > 0)
      .filter(
        c =>
          !q ||
          c.name.toLowerCase().includes(q) ||
          (c.name_hi || '').includes(query.trim()) ||
          (c.phone || '').includes(q),
      )
      .sort(
        (a, b) =>
          toNumber(b.total_pending_amount) - toNumber(a.total_pending_amount) ||
          a.name.localeCompare(b.name),
      );
    return { rows: list, totalDue: total, dueCount: count };
  }, [customers, query, filter]);

  const saveCustomer = async () => {
    if (!form.name.trim()) return;
    setSaving(true);
    try {
      const created = await billingService.createCustomer({
        name: form.name.trim(),
        phone: form.phone.trim(),
        address: form.address.trim(),
      });
      setAddOpen(false);
      setForm({ name: '', phone: '', address: '' });
      AppToast.success(t('cust.saved'));
      navigation.navigate('CustomerDetail', {
        customerId: created.id,
        customer: created,
      });
    } catch (err: any) {
      AppToast.error('', err?.message || t('toast.failed'));
    } finally {
      setSaving(false);
    }
  };

  const renderRow = ({ item }: { item: BillingCustomer }) => {
    const due = toNumber(item.total_pending_amount);
    const name = pick(item.name, item.name_hi);
    return (
      <TouchableOpacity
        style={styles.row}
        onPress={() =>
          navigation.navigate('CustomerDetail', {
            customerId: item.id,
            customer: item,
          })
        }
        activeOpacity={0.7}
      >
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{initialsOf(item.name)}</Text>
        </View>
        <View style={styles.flex}>
          <Text style={styles.name} numberOfLines={1}>
            {name}
          </Text>
          {item.phone ? <Text style={styles.meta}>{item.phone}</Text> : null}
        </View>
        {due > 0 ? (
          <View style={styles.right}>
            <Text style={styles.dueAmount}>{rupees(due)}</Text>
            <Text style={styles.dueLabel}>{t('cust.due')}</Text>
          </View>
        ) : (
          <Text style={styles.paid}>{t('cust.paidUp')}</Text>
        )}
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <ScreenHeader
        title={t('tab.customers')}
        subtitle={
          dueCount > 0
            ? t('cust.totalDue', { amount: rupees(totalDue), n: dueCount })
            : undefined
        }
      />

      <View style={styles.search}>
        <Icon name="search" size={22} color={colors.textSecondary} />
        <TextInput
          style={styles.searchInput}
          value={query}
          onChangeText={setQuery}
          placeholder={t('cust.search')}
          placeholderTextColor={colors.textMuted}
          autoCorrect={false}
          accessibilityLabel={t('cust.search')}
        />
      </View>

      <View style={styles.filters}>
        {(['all', 'due'] as Filter[]).map(f => (
          <TouchableOpacity
            key={f}
            style={[styles.chip, filter === f && styles.chipOn]}
            onPress={() => setFilter(f)}
            accessibilityRole="button"
            accessibilityState={{ selected: filter === f }}
          >
            <Text style={[styles.chipText, filter === f && styles.chipTextOn]}>
              {f === 'all' ? t('cust.all') : t('cust.owes')}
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
          keyExtractor={c => String(c.id)}
          renderItem={renderRow}
          contentContainerStyle={styles.listContent}
          keyboardShouldPersistTaps="handled"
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
            <Text style={styles.empty}>{t('cust.none')}</Text>
          }
        />
      )}

      <TouchableOpacity
        style={styles.fab}
        onPress={() => setAddOpen(true)}
        activeOpacity={0.85}
        accessibilityRole="button"
      >
        <Icon name="person-add-outline" size={22} color={colors.white} />
        <Text style={styles.fabText}>{t('cust.add')}</Text>
      </TouchableOpacity>

      <Sheet
        scroll
        visible={addOpen}
        title={t('cust.add')}
        onClose={() => setAddOpen(false)}
      >
        {(
          [
            ['name', 'profile.name', 'default'],
            ['phone', 'cust.phone', 'phone-pad'],
            ['address', 'cust.address', 'default'],
          ] as const
        ).map(([key, label, keyboard]) => (
          <View key={key} style={styles.field}>
            <Text style={styles.fieldLabel}>{t(label)}</Text>
            <TextInput
              style={styles.input}
              value={form[key]}
              onChangeText={v => setForm(f => ({ ...f, [key]: v }))}
              keyboardType={keyboard}
              maxLength={key === 'phone' ? 10 : undefined}
              accessibilityLabel={t(label)}
            />
          </View>
        ))}
        <TouchableOpacity
          style={[styles.primary, (saving || !form.name.trim()) && styles.dim]}
          onPress={saveCustomer}
          disabled={saving || !form.name.trim()}
          accessibilityRole="button"
        >
          {saving ? (
            <ActivityIndicator color={colors.white} />
          ) : (
            <Text style={styles.primaryText}>{t('profile.save')}</Text>
          )}
        </TouchableOpacity>
      </Sheet>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { flex: 1, backgroundColor: colors.white },
  loader: { marginTop: 48 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 52,
    marginHorizontal: 20,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.borderDark,
  },
  searchInput: {
    flex: 1,
    fontSize: 17,
    color: colors.textPrimary,
    paddingVertical: 0,
  },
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
  listContent: { paddingBottom: 112 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 72,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primaryBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 16, fontWeight: '700', color: colors.primary },
  name: { fontSize: 17, fontWeight: '600', color: colors.textPrimary },
  meta: {
    marginTop: 2,
    fontSize: 15,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  right: { alignItems: 'flex-end' },
  dueAmount: {
    fontSize: 18,
    fontWeight: '700',
    color: '#B45309',
    fontVariant: ['tabular-nums'],
  },
  dueLabel: { fontSize: 13, color: colors.textSecondary },
  paid: { fontSize: 15, fontWeight: '500', color: colors.primary },
  empty: {
    textAlign: 'center',
    marginTop: 40,
    fontSize: 17,
    color: colors.textSecondary,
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
  field: { marginBottom: 14 },
  fieldLabel: {
    marginBottom: 6,
    fontSize: 15,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  input: {
    height: 56,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.borderDark,
    fontSize: 18,
    color: colors.textPrimary,
  },
  primary: {
    height: 60,
    marginTop: 6,
    borderRadius: 12,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dim: { opacity: 0.6 },
  primaryText: { fontSize: 19, fontWeight: '700', color: colors.white },
});
