import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  ScrollView,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  Switch,
  StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text, TextInput } from '../../components/common/AppText';
import Icon from '../../components/common/Icon';
import ScreenHeader from '../../components/common/ScreenHeader';
import Sheet from '../../components/common/Sheet';
import ProductThumb from '../../components/common/ProductThumb';
import TimePickerModal from '../../components/common/TimePickerModal';
import { appAlert } from '../../components/common/Dialog';
import {
  orderService,
  DailyDeliverySchedule,
} from '../../services/order.service';
import { productService, BackendProduct } from '../../services/product.service';
import deliveryService, {
  DeliveryPartnerProfile,
} from '../../services/delivery.service';
import {
  customerService,
  CustomerContact,
} from '../../services/customer.service';
import { useT } from '../../i18n/LanguageContext';
import { AppToast } from '../../utils/toast';
import {
  groupSlots,
  parseDays,
  SlotItem,
  timeLabel,
} from '../../utils/schedule';
import { colors } from '../../theme';

type Group = { key: string; time: string; items: SlotItem[] };

const isoDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate(),
  ).padStart(2, '0')}`;
let nextKey = 0;
const newKey = () => `g${nextKey++}`;

/**
 * Create / edit a regular customer's daily delivery: who, which partner, which days,
 * and one or more delivery times, each with its items. Prices come from the product list.
 */
export default function CreateEditDailyScheduleScreen({
  route,
  navigation,
}: any) {
  const { t, pick } = useT();
  const existing: DailyDeliverySchedule | undefined = route.params?.schedule;
  const preset = route.params?.customer;

  const [customer, setCustomer] = useState<{
    id: number;
    name: string;
    address?: string;
  } | null>(
    existing
      ? {
          id: existing.customer_profile,
          name: existing.customer_name,
          address: existing.delivery_address,
        }
      : preset
      ? { id: preset.id, name: preset.name, address: preset.address }
      : null,
  );
  const [partnerId, setPartnerId] = useState<number | null>(
    existing?.delivery_partner ?? null,
  );
  const [days, setDays] = useState<number[]>(
    existing ? parseDays(existing.weekdays) : [0, 1, 2, 3, 4, 5, 6],
  );
  const [groups, setGroups] = useState<Group[]>(() => {
    if (existing?.slots?.length)
      return groupSlots(existing.slots).map(g => ({ key: newKey(), ...g }));
    if (existing?.items?.length)
      return [
        {
          key: newKey(),
          time: existing.delivery_time.slice(0, 5),
          items: existing.items.map(i => ({
            productId: i.product,
            name: i.product_name,
            quantity: i.quantity,
          })),
        },
      ];
    return [{ key: newKey(), time: '07:00', items: [] }];
  });
  const [active, setActive] = useState(existing?.is_active ?? true);

  const [partners, setPartners] = useState<DeliveryPartnerProfile[]>([]);
  const [products, setProducts] = useState<BackendProduct[]>([]);
  const [customerSheet, setCustomerSheet] = useState(false);
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<CustomerContact[]>([]);
  const [itemSheetFor, setItemSheetFor] = useState<string | null>(null);
  const [timeFor, setTimeFor] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    deliveryService
      .getDeliveryPartners()
      .then(list =>
        setPartners(
          (Array.isArray(list) ? list : []).filter(p => p.is_active !== false),
        ),
      )
      .catch(() => setPartners([]));
    productService
      .getProducts({ available: true })
      .then(list => setProducts(Array.isArray(list) ? list : []))
      .catch(() => setProducts([]));
  }, []);

  useEffect(() => {
    if (!customerSheet) return;
    const timer = setTimeout(() => {
      customerService
        .searchCustomers(query)
        .then(setFound)
        .catch(() => setFound([]));
    }, 300);
    return () => clearTimeout(timer);
  }, [query, customerSheet]);

  const photoOf = useMemo(
    () => new Map(products.map(p => [p.id, p])),
    [products],
  );
  const dayShort = t('sch.daysShort').split(',');

  const toggleDay = (d: number) =>
    setDays(ds =>
      ds.includes(d)
        ? ds.filter(x => x !== d)
        : [...ds, d].sort((a, b) => a - b),
    );

  const changeQty = (key: string, productId: number, delta: number) =>
    setGroups(gs =>
      gs.map(g =>
        g.key !== key
          ? g
          : {
              ...g,
              items: g.items
                .map(i =>
                  i.productId === productId
                    ? { ...i, quantity: i.quantity + delta }
                    : i,
                )
                .filter(i => i.quantity > 0),
            },
      ),
    );

  const addItem = (key: string, p: BackendProduct) => {
    setGroups(gs =>
      gs.map(g =>
        g.key !== key || g.items.some(i => i.productId === p.id)
          ? g
          : {
              ...g,
              items: [
                ...g.items,
                { productId: p.id, name: p.name, quantity: 1 },
              ],
            },
      ),
    );
    setItemSheetFor(null);
  };

  const save = async () => {
    if (!customer) return AppToast.error('', t('sch.needCustomer'));
    if (!partnerId) return AppToast.error('', t('sch.needPartner'));
    if (days.length === 0) return AppToast.error('', t('sch.needDays'));
    if (groups.some(g => g.items.length === 0))
      return AppToast.error('', t('sch.needItems'));
    if (new Set(groups.map(g => g.time)).size !== groups.length)
      return AppToast.error('', t('sch.sameTime'));

    const sorted = [...groups].sort((a, b) => a.time.localeCompare(b.time));
    const slots = sorted.flatMap(g =>
      g.items.map(i => ({
        delivery_time: `${g.time}:00`,
        product_id: i.productId,
        quantity: i.quantity,
      })),
    );
    // Per-product daily totals (the schedule's summary items); prices come from the product list.
    const totals = new Map<number, number>();
    slots.forEach(s =>
      totals.set(s.product_id, (totals.get(s.product_id) || 0) + s.quantity),
    );

    const payload = {
      customer_id: customer.id,
      delivery_partner_id: partnerId,
      weekdays: days.join(','),
      delivery_time: `${sorted[0].time}:00`,
      delivery_address: customer.address || existing?.delivery_address || '',
      start_date: existing?.start_date || isoDate(new Date()),
      is_active: active,
      notes: existing?.notes || '',
      items: [...totals.entries()].map(([product_id, quantity]) => ({
        product_id,
        quantity,
      })),
      slots,
    };
    setSaving(true);
    try {
      if (existing)
        await orderService.updateDailySchedule(existing.id, payload);
      else await orderService.createDailySchedule(payload);
      AppToast.success(t('sch.saved'));
      navigation.goBack();
    } catch (err: any) {
      AppToast.error('', err?.message || t('toast.failed'));
    } finally {
      setSaving(false);
    }
  };

  const skip = () =>
    existing &&
    appAlert(
      t('sch.skip'),
      undefined,
      [
        ...[0, 1].map(offset => ({
          text: offset === 0 ? t('sch.skipToday') : t('sch.skipTomorrow'),
          onPress: async () => {
            const date = isoDate(new Date(Date.now() + offset * 86400000));
            try {
              await orderService.cancelDateDelivery(
                existing.id,
                date,
                'Skipped by owner',
              );
              AppToast.success(
                t('sch.skipped', {
                  date: offset === 0 ? t('orders.today') : t('orders.tomorrow'),
                }),
              );
            } catch (err: any) {
              AppToast.error('', err?.message || t('toast.failed'));
            }
          },
        })),
        { text: t('common.cancel'), style: 'cancel' as const },
      ],
      { icon: 'calendar-outline' },
    );

  const remove = () =>
    existing &&
    appAlert(
      t('sch.delete'),
      t('sch.deleteConfirm', { name: existing.customer_name }),
      [
        { text: t('logout.no'), style: 'cancel' },
        {
          text: t('sch.delete'),
          style: 'destructive',
          onPress: async () => {
            try {
              await orderService.deleteDailySchedule(existing.id);
              AppToast.success(t('sch.deleted'));
              navigation.goBack();
            } catch (err: any) {
              AppToast.error('', err?.message || t('toast.failed'));
            }
          },
        },
      ],
    );

  const sheetGroup = groups.find(g => g.key === itemSheetFor);

  return (
    <SafeAreaView
      style={styles.screen}
      edges={['top', 'left', 'right', 'bottom']}
    >
      <ScreenHeader
        title={existing ? t('sch.edit') : t('sch.new')}
        showBack
        hideBell
      />
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        {/* Customer */}
        <Text style={styles.label}>{t('sch.customer')}</Text>
        <TouchableOpacity
          style={styles.picker}
          onPress={() => setCustomerSheet(true)}
          accessibilityRole="button"
        >
          <Text
            style={[styles.pickerText, !customer && styles.placeholder]}
            numberOfLines={1}
          >
            {customer ? customer.name : t('sch.pickCustomer')}
          </Text>
          <Icon name="chevron-forward" size={20} color={colors.textMuted} />
        </TouchableOpacity>

        {/* Partner */}
        <Text style={styles.label}>{t('sch.partner')}</Text>
        <View style={styles.chips}>
          {partners.map(p => (
            <TouchableOpacity
              key={p.id}
              style={[styles.chip, partnerId === p.id && styles.chipOn]}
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
          {partners.length === 0 ? (
            <Text style={styles.hint}>{t('orders.noPartners')}</Text>
          ) : null}
        </View>

        {/* Days */}
        <View style={styles.labelRow}>
          <Text style={styles.labelInline}>{t('sch.days')}</Text>
          <TouchableOpacity
            onPress={() => setDays([0, 1, 2, 3, 4, 5, 6])}
            style={styles.linkButton}
          >
            <Text style={styles.link}>{t('sch.everyDay')}</Text>
          </TouchableOpacity>
        </View>
        <View style={styles.days}>
          {dayShort.map((d, i) => {
            const on = days.includes(i);
            return (
              <TouchableOpacity
                key={i}
                style={[styles.day, on && styles.dayOn]}
                onPress={() => toggleDay(i)}
                accessibilityRole="button"
                accessibilityLabel={t('sch.dayNames').split(',')[i]}
                accessibilityState={{ selected: on }}
              >
                <Text style={[styles.dayText, on && styles.dayTextOn]}>
                  {d}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Delivery times, each with items */}
        <Text style={styles.label}>{t('sch.times')}</Text>
        {groups.map(g => (
          <View key={g.key} style={styles.card}>
            <View style={styles.cardTop}>
              <TouchableOpacity
                style={styles.timeButton}
                onPress={() => setTimeFor(g.key)}
                accessibilityRole="button"
              >
                <Icon name="time-outline" size={20} color={colors.primary} />
                <Text style={styles.timeText}>{timeLabel(g.time)}</Text>
              </TouchableOpacity>
              {groups.length > 1 ? (
                <TouchableOpacity
                  style={styles.iconButton}
                  onPress={() =>
                    setGroups(gs => gs.filter(x => x.key !== g.key))
                  }
                  accessibilityRole="button"
                  accessibilityLabel="Remove time"
                >
                  <Icon name="trash-outline" size={20} color={colors.danger} />
                </TouchableOpacity>
              ) : null}
            </View>
            {g.items.map(i => {
              const p = photoOf.get(i.productId);
              return (
                <View key={i.productId} style={styles.itemRow}>
                  <ProductThumb uri={p?.image_url} size={44} />
                  <Text style={styles.itemName} numberOfLines={2}>
                    {pick(p?.name || i.name, p?.name_hi)}
                  </Text>
                  <TouchableOpacity
                    style={styles.step}
                    onPress={() => changeQty(g.key, i.productId, -1)}
                    accessibilityRole="button"
                  >
                    <Icon name="remove" size={22} color={colors.textPrimary} />
                  </TouchableOpacity>
                  <Text style={styles.qty}>{i.quantity}</Text>
                  <TouchableOpacity
                    style={[styles.step, styles.stepAdd]}
                    onPress={() => changeQty(g.key, i.productId, 1)}
                    accessibilityRole="button"
                  >
                    <Icon name="add" size={22} color={colors.white} />
                  </TouchableOpacity>
                </View>
              );
            })}
            <TouchableOpacity
              style={styles.addItem}
              onPress={() => setItemSheetFor(g.key)}
              accessibilityRole="button"
            >
              <Icon
                name="add-circle-outline"
                size={22}
                color={colors.primary}
              />
              <Text style={styles.link}>{t('sch.addItem')}</Text>
            </TouchableOpacity>
          </View>
        ))}
        <TouchableOpacity
          style={styles.addTime}
          onPress={() =>
            setGroups(gs => [
              ...gs,
              { key: newKey(), time: '16:00', items: [] },
            ])
          }
          accessibilityRole="button"
        >
          <Icon name="add" size={22} color={colors.textPrimary} />
          <Text style={styles.addTimeText}>{t('sch.addTime')}</Text>
        </TouchableOpacity>

        <View style={styles.switchRow}>
          <Text style={styles.switchLabel}>{t('sch.active')}</Text>
          <Switch
            value={active}
            onValueChange={setActive}
            trackColor={{ false: '#D1D5DB', true: colors.primaryLight }}
            thumbColor={active ? colors.primary : '#F9FAFB'}
          />
        </View>

        {existing ? (
          <>
            <TouchableOpacity
              style={styles.secondary}
              onPress={skip}
              accessibilityRole="button"
            >
              <Icon
                name="calendar-outline"
                size={22}
                color={colors.textPrimary}
              />
              <Text style={styles.secondaryText}>{t('sch.skip')}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.delete}
              onPress={remove}
              accessibilityRole="button"
            >
              <Text style={styles.deleteText}>{t('sch.delete')}</Text>
            </TouchableOpacity>
          </>
        ) : null}
      </ScrollView>

      <View style={styles.footer}>
        <TouchableOpacity
          style={[styles.primary, saving && styles.dim]}
          onPress={save}
          disabled={saving}
          accessibilityRole="button"
        >
          {saving ? (
            <ActivityIndicator color={colors.white} />
          ) : (
            <Text style={styles.primaryText}>{t('profile.save')}</Text>
          )}
        </TouchableOpacity>
      </View>

      {/* Choose customer */}
      <Sheet
        visible={customerSheet}
        title={t('sch.pickCustomer')}
        onClose={() => setCustomerSheet(false)}
      >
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
        <FlatList
          style={styles.sheetList}
          data={found}
          keyExtractor={c => String(c.id)}
          keyboardShouldPersistTaps="handled"
          renderItem={({ item }) => (
            <TouchableOpacity
              style={styles.sheetRow}
              onPress={() => {
                setCustomer({
                  id: item.id,
                  name: item.name,
                  address: item.address,
                });
                setCustomerSheet(false);
              }}
            >
              <Text style={styles.sheetName}>
                {pick(item.name, item.name_hi)}
              </Text>
              <Text style={styles.sheetMeta} numberOfLines={1}>
                {[item.phone, item.address].filter(Boolean).join('  ·  ')}
              </Text>
            </TouchableOpacity>
          )}
          ListEmptyComponent={
            <Text style={styles.hint}>{t('newOrder.noCustomers')}</Text>
          }
        />
      </Sheet>

      {/* Choose item (photo grid) */}
      <Sheet
        visible={itemSheetFor !== null}
        title={t('sch.pickItem')}
        onClose={() => setItemSheetFor(null)}
      >
        <FlatList
          style={styles.sheetList}
          data={products.filter(
            p => !sheetGroup?.items.some(i => i.productId === p.id),
          )}
          keyExtractor={p => String(p.id)}
          numColumns={3}
          columnWrapperStyle={styles.gridRow}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={styles.gridItem}
              onPress={() => itemSheetFor && addItem(itemSheetFor, item)}
            >
              <ProductThumb uri={item.image_url} size={84} />
              <Text style={styles.gridName} numberOfLines={2}>
                {pick(item.name, item.name_hi)}
              </Text>
            </TouchableOpacity>
          )}
        />
      </Sheet>

      <TimePickerModal
        visible={timeFor !== null}
        title={t('sch.times')}
        initialTime={groups.find(g => g.key === timeFor)?.time}
        onClose={() => setTimeFor(null)}
        onSelectTime={value => {
          setGroups(gs =>
            gs.map(g =>
              g.key === timeFor ? { ...g, time: value.slice(0, 5) } : g,
            ),
          );
          setTimeFor(null);
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.white },
  content: { paddingHorizontal: 20, paddingBottom: 32 },
  label: {
    marginTop: 22,
    marginBottom: 8,
    fontSize: 17,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
  },
  labelInline: { fontSize: 17, fontWeight: '600', color: colors.textPrimary },
  linkButton: { minHeight: 44, justifyContent: 'center', paddingLeft: 12 },
  link: { fontSize: 16, fontWeight: '600', color: colors.primary },
  hint: { fontSize: 15, color: colors.textSecondary, paddingVertical: 8 },
  picker: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 56,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.borderDark,
  },
  pickerText: { flex: 1, fontSize: 18, color: colors.textPrimary },
  placeholder: { color: colors.textMuted },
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
  days: { flexDirection: 'row', justifyContent: 'space-between', gap: 6 },
  day: {
    flex: 1,
    aspectRatio: 1,
    maxWidth: 48,
    borderRadius: 24,
    borderWidth: 1.5,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  dayText: { fontSize: 16, fontWeight: '700', color: colors.textPrimary },
  dayTextOn: { color: colors.white },
  card: {
    marginBottom: 12,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  timeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: colors.primaryBg,
  },
  timeText: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.primary,
    fontVariant: ['tabular-nums'],
  },
  iconButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 12,
  },
  itemName: { flex: 1, fontSize: 16, color: colors.textPrimary },
  step: {
    width: 44,
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepAdd: { backgroundColor: colors.primary, borderColor: colors.primary },
  qty: {
    minWidth: 28,
    textAlign: 'center',
    fontSize: 18,
    fontWeight: '700',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  addItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 48,
    marginTop: 6,
  },
  addTime: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 52,
    borderRadius: 12,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.borderDark,
  },
  addTimeText: { fontSize: 16, fontWeight: '600', color: colors.textPrimary },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 64,
    marginTop: 20,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  switchLabel: { fontSize: 17, color: colors.textPrimary },
  secondary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 52,
    marginTop: 20,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  secondaryText: { fontSize: 17, fontWeight: '600', color: colors.textPrimary },
  delete: {
    height: 52,
    marginTop: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteText: { fontSize: 17, fontWeight: '600', color: colors.danger },
  footer: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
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
    marginBottom: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 17,
    color: colors.textPrimary,
    paddingVertical: 0,
  },
  sheetList: { maxHeight: 420 },
  sheetRow: {
    minHeight: 64,
    justifyContent: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  sheetName: { fontSize: 17, fontWeight: '600', color: colors.textPrimary },
  sheetMeta: { marginTop: 2, fontSize: 14, color: colors.textSecondary },
  gridRow: { gap: 12, marginBottom: 14 },
  gridItem: { flex: 1, alignItems: 'center', gap: 6, maxWidth: '33%' },
  gridName: { fontSize: 14, textAlign: 'center', color: colors.textPrimary },
});
