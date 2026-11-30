import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text } from '../../components/common/AppText';
import Icon from '../../components/common/Icon';
import ScreenHeader from '../../components/common/ScreenHeader';
import StatusBadge from '../../components/common/StatusBadge';
import ProductThumb from '../../components/common/ProductThumb';
import Sheet from '../../components/common/Sheet';
import { appAlert } from '../../components/common/Dialog';
import {
  customerName,
  deliveryAddress,
  productLabel,
} from '../../components/delivery/StopCard';
import { ownerStatus } from './OrdersScreen';
import deliveryService, {
  BackendDelivery,
  DeliveryPartnerProfile,
} from '../../services/delivery.service';
import { orderService } from '../../services/order.service';
import { useT } from '../../i18n/LanguageContext';
import { AppToast } from '../../utils/toast';
import { rupees } from '../../utils/money';
import { callPhone } from '../../utils/contact';
import { colors } from '../../theme';

/** Owner view of one order: who it's for, what's in it, who delivers it (assign/change), cancel. */
export default function OrderDetailsScreen({ route, navigation }: any) {
  const { t, pick } = useT();
  const orderId: number | undefined =
    route.params?.orderId ?? route.params?.delivery?.order;
  const [delivery, setDelivery] = useState<BackendDelivery | null>(
    route.params?.delivery ?? null,
  );
  const [loading, setLoading] = useState(!route.params?.delivery);
  const [partners, setPartners] = useState<DeliveryPartnerProfile[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (orderId == null) {
      setLoading(false);
      return;
    }
    try {
      // The delivery carries the order, its items and the assigned partner.
      const res = await deliveryService.getDeliveries({ order: orderId });
      const list = Array.isArray(res) ? res : res.results || [];
      if (list[0]) setDelivery(list[0]);
    } catch (err: any) {
      AppToast.error('', err?.message || t('home.loadFailed'));
    } finally {
      setLoading(false);
    }
  }, [orderId, t]);

  useEffect(() => {
    load();
  }, [load]);

  const openPicker = async () => {
    setPickerOpen(true);
    if (partners.length === 0) {
      try {
        const list = await deliveryService.getDeliveryPartners();
        // Only partners with a login can receive deliveries.
        setPartners(
          (Array.isArray(list) ? list : []).filter(
            p => p.user && p.is_active !== false,
          ),
        );
      } catch {
        setPartners([]);
      }
    }
  };

  const assign = async (partner: DeliveryPartnerProfile) => {
    if (!delivery || !partner.user) return;
    setPickerOpen(false);
    setBusy(true);
    try {
      const updated = await deliveryService.assignDriver(
        delivery.id,
        partner.user,
      );
      setDelivery(d => ({ ...(d as BackendDelivery), ...updated }));
      AppToast.success(t('orders.assigned', { name: partner.name }));
    } catch (err: any) {
      AppToast.error('', err?.message || t('toast.failed'));
    } finally {
      setBusy(false);
    }
  };

  if (loading || !delivery) {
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

  const order = delivery.order_details;
  const name = customerName(delivery, t('common.customer'), pick);
  const address = deliveryAddress(delivery, pick);
  const status = ownerStatus(delivery);
  const finished = ['delivered', 'failed', 'cancelled'].includes(status);
  const partnerName = delivery.driver_details
    ? `${delivery.driver_details.first_name || ''} ${
        delivery.driver_details.last_name || ''
      }`.trim() || delivery.driver_details.username
    : null;

  const cancel = () =>
    appAlert(t('orders.cancel'), t('orders.cancelConfirm', { name }), [
      { text: t('logout.no'), style: 'cancel' },
      {
        text: t('orders.cancel'),
        style: 'destructive',
        onPress: async () => {
          setBusy(true);
          try {
            await orderService.updateOrderStatus(order.id, 'cancelled');
            AppToast.success(t('orders.cancelled'));
            navigation.goBack();
          } catch (err: any) {
            AppToast.error('', err?.message || t('toast.failed'));
          } finally {
            setBusy(false);
          }
        },
      },
    ]);

  return (
    <SafeAreaView
      style={styles.screen}
      edges={['top', 'left', 'right', 'bottom']}
    >
      <ScreenHeader
        title={t('order.title', {
          n: order?.order_number || `#${delivery.order}`,
        })}
        showBack
        hideBell
      />
      <ScrollView contentContainerStyle={styles.content}>
        <StatusBadge status={status} large />

        {/* Customer */}
        <TouchableOpacity
          style={styles.customer}
          onPress={() =>
            order?.customer_profile &&
            navigation.navigate('CustomerDetail', {
              customerId: order.customer_profile,
            })
          }
          activeOpacity={0.7}
          accessibilityRole="button"
        >
          <View style={styles.flex}>
            <Text style={styles.name}>{name}</Text>
            {address ? <Text style={styles.address}>{address}</Text> : null}
          </View>
          <Icon name="chevron-forward" size={20} color={colors.textMuted} />
        </TouchableOpacity>
        {order?.customer_phone ? (
          <TouchableOpacity
            style={styles.callButton}
            onPress={() => callPhone(order.customer_phone!)}
            accessibilityRole="button"
          >
            <Icon name="call-outline" size={22} color={colors.primary} />
            <Text style={styles.callText}>{t('common.call')}</Text>
          </TouchableOpacity>
        ) : null}

        {/* Partner */}
        <Text style={styles.section}>{t('orders.partner')}</Text>
        <View style={styles.partnerRow}>
          <Icon
            name="bicycle-outline"
            size={24}
            color={partnerName ? colors.textPrimary : '#B45309'}
          />
          <Text style={[styles.partnerName, !partnerName && styles.warn]}>
            {partnerName || t('orders.noPartner')}
          </Text>
          {!finished ? (
            <TouchableOpacity
              style={[
                styles.smallButton,
                !partnerName && styles.smallButtonPrimary,
              ]}
              onPress={openPicker}
              disabled={busy}
              accessibilityRole="button"
            >
              <Text
                style={[
                  styles.smallButtonText,
                  !partnerName && styles.smallButtonTextPrimary,
                ]}
              >
                {partnerName ? t('orders.change') : t('orders.assign')}
              </Text>
            </TouchableOpacity>
          ) : null}
        </View>

        {/* Items */}
        <Text style={styles.section}>{t('order.items')}</Text>
        {(order?.items || []).map(it => (
          <View key={it.id} style={styles.itemRow}>
            <ProductThumb uri={it.product_details?.image_url} size={48} />
            <Text style={styles.itemName}>{productLabel(it, pick)}</Text>
            <Text style={styles.itemQty}>× {it.quantity}</Text>
          </View>
        ))}
        {order?.total_amount ? (
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>{t('newOrder.total')}</Text>
            <Text style={styles.totalValue}>{rupees(order.total_amount)}</Text>
          </View>
        ) : null}

        {order?.notes ? (
          <>
            <Text style={styles.section}>{t('order.note')}</Text>
            <Text style={styles.note}>{order.notes}</Text>
          </>
        ) : null}

        {!finished ? (
          <TouchableOpacity
            style={styles.cancel}
            onPress={cancel}
            disabled={busy}
            accessibilityRole="button"
          >
            <Text style={styles.cancelText}>{t('orders.cancel')}</Text>
          </TouchableOpacity>
        ) : null}
      </ScrollView>

      <Sheet
        visible={pickerOpen}
        title={t('orders.pickPartner')}
        onClose={() => setPickerOpen(false)}
      >
        {partners.length === 0 ? (
          <Text style={styles.sheetEmpty}>{t('orders.noPartners')}</Text>
        ) : (
          <ScrollView style={styles.sheetList}>
            {partners.map(p => {
              const current = p.user === delivery.driver;
              return (
                <TouchableOpacity
                  key={p.id}
                  style={styles.partnerOption}
                  onPress={() => !current && assign(p)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: current }}
                >
                  <View style={styles.avatar}>
                    <Text style={styles.avatarText}>
                      {p.name.slice(0, 1).toUpperCase()}
                    </Text>
                  </View>
                  <View style={styles.flex}>
                    <Text style={styles.optionName}>{p.name}</Text>
                    <Text style={styles.optionMeta}>{p.phone}</Text>
                  </View>
                  {current ? (
                    <Icon
                      name="checkmark-circle"
                      size={24}
                      color={colors.primary}
                    />
                  ) : null}
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        )}
      </Sheet>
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
  content: { padding: 20, paddingBottom: 40 },
  customer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 18,
  },
  name: {
    fontSize: 24,
    lineHeight: 30,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  address: {
    marginTop: 4,
    fontSize: 16,
    lineHeight: 22,
    color: colors.textSecondary,
  },
  callButton: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 48,
    marginTop: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  callText: { fontSize: 16, fontWeight: '600', color: colors.primary },
  section: {
    marginTop: 28,
    marginBottom: 8,
    fontSize: 15,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  partnerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 64,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
  },
  partnerName: {
    flex: 1,
    fontSize: 17,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  warn: { color: '#B45309' },
  smallButton: {
    minHeight: 44,
    paddingHorizontal: 16,
    justifyContent: 'center',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
  },
  smallButtonPrimary: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  smallButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  smallButtonTextPrimary: { color: colors.white },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 64,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  itemName: { flex: 1, fontSize: 17, color: colors.textPrimary },
  itemQty: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 14,
  },
  totalLabel: { fontSize: 16, color: colors.textSecondary },
  totalValue: {
    fontSize: 20,
    fontWeight: '700',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  note: {
    padding: 14,
    borderRadius: 12,
    backgroundColor: '#F3F4F6',
    fontSize: 16,
    lineHeight: 23,
    color: colors.textPrimary,
  },
  cancel: {
    height: 52,
    marginTop: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: { fontSize: 17, fontWeight: '600', color: colors.danger },
  sheetEmpty: {
    paddingVertical: 24,
    fontSize: 16,
    lineHeight: 23,
    color: colors.textSecondary,
  },
  sheetList: { maxHeight: 420 },
  partnerOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 68,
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
  avatarText: { fontSize: 18, fontWeight: '700', color: colors.primary },
  optionName: { fontSize: 17, fontWeight: '600', color: colors.textPrimary },
  optionMeta: { marginTop: 2, fontSize: 15, color: colors.textSecondary },
});
