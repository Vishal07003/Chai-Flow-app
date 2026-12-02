import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
  Linking,
} from 'react-native';
import { Text } from '../../components/common/AppText';
import { SafeAreaView } from 'react-native-safe-area-context';
import Icon from '../../components/common/Icon';
import DeliveryHeader from '../../components/common/ScreenHeader';
import OfflineBanner from '../../components/delivery/OfflineBanner';
import StatusBadge, { statusKind } from '../../components/common/StatusBadge';
import SpeakButton from '../../components/common/SpeakButton';
import Sheet from '../../components/common/Sheet';
import {
  customerName,
  deliveryAddress,
  itemsSummary,
  productLabel,
} from '../../components/delivery/StopCard';
import ProductThumb from '../../components/common/ProductThumb';
import deliveryService, {
  BackendDelivery,
} from '../../services/delivery.service';
import { productService, BackendProduct } from '../../services/product.service';
import offlineDeliveryService, {
  DeliveryWithSync,
} from '../../services/offlineDelivery.service';
import { useT } from '../../i18n/LanguageContext';
import { translate, StringKey } from '../../i18n/strings';
import { AppToast } from '../../utils/toast';
import { colors } from '../../theme';

import { appAlert } from '../../components/common/Dialog';
type Line = {
  product_id: number;
  image?: string | null;
  name: string;
  ordered: number;
  delivered: number;
};

const FAIL_REASONS: Array<{ key: StringKey; icon: string }> = [
  { key: 'fail.closed', icon: 'lock-closed-outline' },
  { key: 'fail.noAnswer', icon: 'call-outline' },
  { key: 'fail.refused', icon: 'hand-left-outline' },
  { key: 'fail.other', icon: 'ellipsis-horizontal' },
];

