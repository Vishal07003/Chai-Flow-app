import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text } from '../../components/common/AppText';
import Icon from '../../components/common/Icon';
import ScreenHeader from '../../components/common/ScreenHeader';
import reportsService, {
  DateFilterType,
  OverviewReportData,
  ProductsReportData,
} from '../../services/reports.service';
import { pdfService } from '../../services/pdf.service';
import { useT } from '../../i18n/LanguageContext';
import { StringKey } from '../../i18n/strings';
import { AppToast } from '../../utils/toast';
import { rupees, toNumber } from '../../utils/money';
import { colors } from '../../theme';

const PERIODS: Array<{ key: DateFilterType; label: StringKey }> = [
  { key: 'today', label: 'orders.today' },
  { key: 'this_week', label: 'rep.thisWeek' },
  { key: 'this_month', label: 'rep.thisMonth' },
  { key: 'last_month', label: 'rep.lastMonth' },
];

/** Owner reports: four numbers for a period, best sellers, and share as PDF / Excel. */
export default function ReportsScreen() {
  const { t } = useT();
  const [period, setPeriod] = useState<DateFilterType>('this_month');
  const [overview, setOverview] = useState<OverviewReportData | null>(null);
  const [products, setProducts] = useState<ProductsReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [sharing, setSharing] = useState<'pdf' | 'excel' | null>(null);

  const load = useCallback(async () => {
    const params = { filter_type: period };
    const [o, p] = await Promise.allSettled([
      reportsService.getOverview(params),
      reportsService.getProducts(params),
    ]);
    if (o.status === 'fulfilled') setOverview(o.value);
    else AppToast.error('', (o.reason as any)?.message || t('home.loadFailed'));
    setProducts(p.status === 'fulfilled' ? p.value : null);
    setLoading(false);
    setRefreshing(false);
  }, [period, t]);

  useEffect(() => {
    setLoading(true);
    load();
  }, [load]);

  const share = async (format: 'pdf' | 'excel') => {
    setSharing(format);
    try {
      const file = await reportsService.exportReport(
        format,
        'business-report',
        { filter_type: period },
      );
      if (format === 'pdf')
        await pdfService.sharePdfFile(file.filePath, t('more.reports'));
      else await reportsService.shareExcelFile(file.filePath, file.filename);
    } catch (err: any) {
      AppToast.error('', err?.message || t('toast.failed'));
    } finally {
      setSharing(null);
    }
  };

  const top = (products?.products || [])
    .filter(p => p.units_sold > 0)
    .sort((a, b) => toNumber(b.sales_value) - toNumber(a.sales_value))
    .slice(0, 5);
  const maxValue = Math.max(1, ...top.map(p => toNumber(p.sales_value)));
  const hasProfit = overview && overview.cost_coverage_status !== 'unavailable';

  const tiles = overview
    ? [
        {
          label: t('rep.sold'),
          value: rupees(overview.net_sales),
          sub: t('owner.billsCount', { n: overview.invoices_count }),
        },
        {
          label: t('rep.collected'),
          value: rupees(overview.total_collections),
          color: colors.primary,
        },
        {
          label: t('rep.due'),
          value: rupees(overview.total_outstanding),
          sub:
            toNumber(overview.overdue_outstanding) > 0
              ? t('rep.overdue', {
                  amount: rupees(overview.overdue_outstanding),
                })
              : undefined,
          color:
            toNumber(overview.total_outstanding) > 0 ? '#B45309' : undefined,
        },
        hasProfit
          ? {
              label: t('rep.profit'),
              value: rupees(overview.net_profit),
              sub: `${Math.round(overview.profit_margin_pct || 0)}%`,
            }
          : { label: t('rep.profit'), value: '—', sub: t('rep.noProfit') },
      ]
    : [];

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <ScreenHeader
        title={t('more.reports')}
        subtitle={overview?.date_filter?.label}
        showBack
        hideBell
      />
      <View style={styles.periods}>
        {PERIODS.map(p => (
          <TouchableOpacity
            key={p.key}
            style={[styles.chip, period === p.key && styles.chipOn]}
            onPress={() => setPeriod(p.key)}
            accessibilityRole="button"
            accessibilityState={{ selected: period === p.key }}
          >
            <Text
              style={[styles.chipText, period === p.key && styles.chipTextOn]}
            >
              {t(p.label)}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading ? (
        <ActivityIndicator
          style={styles.loader}
          size="large"
          color={colors.primary}
        />
      ) : (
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
          <View style={styles.grid}>
            {tiles.map(tile => (
              <View key={tile.label} style={styles.tile}>
                <Text style={styles.tileLabel}>{tile.label}</Text>
                <Text
                  style={[
                    styles.tileValue,
                    tile.color ? { color: tile.color } : null,
                  ]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  {tile.value}
                </Text>
                {tile.sub ? (
                  <Text style={styles.tileSub}>{tile.sub}</Text>
                ) : null}
              </View>
            ))}
          </View>

          <Text style={styles.section}>{t('rep.topProducts')}</Text>
          {top.length === 0 ? (
            <Text style={styles.empty}>{t('rep.none')}</Text>
          ) : (
            top.map(p => (
              <View
                key={`${p.product_id}-${p.product_name}`}
                style={styles.productRow}
              >
                <View style={styles.productTop}>
                  <Text style={styles.productName} numberOfLines={1}>
                    {p.product_name}
                  </Text>
                  <Text style={styles.productValue}>
                    {rupees(p.sales_value)}
                  </Text>
                </View>
                <View style={styles.bar}>
                  <View
                    style={[
                      styles.barFill,
                      {
                        width: `${Math.round(
                          (toNumber(p.sales_value) / maxValue) * 100,
                        )}%`,
                      },
                    ]}
                  />
                </View>
                <Text style={styles.productUnits}>
                  {t('rep.units', { n: p.units_sold })}
                </Text>
              </View>
            ))
          )}

          <View style={styles.shareRow}>
            {(['pdf', 'excel'] as const).map(f => (
              <TouchableOpacity
                key={f}
                style={styles.shareButton}
                onPress={() => share(f)}
                disabled={sharing !== null}
                accessibilityRole="button"
              >
                {sharing === f ? (
                  <ActivityIndicator color={colors.primary} />
                ) : (
                  <>
                    <Icon
                      name={
                        f === 'pdf' ? 'document-text-outline' : 'grid-outline'
                      }
                      size={22}
                      color={colors.primary}
                    />
                    <Text style={styles.shareText}>
                      {f === 'pdf' ? t('rep.sharePdf') : t('rep.shareExcel')}
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            ))}
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.white },
  loader: { marginTop: 48 },
  periods: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  chip: {
    minHeight: 44,
    paddingHorizontal: 16,
    justifyContent: 'center',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipOn: {
    backgroundColor: colors.textPrimary,
    borderColor: colors.textPrimary,
  },
  chipText: { fontSize: 15, fontWeight: '500', color: colors.textPrimary },
  chipTextOn: { color: colors.white },
  content: { paddingHorizontal: 20, paddingBottom: 40 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tile: {
    width: '47%',
    flexGrow: 1,
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
  },
  tileLabel: { fontSize: 15, fontWeight: '500', color: colors.textSecondary },
  tileValue: {
    marginTop: 4,
    fontSize: 24,
    fontWeight: '700',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  tileSub: {
    marginTop: 4,
    fontSize: 13,
    lineHeight: 18,
    color: colors.textSecondary,
  },
  section: {
    marginTop: 28,
    marginBottom: 8,
    fontSize: 18,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  empty: { paddingVertical: 12, fontSize: 16, color: colors.textSecondary },
  productRow: {
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  productTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  productName: {
    flex: 1,
    fontSize: 16,
    fontWeight: '500',
    color: colors.textPrimary,
  },
  productValue: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  bar: {
    height: 6,
    marginTop: 8,
    borderRadius: 3,
    backgroundColor: '#F3F4F6',
    overflow: 'hidden',
  },
  barFill: { height: 6, borderRadius: 3, backgroundColor: colors.primary },
  productUnits: { marginTop: 4, fontSize: 14, color: colors.textSecondary },
  shareRow: { flexDirection: 'row', gap: 10, marginTop: 28 },
  shareButton: {
    flex: 1,
    height: 56,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  shareText: { fontSize: 16, fontWeight: '600', color: colors.primary },
});
