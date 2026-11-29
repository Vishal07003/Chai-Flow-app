import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  SectionList,
  RefreshControl,
  ActivityIndicator,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { Text } from '../../components/common/AppText';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import Icon from '../../components/common/Icon';
import DeliveryHeader from '../../components/common/ScreenHeader';
import StatusBadge from '../../components/common/StatusBadge';
import { customerName } from '../../components/delivery/StopCard';
import deliveryService, {
  BackendDelivery,
} from '../../services/delivery.service';
import { useT } from '../../i18n/LanguageContext';
import { colors } from '../../theme';

const PAGE_SIZE = 20;

const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

/** Finished deliveries, newest first, grouped by day. */
export default function HistoryScreen() {
  const navigation = useNavigation<any>();
  const { t, lang, pick } = useT();
  const locale = lang === 'hi' ? 'hi-IN' : 'en-IN';
  const [items, setItems] = useState<BackendDelivery[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchPage = useCallback(async (p: number) => {
    const res = await deliveryService.getDeliveries({
      status: 'history',
      page: p,
      page_size: PAGE_SIZE,
    });
    if (Array.isArray(res)) return { list: res, more: false };
    return { list: res.results || [], more: Boolean(res.next) };
  }, []);

  const reload = useCallback(async () => {
    try {
      setError(null);
      const { list, more } = await fetchPage(1);
      setItems(list);
      setPage(1);
      setHasMore(more);
    } catch (err: any) {
      setError(err?.message || t('home.loadFailed'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [fetchPage, t]);

  useEffect(() => {
    reload();
  }, [reload]);

  const loadMore = async () => {
    setLoadingMore(true);
    try {
      const { list, more } = await fetchPage(page + 1);
      setItems(prev => [...prev, ...list]);
      setPage(page + 1);
      setHasMore(more);
    } catch {
      // keep what we have; the button stays so they can try again
    } finally {
      setLoadingMore(false);
    }
  };

  const sections = useMemo(() => {
    const today = new Date();
    const yesterday = new Date(Date.now() - 86400000);
    const groups = new Map<
      string,
      { title: string; data: BackendDelivery[] }
    >();
    for (const d of items) {
      const when = new Date(d.delivered_time || d.updated_at);
      const key = dayKey(when);
      if (!groups.has(key)) {
        const title =
          key === dayKey(today)
            ? t('history.today')
            : key === dayKey(yesterday)
            ? t('history.yesterday')
            : when.toLocaleDateString(locale, {
                weekday: 'short',
                day: 'numeric',
                month: 'long',
              });
        groups.set(key, { title, data: [] });
      }
      groups.get(key)!.data.push(d);
    }
    return [...groups.values()];
  }, [items, locale, t]);

  const renderItem = ({ item }: { item: BackendDelivery }) => {
    const when = new Date(item.delivered_time || item.updated_at);
    return (
      <TouchableOpacity
        style={styles.row}
        onPress={() =>
          navigation.navigate('OrderDetails', {
            delivery: item,
            deliveryId: item.id,
          })
        }
        activeOpacity={0.7}
      >
        <View style={styles.flex}>
          <Text style={styles.name} numberOfLines={1}>
            {customerName(item, t('common.customer'), pick)}
          </Text>
          <Text style={styles.meta} numberOfLines={1}>
            {when.toLocaleTimeString(locale, {
              hour: 'numeric',
              minute: '2-digit',
            })}
            {item.order_details?.delivery_address
              ? `  ·  ${item.order_details.delivery_address}`
              : ''}
          </Text>
        </View>
        <StatusBadge status={item.status} />
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <DeliveryHeader title={t('history.title')} />
      {loading ? (
        <ActivityIndicator
          style={styles.loader}
          size="large"
          color={colors.primary}
        />
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={item => String(item.id)}
          renderItem={renderItem}
          renderSectionHeader={({ section }) => (
            <Text style={styles.sectionHeader}>{section.title}</Text>
          )}
          stickySectionHeadersEnabled={false}
          contentContainerStyle={styles.content}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                reload();
              }}
              colors={[colors.primary]}
              tintColor={colors.primary}
            />
          }
          ListEmptyComponent={
            <View style={styles.empty}>
              <Icon
                name={error ? 'cloud-offline-outline' : 'time-outline'}
                size={44}
                color={colors.textMuted}
              />
              <Text style={styles.emptyText}>
                {error || t('history.empty')}
              </Text>
              {error ? (
                <TouchableOpacity
                  style={styles.moreButton}
                  onPress={reload}
                  accessibilityRole="button"
                >
                  <Text style={styles.moreText}>{t('common.retry')}</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          }
          ListFooterComponent={
            hasMore ? (
              <TouchableOpacity
                style={styles.moreButton}
                onPress={loadMore}
                disabled={loadingMore}
                accessibilityRole="button"
              >
                {loadingMore ? (
                  <ActivityIndicator color={colors.primary} />
                ) : (
                  <Text style={styles.moreText}>{t('history.loadMore')}</Text>
                )}
              </TouchableOpacity>
            ) : null
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { flex: 1, backgroundColor: colors.white },
  loader: { marginTop: 64 },
  content: { paddingBottom: 32 },
  sectionHeader: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 6,
    fontSize: 15,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 68,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  name: { fontSize: 17, fontWeight: '500', color: colors.textPrimary },
  meta: {
    marginTop: 2,
    fontSize: 15,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  empty: {
    alignItems: 'center',
    paddingVertical: 56,
    paddingHorizontal: 32,
    gap: 12,
  },
  emptyText: { fontSize: 17, color: colors.textSecondary, textAlign: 'center' },
  moreButton: {
    alignSelf: 'center',
    minHeight: 52,
    minWidth: 160,
    marginTop: 16,
    paddingHorizontal: 24,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  moreText: { fontSize: 17, fontWeight: '600', color: colors.primary },
});
