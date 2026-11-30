import React, { useCallback, useState } from 'react';
import {
  View,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { Text } from '../components/common/AppText';
import Icon from '../components/common/Icon';
import ScreenHeader from '../components/common/ScreenHeader';
import { appAlert } from '../components/common/Dialog';
import { useApp, NotificationItem } from '../context/AppContext';
import { useT } from '../i18n/LanguageContext';
import { AppToast } from '../utils/toast';
import { colors } from '../theme';

/** Icon + tint per notification kind, so the kind is recognisable without reading. */
const LOOK: Array<{ match: RegExp; icon: string; color: string; bg: string }> =
  [
    {
      match: /payment_received|payment/,
      icon: 'cash-outline',
      color: colors.primary,
      bg: colors.primaryBg,
    },
    {
      match: /overdue|pending_payment|partial/,
      icon: 'alert-circle-outline',
      color: '#B45309',
      bg: '#FFFBEB',
    },
    {
      match: /invoice|bill|draft/,
      icon: 'receipt-outline',
      color: '#4B5563',
      bg: '#F3F4F6',
    },
    {
      match: /deliver|assigned/,
      icon: 'bicycle-outline',
      color: '#1D4ED8',
      bg: '#DBEAFE',
    },
    { match: /order/, icon: 'cube-outline', color: '#6D28D9', bg: '#EDE9FE' },
  ];
const lookFor = (type: string) =>
  LOOK.find(l => l.match.test(type)) ?? {
    icon: 'notifications-outline',
    color: '#4B5563',
    bg: '#F3F4F6',
  };

/** Notifications for owner and delivery partner (one screen; taps open the right place per role). */
export default function NotificationsScreen() {
  const navigation = useNavigation<any>();
  const { t, lang } = useT();
  const {
    notifications,
    userRole,
    refreshNotifications,
    markNotificationAsRead,
    markAllNotificationsAsRead,
    clearAllNotifications,
  } = useApp();
  const [refreshing, setRefreshing] = useState(false);
  const isOwner = userRole === 'ADMIN';

  const load = useCallback(async () => {
    try {
      await refreshNotifications();
    } catch (err: any) {
      AppToast.error('', err?.message || t('home.loadFailed'));
    } finally {
      setRefreshing(false);
    }
  }, [refreshNotifications, t]);

  useFocusEffect(
    useCallback(() => {
      load();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
  );

  const when = (iso: string) => {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    const mins = Math.floor((Date.now() - d.getTime()) / 60000);
    if (mins < 1) return t('notif.justNow');
    if (mins < 60) return t('notif.minAgo', { n: mins });
    if (mins < 24 * 60) return t('notif.hrAgo', { n: Math.floor(mins / 60) });
    return d.toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', {
      day: 'numeric',
      month: 'short',
    });
  };

  const open = (item: NotificationItem) => {
    if (!item.isRead)
      Promise.resolve(markNotificationAsRead(item.id)).catch(() => {});
    const type = String(item.data?.type || item.type || '');
    const data = item.data || {};
    if (!isOwner) {
      // An order id is a different record from a delivery id: only a delivery id opens a delivery.
      if (data.delivery_id)
        navigation.navigate('OrderDetails', { deliveryId: data.delivery_id });
      else navigation.navigate('MainTabs', { screen: 'Home' });
      return;
    }
    if (/invoice/.test(type) && data.invoice_id)
      navigation.navigate('InvoiceDetail', { invoiceId: data.invoice_id });
    else if (/payment|overdue|partial/.test(type))
      navigation.navigate('MainTabs', {
        screen: 'Customers',
        params: { filter: 'due' },
      });
    else if (/draft/.test(type)) navigation.navigate('QuickBilling');
    else if (data.order_id)
      navigation.navigate('OrderDetails', { orderId: data.order_id });
    else navigation.navigate('MainTabs', { screen: 'Orders' });
  };

  const markAll = async () => {
    try {
      await markAllNotificationsAsRead();
    } catch (err: any) {
      AppToast.error('', err?.message || t('toast.failed'));
    }
  };

  const clearAll = () =>
    appAlert(t('notif.clearAll'), t('notif.clearConfirm'), [
      { text: t('logout.no'), style: 'cancel' },
      {
        text: t('notif.clearAll'),
        style: 'destructive',
        onPress: async () => {
          try {
            await clearAllNotifications();
          } catch (err: any) {
            AppToast.error('', err?.message || t('toast.failed'));
          }
        },
      },
    ]);

  const unread = notifications.filter(n => !n.isRead).length;

  const renderRow = ({ item }: { item: NotificationItem }) => {
    const look = lookFor(String(item.data?.type || item.type || ''));
    return (
      <TouchableOpacity
        style={styles.row}
        onPress={() => open(item)}
        activeOpacity={0.7}
      >
        <View style={[styles.icon, { backgroundColor: look.bg }]}>
          <Icon name={look.icon} size={22} color={look.color} />
        </View>
        <View style={styles.flex}>
          <Text
            style={[styles.title, !item.isRead && styles.unread]}
            numberOfLines={2}
          >
            {item.title}
          </Text>
          {item.message ? (
            <Text style={styles.message} numberOfLines={3}>
              {item.message}
            </Text>
          ) : null}
          <Text style={styles.time}>{when(item.time)}</Text>
        </View>
        {!item.isRead ? <View style={styles.dot} /> : null}
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <ScreenHeader title={t('profile.notifications')} showBack hideBell />
      {notifications.length > 0 ? (
        <View style={styles.actions}>
          <TouchableOpacity
            style={styles.action}
            onPress={markAll}
            disabled={unread === 0}
            accessibilityRole="button"
          >
            <Text style={[styles.actionText, unread === 0 && styles.muted]}>
              {t('notif.markAll')}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.action}
            onPress={clearAll}
            accessibilityRole="button"
          >
            <Text style={[styles.actionText, styles.danger]}>
              {t('notif.clearAll')}
            </Text>
          </TouchableOpacity>
        </View>
      ) : null}
      <FlatList
        data={notifications}
        keyExtractor={n => n.id}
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
          <View style={styles.empty}>
            <Icon
              name="notifications-off-outline"
              size={44}
              color={colors.textMuted}
            />
            <Text style={styles.emptyText}>{t('notif.none')}</Text>
          </View>
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { flex: 1, backgroundColor: colors.white },
  actions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
  },
  action: { minHeight: 48, paddingHorizontal: 8, justifyContent: 'center' },
  actionText: { fontSize: 16, fontWeight: '600', color: colors.primary },
  muted: { color: colors.textMuted },
  danger: { color: colors.danger },
  listContent: { paddingBottom: 32 },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 14,
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  icon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 16, lineHeight: 22, color: colors.textPrimary },
  unread: { fontWeight: '700' },
  message: {
    marginTop: 2,
    fontSize: 15,
    lineHeight: 21,
    color: colors.textSecondary,
  },
  time: { marginTop: 6, fontSize: 13, color: colors.textMuted },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginTop: 6,
    backgroundColor: colors.primary,
  },
  empty: { alignItems: 'center', paddingVertical: 64, gap: 12 },
  emptyText: { fontSize: 17, color: colors.textSecondary },
});
