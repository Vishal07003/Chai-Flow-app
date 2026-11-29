import React, { useState, useEffect, useMemo } from 'react';
import {
  ScrollView,
  StyleSheet,
  View,
  TouchableOpacity,
  Modal,
  ActivityIndicator,
} from 'react-native';
import { Text, TextInput } from '../../components/common/AppText';
import { SafeAreaView } from 'react-native-safe-area-context';
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view';
import Icon from '../../components/common/Icon';
import Toast from 'react-native-toast-message';

import {
  Header,
  FloatingButton,
  EmptyState,
  SearchBar,
} from '../../components/common';
import CategoryChip from '../../components/owner/CategoryChip';
import ProductCard from '../../components/product/ProductCard';

import { useApp, ProductItem } from '../../context/AppContext';

import { appAlert } from '../../components/common/Dialog';
export const PRODUCT_CATEGORIES = [
  'All',
  'Snacks',
  'Tiffin',
  'Tea',
  'Coffee',
  'Packed Foods',
];

export default function ProductsScreen({ navigation, route }: any) {
  const { products, deleteProduct, updateProductPrice, updateProduct, refreshBackendData } = useApp();

  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState('All');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [pageSize, setPageSize] = useState<number>(10);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [isLoading, setIsLoading] = useState<boolean>(false);

  // Quick Price Edit Modal State
  const [quickPriceProduct, setQuickPriceProduct] = useState<ProductItem | null>(null);
  const [newPriceInput, setNewPriceInput] = useState<string>('');
  const [isSavingPrice, setIsSavingPrice] = useState<boolean>(false);

  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', async () => {
      setIsLoading(true);
      try {
        await refreshBackendData();
      } finally {
        setIsLoading(false);
      }
    });
    return unsubscribe;
  }, [navigation, refreshBackendData]);

  useEffect(() => {
    if (route.params?.openAddModal) {
      navigation.navigate('ProductDetail', { mode: 'add' });
      navigation.setParams({ openAddModal: undefined });
    }
  }, [route.params?.openAddModal, navigation]);

  // Reset pagination on search, category or status change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, activeCategory, statusFilter, pageSize]);

  const filteredProducts = useMemo(() => {
    return products.filter(item => {
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        item.name.toLowerCase().includes(q) ||
        (item.description && item.description.toLowerCase().includes(q));

      const matchesCategory =
        activeCategory === 'All' ||
        item.category?.toLowerCase() === activeCategory.toLowerCase();

      const isAvail = item.is_available !== false;
      const matchesStatus =
        statusFilter === 'all'
          ? true
          : statusFilter === 'active'
          ? isAvail
          : !isAvail;

      return matchesSearch && matchesCategory && matchesStatus;
    });
  }, [products, searchQuery, activeCategory, statusFilter]);

  // Pagination calculation
  const totalItems = filteredProducts.length;
  const totalPages = Math.ceil(totalItems / pageSize) || 1;
  const paginatedProducts = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredProducts.slice(start, start + pageSize);
  }, [filteredProducts, currentPage, pageSize]);

  const handleOpenQuickPrice = (product: ProductItem) => {
    setQuickPriceProduct(product);
    const numericStr = String(product.price).replace(/[^0-9.]/g, '');
    setNewPriceInput(numericStr);
  };

  const handleSaveQuickPrice = async () => {
    if (!quickPriceProduct) return;
    const num = parseFloat(newPriceInput);
    if (isNaN(num) || num < 0) {
      Toast.show({
        type: 'error',
        text1: 'Invalid Price',
        text2: 'Selling price must be a valid positive number.',
      });
      return;
    }

    try {
      setIsSavingPrice(true);
      await updateProductPrice(quickPriceProduct.id, `₹${num}`);
      Toast.show({
        type: 'success',
        text1: 'Price Updated',
        text2: `${quickPriceProduct.name} updated to ₹${num}.`,
      });
      setQuickPriceProduct(null);
      await refreshBackendData();
    } catch (err: any) {
      Toast.show({
        type: 'error',
        text1: 'Update Failed',
        text2: err?.message || 'Could not update price.',
      });
    } finally {
      setIsSavingPrice(false);
    }
  };

  const handleToggleProductStatus = async (product: ProductItem) => {
    const newStatus = product.is_available === false ? true : false;
    const actionLabel = newStatus ? 'Reactivate' : 'Deactivate';

    appAlert(
      `${actionLabel} Product?`,
      newStatus
        ? `Make "${product.name}" available again for new orders and billing?`
        : `Deactivate "${product.name}"? It will be hidden from new billing while past invoices and orders remain safe.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: actionLabel,
          style: newStatus ? 'default' : 'destructive',
          onPress: async () => {
            try {
              await updateProduct(product.id, { is_available: newStatus });
              Toast.show({
                type: 'success',
                text1: `Product ${newStatus ? 'Activated' : 'Deactivated'}`,
                text2: `"${product.name}" is now ${newStatus ? 'active' : 'inactive'}.`,
              });
              await refreshBackendData();
            } catch (err: any) {
              Toast.show({
                type: 'error',
                text1: 'Failed',
                text2: err?.message || 'Could not update status.',
              });
            }
          },
        },
      ],
    );
  };

  const handleDeleteProduct = async (product: ProductItem) => {
    try {
      await deleteProduct(product.id);
      Toast.show({
        type: 'success',
        text1: 'Product Removed',
        text2: `"${product.name}" removed successfully.`,
      });
      await refreshBackendData();
    } catch (err: any) {
      Toast.show({
        type: 'error',
        text1: 'Action Failed',
        text2: err?.message || 'Could not remove product.',
      });
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      {/* Fixed Top Header */}
      <Header
        title="Products"
        showBack={true}
        showNotification={false}
      />

      {/* Sticky Search & Filter Bar */}
      <View style={styles.stickySearchContainer}>
        <SearchBar
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Search products by name..."
          containerStyle={{ marginVertical: 0, marginBottom: 8 }}
        />

        {/* Category Filters Horizontal Scroll */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.categoriesRow}
          contentContainerStyle={{ paddingVertical: 2 }}
        >
          {PRODUCT_CATEGORIES.map(cat => (
            <CategoryChip
              key={cat}
              label={cat}
              isActive={activeCategory === cat}
              onPress={() => setActiveCategory(cat)}
            />
          ))}
        </ScrollView>

        {/* Status Filter & Page Size Selector */}
        <View style={styles.filterMetaRow}>
          <View style={styles.statusSegment}>
            {(['all', 'active', 'inactive'] as const).map(st => (
              <TouchableOpacity
                key={st}
                activeOpacity={0.7}
                style={[
                  styles.segmentBtn,
                  statusFilter === st && styles.segmentBtnActive,
                ]}
                onPress={() => setStatusFilter(st)}
              >
                <Text
                  style={[
                    styles.segmentText,
                    statusFilter === st && styles.segmentTextActive,
                  ]}
                >
                  {st.charAt(0).toUpperCase() + st.slice(1)}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={styles.pageSizeRow}>
            <Text style={styles.pageSizeLabel}>Rows:</Text>
            {[10, 20, 30].map(sz => (
              <TouchableOpacity
                key={sz}
                activeOpacity={0.7}
                style={[
                  styles.pageSizeBtn,
                  pageSize === sz && styles.pageSizeBtnActive,
                ]}
                onPress={() => setPageSize(sz)}
              >
                <Text
                  style={[
                    styles.pageSizeBtnText,
                    pageSize === sz && styles.pageSizeBtnTextActive,
                  ]}
                >
                  {sz}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </View>

      <KeyboardAwareScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        enableOnAndroid={true}
      >
        {isLoading ? (
          <View style={styles.loaderBox}>
            <ActivityIndicator size="small" color="#0E6B2C" />
            <Text style={styles.loadingText}>Loading products...</Text>
          </View>
        ) : filteredProducts.length === 0 ? (
          <EmptyState
            icon="fast-food-outline"
            title="No Products Found"
            subtitle={
              searchQuery
                ? 'No items match your search.'
                : `No products found under ${activeCategory} (${statusFilter}). Tap + to add a product.`
            }
          />
        ) : (
          <>
            <View style={styles.resultsInfoRow}>
              <Text style={styles.resultsInfoText}>
                Showing {(currentPage - 1) * pageSize + 1}–
                {Math.min(currentPage * pageSize, totalItems)} of {totalItems} items
              </Text>
            </View>

            {paginatedProducts.map(product => (
              <ProductCard
                key={product.id}
                product={product}
                onEdit={p =>
                  navigation.navigate('ProductDetail', {
                    product: p,
                    mode: 'edit',
                  })
                }
                onQuickPriceEdit={handleOpenQuickPrice}
                onToggleStatus={handleToggleProductStatus}
                onDelete={handleDeleteProduct}
              />
            ))}

            {/* Pagination Controls */}
            {totalPages > 1 && (
              <View style={styles.paginationControls}>
                <TouchableOpacity
                  activeOpacity={0.7}
                  disabled={currentPage <= 1}
                  style={[
                    styles.pageNavBtn,
                    currentPage <= 1 && styles.pageNavBtnDisabled,
                  ]}
                  onPress={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                >
                  <Icon
                    name="chevron-back"
                    size={16}
                    color={currentPage <= 1 ? '#D1D5DB' : '#0E6B2C'}
                  />
                  <Text
                    style={[
                      styles.pageNavText,
                      currentPage <= 1 && styles.pageNavTextDisabled,
                    ]}
                  >
                    Prev
                  </Text>
                </TouchableOpacity>

                <Text style={styles.pageIndicatorText}>
                  Page {currentPage} of {totalPages}
                </Text>

                <TouchableOpacity
                  activeOpacity={0.7}
                  disabled={currentPage >= totalPages}
                  style={[
                    styles.pageNavBtn,
                    currentPage >= totalPages && styles.pageNavBtnDisabled,
                  ]}
                  onPress={() =>
                    setCurrentPage(prev => Math.min(totalPages, prev + 1))
                  }
                >
                  <Text
                    style={[
                      styles.pageNavText,
                      currentPage >= totalPages && styles.pageNavTextDisabled,
                    ]}
                  >
                    Next
                  </Text>
                  <Icon
                    name="chevron-forward"
                    size={16}
                    color={currentPage >= totalPages ? '#D1D5DB' : '#0E6B2C'}
                  />
                </TouchableOpacity>
              </View>
            )}
          </>
        )}
      </KeyboardAwareScrollView>

      {/* Quick Price Edit Modal */}
      <Modal
        visible={quickPriceProduct !== null}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setQuickPriceProduct(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View style={styles.modalIconBox}>
                <Icon name="pricetag" size={20} color="#0E6B2C" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalTitle}>Quick Price Edit</Text>
                <Text style={styles.modalSubtitle} numberOfLines={1}>
                  {quickPriceProduct?.name} ({quickPriceProduct?.unit || 'Pc'})
                </Text>
              </View>
            </View>

            <View style={styles.modalBody}>
              <Text style={styles.inputLabel}>New Selling Price (₹)</Text>
              <View style={styles.priceInputWrapper}>
                <Text style={styles.currencyPrefix}>₹</Text>
                <TextInput
                  style={styles.priceInput}
                  value={newPriceInput}
                  onChangeText={setNewPriceInput}
                  keyboardType="numeric"
                  placeholder="0.00"
                  placeholderTextColor="#9CA3AF"
                  autoFocus={true}
                />
              </View>
            </View>

            <View style={styles.modalActions}>
              <TouchableOpacity
                activeOpacity={0.7}
                style={styles.modalCancelBtn}
                onPress={() => setQuickPriceProduct(null)}
                disabled={isSavingPrice}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.8}
                style={styles.modalSaveBtn}
                onPress={handleSaveQuickPrice}
                disabled={isSavingPrice}
              >
                {isSavingPrice ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.modalSaveText}>Save Price</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Floating Action Button - Opens Add Product Screen */}
      <FloatingButton
        onPress={() => navigation.navigate('ProductDetail', { mode: 'add' })}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 90,
  },
  stickySearchContainer: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#EAEBEF',
    zIndex: 10,
  },
  categoriesRow: {
    marginVertical: 4,
    flexDirection: 'row',
  },
  filterMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
    paddingTop: 4,
  },
  statusSegment: {
    flexDirection: 'row',
    backgroundColor: '#E4E5E9',
    borderRadius: 8,
    padding: 2,
  },
  segmentBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
  segmentBtnActive: {
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 2,
    elevation: 1,
  },
  segmentText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#5F6064',
  },
  segmentTextActive: {
    color: '#0E6B2C',
    fontWeight: '700',
  },
  pageSizeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  pageSizeLabel: {
    fontSize: 11,
    color: '#6E6F73',
    fontWeight: '600',
    marginRight: 2,
  },
  pageSizeBtn: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: '#E4E5E9',
  },
  pageSizeBtnActive: {
    backgroundColor: '#0E6B2C',
  },
  pageSizeBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#5F6064',
  },
  pageSizeBtnTextActive: {
    color: '#FFFFFF',
  },
  loaderBox: {
    paddingVertical: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    marginTop: 8,
    fontSize: 13,
    color: '#6E6F73',
    fontWeight: '500',
  },
  resultsInfoRow: {
    marginBottom: 8,
  },
  resultsInfoText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#6E6F73',
  },
  paginationControls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    marginTop: 6,
    borderTopWidth: 1,
    borderTopColor: '#E4E5E9',
  },
  pageNavBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E4E5E9',
  },
  pageNavBtnDisabled: {
    opacity: 0.5,
    borderColor: '#E5E7EB',
  },
  pageNavText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0E6B2C',
  },
  pageNavTextDisabled: {
    color: '#9CA3AF',
  },
  pageIndicatorText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#5F6064',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  modalCard: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: '#E4E5E9',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 6,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
  },
  modalIconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E4E5E9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#232428',
  },
  modalSubtitle: {
    fontSize: 12,
    color: '#6E6F73',
    marginTop: 2,
    fontWeight: '500',
  },
  modalBody: {
    marginBottom: 20,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#404145',
    marginBottom: 6,
  },
  priceInputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E4E5E9',
    borderRadius: 10,
    paddingHorizontal: 12,
  },
  currencyPrefix: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0E6B2C',
    marginRight: 6,
  },
  priceInput: {
    flex: 1,
    height: 44,
    fontSize: 16,
    fontWeight: '700',
    color: '#232428',
  },
  modalActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  modalCancelBtn: {
    flex: 1,
    height: 42,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E4E5E9',
  },
  modalCancelText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#5F6064',
  },
  modalSaveBtn: {
    flex: 1,
    height: 42,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 10,
    backgroundColor: '#0E6B2C',
  },
  modalSaveText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