export default function OrderDetailsScreen({ route, navigation }: any) {
  const { t, pick } = useT();
  const deliveryId: number | string | undefined =
    route.params?.deliveryId ?? route.params?.delivery?.id;
  const [delivery, setDelivery] = useState<DeliveryWithSync | null>(
    route.params?.delivery ?? null,
  );
  const [loading, setLoading] = useState(!route.params?.delivery);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [deliverOpen, setDeliverOpen] = useState(false);
  const [failOpen, setFailOpen] = useState(false);
  const [lines, setLines] = useState<Line[]>([]);
  // Products the customer asks for at the door, picked from the catalog inside the count sheet
  const [catalog, setCatalog] = useState<BackendProduct[]>([]);
  const [picking, setPicking] = useState(false);

  const load = useCallback(async () => {
    if (deliveryId == null) {
      setLoading(false);
      return;
    }
    try {
      setError(null);
      setDelivery(await offlineDeliveryService.getDeliveryById(deliveryId));
    } catch (err: any) {
      setError(err?.message || t('home.loadFailed'));
    } finally {
      setLoading(false);
    }
  }, [deliveryId, t]);

  useEffect(() => {
    load();
  }, [load]);

  const openDeliverSheet = useCallback(() => {
    if (!delivery) return;
    setLines(
      (delivery.order_details?.items || []).map(it => ({
        product_id: it.product,
        name: productLabel(it, pick),
        image: it.product_details?.image_url,
        ordered: it.quantity || 1,
        delivered: it.quantity || 1,
      })),
    );
    setPicking(false);
    setDeliverOpen(true);
    productService
      .getProducts({ available: true })
      .then(list => setCatalog(Array.isArray(list) ? list : []))
      .catch(() => {}); // offline: no catalog, so the Add item button stays hidden
  }, [delivery, pick]);

  // Arriving from the Today list's "Delivered" button opens the count sheet straight away.
  const [autoOpened, setAutoOpened] = useState(false);
  useEffect(() => {
    if (route.params?.openDeliver && delivery && !autoOpened) {
      setAutoOpened(true);
      openDeliverSheet();
    }
  }, [route.params?.openDeliver, delivery, autoOpened, openDeliverSheet]);

  if (loading || !delivery) {
    return (
      <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
        <DeliveryHeader title="" showBack hideBell />
        <OfflineBanner />
        {loading ? (
          <ActivityIndicator
            style={styles.loader}
            size="large"
            color={colors.primary}
          />
        ) : (
          <View style={styles.center}>
            <Icon
              name="cloud-offline-outline"
              size={44}
              color={colors.textMuted}
            />
            <Text style={styles.centerText}>
              {error || t('home.loadFailed')}
            </Text>
            <TouchableOpacity
              style={styles.outlineButton}
              onPress={load}
              accessibilityRole="button"
            >
              <Text style={styles.outlineText}>{t('common.retry')}</Text>
            </TouchableOpacity>
          </View>
        )}
      </SafeAreaView>
    );
  }

  const order = delivery.order_details;
  const name = customerName(delivery, t('common.customer'), pick);
  const address = deliveryAddress(delivery, pick);
  const phone = order?.customer_phone;
  const kind = statusKind(delivery.status);
  const finished = kind === 'delivered' || kind === 'failed';
  const items = order?.items || [];

  const call = () => {
    if (!phone) {
      appAlert('', t('home.noPhone'));
      return;
    }
    Linking.openURL(`tel:${phone}`).catch(() =>
      appAlert('', t('home.callFailed')),
    );
  };

  const openMap = () =>
    Linking.openURL(
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
        address,
      )}`,
    );

  /** Run an action online or queue it offline; show the right message; optionally leave the screen. */
  const act = async (
    run: () => Promise<
      { queued: false; result: BackendDelivery } | { queued: true }
    >,
    optimisticStatus: BackendDelivery['status'],
    successKey: StringKey,
    leave: boolean,
  ) => {
    setBusy(true);
    try {
      const outcome = await run();
      setDelivery(
        outcome.queued
          ? { ...delivery, status: optimisticStatus, pendingSync: true }
          : outcome.result,
      );
      AppToast.success(
        outcome.queued ? t('toast.savedOffline') : t(successKey),
      );
      if (leave) navigation.goBack();
    } catch (err: any) {
      AppToast.error('', err?.message || t('toast.failed'));
    } finally {
      setBusy(false);
    }
  };

  const pickUp = () =>
    act(
      () =>
        offlineDeliveryService.runOrQueue(
          delivery.id,
          'PICKUP',
          { status: 'picked_up' },
          () => deliveryService.updateStatus(delivery.id, 'picked_up'),
        ),
      'picked_up',
      'toast.pickedUp',
      false,
    );

  const confirmDelivered = () => {
    const payload = lines.map(l => ({
      product_id: l.product_id,
      delivered_quantity: l.delivered,
    }));
    setDeliverOpen(false);
    act(
      () =>
        offlineDeliveryService.runOrQueue(
          delivery.id,
          'SUBMIT_QUANTITIES',
          { status: 'delivered', items: payload },
          async () => {
            if (payload.length > 0)
              await deliveryService.recordDeliveredQuantities(
                delivery.id,
                payload,
              );
            // Marking delivered also adds the order to the customer's ledger on the backend.
            return deliveryService.updateStatus(delivery.id, 'delivered');
          },
        ),
      'delivered',
      'toast.delivered',
      true,
    );
  };

  const markFailed = (reason: StringKey) => {
    const note = translate('en', reason); // the owner reads reasons in one language
    setFailOpen(false);
    act(
      () =>
        offlineDeliveryService.runOrQueue(
          delivery.id,
          'FAIL_DELIVERY',
          { status: 'failed', notes: note },
          () => deliveryService.updateStatus(delivery.id, 'failed', note),
        ),
      'failed',
      'fail.saved',
      true,
    );
  };

  const addExtra = (p: BackendProduct) => {
    setLines(ls => [
      ...ls,
      {
        product_id: Number(p.id),
        name: pick(p.name, p.name_hi),
        image: p.image_url,
        ordered: 0,
        delivered: 1,
      },
    ]);
    setPicking(false);
  };
  const extraChoices = catalog.filter(
    p => !lines.some(l => l.product_id === Number(p.id)),
  );

  const setQty = (index: number, delta: number) =>
    setLines(ls =>
      ls.map((l, i) =>
        i === index ? { ...l, delivered: Math.max(0, l.delivered + delta) } : l,
      ),
    );

  return (
    <SafeAreaView
      style={styles.screen}
      edges={['top', 'left', 'right', 'bottom']}
    >
      <DeliveryHeader
        title={t('order.title', {
          n: order?.order_number || `#${delivery.order}`,
        })}
        showBack
        hideBell
      />
      <OfflineBanner />

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.statusRow}>
          <StatusBadge status={delivery.status} large />
          {delivery.pendingSync ? (
            <Icon
              name="cloud-upload-outline"
              size={22}
              color={colors.textSecondary}
            />
          ) : null}
        </View>

        {/* Customer */}
        <View style={styles.nameRow}>
          <Text style={styles.name}>{name}</Text>
          <SpeakButton
            text={`${name}. ${address}. ${itemsSummary(delivery, pick)}`}
          />
        </View>
        {address ? <Text style={styles.address}>{address}</Text> : null}

        <View style={styles.contactRow}>
          <TouchableOpacity
            style={styles.contactButton}
            onPress={call}
            accessibilityRole="button"
          >
            <Icon name="call-outline" size={22} color={colors.primary} />
            <Text style={styles.contactText}>{t('common.call')}</Text>
          </TouchableOpacity>
          {address ? (
            <TouchableOpacity
              style={styles.contactButton}
              onPress={openMap}
              accessibilityRole="button"
            >
              <Icon name="navigate-outline" size={22} color={colors.primary} />
              <Text style={styles.contactText}>{t('action.openMap')}</Text>
            </TouchableOpacity>
          ) : null}
        </View>

        {/* Items */}
        <Text style={styles.sectionLabel}>{t('order.items')}</Text>
        <View style={styles.list}>
          {items.map((it, i) => (
            <View
              key={it.id ?? i}
              style={[styles.itemRow, i > 0 && styles.itemDivider]}
            >
              <ProductThumb uri={it.product_details?.image_url} size={48} />
              <Text style={styles.itemName}>{productLabel(it, pick)}</Text>
              <Text style={styles.itemQty}>× {it.quantity}</Text>
            </View>
          ))}
        </View>

        {order?.notes ? (
          <>
            <Text style={styles.sectionLabel}>{t('order.note')}</Text>
            <View style={styles.note}>
              <Text style={styles.noteText}>{order.notes}</Text>
            </View>
          </>
        ) : null}
      </ScrollView>

      {/* Next step, pinned in thumb reach */}
      <View style={styles.footer}>
        {finished ? (
          <Text style={styles.finished}>{t('order.done')}</Text>
        ) : (
          <>
            <TouchableOpacity
              style={[styles.primary, busy && styles.dim]}
              onPress={kind === 'pending' ? pickUp : openDeliverSheet}
              disabled={busy}
              activeOpacity={0.85}
              accessibilityRole="button"
            >
              {busy ? (
                <ActivityIndicator color={colors.white} />
              ) : (
                <Text style={styles.primaryText}>
                  {kind === 'pending'
                    ? t('action.pickedUp')
                    : t('action.delivered')}
                </Text>
              )}
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.secondary}
              onPress={() => setFailOpen(true)}
              disabled={busy}
              accessibilityRole="button"
            >
              <Text style={styles.secondaryText}>
                {t('action.cantDeliver')}
              </Text>
            </TouchableOpacity>
          </>
        )}
      </View>

      {/* How many were handed over */}
      <Sheet
        visible={deliverOpen}
        title={picking ? t('deliver.pickItem') : t('deliver.title')}
        accessory={<SpeakButton text={t('deliver.help')} />}
        onClose={() => (picking ? setPicking(false) : setDeliverOpen(false))}
      >
        {picking ? (
          <ScrollView style={styles.sheetList}>
            {extraChoices.map((p, i) => (
              <TouchableOpacity
                key={p.id}
                style={[styles.stepRow, i > 0 && styles.itemDivider]}
                onPress={() => addExtra(p)}
                accessibilityRole="button"
              >
                <ProductThumb uri={p.image_url} size={48} />
                <Text style={styles.itemName}>{pick(p.name, p.name_hi)}</Text>
                <Icon name="add-circle" size={30} color={colors.primary} />
              </TouchableOpacity>
            ))}
          </ScrollView>
        ) : (
          <>
            <ScrollView style={styles.sheetList}>
              {lines.map((l, i) => (
                <View
                  key={l.product_id}
                  style={[styles.stepRow, i > 0 && styles.itemDivider]}
                >
                  <ProductThumb uri={l.image} size={48} />
                  <View style={styles.flex}>
                    <Text style={styles.itemName}>{l.name}</Text>
                    {l.delivered !== l.ordered ? (
                      <Text style={styles.changed}>
                        × {l.ordered} → × {l.delivered}
                      </Text>
                    ) : null}
                  </View>
                  <TouchableOpacity
                    style={styles.stepButton}
                    onPress={() => setQty(i, -1)}
                    accessibilityRole="button"
                    accessibilityLabel={`${l.name} −1`}
                  >
                    <Icon name="remove" size={26} color={colors.textPrimary} />
                  </TouchableOpacity>
                  <Text style={styles.stepValue}>{l.delivered}</Text>
                  <TouchableOpacity
                    style={styles.stepButton}
                    onPress={() => setQty(i, 1)}
                    accessibilityRole="button"
                    accessibilityLabel={`${l.name} +1`}
                  >
                    <Icon name="add" size={26} color={colors.textPrimary} />
                  </TouchableOpacity>
                </View>
              ))}
            </ScrollView>
            {extraChoices.length > 0 ? (
              <TouchableOpacity
                style={[styles.outlineButton, styles.addItem]}
                onPress={() => setPicking(true)}
                accessibilityRole="button"
              >
                <Icon name="add" size={22} color={colors.primary} />
                <Text style={styles.outlineText}>{t('deliver.addItem')}</Text>
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity
              style={[styles.primary, styles.sheetPrimary]}
              onPress={confirmDelivered}
              accessibilityRole="button"
            >
              <Text style={styles.primaryText}>{t('deliver.confirm')}</Text>
            </TouchableOpacity>
          </>
        )}
      </Sheet>

      {/* Why it couldn't be delivered: tap a picture, no typing */}
      <Sheet
        visible={failOpen}
        title={t('fail.title')}
        accessory={<SpeakButton text={t('fail.title')} />}
        onClose={() => setFailOpen(false)}
      >
        {FAIL_REASONS.map((r, i) => (
          <TouchableOpacity
            key={r.key}
            style={[styles.reasonRow, i > 0 && styles.itemDivider]}
            onPress={() => markFailed(r.key)}
            accessibilityRole="button"
          >
            <View style={styles.reasonIcon}>
              <Icon name={r.icon} size={24} color={colors.textPrimary} />
            </View>
            <Text style={styles.reasonText}>{t(r.key)}</Text>
          </TouchableOpacity>
        ))}
      </Sheet>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { flex: 1, backgroundColor: colors.white },
  loader: { marginTop: 64 },
  center: { alignItems: 'center', padding: 32, gap: 12 },
  centerText: {
    fontSize: 17,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  content: { padding: 20, paddingBottom: 32 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  nameRow: { flexDirection: 'row', alignItems: 'center', marginTop: 18 },
  name: {
    flex: 1,
    fontSize: 24,
    lineHeight: 30,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  address: {
    marginTop: 4,
    fontSize: 17,
    lineHeight: 24,
    color: colors.textSecondary,
  },
  contactRow: { flexDirection: 'row', gap: 10, marginTop: 16 },
  contactButton: {
    flex: 1,
    height: 52,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  contactText: { fontSize: 17, fontWeight: '600', color: colors.primary },
  sectionLabel: {
    marginTop: 28,
    marginBottom: 8,
    fontSize: 15,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  list: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  itemRow: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
    minHeight: 56,
    paddingVertical: 10,
  },
  itemDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  itemName: { flex: 1, fontSize: 17, color: colors.textPrimary },
  itemQty: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  note: { padding: 14, borderRadius: 12, backgroundColor: '#F3F4F6' },
  noteText: { fontSize: 16, lineHeight: 23, color: colors.textPrimary },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    backgroundColor: colors.white,
  },
  finished: {
    textAlign: 'center',
    fontSize: 16,
    color: colors.textSecondary,
    paddingVertical: 14,
  },
  primary: {
    height: 60,
    borderRadius: 12,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dim: { opacity: 0.7 },
  primaryText: { fontSize: 19, fontWeight: '700', color: colors.white },
  secondary: {
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  secondaryText: { fontSize: 17, fontWeight: '600', color: colors.danger },
  outlineButton: {
    minHeight: 52,
    paddingHorizontal: 24,
    justifyContent: 'center',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.primary,
  },
  outlineText: { fontSize: 17, fontWeight: '600', color: colors.primary },
  sheetList: { maxHeight: 360 },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
  },
  changed: { marginTop: 2, fontSize: 14, color: colors.warning },
  stepButton: {
    width: 52,
    height: 52,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepValue: {
    minWidth: 36,
    textAlign: 'center',
    fontSize: 22,
    fontWeight: '700',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  sheetPrimary: { marginTop: 16 },
  addItem: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  reasonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 64,
  },
  reasonIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  reasonText: { fontSize: 18, color: colors.textPrimary },
});
