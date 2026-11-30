import React, { useCallback, useState } from 'react';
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
import Icon from '../../components/common/Icon';
import ScreenHeader from '../../components/common/ScreenHeader';
import {
  orderService,
  DailyDeliverySchedule,
} from '../../services/order.service';
import { useT } from '../../i18n/LanguageContext';
import { AppToast } from '../../utils/toast';
import { daysLabel, groupSlots, timeLabel } from '../../utils/schedule';
import { colors } from '../../theme';

/** Regular customers' daily deliveries: days, times with items, partner. Paused ones last. */
export default function DailyScheduleScreen() {
  const navigation = useNavigation<any>();
  const { t } = useT();
  const [schedules, setSchedules] = useState<DailyDeliverySchedule[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const list = await orderService.getDailySchedules();
      setSchedules(
        (Array.isArray(list) ? list : []).sort(
          (a, b) =>
            Number(b.is_active) - Number(a.is_active) ||
            a.customer_name.localeCompare(b.customer_name),
        ),
      );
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

  const dayNames = t('sch.dayNames').split(',');

  const renderRow = ({ item }: { item: DailyDeliverySchedule }) => {
    const times = item.slots?.length
      ? groupSlots(item.slots)
      : [
          {
            time: item.delivery_time.slice(0, 5),
            items: item.items.map(i => ({
              productId: i.product,
              name: i.product_name,
              quantity: i.quantity,
            })),
          },
        ];
    return (
      <TouchableOpacity
        style={[styles.row, !item.is_active && styles.paused]}
        onPress={() =>
          navigation.navigate('CreateEditDailySchedule', { schedule: item })
        }
        activeOpacity={0.7}
      >
        <View style={styles.rowTop}>
          <Text style={styles.name} numberOfLines={1}>
            {item.customer_name}
          </Text>
          {!item.is_active ? (
            <View style={styles.pill}>
              <Text style={styles.pillText}>{t('sch.paused')}</Text>
            </View>
          ) : null}
        </View>
        <Text style={styles.days}>
          {daysLabel(item.weekdays, dayNames, t('sch.everyDay'))}
        </Text>
        {times.map(g => (
          <View key={g.time} style={styles.timeRow}>
            <Text style={styles.time}>{timeLabel(g.time)}</Text>
            <Text style={styles.items} numberOfLines={2}>
              {g.items.map(i => `${i.name} ×${i.quantity}`).join(', ')}
            </Text>
          </View>
        ))}
        <View style={styles.partnerRow}>
          <Icon name="bicycle-outline" size={18} color={colors.textSecondary} />
          <Text style={styles.partner}>{item.delivery_partner_name}</Text>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <ScreenHeader
        title={t('more.schedules')}
        subtitle={t('sch.count', {
          n: schedules.filter(s => s.is_active).length,
        })}
        showBack
        hideBell
      />
      {loading ? (
        <ActivityIndicator
          style={styles.loader}
          size="large"
          color={colors.primary}
        />
      ) : (
        <FlatList
          data={schedules}
          keyExtractor={s => String(s.id)}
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
          ListEmptyComponent={<Text style={styles.empty}>{t('sch.none')}</Text>}
        />
      )}
      <TouchableOpacity
        style={styles.fab}
        onPress={() => navigation.navigate('CreateEditDailySchedule')}
        activeOpacity={0.85}
        accessibilityRole="button"
      >
        <Icon name="add" size={24} color={colors.white} />
        <Text style={styles.fabText}>{t('sch.new')}</Text>
      </TouchableOpacity>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.white },
  loader: { marginTop: 48 },
  listContent: { paddingTop: 4, paddingBottom: 112 },
  row: {
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  paused: { opacity: 0.55 },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  name: { flex: 1, fontSize: 18, fontWeight: '600', color: colors.textPrimary },
  pill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: '#F3F4F6',
  },
  pillText: { fontSize: 13, fontWeight: '600', color: '#4B5563' },
  days: {
    marginTop: 2,
    fontSize: 15,
    fontWeight: '500',
    color: colors.primary,
  },
  timeRow: { flexDirection: 'row', gap: 12, marginTop: 8 },
  time: {
    width: 76,
    fontSize: 15,
    fontWeight: '600',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  items: { flex: 1, fontSize: 15, lineHeight: 21, color: colors.textPrimary },
  partnerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 10,
  },
  partner: { fontSize: 15, color: colors.textSecondary },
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
});
