import React, { useCallback, useMemo, useState } from 'react';
import {
  View,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Text, TextInput } from '../../components/common/AppText';
import Icon from '../../components/common/Icon';
import ScreenHeader from '../../components/common/ScreenHeader';
import Sheet from '../../components/common/Sheet';
import SpeakButton from '../../components/common/SpeakButton';
import { appAlert } from '../../components/common/Dialog';
import {
  billingService,
  BillingCustomer,
  BackendInvoice,
  BackendPayment,
} from '../../services/billing.service';
import { pdfService } from '../../services/pdf.service';
import { useT } from '../../i18n/LanguageContext';
import { AppToast } from '../../utils/toast';
import { rupees, toNumber } from '../../utils/money';
import { callPhone, openWhatsApp } from '../../utils/contact';
import { colors } from '../../theme';

type Method = 'cash' | 'upi';

/**
 * One customer, all their money in one place: what they owe, collect a payment,
 * call / WhatsApp a reminder, bills and payments. Replaces Pending Payments, Ledger and Daily Bills.
 */
export default function CustomerDetailScreen({ route, navigation }: any) {
  const { t, pick, lang } = useT();
  const locale = lang === 'hi' ? 'hi-IN' : 'en-IN';
  const customerId = route.params?.customerId ?? route.params?.customer?.id;
  const [customer, setCustomer] = useState<BillingCustomer | null>(
    route.params?.customer ?? null,
  );
  const [bills, setBills] = useState<BackendInvoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [payOpen, setPayOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [duesOpen, setDuesOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<Method>('cash');
  const [note, setNote] = useState('');
  const [form, setForm] = useState({
    name: '',
    name_hi: '',
    phone: '',
    address: '',
  });

  const load = useCallback(async () => {
    if (customerId == null) return;
    const [c, b] = await Promise.allSettled([
      billingService.getCustomerById(customerId),
      billingService.getCustomerInvoices(customerId),
    ]);
    if (c.status === 'fulfilled') setCustomer(c.value);
    if (b.status === 'fulfilled')
      setBills(Array.isArray(b.value) ? b.value : []);
    if (c.status === 'rejected')
      AppToast.error('', (c.reason as any)?.message || t('home.loadFailed'));
    setLoading(false);
    setRefreshing(false);
  }, [customerId, t]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const due = toNumber(customer?.total_pending_amount);
  const name = customer ? pick(customer.name, customer.name_hi) : '';

  const { sortedBills, payments } = useMemo(() => {
    // Unpaid bills first, then newest first.
    const sorted = [...bills].sort(
      (a, b) =>
        Number(a.status === 'paid') - Number(b.status === 'paid') ||
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
    );
    // A payment can be spread over several bills: list each payment once.
    const seen = new Map<number, BackendPayment>();
    bills.forEach(bill =>
      (bill.payments || []).forEach(p => !p.is_reversed && seen.set(p.id, p)),
    );
    const list = [...seen.values()].sort(
      (a, b) =>
        new Date(b.received_at).getTime() - new Date(a.received_at).getTime(),
    );
    return { sortedBills: sorted, payments: list };
  }, [bills]);

  const shortDate = (iso: string) =>
    new Date(iso).toLocaleDateString(locale, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });

  const openPay = () => {
    setAmount(due > 0 ? String(Math.round(due * 100) / 100) : '');
    setMethod('cash');
    setNote('');
    setPayOpen(true);
  };

  const savePayment = async () => {
    const value = parseFloat(amount);
    if (!value || value <= 0) {
      AppToast.error('', t('pay.invalid'));
      return;
    }
    setBusy(true);
    try {
      await billingService.collectCustomerPayment(customerId, {
        amount: value,
        method,
        notes: note.trim() || undefined,
      });
      setPayOpen(false);
      AppToast.success(t('pay.saved', { amount: rupees(value), name }));
      load();
    } catch (err: any) {
      AppToast.error('', err?.message || t('toast.failed'));
    } finally {
      setBusy(false);
    }
  };

  const openDues = () => {
    setAmount('');
    setNote('');
    setDuesOpen(true);
  };

  const saveDues = async () => {
    const value = parseFloat(amount);
    if (!value || value <= 0) {
      AppToast.error('', t('pay.invalid'));
      return;
    }
    setBusy(true);
    try {
      await billingService.addPreviousDues(
        Number(customerId),
        value,
        note.trim() || undefined,
      );
      setDuesOpen(false);
      AppToast.success(t('dues.saved', { amount: rupees(value), name }));
      load();
    } catch (err: any) {
      AppToast.error('', err?.message || t('toast.failed'));
    } finally {
      setBusy(false);
    }
  };

  const openEdit = () => {
    if (!customer) return;
    setForm({
      name: customer.name,
      name_hi: customer.name_hi || '',
      phone: customer.phone || '',
      address: customer.address || '',
    });
    setEditOpen(true);
  };

  const saveEdit = async () => {
    setBusy(true);
    try {
      const updated = await billingService.updateCustomer(customerId, {
        name: form.name.trim(),
        name_hi: form.name_hi.trim(),
        phone: form.phone.trim(),
        address: form.address.trim(),
      });
      setCustomer(c => ({ ...(c as BillingCustomer), ...updated }));
      setEditOpen(false);
      AppToast.success(t('cust.saved'));
    } catch (err: any) {
      AppToast.error('', err?.message || t('toast.failed'));
    } finally {
      setBusy(false);
    }
  };

  const shareStatement = async () => {
    if (!customer) return;
    setBusy(true);
    try {
      const res = await pdfService.downloadCustomerLedgerPdf(
        customerId,
        customer.name,
      );
      await pdfService.sharePdfFile(res.filePath, t('cust.statement'));
    } catch (err: any) {
      AppToast.error('', err?.message || t('toast.failed'));
    } finally {
      setBusy(false);
    }
  };

  const remind = () => {
    if (!customer?.phone) {
      appAlert('', t('home.noPhone'));
      return;
    }
    openWhatsApp(
      customer.phone,
      t('cust.reminder', { name: customer.name, amount: rupees(due) }),
    );
  };

  const billLook = (b: BackendInvoice) =>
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

  if (loading && !customer) {
    return (
      <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
        <ScreenHeader title="" showBack hideBell />
        <ActivityIndicator
          style={styles.loader}
          size="large"
          color={colors.primary}
        />
      </SafeAreaView>
    );
  }

  const entered = parseFloat(amount) || 0;

  return (
    <SafeAreaView
      style={styles.screen}
      edges={['top', 'left', 'right', 'bottom']}
    >
      <ScreenHeader title={name} showBack hideBell />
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
        {customer?.phone || customer?.address ? (
          <Text style={styles.contact}>
            {[customer.phone, pick(customer.address, customer.address_hi)]
              .filter(Boolean)
              .join('  ·  ')}
          </Text>
        ) : null}

        {/* What they owe */}
        <View style={styles.dueRow}>
          <View style={styles.flex}>
            <Text style={styles.label}>{t('cust.due')}</Text>
            {due > 0 ? (
              <Text style={styles.dueAmount}>{rupees(due)}</Text>
            ) : (
              <Text style={styles.paidUp}>{t('cust.paidUp')}</Text>
            )}
          </View>
          <SpeakButton text={`${name}. ${t('cust.due')} ${rupees(due)}`} />
        </View>

        <TouchableOpacity
          style={styles.primary}
          onPress={openPay}
          activeOpacity={0.85}
          accessibilityRole="button"
        >
          <Icon name="cash-outline" size={24} color={colors.white} />
          <Text style={styles.primaryText}>{t('cust.collect')}</Text>
        </TouchableOpacity>

        <View style={styles.actions}>
          {[
            {
              icon: 'call-outline',
              label: t('common.call'),
              onPress: () => customer?.phone && callPhone(customer.phone),
            },
            {
              icon: 'logo-whatsapp',
              label: t('cust.whatsapp'),
              onPress: remind,
            },
            {
              icon: 'add',
              label: t('cust.newOrder'),
              onPress: () => navigation.navigate('NewOrder', { customer }),
            },
          ].map(a => (
            <TouchableOpacity
              key={a.label}
              style={styles.action}
              onPress={a.onPress}
              accessibilityRole="button"
            >
              <Icon name={a.icon} size={24} color={colors.primary} />
              <Text style={styles.actionText} numberOfLines={1}>
                {a.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <TouchableOpacity
          style={styles.linkRow}
          onPress={shareStatement}
          disabled={busy}
          accessibilityRole="button"
        >
          <Icon
            name="share-social-outline"
            size={22}
            color={colors.textPrimary}
          />
          <Text style={styles.linkText}>{t('cust.statement')}</Text>
          {busy ? (
            <ActivityIndicator color={colors.primary} />
          ) : (
            <Icon name="chevron-forward" size={20} color={colors.textMuted} />
          )}
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.linkRow}
          onPress={openDues}
          accessibilityRole="button"
        >
          <Icon name="time-outline" size={22} color={colors.textPrimary} />
          <Text style={styles.linkText}>{t('dues.add')}</Text>
          <Icon name="chevron-forward" size={20} color={colors.textMuted} />
        </TouchableOpacity>

        {/* Bills */}
        <Text style={styles.section}>{t('cust.bills')}</Text>
        {sortedBills.length === 0 ? (
          <Text style={styles.emptyText}>{t('cust.noBills')}</Text>
        ) : (
          sortedBills.map(b => {
            const look = billLook(b);
            return (
              <TouchableOpacity
                key={b.id}
                style={styles.listRow}
                onPress={() =>
                  navigation.navigate('InvoiceDetail', {
                    invoice: b,
                    invoiceId: b.id,
                  })
                }
                activeOpacity={0.7}
              >
                <View style={styles.flex}>
                  <Text style={styles.rowTitle}>{rupees(b.grand_total)}</Text>
                  <Text style={styles.rowMeta}>
                    {b.invoice_number} · {shortDate(b.created_at)}
                  </Text>
                </View>
                <View style={[styles.pill, { backgroundColor: look.bg }]}>
                  <Text style={[styles.pillText, { color: look.color }]}>
                    {look.label}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })
        )}

        {/* Payments */}
        <Text style={styles.section}>{t('cust.payments')}</Text>
        {payments.length === 0 ? (
          <Text style={styles.emptyText}>{t('cust.noPayments')}</Text>
        ) : (
          payments.map(p => (
            <View key={p.id} style={styles.listRow}>
              <View style={styles.payIcon}>
                <Icon
                  name={
                    p.method === 'cash'
                      ? 'cash-outline'
                      : 'phone-portrait-outline'
                  }
                  size={20}
                  color={colors.primary}
                />
              </View>
              <View style={styles.flex}>
                <Text style={styles.rowTitle}>{rupees(p.amount)}</Text>
                <Text style={styles.rowMeta}>
                  {p.method === 'cash' ? t('pay.cash') : t('pay.upi')} ·{' '}
                  {shortDate(p.received_at)}
                </Text>
              </View>
            </View>
          ))
        )}

        <TouchableOpacity
          style={[styles.linkRow, styles.editRow]}
          onPress={openEdit}
          accessibilityRole="button"
        >
          <Icon name="create-outline" size={22} color={colors.textPrimary} />
          <Text style={styles.linkText}>{t('cust.edit')}</Text>
          <Icon name="chevron-forward" size={20} color={colors.textMuted} />
        </TouchableOpacity>
      </ScrollView>

      {/* Collect payment */}
      <Sheet
        scroll
        visible={payOpen}
        title={t('pay.title')}
        onClose={() => !busy && setPayOpen(false)}
      >
        <Text style={styles.fieldLabel}>{t('pay.amount')}</Text>
        <View style={styles.amountField}>
          <Text style={styles.rupee}>₹</Text>
          <TextInput
            style={styles.amountInput}
            value={amount}
            onChangeText={v => setAmount(v.replace(/[^0-9.]/g, ''))}
            keyboardType="decimal-pad"
            selectTextOnFocus
            accessibilityLabel={t('pay.amount')}
          />
        </View>
        {due > 0 && entered > due ? (
          <Text style={styles.hint}>{t('pay.moreThanDue')}</Text>
        ) : null}

        <Text style={[styles.fieldLabel, styles.gapTop]}>
          {t('pay.method')}
        </Text>
        <View style={styles.methods}>
          {(
            [
              ['cash', 'cash-outline', 'pay.cash'],
              ['upi', 'phone-portrait-outline', 'pay.upi'],
            ] as const
          ).map(([m, icon, label]) => (
            <TouchableOpacity
              key={m}
              style={[styles.method, method === m && styles.methodOn]}
              onPress={() => setMethod(m)}
              accessibilityRole="button"
              accessibilityState={{ selected: method === m }}
            >
              <Icon
                name={icon}
                size={26}
                color={method === m ? colors.white : colors.textPrimary}
              />
              <Text
                style={[styles.methodText, method === m && styles.methodTextOn]}
              >
                {t(label)}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <TextInput
          style={[styles.input, styles.gapTop]}
          value={note}
          onChangeText={setNote}
          placeholder={t('pay.note')}
          placeholderTextColor={colors.textMuted}
        />

        <TouchableOpacity
          style={[
            styles.primary,
            styles.gapTop,
            (busy || entered <= 0) && styles.dim,
          ]}
          onPress={savePayment}
          disabled={busy || entered <= 0}
          accessibilityRole="button"
        >
          {busy ? (
            <ActivityIndicator color={colors.white} />
          ) : (
            <Text style={styles.primaryText}>
              {t('pay.save')} {entered > 0 ? rupees(entered) : ''}
            </Text>
          )}
        </TouchableOpacity>
      </Sheet>

      {/* Money owed from before the app, saved as a "Previous dues" bill */}
      <Sheet
        scroll
        visible={duesOpen}
        title={t('dues.add')}
        onClose={() => !busy && setDuesOpen(false)}
      >
        <Text style={styles.fieldLabel}>{t('pay.amount')}</Text>
        <View style={styles.amountField}>
          <Text style={styles.rupee}>₹</Text>
          <TextInput
            style={styles.amountInput}
            value={amount}
            onChangeText={v => setAmount(v.replace(/[^0-9.]/g, ''))}
            keyboardType="decimal-pad"
            autoFocus
            accessibilityLabel={t('pay.amount')}
          />
        </View>
        <Text style={styles.hint}>{t('dues.help')}</Text>
        <TextInput
          style={[styles.input, styles.gapTop]}
          value={note}
          onChangeText={setNote}
          placeholder={t('pay.note')}
          placeholderTextColor={colors.textMuted}
        />
        <TouchableOpacity
          style={[
            styles.primary,
            styles.gapTop,
            (busy || entered <= 0) && styles.dim,
          ]}
          onPress={saveDues}
          disabled={busy || entered <= 0}
          accessibilityRole="button"
        >
          {busy ? (
            <ActivityIndicator color={colors.white} />
          ) : (
            <Text style={styles.primaryText}>
              {t('dues.save')} {entered > 0 ? rupees(entered) : ''}
            </Text>
          )}
        </TouchableOpacity>
      </Sheet>

      {/* Edit details (incl. the automatic Hindi name, which the owner can correct) */}
      <Sheet
        scroll
        visible={editOpen}
        title={t('cust.edit')}
        onClose={() => !busy && setEditOpen(false)}
      >
        {(
          [
            ['name', 'profile.name', 'default'],
            ['name_hi', 'cust.nameHi', 'default'],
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
          style={[styles.primary, (busy || !form.name.trim()) && styles.dim]}
          onPress={saveEdit}
          disabled={busy || !form.name.trim()}
          accessibilityRole="button"
        >
          {busy ? (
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
  loader: { marginTop: 64 },
  content: { paddingHorizontal: 20, paddingBottom: 40 },
  contact: {
    marginTop: 12,
    fontSize: 15,
    lineHeight: 21,
    color: colors.textSecondary,
  },
  dueRow: { flexDirection: 'row', alignItems: 'center', marginTop: 16 },
  label: { fontSize: 15, fontWeight: '500', color: colors.textSecondary },
  dueAmount: {
    marginTop: 2,
    fontSize: 36,
    lineHeight: 44,
    fontWeight: '700',
    color: '#B45309',
    fontVariant: ['tabular-nums'],
  },
  paidUp: {
    marginTop: 2,
    fontSize: 26,
    lineHeight: 34,
    fontWeight: '700',
    color: colors.primary,
  },
  primary: {
    height: 60,
    marginTop: 16,
    borderRadius: 12,
    backgroundColor: colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  primaryText: { fontSize: 19, fontWeight: '700', color: colors.white },
  dim: { opacity: 0.6 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 10 },
  action: {
    flex: 1,
    height: 64,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  actionText: { fontSize: 14, fontWeight: '600', color: colors.textPrimary },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 56,
    marginTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  editRow: { marginTop: 28 },
  linkText: { flex: 1, fontSize: 17, color: colors.textPrimary },
  section: {
    marginTop: 28,
    marginBottom: 4,
    fontSize: 18,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  emptyText: { paddingVertical: 12, fontSize: 16, color: colors.textSecondary },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 64,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  rowTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  rowMeta: { marginTop: 2, fontSize: 14, color: colors.textSecondary },
  pill: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  pillText: { fontSize: 14, fontWeight: '600' },
  payIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primaryBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  field: { marginBottom: 14 },
  fieldLabel: {
    marginBottom: 6,
    fontSize: 15,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  gapTop: { marginTop: 16 },
  amountField: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 68,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.primary,
  },
  rupee: {
    fontSize: 28,
    fontWeight: '600',
    color: colors.textSecondary,
    marginRight: 6,
  },
  amountInput: {
    flex: 1,
    fontSize: 30,
    fontWeight: '700',
    color: colors.textPrimary,
    paddingVertical: 0,
  },
  hint: { marginTop: 8, fontSize: 14, lineHeight: 20, color: '#B45309' },
  methods: { flexDirection: 'row', gap: 10 },
  method: {
    flex: 1,
    height: 64,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  methodOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  methodText: { fontSize: 17, fontWeight: '600', color: colors.textPrimary },
  methodTextOn: { color: colors.white },
  input: {
    height: 56,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.borderDark,
    fontSize: 17,
    color: colors.textPrimary,
  },
});
