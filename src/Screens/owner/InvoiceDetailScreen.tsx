import React, { useCallback, useState } from 'react';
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
import { appAlert } from '../../components/common/Dialog';
import BillReviewModal from '../../components/billing/BillReviewModal';
import {
  billingService,
  BackendInvoice,
  Daywise,
} from '../../services/billing.service';
import { pdfService } from '../../services/pdf.service';
import { useT } from '../../i18n/LanguageContext';
import { StringKey } from '../../i18n/strings';
import { AppToast } from '../../utils/toast';
import { rupees, toNumber } from '../../utils/money';
import { callPhone } from '../../utils/contact';
import { colors } from '../../theme';

type Method = 'cash' | 'upi';

/**
 * One bill: how much, how much is paid, collect the rest, share the PDF, undo a wrong payment, edit.
 * Opens only by the bill's real id (never parsed out of the bill number).
 */
export default function InvoiceDetailScreen({ route, navigation }: any) {
  const { t, lang } = useT();
  const locale = lang === 'hi' ? 'hi-IN' : 'en-IN';
  const billId: number | undefined =
    route.params?.invoiceId ?? route.params?.invoice?.id;
  const [bill, setBill] = useState<BackendInvoice | null>(
    route.params?.invoice?.id ? route.params.invoice : null,
  );
  // undefined = still loading, null = show the item list instead
  const [daywise, setDaywise] = useState<Daywise | null>();
  const [loading, setLoading] = useState(!bill);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [payOpen, setPayOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<Method>('cash');

  const load = useCallback(async () => {
    if (billId == null) {
      setLoading(false);
      return;
    }
    try {
      // Set together, so an edited bill never shows its old table next to the new total
      const [live, table] = await Promise.all([
        billingService.getInvoiceDetail(billId),
        billingService
          .getInvoiceBreakdown(billId)
          .then(b => b.daywise ?? null)
          .catch(() => null),
      ]);
      setBill(live);
      setDaywise(table);
    } catch (err: any) {
      setDaywise(d => d ?? null);
      AppToast.error('', err?.message || t('home.loadFailed'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [billId, t]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (loading || !bill) {
    return (
      <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
        <ScreenHeader title="" showBack hideBell />
        {loading ? (
          <ActivityIndicator
            style={styles.loader}
            size="large"
            color={colors.primary}
          />
        ) : (
          <Text style={styles.empty}>{t('home.loadFailed')}</Text>
        )}
      </SafeAreaView>
    );
  }

  const pending = toNumber(bill.pending_amount);
  const discount = toNumber(bill.discount_amount);
  const date = (iso: string) =>
    new Date(iso).toLocaleDateString(locale, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  const status =
    bill.status === 'paid'
      ? {
          label: t('cust.billPaid'),
          color: colors.primary,
          bg: colors.primaryBg,
        }
      : bill.status === 'partially_paid'
      ? { label: t('cust.billPart'), color: '#B45309', bg: '#FFFBEB' }
      : { label: t('cust.billUnpaid'), color: '#B91C1C', bg: '#FEF2F2' };

  const openPay = () => {
    setAmount(String(Math.round(pending * 100) / 100));
    setMethod('cash');
    setPayOpen(true);
  };

  const collect = async () => {
    const value = parseFloat(amount);
    if (!value || value <= 0) return AppToast.error('', t('pay.invalid'));
    setBusy(true);
    try {
      await billingService.addPayment(bill.id, {
        amount: value,
        method: method === 'cash' ? 'cash' : 'online',
      });
      setPayOpen(false);
      AppToast.success(
        t('pay.saved', { amount: rupees(value), name: bill.customer_name }),
      );
      load();
    } catch (err: any) {
      AppToast.error('', err?.message || t('toast.failed'));
    } finally {
      setBusy(false);
    }
  };

  const undo = (paymentId: number, paid: string) =>
    appAlert(
      t('bill.undoTitle'),
      t('bill.undoWhy', { amount: rupees(paid) }),
      [
        ...(
          ['bill.wrongAmount', 'bill.twice', 'bill.otherReason'] as StringKey[]
        ).map(reason => ({
          text: t(reason),
          style: 'destructive' as const,
          onPress: async () => {
            try {
              // Saved in English so the owner's records read the same in any language.
              await billingService.reversePayment(
                paymentId,
                reason === 'bill.otherReason'
                  ? 'Other'
                  : reason === 'bill.twice'
                  ? 'Entered twice'
                  : 'Wrong amount',
              );
              AppToast.success(t('bill.undone'));
              load();
            } catch (err: any) {
              AppToast.error('', err?.message || t('toast.failed'));
            }
          },
        })),
        { text: t('common.cancel'), style: 'cancel' as const },
      ],
      { tone: 'danger' },
    );

  const share = async () => {
    setBusy(true);
    try {
      await pdfService.shareInvoicePdf(bill.id, bill.invoice_number);
    } catch (err: any) {
      AppToast.error('', err?.message || t('toast.failed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView
      style={styles.screen}
      edges={['top', 'left', 'right', 'bottom']}
    >
      <ScreenHeader
        title={t('bill.title', { n: bill.invoice_number })}
        showBack
        hideBell
      />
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
        <TouchableOpacity
          style={styles.customer}
          onPress={() =>
            bill.customer &&
            navigation.navigate('CustomerDetail', { customerId: bill.customer })
          }
          activeOpacity={0.7}
          accessibilityRole="button"
        >
          <View style={styles.flex}>
            <Text style={styles.customerName}>{bill.customer_name}</Text>
            <Text style={styles.meta}>
              {date(bill.created_at)}
              {bill.billing_period ? `  ·  ${bill.billing_period}` : ''}
            </Text>
          </View>
          <View style={[styles.pill, { backgroundColor: status.bg }]}>
            <Text style={[styles.pillText, { color: status.color }]}>
              {status.label}
            </Text>
          </View>
        </TouchableOpacity>

        {/* Money */}
        <Text style={styles.label}>{t('bill.total')}</Text>
        <Text style={styles.total}>{rupees(bill.grand_total)}</Text>
        <View style={styles.moneyRow}>
          <View style={styles.flex}>
            <Text style={styles.label}>{t('bill.paid')}</Text>
            <Text style={styles.money}>{rupees(bill.total_paid)}</Text>
          </View>
          <View style={[styles.flex, styles.colDivider]}>
            <Text style={styles.label}>{t('bill.left')}</Text>
            <Text style={[styles.money, pending > 0 && styles.due]}>
              {rupees(pending)}
            </Text>
          </View>
        </View>

        {pending > 0 ? (
          <TouchableOpacity
            style={styles.primary}
            onPress={openPay}
            accessibilityRole="button"
          >
            <Icon name="cash-outline" size={24} color={colors.white} />
            <Text style={styles.primaryText}>{t('cust.collect')}</Text>
          </TouchableOpacity>
        ) : null}

        <View style={styles.actions}>
          {[
            {
              icon: 'share-social-outline',
              label: t('bill.share'),
              onPress: share,
            },
            ...(bill.customer_phone
              ? [
                  {
                    icon: 'call-outline',
                    label: t('common.call'),
                    onPress: () => callPhone(bill.customer_phone),
                  },
                ]
              : []),
            {
              icon: 'create-outline',
              label: t('bill.edit'),
              onPress: () => setEditOpen(true),
            },
          ].map(a => (
            <TouchableOpacity
              key={a.label}
              style={styles.action}
              onPress={a.onPress}
              disabled={busy}
              accessibilityRole="button"
            >
              <Icon name={a.icon} size={22} color={colors.primary} />
              <Text style={styles.actionText} numberOfLines={1}>
                {a.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Date | products | Total ₹; a plain item list if the bill can't be split by date */}
        <Text style={styles.section}>
          {t(daywise ? 'bill.byDate' : 'order.items')}
        </Text>
        {daywise === undefined ? (
          <ActivityIndicator color={colors.primary} />
        ) : daywise ? (
          <ScrollView horizontal contentContainerStyle={styles.grow}>
            <View style={styles.grow}>
              <View style={[styles.tr, styles.trHead]}>
                <Text style={[styles.tdDate, styles.th]}>{t('bill.date')}</Text>
                {daywise.products.map((name, i) => (
                  <Text
                    key={i}
                    style={[styles.td, styles.th]}
                    numberOfLines={2}
                  >
                    {name === 'Other items' ? t('bill.otherItems') : name}
                  </Text>
                ))}
                <Text style={[styles.tdTotal, styles.th]}>
                  {t('newOrder.total')} ₹
                </Text>
              </View>
              {daywise.rows.map(([day, quantities, dayTotal]) => (
                <View key={day} style={styles.tr}>
                  <Text style={styles.tdDate}>
                    {new Date(`${day}T00:00:00`).toLocaleDateString(locale, {
                      day: 'numeric',
                      month: 'short',
                    })}
                  </Text>
                  {quantities.map((q, i) => (
                    <Text key={i} style={styles.td}>
                      {q || '–'}
                    </Text>
                  ))}
                  <Text style={styles.tdTotal}>{rupees(dayTotal)}</Text>
                </View>
              ))}
              <View style={[styles.tr, styles.trTotal]}>
                <Text style={[styles.tdDate, styles.bold]}>
                  {t('newOrder.total')}
                </Text>
                {daywise.totals[0].map((q, i) => (
                  <Text key={i} style={[styles.td, styles.bold]}>
                    {q}
                  </Text>
                ))}
                <Text style={styles.tdTotal}>{rupees(daywise.totals[1])}</Text>
              </View>
            </View>
          </ScrollView>
        ) : (
          bill.items.map(it => (
            <View key={it.id} style={styles.itemRow}>
              <View style={styles.flex}>
                <Text style={styles.itemName}>{it.product_name}</Text>
                <Text style={styles.meta}>
                  {it.quantity} × {rupees(it.unit_price)}
                </Text>
              </View>
              <Text style={styles.itemTotal}>{rupees(it.total_price)}</Text>
            </View>
          ))
        )}
        {discount > 0 ? (
          <View style={styles.sumRow}>
            <Text style={styles.meta}>{t('bill.discount')}</Text>
            <Text style={styles.sumValue}>− {rupees(discount)}</Text>
          </View>
        ) : null}
        {/* The table already ends with a total, so repeat it only after a discount */}
        {!daywise || discount > 0 ? (
          <View style={styles.sumRow}>
            <Text style={styles.sumLabel}>{t('newOrder.total')}</Text>
            <Text style={styles.sumTotal}>{rupees(bill.grand_total)}</Text>
          </View>
        ) : null}

        {/* Payments */}
        <Text style={styles.section}>{t('cust.payments')}</Text>
        {(bill.payments || []).length === 0 ? (
          <Text style={styles.emptyText}>{t('cust.noPayments')}</Text>
        ) : (
          bill.payments.map(p => (
            <View key={p.id} style={styles.itemRow}>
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
                <Text style={[styles.itemName, p.is_reversed && styles.struck]}>
                  {rupees(p.amount)}
                </Text>
                <Text style={styles.meta}>
                  {p.method === 'cash' ? t('pay.cash') : t('pay.upi')} ·{' '}
                  {date(p.received_at)}
                  {p.is_reversed ? `  ·  ${t('bill.reversed')}` : ''}
                </Text>
              </View>
              {!p.is_reversed ? (
                <TouchableOpacity
                  style={styles.undo}
                  onPress={() => undo(p.id, p.amount)}
                  accessibilityRole="button"
                >
                  <Text style={styles.undoText}>{t('bill.undo')}</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          ))
        )}
      </ScrollView>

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
          />
        </View>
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
                size={24}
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
        <TouchableOpacity
          style={[styles.primary, busy && styles.dim]}
          onPress={collect}
          disabled={busy}
          accessibilityRole="button"
        >
          {busy ? (
            <ActivityIndicator color={colors.white} />
          ) : (
            <Text style={styles.primaryText}>{t('pay.save')}</Text>
          )}
        </TouchableOpacity>
      </Sheet>

      <BillReviewModal
        visible={editOpen}
        onClose={() => setEditOpen(false)}
        mode="edit_invoice"
        invoiceId={bill.id}
        invoiceNumber={bill.invoice_number}
        customerName={bill.customer_name}
        customerPhone={bill.customer_phone}
        deliveryDate={bill.created_at.slice(0, 10)}
        initialItems={bill.items.map(it => ({
          id: it.id,
          product_id: it.product,
          product_name: it.product_name,
          quantity: it.quantity,
          unit_price: String(it.unit_price),
        }))}
        initialDiscount={String(discount)}
        initialNotes={bill.notes || ''}
        initialDueDate={bill.due_date || null}
        onSaveSuccess={() => {
          setEditOpen(false);
          load();
        }}
        saveAction={async payload => {
          await billingService.editBill(bill.id, payload);
          AppToast.success(t('bill.updated'));
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { flex: 1, backgroundColor: colors.white },
  loader: { marginTop: 64 },
  empty: {
    textAlign: 'center',
    marginTop: 48,
    fontSize: 17,
    color: colors.textSecondary,
  },
  content: { paddingHorizontal: 20, paddingBottom: 40 },
  customer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 16,
  },
  customerName: { fontSize: 20, fontWeight: '700', color: colors.textPrimary },
  meta: { marginTop: 2, fontSize: 14, color: colors.textSecondary },
  pill: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 },
  pillText: { fontSize: 14, fontWeight: '600' },
  label: { fontSize: 15, fontWeight: '500', color: colors.textSecondary },
  total: {
    marginTop: 2,
    fontSize: 36,
    lineHeight: 44,
    fontWeight: '700',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  moneyRow: { flexDirection: 'row', gap: 16, marginTop: 12 },
  colDivider: {
    paddingLeft: 16,
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderLeftColor: colors.border,
  },
  money: {
    marginTop: 2,
    fontSize: 22,
    fontWeight: '700',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  due: { color: '#B45309' },
  primary: {
    height: 60,
    marginTop: 18,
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
  section: {
    marginTop: 28,
    marginBottom: 4,
    fontSize: 18,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 60,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  grow: { flexGrow: 1 },
  tr: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
    paddingHorizontal: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  trHead: { backgroundColor: colors.primary },
  trTotal: { backgroundColor: colors.primaryBg },
  th: { fontSize: 14, fontWeight: '600', color: colors.white },
  tdDate: { width: 64, fontSize: 15, color: colors.textPrimary },
  td: {
    width: 72,
    flexGrow: 1,
    paddingLeft: 8,
    fontSize: 15,
    textAlign: 'right',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  tdTotal: {
    width: 96,
    paddingLeft: 8,
    fontSize: 15,
    fontWeight: '600',
    textAlign: 'right',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  bold: { fontWeight: '700' },
  itemName: { fontSize: 16, fontWeight: '500', color: colors.textPrimary },
  itemTotal: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  struck: { textDecorationLine: 'line-through', color: colors.textSecondary },
  sumRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 10,
  },
  sumValue: {
    fontSize: 16,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  sumLabel: { fontSize: 16, fontWeight: '600', color: colors.textPrimary },
  sumTotal: {
    fontSize: 20,
    fontWeight: '700',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  emptyText: { paddingVertical: 12, fontSize: 16, color: colors.textSecondary },
  payIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primaryBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  undo: { minHeight: 44, paddingHorizontal: 12, justifyContent: 'center' },
  undoText: { fontSize: 15, fontWeight: '600', color: colors.danger },
  fieldLabel: {
    marginBottom: 6,
    fontSize: 15,
    fontWeight: '600',
    color: colors.textPrimary,
  },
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
  methods: { flexDirection: 'row', gap: 10, marginVertical: 16 },
  method: {
    flex: 1,
    height: 60,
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
});
