import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Text, TextInput } from '../../components/common/AppText';
import { SafeAreaView } from 'react-native-safe-area-context';
import Icon from '../../components/common/Icon';
import DeliveryHeader from '../../components/common/ScreenHeader';
import SpeakButton from '../../components/common/SpeakButton';
import ProductThumb from '../../components/common/ProductThumb';
import {
  customerService,
  CustomerContact,
} from '../../services/customer.service';
import { productService, BackendProduct } from '../../services/product.service';
import { orderService } from '../../services/order.service';
import deliveryService, {
  DeliveryPartnerProfile,
} from '../../services/delivery.service';
import { useApp } from '../../context/AppContext';
import offlineDeliveryService from '../../services/offlineDelivery.service';
import { useT } from '../../i18n/LanguageContext';
import { AppToast } from '../../utils/toast';
import { colors } from '../../theme';

const rupees = (n: number) =>
  `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

const isoDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate(),
  ).padStart(2, '0')}`;

/**
 * New order for an existing customer (partner and owner).
 * Partner: the backend assigns it to them. Owner: also picks who delivers and when.
 * Prices always come from the server price list.
 */
export default function NewOrderScreen({ navigation, route }: any) {
  const { t, pick } = useT();
  const { userRole } = useApp();
  const isOwner = userRole === 'ADMIN';
  // Started from a customer page: skip straight to choosing items.
  const [customer, setCustomer] = useState<CustomerContact | null>(
    route?.params?.customer ?? null,
  );
  const [partners, setPartners] = useState<DeliveryPartnerProfile[]>([]);
  const [partnerId, setPartnerId] = useState<number | null>(null);
  const [day, setDay] = useState<'today' | 'tomorrow'>('today');
  const [query, setQuery] = useState('');
  const [customers, setCustomers] = useState<CustomerContact[]>([]);
  const [searching, setSearching] = useState(true);
  const [products, setProducts] = useState<BackendProduct[]>([]);
  const [qty, setQty] = useState<Record<number, number>>({});
  const [placing, setPlacing] = useState(false);

  // Server-side search, debounced so typing doesn't fire a request per key.
  useEffect(() => {
    let alive = true;
    setSearching(true);
    const timer = setTimeout(() => {
      customerService
        .searchCustomers(query)
        .then(list => alive && setCustomers(list))
        .catch(() => alive && setCustomers([]))
        .finally(() => alive && setSearching(false));
    }, 300);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [query]);

  useEffect(() => {
    if (!isOwner) return;
    deliveryService
      .getDeliveryPartners()
      .then(list =>
        setPartners(
          (Array.isArray(list) ? list : []).filter(p => p.is_active !== false),
        ),
      )
      .catch(() => setPartners([]));
  }, [isOwner]);

  useEffect(() => {
    productService
      .getProducts({ available: true })
      .then(list => setProducts(Array.isArray(list) ? list : []))
      .catch(() => setProducts([]));
  }, []);

  const lines = useMemo(
    () => products.filter(p => (qty[p.id] || 0) > 0),
    [products, qty],
  );
  const total = lines.reduce(
    (sum, p) => sum + (parseFloat(p.price) || 0) * qty[p.id],
    0,
  );

  const change = (id: number, delta: number) =>
    setQty(q => ({ ...q, [id]: Math.max(0, (q[id] || 0) + delta) }));

  const place = async () => {
    if (!customer || lines.length === 0) return;
    setPlacing(true);
    try {
      await orderService.createOrder({
        customer_id: customer.id,
        delivery_address: customer.address || '',
        items: lines.map(p => ({ product_id: p.id, quantity: qty[p.id] })),
        ...(isOwner
          ? {
              delivery_partner_id: partnerId,
              scheduled_delivery_date:
                day === 'tomorrow'
                  ? isoDate(new Date(Date.now() + 86400000))
                  : null,
            }
          : {}),
      });
      AppToast.success(t('newOrder.placed'));
      navigation.goBack();
    } catch (err: any) {
      const offline = offlineDeliveryService.isNetworkOutageError(err);
      AppToast.error(
        '',
        offline
          ? t('newOrder.needInternet')
          : err?.message || t('toast.failed'),
      );
    } finally {
      setPlacing(false);
    }
  };

  return (
    <SafeAreaView
      style={styles.screen}
      edges={['top', 'left', 'right', 'bottom']}
    >
      <DeliveryHeader title={t('newOrder.title')} showBack hideBell />

      {!customer ? (
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.headingRow}>
            <Text style={styles.heading}>{t('newOrder.pickCustomer')}</Text>
            <SpeakButton text={t('newOrder.help')} />
          </View>
          <View style={styles.search}>
            <Icon name="search" size={22} color={colors.textSecondary} />
            <TextInput
              style={styles.searchInput}
              value={query}
              onChangeText={setQuery}
              placeholder={t('newOrder.search')}
              placeholderTextColor={colors.textMuted}
              autoCorrect={false}
              accessibilityLabel={t('newOrder.search')}
            />
          </View>
          <FlatList
            data={customers}
            keyExtractor={c => String(c.id)}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.listContent}
            ListEmptyComponent={
              searching ? (
                <ActivityIndicator
                  style={styles.loader}
                  color={colors.primary}
                />
              ) : (
                <Text style={styles.empty}>{t('newOrder.noCustomers')}</Text>
              )
            }
            renderItem={({ item }) => (
              <TouchableOpacity
                style={styles.customerRow}
                onPress={() => setCustomer(item)}
                activeOpacity={0.7}
              >
                <View style={styles.flex}>
                  <Text style={styles.customerName} numberOfLines={1}>
                    {pick(item.name, item.name_hi)}
                  </Text>
                  <Text style={styles.customerMeta} numberOfLines={1}>
                    {[item.phone, pick(item.address, item.address_hi)]
                      .filter(Boolean)
                      .join('  ·  ')}
                  </Text>
                </View>
                <Icon
                  name="chevron-forward"
                  size={20}
                  color={colors.textMuted}
                />
              </TouchableOpacity>
            )}
          />
        </KeyboardAvoidingView>
      ) : (
        <>
          <View style={styles.selected}>
            <View style={styles.flex}>
              <Text style={styles.customerName} numberOfLines={1}>
                {pick(customer.name, customer.name_hi)}
              </Text>
              {customer.address ? (
                <Text style={styles.customerMeta} numberOfLines={1}>
                  {pick(customer.address, customer.address_hi)}
                </Text>
              ) : null}
            </View>
            <TouchableOpacity
              style={styles.changeButton}
              onPress={() => setCustomer(null)}
              accessibilityRole="button"
            >
              <Text style={styles.changeText}>{t('newOrder.change')}</Text>
            </TouchableOpacity>
          </View>

          {!isOwner ? (
            <View style={styles.headingRow}>
              <Text style={styles.heading}>{t('newOrder.pickItems')}</Text>
            </View>
          ) : null}

          <FlatList
            data={products}
            keyExtractor={p => String(p.id)}
            contentContainerStyle={styles.listContent}
            ListHeaderComponent={
              isOwner ? (
                <View style={styles.ownerOptions}>
                  <Text style={styles.optionLabel}>
                    {t('orders.pickPartner')}
                  </Text>
                  <View style={styles.chips}>
                    {[
                      {
                        id: null as number | null,
                        name: t('orders.decideLater'),
                      },
                      ...partners,
                    ].map(p => (
                      <TouchableOpacity
                        key={String(p.id)}
                        style={[
                          styles.chip,
                          partnerId === p.id && styles.chipOn,
                        ]}
                        onPress={() => setPartnerId(p.id)}
                        accessibilityRole="button"
                        accessibilityState={{ selected: partnerId === p.id }}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            partnerId === p.id && styles.chipTextOn,
                          ]}
                        >
                          {p.name}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  <Text style={styles.optionLabel}>{t('orders.when')}</Text>
                  <View style={styles.chips}>
                    {(['today', 'tomorrow'] as const).map(d => (
                      <TouchableOpacity
                        key={d}
                        style={[styles.chip, day === d && styles.chipOn]}
                        onPress={() => setDay(d)}
                        accessibilityRole="button"
                        accessibilityState={{ selected: day === d }}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            day === d && styles.chipTextOn,
                          ]}
                        >
                          {d === 'today'
                            ? t('orders.today')
                            : t('orders.tomorrow')}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  <Text style={[styles.optionLabel, styles.optionGap]}>
                    {t('newOrder.pickItems')}
                  </Text>
                </View>
              ) : null
            }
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
                      style={[
                        styles.productName,
                        n > 0 && styles.productChosen,
                      ]}
                      numberOfLines={2}
                    >
                      {pick(item.name, item.name_hi)}
                    </Text>
                    <Text style={styles.productPrice}>
                      {rupees(parseFloat(item.price) || 0)}
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={[styles.step, n === 0 && styles.stepDisabled]}
                    onPress={() => change(item.id, -1)}
                    disabled={n === 0}
                    accessibilityRole="button"
                    accessibilityLabel={`${item.name} −1`}
                  >
                    <Icon
                      name="remove"
                      size={24}
                      color={n === 0 ? colors.textMuted : colors.textPrimary}
                    />
                  </TouchableOpacity>
                  <Text style={styles.stepValue}>{n}</Text>
                  <TouchableOpacity
                    style={[styles.step, styles.stepAdd]}
                    onPress={() => change(item.id, 1)}
                    accessibilityRole="button"
                    accessibilityLabel={`${item.name} +1`}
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
                (lines.length === 0 || placing) && styles.primaryDisabled,
              ]}
              onPress={place}
              disabled={lines.length === 0 || placing}
              accessibilityRole="button"
            >
              {placing ? (
                <ActivityIndicator color={colors.white} />
              ) : (
                <Text style={styles.primaryText}>{t('newOrder.place')}</Text>
              )}
            </TouchableOpacity>
          </View>
        </>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  ownerOptions: { paddingHorizontal: 20, paddingTop: 8 },
  optionLabel: {
    marginTop: 12,
    marginBottom: 8,
    fontSize: 17,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  optionGap: { marginTop: 20, fontSize: 20, fontWeight: '700' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 48,
    paddingHorizontal: 16,
    justifyContent: 'center',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipOn: {
    backgroundColor: colors.textPrimary,
    borderColor: colors.textPrimary,
  },
  chipText: { fontSize: 16, fontWeight: '500', color: colors.textPrimary },
  chipTextOn: { color: colors.white },
  flex: { flex: 1 },
  screen: { flex: 1, backgroundColor: colors.white },
  loader: { marginTop: 32 },
  headingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 8,
  },
  heading: { fontSize: 20, fontWeight: '700', color: colors.textPrimary },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 56,
    marginHorizontal: 20,
    marginBottom: 8,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.borderDark,
  },
  searchInput: {
    flex: 1,
    fontSize: 18,
    color: colors.textPrimary,
    paddingVertical: 0,
  },
  listContent: { paddingBottom: 24 },
  empty: {
    textAlign: 'center',
    marginTop: 32,
    fontSize: 17,
    color: colors.textSecondary,
  },
  customerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 68,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  customerName: { fontSize: 18, fontWeight: '600', color: colors.textPrimary },
  customerMeta: { marginTop: 2, fontSize: 15, color: colors.textSecondary },
  selected: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginHorizontal: 20,
    marginTop: 12,
    padding: 14,
    borderRadius: 14,
    backgroundColor: colors.primaryBg,
  },
  changeButton: {
    minHeight: 48,
    paddingHorizontal: 8,
    justifyContent: 'center',
  },
  changeText: { fontSize: 17, fontWeight: '600', color: colors.primary },
  productRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 76,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  productName: { fontSize: 17, color: colors.textPrimary },
  productChosen: { fontWeight: '600' },
  productPrice: {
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
  stepDisabled: { opacity: 0.5 },
  stepAdd: { backgroundColor: colors.primary, borderColor: colors.primary },
  stepValue: {
    minWidth: 32,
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
    flex: 1,
    height: 60,
    borderRadius: 12,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryDisabled: { backgroundColor: colors.primaryBorder },
  primaryText: { fontSize: 19, fontWeight: '700', color: colors.white },
});
