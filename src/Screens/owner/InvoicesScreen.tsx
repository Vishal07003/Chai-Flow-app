import React, { useState, useMemo, useEffect } from 'react';
import {
  StyleSheet,
  View,
  TouchableOpacity,
  ScrollView,
  FlatList,
} from 'react-native';
import { Text, TextInput } from '../../components/common/AppText';
import { SafeAreaView } from 'react-native-safe-area-context';
import Icon from '../../components/common/Icon';
import { Header } from '../../components/common';
import { ReportsPagination } from '../../components/ReportsPagination';

import { useApp, InvoiceItem } from '../../context/AppContext';

import { appAlert } from '../../components/common/Dialog';
export default function InvoicesScreen({ navigation }: any) {
  const { invoices, customers, markInvoiceAsPaid, refreshBackendData } = useApp();

  // Focus-based auto-refresh
  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', () => {
      refreshBackendData();
    });
    return unsubscribe;
  }, [navigation, refreshBackendData]);

  const [activeTab, setActiveTab] = useState<
    'PENDING' | 'OVERDUE' | 'PAID' | 'ALL'
  >('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [toastMessage, setToastMessage] = useState('');
  const [pageSize, setPageSize] = useState<number>(10);
  const [currentPage, setCurrentPage] = useState<number>(1);

  // Reset to page 1 on activeTab, searchQuery, or pageSize change
  useEffect(() => {
    setCurrentPage(1);
  }, [activeTab, searchQuery, pageSize]);

  const filteredInvoices = useMemo(() => {
    let list = [...invoices];

    if (activeTab === 'PENDING') {
      list = list.filter(i => i.status !== 'PAID' && !i.isOverdue);
    } else if (activeTab === 'OVERDUE') {
      list = list.filter(i => i.isOverdue || i.status === 'OVERDUE');
    } else if (activeTab === 'PAID') {
      list = list.filter(i => i.status === 'PAID');
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        i =>
          i.name.toLowerCase().includes(q) ||
          i.amount.toLowerCase().includes(q) ||
          i.due.toLowerCase().includes(q) ||
          (i.invoiceNo && i.invoiceNo.toLowerCase().includes(q)),
      );
    }

    return list;
  }, [invoices, activeTab, searchQuery]);

  // Paginated slice
  const paginatedInvoices = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredInvoices.slice(start, start + pageSize);
  }, [filteredInvoices, currentPage, pageSize]);

  const pendingCount = invoices.filter(
    i => i.status !== 'PAID' && !i.isOverdue,
  ).length;
  const overdueCount = invoices.filter(
    i => i.isOverdue || i.status === 'OVERDUE',
  ).length;
  const paidCount = invoices.filter(i => i.status === 'PAID').length;

  const { totalOrdersVal, totalPaidVal, totalUnpaidVal } = useMemo(() => {
    let total = 0;
    let paid = 0;
    let unpaid = 0;

    invoices.forEach(i => {
      const grand = i.numericAmount || parseInt((i.amount || '').replace(/[^0-9]/g, '')) || 0;
      const rec = i.paidAmount !== undefined ? i.paidAmount : (i.status === 'PAID' ? grand : 0);
      const rem = i.pendingAmount !== undefined ? i.pendingAmount : (i.status === 'PAID' ? 0 : grand);

      total += grand;
      paid += rec;
      unpaid += rem;
    });

    return {
      totalOrdersVal: total,
      totalPaidVal: paid,
      totalUnpaidVal: unpaid,
    };
  }, [invoices]);

  const handleMarkPaid = (item: InvoiceItem) => {
    const dueAmt = item.pendingAmount !== undefined ? item.pendingAmount : (item.numericAmount || 0);
    appAlert(
      'Confirm Payment',
      `Record full settlement of ₹${dueAmt.toLocaleString('en-IN')} for ${item.invoiceNo || 'invoice'}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Mark Paid',
          onPress: async () => {
            try {
              await markInvoiceAsPaid(item.id);
              setToastMessage('Payment recorded & invoice settled!');
            } catch (err: any) {
              setToastMessage(err?.message || 'Payment was NOT recorded. Please try again.');
            }
            setTimeout(() => setToastMessage(''), 2500);
          },
        },
      ]
    );
  };

  const formatInvoiceDateTime = (item: InvoiceItem) => {
    const rawDate = item.createdAt || item.date;
    if (!rawDate) return null;

    try {
      const d = new Date(rawDate);
      if (isNaN(d.getTime())) {
        return item.date || null;
      }

      // Format in Asia/Kolkata timezone: e.g. "21 Nov 2026 • 5:46 PM"
      const datePart = d.toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'Asia/Kolkata',
      });

      const timePart = d.toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
        timeZone: 'Asia/Kolkata',
      });

      // If raw date was just a date string without time information (like '2026-11-21' or '27 Jul 2026')
      if (timePart === '12:00 AM' && !rawDate.includes(':') && !rawDate.includes('T')) {
        return datePart;
      }

      return `${datePart} • ${timePart}`;
    } catch {
      return item.date || null;
    }
  };

  const renderInvoiceCard = ({ item }: { item: InvoiceItem }) => {
    const isPaid = item.status === 'PAID';
    const isOverdue = item.isOverdue || item.status === 'OVERDUE';
    const formattedDate = formatInvoiceDateTime(item);

    return (
      <TouchableOpacity
        key={item.id}
        activeOpacity={0.85}
        style={styles.invoiceCard}
        onPress={() =>
          navigation.navigate('InvoiceDetail', { invoice: item })
        }
      >
        <View style={styles.cardHeader}>
          <View style={styles.cardHeaderLeft}>
            <View style={styles.invIconBox}>
              <Icon name="receipt" size={17} color="#0E6B2C" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.invNoText}>
                {item.invoiceNo || item.id}
              </Text>
              <TouchableOpacity
                activeOpacity={0.7}
                onPress={() => {
                  const matched = customers.find(
                    c => c.name.toLowerCase() === item.name.toLowerCase(),
                  ) || {
                    id: `c_${item.id}`,
                    name: item.name,
                    address: item.customerAddress || 'Local Market Area',
                    amount: item.numericAmount || 0,
                    deliveryStatus: 'Active Customer',
                    hasDot: true,
                    isOverdue: item.isOverdue || false,
                  };
                  navigation.navigate('CustomerDetail', { customer: matched });
                }}
              >
                <Text style={styles.custNameText}>{item.name}</Text>
              </TouchableOpacity>
              {formattedDate ? (
                <Text style={styles.cardDateText}>{formattedDate}</Text>
              ) : null}
            </View>
          </View>

          <View
            style={[
              styles.statusBadge,
              isPaid
                ? styles.badgeGreen
                : isOverdue
                ? styles.badgeRed
                : styles.badgeOrange,
            ]}
          >
            <Text
              style={[
                styles.statusBadgeText,
                isPaid
                  ? styles.textGreen
                  : isOverdue
                  ? styles.textRed
                  : styles.textOrange,
              ]}
            >
              {isPaid ? 'PAID' : isOverdue ? 'OVERDUE' : 'PENDING'}
            </Text>
          </View>
        </View>

        <View style={styles.cardDivider} />

        <View style={styles.cardBottomRow}>
          <View>
            <Text style={styles.dueLabel}>
              {isPaid ? 'Payment Status' : 'Remaining Balance'}
            </Text>
            <Text style={[styles.dueVal, !isPaid && { color: '#DC2626', fontWeight: '800' }]}>
              {item.pendingAmount !== undefined
                ? (isPaid ? 'Paid in Full' : `₹${item.pendingAmount.toLocaleString('en-IN')} due`)
                : item.due}
            </Text>
          </View>

          <View style={{ alignItems: 'flex-end' }}>
            <Text style={styles.amountLabel}>Total Bill</Text>
            <Text style={styles.amountVal}>{item.amount}</Text>
          </View>
        </View>

        {/* Card Action Buttons */}
        <View style={styles.cardActionsRow}>
          {!isPaid && (
            <TouchableOpacity
              activeOpacity={0.8}
              style={styles.cardActionPaidBtn}
              onPress={() => handleMarkPaid(item)}
            >
              <Icon
                name="checkmark-circle-outline"
                size={14}
                color="#059669"
              />
              <Text style={styles.cardActionPaidText}>Mark Paid</Text>
            </TouchableOpacity>
          )}
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <Header
        title="Invoices"
        showBack={true}
        showNotification={false}
      />

      {toastMessage !== '' && (
        <View style={styles.toast}>
          <Icon name="checkmark-circle" size={20} color="#FFFFFF" />
          <Text style={styles.toastText}>{toastMessage}</Text>
        </View>
      )}

      {/* FlatList using items wrapper: [ { type: 'HEADER' }, { type: 'SEARCH' }, { type: 'ORDERS_HEADING' }, ...paginatedInvoices ] */}
      <FlatList
        data={[
          { _itemType: 'HEADER' },
          { _itemType: 'SEARCH' },
          { _itemType: 'ORDERS_HEADING' },
          ...paginatedInvoices.map(inv => ({ _itemType: 'ORDER', ...inv })),
        ]}
        keyExtractor={(item: any, index) =>
          item._itemType === 'ORDER' ? item.id : `sys_${item._itemType}_${index}`
        }
        stickyHeaderIndices={[1]}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        renderItem={({ item }: { item: any }) => {
          if (item._itemType === 'HEADER') {
            return (
              <View style={styles.headerTopSection}>
                {/* Top Header Card & New Order Action */}
                <View style={styles.heroCard}>
                  <View style={styles.heroTopRow}>
                    <View>
                      <Text style={styles.heroSub}>Total Orders</Text>
                      <Text style={styles.heroValue}>
                        ₹{totalOrdersVal.toLocaleString()}
                      </Text>
                    </View>
                    <TouchableOpacity
                      activeOpacity={0.85}
                      style={styles.createNewBtn}
                      onPress={() => navigation.navigate('CreateInvoice')}
                    >
                      <Icon name="add-circle" size={18} color="#0E6B2C" />
                      <Text style={styles.createNewBtnText}>New Order</Text>
                    </TouchableOpacity>
                  </View>

                  {/* Paid & Unpaid Stats Sub-Row */}
                  <View style={styles.heroStatsRow}>
                    <View style={styles.heroStatCol}>
                      <View style={styles.statDotPaid} />
                      <Text style={styles.heroStatLabel}>Paid:</Text>
                      <Text style={styles.heroStatValPaid}>
                        ₹{totalPaidVal.toLocaleString()}
                      </Text>
                    </View>
                    <View style={styles.heroStatDivider} />
                    <View style={styles.heroStatCol}>
                      <View style={styles.statDotUnpaid} />
                      <Text style={styles.heroStatLabel}>Unpaid:</Text>
                      <Text style={styles.heroStatValUnpaid}>
                        ₹{totalUnpaidVal.toLocaleString()}
                      </Text>
                    </View>
                  </View>
                </View>

                {/* Filter Tabs */}
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={styles.tabsScroll}
                >
                  {[
                    { id: 'ALL', label: `All (${invoices.length})` },
                    { id: 'PENDING', label: `Pending (${pendingCount})` },
                    { id: 'OVERDUE', label: `Overdue (${overdueCount})` },
                    { id: 'PAID', label: `Paid (${paidCount})` },
                  ].map(tab => (
                    <TouchableOpacity
                      key={tab.id}
                      activeOpacity={0.8}
                      style={[
                        styles.tabChip,
                        activeTab === tab.id && styles.tabChipActive,
                      ]}
                      onPress={() => setActiveTab(tab.id as any)}
                    >
                      <Text
                        style={[
                          styles.tabChipText,
                          activeTab === tab.id && styles.tabChipTextActive,
                        ]}
                      >
                        {tab.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>
            );
          }

          if (item._itemType === 'SEARCH') {
            return (
              <View style={styles.stickySearchWrapper}>
                <View style={styles.searchBox}>
                  <Icon
                    name="search-outline"
                    size={18}
                    color="#7F8084"
                    style={{ marginRight: 8 }}
                  />
                  <TextInput
                    style={styles.searchInput}
                    placeholder="Search invoice by customer, ID or amount..."
                    placeholderTextColor="#949599"
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                  />
                  {searchQuery !== '' && (
                    <TouchableOpacity onPress={() => setSearchQuery('')}>
                      <Icon name="close-circle" size={18} color="#7F8084" />
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            );
          }

          if (item._itemType === 'ORDERS_HEADING') {
            return (
              <View style={styles.headingWrapper}>
                <View style={styles.sectionHeaderRow}>
                  <Text style={styles.sectionTitle}>
                    {activeTab === 'PENDING'
                      ? 'PENDING INVOICES LIST'
                      : activeTab === 'OVERDUE'
                      ? 'OVERDUE INVOICES LIST'
                      : activeTab === 'PAID'
                      ? 'PAID INVOICES LIST'
                      : 'ALL INVOICES LIST'}
                  </Text>
                  <Text style={styles.countBadge}>{filteredInvoices.length} Items</Text>
                </View>
              </View>
            );
          }
          // Invoice Card
          return renderInvoiceCard({ item });
        }}
        ListEmptyComponent={
          filteredInvoices.length === 0 ? (
            <View style={styles.emptyContainer}>
              <Icon name="document-text-outline" size={48} color="#C7C8CC" />
              <Text style={styles.emptyTitle}>No Invoices Found</Text>
              <Text style={styles.emptySub}>
                There are no invoices matching your current filter settings.
              </Text>
            </View>
          ) : null
        }
        ListFooterComponent={
          filteredInvoices.length > 0 ? (
            <View style={styles.paginationContainer}>
              <ReportsPagination
                currentPage={currentPage}
                totalRecords={filteredInvoices.length}
                pageSize={pageSize}
                onPageChange={setCurrentPage}
                onPageSizeChange={setPageSize}
              />
            </View>
          ) : null
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  toast: {
    position: 'absolute',
    top: 50,
    left: 20,
    right: 20,
    backgroundColor: '#059669',
    borderRadius: 14,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    zIndex: 999,
    elevation: 6,
  },
  toastText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
    marginLeft: 10,
  },
  scrollContent: {
    paddingBottom: 90,
  },
  headerTopSection: {
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  stickySearchWrapper: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 2,
    zIndex: 10,
    elevation: 3,
  },
  headingWrapper: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 4,
  },

  heroCard: {
    backgroundColor: '#013700',
    borderRadius: 18,
    padding: 16,
    marginBottom: 12,
    elevation: 4,
    shadowColor: '#013700',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
  },
  heroTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  heroSub: {
    fontSize: 12,
    fontWeight: '600',
    color: '#DADBDF',
  },
  heroValue: {
    fontSize: 26,
    fontWeight: '800',
    color: '#FFFFFF',
    marginTop: 2,
  },
  createNewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 12,
  },
  createNewBtnText: {
    color: '#0E6B2C',
    fontWeight: '800',
    fontSize: 13,
    marginLeft: 4,
  },

  heroStatsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.18)',
  },
  heroStatCol: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  heroStatDivider: {
    width: 1,
    height: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    marginHorizontal: 8,
  },
  statDotPaid: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#34D399',
    marginRight: 6,
  },
  statDotUnpaid: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#FBBF24',
    marginRight: 6,
  },
  heroStatLabel: {
    fontSize: 11,
    color: '#DADBDF',
    fontWeight: '600',
    marginRight: 4,
  },
  heroStatValPaid: {
    fontSize: 13,
    fontWeight: '800',
    color: '#6EE7B7',
  },
  heroStatValUnpaid: {
    fontSize: 13,
    fontWeight: '800',
    color: '#FDE68A',
  },

  tabsScroll: {
    marginBottom: 8,
  },
  tabChip: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 11,
    marginRight: 8,
    borderWidth: 1,
    borderColor: '#EBECF0',
  },
  tabChipActive: {
    backgroundColor: '#0E6B2C',
    borderColor: '#0E6B2C',
  },
  tabChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#636468',
  },
  tabChipTextActive: {
    color: '#FFFFFF',
  },

  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 13,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: '#EBECF0',
    marginBottom: 6,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: '#212226',
    padding: 0,
  },

  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#636468',
    letterSpacing: 0.8,
  },
  countBadge: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0E6B2C',
    backgroundColor: '#E8F3E5',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },

  emptyContainer: {
    alignItems: 'center',
    paddingVertical: 40,
    paddingHorizontal: 16,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#212226',
    marginTop: 10,
    marginBottom: 4,
  },
  emptySub: {
    fontSize: 12,
    color: '#7F8084',
    textAlign: 'center',
  },

  /* Compact Invoice Card */
  invoiceCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 13,
    marginHorizontal: 16,
    marginBottom: 9,
    borderWidth: 1,
    borderColor: '#EBECF0',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 8,
  },
  invIconBox: {
    width: 33,
    height: 33,
    borderRadius: 10,
    backgroundColor: '#E8F3E5',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 9,
  },
  invNoText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#0E6B2C',
  },
  custNameText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#212226',
  },
  cardDateText: {
    fontSize: 10.5,
    fontWeight: '500',
    color: '#7F8084',
    marginTop: 1,
  },

  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3.5,
    borderRadius: 7,
  },
  badgeGreen: { backgroundColor: '#ECFDF5' },
  badgeRed: { backgroundColor: '#FFE4E6' },
  badgeOrange: { backgroundColor: '#FFFBEB' },
  statusBadgeText: { fontSize: 10, fontWeight: '800' },
  textGreen: { color: '#059669' },
  textRed: { color: '#E11D48' },
  textOrange: { color: '#D97706' },

  cardDivider: {
    height: 1,
    backgroundColor: '#FFFFFF',
    marginVertical: 8,
  },

  cardBottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  dueLabel: {
    fontSize: 10,
    color: '#7F8084',
    fontWeight: '600',
  },
  dueVal: {
    fontSize: 12,
    fontWeight: '700',
    color: '#636468',
  },
  amountLabel: {
    fontSize: 10,
    color: '#7F8084',
    fontWeight: '600',
  },
  amountVal: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0E6B2C',
  },

  cardActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
  },

  cardActionPaidBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  cardActionPaidText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#059669',
    marginLeft: 4,
  },

  paginationContainer: {
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
});
