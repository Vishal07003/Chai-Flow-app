import React, { useCallback, useMemo, useState } from 'react';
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
import { Text, TextInput } from '../../components/common/AppText';
import Icon from '../../components/common/Icon';
import ScreenHeader from '../../components/common/ScreenHeader';
import ProductThumb from '../../components/common/ProductThumb';
import { productService, BackendProduct } from '../../services/product.service';
import { useT } from '../../i18n/LanguageContext';
import { AppToast } from '../../utils/toast';
import { rupees } from '../../utils/money';
import { colors } from '../../theme';

/** Owner product list: photo, name, price per unit. Tap to edit, + to add. */
export default function ProductsScreen() {
  const navigation = useNavigation<any>();
  const { t, pick } = useT();
  const [products, setProducts] = useState<BackendProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [query, setQuery] = useState('');

  const load = useCallback(async () => {
    try {
      const list = await productService.getProducts();
      setProducts(Array.isArray(list) ? list : []);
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

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products
      .filter(
        p =>
          !q ||
          p.name.toLowerCase().includes(q) ||
          (p.name_hi || '').includes(query.trim()),
      )
      .sort(
        (a, b) =>
          Number(b.is_available) - Number(a.is_available) ||
          a.name.localeCompare(b.name),
      );
  }, [products, query]);

  const renderRow = ({ item }: { item: BackendProduct }) => (
    <TouchableOpacity
      style={styles.row}
      onPress={() =>
        navigation.navigate('ProductDetail', { product: item, mode: 'edit' })
      }
      activeOpacity={0.7}
    >
      <ProductThumb uri={item.image_url} size={56} />
      <View style={styles.flex}>
        <Text
          style={[styles.name, !item.is_available && styles.muted]}
          numberOfLines={1}
        >
          {pick(item.name, item.name_hi)}
        </Text>
        <Text style={styles.price}>
          {t('prod.perUnit', {
            price: rupees(item.price),
            unit: item.unit || 'Pc',
          })}
        </Text>
      </View>
      {!item.is_available ? (
        <Text style={styles.off}>{t('prod.unavailable')}</Text>
      ) : null}
      <Icon name="chevron-forward" size={20} color={colors.textMuted} />
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <ScreenHeader
        title={t('more.products')}
        subtitle={t('prod.count', { n: products.length })}
        showBack
        hideBell
      />

      <View style={styles.search}>
        <Icon name="search" size={22} color={colors.textSecondary} />
        <TextInput
          style={styles.searchInput}
          value={query}
          onChangeText={setQuery}
          placeholder={t('newOrder.search')}
          placeholderTextColor={colors.textMuted}
          autoCorrect={false}
        />
      </View>

      {loading ? (
        <ActivityIndicator
          style={styles.loader}
          size="large"
          color={colors.primary}
        />
      ) : (
        <FlatList
          data={rows}
          keyExtractor={p => String(p.id)}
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
            <Text style={styles.empty}>{t('prod.none')}</Text>
          }
        />
      )}

      <TouchableOpacity
        style={styles.fab}
        onPress={() => navigation.navigate('ProductDetail', { mode: 'add' })}
        activeOpacity={0.85}
        accessibilityRole="button"
      >
        <Icon name="add" size={24} color={colors.white} />
        <Text style={styles.fabText}>{t('prod.add')}</Text>
      </TouchableOpacity>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { flex: 1, backgroundColor: colors.white },
  loader: { marginTop: 48 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 52,
    marginHorizontal: 20,
    marginTop: 12,
    marginBottom: 8,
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
  listContent: { paddingBottom: 112 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 76,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  name: { fontSize: 17, fontWeight: '600', color: colors.textPrimary },
  muted: { color: colors.textSecondary },
  price: {
    marginTop: 2,
    fontSize: 15,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  off: {
    fontSize: 13,
    fontWeight: '600',
    color: '#4B5563',
    backgroundColor: '#F3F4F6',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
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
