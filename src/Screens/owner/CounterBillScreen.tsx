import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text, TextInput } from '../../components/common/AppText';
import Icon from '../../components/common/Icon';
import ScreenHeader from '../../components/common/ScreenHeader';
import Sheet from '../../components/common/Sheet';
import ProductThumb from '../../components/common/ProductThumb';
import {
  billingService,
  BillingCustomer,
} from '../../services/billing.service';
import { productService, BackendProduct } from '../../services/product.service';
import { useT } from '../../i18n/LanguageContext';
import { AppToast } from '../../utils/toast';
import { rupees, toNumber } from '../../utils/money';
import { colors } from '../../theme';

type Paid = 'full' | 'part' | 'later';
type Method = 'cash' | 'upi';

/**
 * Counter sale: pick the customer, tap items, then say how much was paid now.
 * Creates the bill and records the payment in one call; prices come from the product list.
 */
export default function CounterBillScreen({ navigation, route }: any) {
  const { t, pick } = useT();
  const [customer, setCustomer] = useState<BillingCustomer | null>(
    route?.params?.customer ?? null,
  );
  const [customers, setCustomers] = useState<BillingCustomer[]>([]);
  const [query, setQuery] = useState('');
  const [customerSheet, setCustomerSheet] = useState(false);
  const [newCustomer, setNewCustomer] = useState<{
    name: string;
    phone: string;
  } | null>(null);
  const [products, setProducts] = useState<BackendProduct[]>([]);
  const [qty, setQty] = useState<Record<number, number>>({});
  const [payOpen, setPayOpen] = useState(false);
  const [paid, setPaid] = useState<Paid>('full');
  const [method, setMethod] = useState<Method>('cash');
  const [partAmount, setPartAmount] = useState('');
  const [discount, setDiscount] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    productService
      .getProducts({ available: true })
      .then(list => setProducts(Array.isArray(list) ? list : []))
      .catch(() => setProducts([]));
    billingService
      .getCustomers()
      .then(list => setCustomers(Array.isArray(list) ? list : []))
      .catch(() => setCustomers([]));
  }, []);

  const lines = useMemo(
    () => products.filter(p => (qty[p.id] || 0) > 0),
    [products, qty],
  );
  const total = lines.reduce(
    (sum, p) => sum + toNumber(p.price) * qty[p.id],
    0,
  );
  const discountValue = Math.min(toNumber(discount), total);
  const toPay = total - discountValue;
  const received =
    paid === 'full' ? toPay : paid === 'part' ? toNumber(partAmount) : 0;

  const found = useMemo(() => {
    const q = query.trim().toLowerCase();
    return customers
      .filter(
        c =>
          !q ||
          c.name.toLowerCase().includes(q) ||
          (c.phone || '').includes(q) ||
          (c.name_hi || '').includes(query.trim()),
      )
      .slice(0, 50);
  }, [customers, query]);

  const change = (id: number, delta: number) =>
    setQty(q => ({ ...q, [id]: Math.max(0, (q[id] || 0) + delta) }));

  const addCustomer = async () => {
    if (!newCustomer?.name.trim()) return;
    try {
      const created = await billingService.createCustomer({
        name: newCustomer.name.trim(),
        phone: newCustomer.phone.trim(),
      });
      setCustomers(cs => [created, ...cs]);
      setCustomer(created);
      setNewCustomer(null);
      setCustomerSheet(false);
    } catch (err: any) {
      AppToast.error('', err?.message || t('toast.failed'));
    }
  };

  const next = () => {
    if (!customer) return AppToast.error('', t('cb.needCustomer'));
    if (lines.length === 0) return AppToast.error('', t('cb.needItems'));
    setPaid('full');
    setPartAmount('');
    setPayOpen(true);
  };

  const save = async () => {
    if (!customer) return;
    if (received > toPay + 0.001) return AppToast.error('', t('cb.tooMuch'));
    setSaving(true);
    try {
      const bill = await billingService.createInvoice({
        customer_id: customer.id,
        customer_name: customer.name,
        customer_phone: customer.phone || '',
        discount_amount: discountValue,
        items: lines.map(p => ({ product_id: p.id, quantity: qty[p.id] })),
        initial_payment_amount: received,
        initial_payment_method: method,
      });
      setPayOpen(false);
      AppToast.success(t('cb.saved', { amount: rupees(bill.grand_total) }));
      navigation.replace('InvoiceDetail', {
        invoice: bill,
        invoiceId: bill.id,
      });
    } catch (err: any) {
      AppToast.error('', err?.message || t('toast.failed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView
      style={styles.screen}
      edges={['top', 'left', 'right', 'bottom']}
    >
      <ScreenHeader title={t('more.counterBill')} showBack hideBell />

      <TouchableOpacity
        style={styles.customer}
        onPress={() => setCustomerSheet(true)}
        accessibilityRole="button"
      >
        <Icon
          name="person-outline"
          size={22}
          color={customer ? colors.textPrimary : colors.textMuted}
        />
        <Text
          style={[styles.customerText, !customer && styles.placeholder]}
          numberOfLines={1}
        >
          {customer
            ? pick(customer.name, customer.name_hi)
            : t('cb.pickCustomer')}
        </Text>
        {customer && toNumber(customer.total_pending_amount) > 0 ? (
          <Text style={styles.due}>
            {t('cust.due')} {rupees(customer.total_pending_amount)}
          </Text>
        ) : null}
        <Icon name="chevron-forward" size={20} color={colors.textMuted} />
      </TouchableOpacity>

      <FlatList
        data={products}
        keyExtractor={p => String(p.id)}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <ActivityIndicator style={styles.loader} color={colors.primary} />
        }
        renderItem={({ item }) => {
          const n = qty[item.id] || 0;
          return (
            <View style={styles.productRow}>
              <ProductThumb uri={item.image_url} size={64} />
              <View style={styles.flex}>
                <Text
                  style={[styles.productName, n > 0 && styles.chosen]}
                  numberOfLines={2}
                >
                  {pick(item.name, item.name_hi)}
                </Text>
                <Text style={styles.price}>{rupees(item.price)}</Text>
              </View>
              <TouchableOpacity
                style={[styles.step, n === 0 && styles.stepOff]}
                onPress={() => change(item.id, -1)}
                disabled={n === 0}
                accessibilityRole="button"
              >
                <Icon
                  name="remove"
                  size={24}
                  color={n === 0 ? colors.textMuted : colors.textPrimary}
                />
              </TouchableOpacity>
              <Text style={styles.qty}>{n}</Text>
              <TouchableOpacity
                style={[styles.step, styles.stepAdd]}
                onPress={() => change(item.id, 1)}
                accessibilityRole="button"
              >
                <Icon name="add" size={24} color={colors.white} />
              </TouchableOpacity>
            </View>
          );
        }}
      />

      <View style={styles.footer}>
        <View>
          <Text style={styles.totalLabel}>{t('newOrder.total')}</Text>
          <Text style={styles.totalValue}>{rupees(total)}</Text>
        </View>
        <TouchableOpacity
          style={[
            styles.primary,
            styles.flex,
            lines.length === 0 && styles.dim,
          ]}
          onPress={next}
          accessibilityRole="button"
        >
          <Text style={styles.primaryText}>{t('cb.next')}</Text>
        </TouchableOpacity>
      </View>

      {/* Customer: search, or add a new one without leaving the bill */}
      <Sheet
        scroll={!!newCustomer}
        visible={customerSheet}
        title={t('cb.pickCustomer')}
        onClose={() => setCustomerSheet(false)}
      >
        {newCustomer ? (
          <>
            {(['name', 'phone'] as const).map(k => (
              <TextInput
                key={k}
                style={[styles.input, styles.gap]}
                value={newCustomer[k]}
                onChangeText={v =>
                  setNewCustomer(c => ({
                    ...(c as { name: string; phone: string }),
                    [k]: v,
                  }))
                }
                placeholder={k === 'name' ? t('profile.name') : t('cust.phone')}
                placeholderTextColor={colors.textMuted}
                keyboardType={k === 'phone' ? 'phone-pad' : 'default'}
                maxLength={k === 'phone' ? 10 : undefined}
                autoFocus={k === 'name'}
              />
            ))}
            <TouchableOpacity
              style={[styles.primary, !newCustomer.name.trim() && styles.dim]}
              onPress={addCustomer}
              disabled={!newCustomer.name.trim()}
            >
              <Text style={styles.primaryText}>{t('cb.addAndUse')}</Text>
            </TouchableOpacity>
          </>
        ) : (
          <>
            <View style={styles.search}>
              <Icon name="search" size={20} color={colors.textSecondary} />
              <TextInput
                style={styles.searchInput}
                value={query}
                onChangeText={setQuery}
                placeholder={t('cust.search')}
                placeholderTextColor={colors.textMuted}
                autoCorrect={false}
              />
            </View>
            <TouchableOpacity
              style={styles.sheetRow}
              onPress={() => setNewCustomer({ name: query, phone: '' })}
            >
              <View style={styles.newRow}>
                <Icon
                  name="person-add-outline"
                  size={22}
                  color={colors.primary}
                />
                <Text style={styles.newText}>{t('cb.newCustomer')}</Text>
              </View>
            </TouchableOpacity>
            <FlatList
              style={styles.sheetList}
              data={found}
              keyExtractor={c => String(c.id)}
              keyboardShouldPersistTaps="handled"
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={styles.sheetRow}
                  onPress={() => {
                    setCustomer(item);
                    setCustomerSheet(false);
                  }}
                >
                  <Text style={styles.sheetName}>
                    {pick(item.name, item.name_hi)}
                  </Text>
                  {item.phone ? (
                    <Text style={styles.sheetMeta}>{item.phone}</Text>
                  ) : null}
                </TouchableOpacity>
              )}
            />
          </>
        )}
      </Sheet>

      {/* Payment */}
      <Sheet
        scroll
        visible={payOpen}
        title={t('cb.payTitle')}
        onClose={() => !saving && setPayOpen(false)}
      >
        <Text style={styles.label}>{t('cb.paidNow')}</Text>
        <View style={styles.segment}>
          {(['full', 'part', 'later'] as Paid[]).map(p => (
            <TouchableOpacity
              key={p}
              style={[styles.segmentItem, paid === p && styles.segmentOn]}
              onPress={() => setPaid(p)}
              accessibilityRole="button"
              accessibilityState={{ selected: paid === p }}
            >
              <Text
                style={[styles.segmentText, paid === p && styles.segmentTextOn]}
              >
                {t(`cb.${p}`)}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {paid === 'part' ? (
          <View style={[styles.moneyInput, styles.gap]}>
            <Text style={styles.rupee}>₹</Text>
            <TextInput
              style={styles.moneyText}
              value={partAmount}
              onChangeText={v => setPartAmount(v.replace(/[^0-9.]/g, ''))}
              placeholder={t('cb.received')}
              placeholderTextColor={colors.textMuted}
              keyboardType="decimal-pad"
              autoFocus
            />
          </View>
        ) : null}

        {paid !== 'later' ? (
          <View style={[styles.segment, styles.gap]}>
            {(
              [
                ['cash', 'cash-outline', 'pay.cash'],
                ['upi', 'phone-portrait-outline', 'pay.upi'],
              ] as const
            ).map(([m, icon, label]) => (
              <TouchableOpacity
                key={m}
                style={[
                  styles.segmentItem,
                  styles.methodItem,
                  method === m && styles.segmentOn,
                ]}
                onPress={() => setMethod(m)}
                accessibilityRole="button"
                accessibilityState={{ selected: method === m }}
              >
                <Icon
                  name={icon}
                  size={22}
                  color={method === m ? colors.white : colors.textPrimary}
                />
                <Text
                  style={[
                    styles.segmentText,
                    method === m && styles.segmentTextOn,
                  ]}
                >
                  {t(label)}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        ) : null}

        <View style={[styles.moneyInput, styles.gap]}>
          <Text style={styles.rupee}>₹</Text>
          <TextInput
            style={styles.moneyText}
            value={discount}
            onChangeText={v => setDiscount(v.replace(/[^0-9.]/g, ''))}
            placeholder={t('cb.discount')}
            placeholderTextColor={colors.textMuted}
            keyboardType="decimal-pad"
          />
        </View>

        <View style={styles.summary}>
          <Text style={styles.summaryLabel}>{t('cb.toPay')}</Text>
          <Text style={styles.summaryValue}>{rupees(toPay)}</Text>
        </View>

        <TouchableOpacity
          style={[styles.primary, saving && styles.dim]}
          onPress={save}
          disabled={saving}
          accessibilityRole="button"
        >
          {saving ? (
            <ActivityIndicator color={colors.white} />
          ) : (
            <Text style={styles.primaryText}>{t('cb.save')}</Text>
          )}
        </TouchableOpacity>
      </Sheet>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { flex: 1, backgroundColor: colors.white },
  loader: { marginTop: 32 },
  customer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 60,
    marginHorizontal: 20,
    marginTop: 12,
    marginBottom: 4,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.borderDark,
  },
  customerText: {
    flex: 1,
    fontSize: 18,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  placeholder: { color: colors.textMuted, fontWeight: '400' },
  due: { fontSize: 14, fontWeight: '600', color: '#B45309' },
  listContent: { paddingBottom: 16 },
  productRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 80,
    paddingHorizontal: 20,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  productName: { fontSize: 17, color: colors.textPrimary },
  chosen: { fontWeight: '600' },
  price: {
    marginTop: 2,
    fontSize: 15,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  step: {
    width: 52,
    height: 52,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepOff: { opacity: 0.5 },
  stepAdd: { backgroundColor: colors.primary, borderColor: colors.primary },
  qty: {
    minWidth: 30,
    textAlign: 'center',
    fontSize: 20,
    fontWeight: '700',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  totalLabel: { fontSize: 14, color: colors.textSecondary },
  totalValue: {
    fontSize: 24,
    fontWeight: '700',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  primary: {
    height: 60,
    borderRadius: 12,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dim: { opacity: 0.6 },
  primaryText: { fontSize: 19, fontWeight: '700', color: colors.white },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 52,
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
  sheetList: { maxHeight: 360 },
  sheetRow: {
    minHeight: 60,
    justifyContent: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  newRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  newText: { fontSize: 17, fontWeight: '600', color: colors.primary },
  sheetName: { fontSize: 17, fontWeight: '600', color: colors.textPrimary },
  sheetMeta: { marginTop: 2, fontSize: 14, color: colors.textSecondary },
  input: {
    height: 56,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.borderDark,
    fontSize: 18,
    color: colors.textPrimary,
  },
  gap: { marginTop: 12, marginBottom: 4 },
  label: {
    marginBottom: 8,
    fontSize: 16,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  segment: { flexDirection: 'row', gap: 8 },
  segmentItem: {
    flex: 1,
    height: 56,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  methodItem: { flexDirection: 'row', gap: 8 },
  segmentOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  segmentText: { fontSize: 17, fontWeight: '600', color: colors.textPrimary },
  segmentTextOn: { color: colors.white },
  moneyInput: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 56,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.borderDark,
  },
  rupee: { fontSize: 20, color: colors.textSecondary, marginRight: 4 },
  moneyText: {
    flex: 1,
    fontSize: 18,
    color: colors.textPrimary,
    paddingVertical: 0,
  },
  summary: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginVertical: 16,
  },
  summaryLabel: { fontSize: 16, color: colors.textSecondary },
  summaryValue: {
    fontSize: 26,
    fontWeight: '700',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
});
