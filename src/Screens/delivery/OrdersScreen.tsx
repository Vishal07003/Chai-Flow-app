import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  StyleSheet,
  View,
  Text,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
  Modal,
  TextInput,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import DeliveryHeader from '../../components/delivery/DeliveryHeader';
import SearchBar from '../../components/common/SearchBar';
import { EmptyState, PaginationControl } from '../../components/common';
import ConfirmDialog from '../../components/ConfirmDialog';
import deliveryService, { BackendDelivery, PaginatedResponse } from '../../services/delivery.service';
import orderService, { OrderItemDetail } from '../../services/order.service';
import { AppToast } from '../../utils/toast';
import { formatTime } from '../../utils/helpers';
import { colors, typography, radius, spacing, shadows } from '../../theme';

// Exactly 5 filter tabs as specified: Upcoming | In Progress | Completed | Cancelled | All
type DeliveryTabFilter = 'UPCOMING' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED' | 'ALL';

const FILTER_TABS: { key: DeliveryTabFilter; label: string }[] = [
  { key: 'UPCOMING', label: 'Upcoming' },
  { key: 'IN_PROGRESS', label: 'In Progress' },
  { key: 'COMPLETED', label: 'Completed' },
  { key: 'CANCELLED', label: 'Cancelled' },
  { key: 'ALL', label: 'All' },
];

/**
 * Returns YYYY-MM-DD string in device's local time zone
 */
function getLocalTodayDateString(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Extract order date string (scheduled_delivery_date or created_at slice)
 */
function getOrderDateString(item: BackendDelivery): string {
  if (item.order_details?.scheduled_delivery_date) {
    return String(item.order_details.scheduled_delivery_date);
  }
  if (item.order_details?.created_at) {
    return String(item.order_details.created_at).slice(0, 10);
  }
  return '';
}

export default function DeliveryOrdersScreen({ navigation }: any) {
  const [deliveries, setDeliveries] = useState<BackendDelivery[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);

  // Default to UPCOMING tab
  const [activeTab, setActiveTab] = useState<DeliveryTabFilter>('UPCOMING');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Pagination states
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(20);

  // Status Action Dialog (Strict: Pending -> Picked Up -> Delivered)
  const [actionInProgress, setActionInProgress] = useState<boolean>(false);
  const [confirmAction, setConfirmAction] = useState<{
    visible: boolean;
    title: string;
    description: string;
    delivery: BackendDelivery | null;
    targetStatus: 'picked_up' | 'delivered';
  }>({
    visible: false,
    title: '',
    description: '',
    delivery: null,
    targetStatus: 'picked_up',
  });

  // Edit Order Modal State
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [editingDelivery, setEditingDelivery] = useState<BackendDelivery | null>(null);
  const [editNotes, setEditNotes] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editItems, setEditItems] = useState<Array<{ product_id: number; product_name: string; quantity: number }>>([]);
  const [isSubmittingEdit, setIsSubmittingEdit] = useState(false);

  // Cancel Order Modal State (with mandatory reason)
  const [cancelModalVisible, setCancelModalVisible] = useState(false);
  const [cancellingDelivery, setCancellingDelivery] = useState<BackendDelivery | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [isSubmittingCancel, setIsSubmittingCancel] = useState(false);

  const [feedbackToast, setFeedbackToast] = useState<string>('');

  const fetchDeliveries = useCallback(async () => {
    try {
      setLoading(true);
      // Fetch deliveries for this delivery partner
      const res = await deliveryService.getDeliveries();

      let list: BackendDelivery[] = [];
      if (res && 'results' in res) {
        list = (res as PaginatedResponse<BackendDelivery>).results || [];
      } else if (Array.isArray(res)) {
        list = res;
      }
      setDeliveries(list);
    } catch (err: any) {
      console.log('Error fetching deliveries:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // Automatically fetch fresh deliveries whenever the screen gains focus
  useFocusEffect(
    useCallback(() => {
      fetchDeliveries();
    }, [fetchDeliveries])
  );

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchDeliveries();
  }, [fetchDeliveries]);

  const navigateToOrderDetails = (item: BackendDelivery) => {
    navigation.navigate('OrderDetails', {
      delivery: item,
      deliveryId: item.id,
      order: item.order_details,
    });
  };

  const handleExecuteStatusUpdate = async () => {
    const delivery = confirmAction.delivery;
    const targetStatus = confirmAction.targetStatus;
    if (!delivery) return;

    try {
      setActionInProgress(true);
      await deliveryService.updateStatus(delivery.id, targetStatus);
      setConfirmAction(prev => ({ ...prev, visible: false, delivery: null }));
      setFeedbackToast(
        `Order #${delivery.order} marked as ${targetStatus === 'picked_up' ? 'Picked Up' : 'Delivered'}.`
      );
      setTimeout(() => setFeedbackToast(''), 3000);
      fetchDeliveries();
    } catch (err: any) {
      setConfirmAction(prev => ({ ...prev, visible: false, delivery: null }));
      setFeedbackToast(err?.message || 'Failed to update delivery status.');
      setTimeout(() => setFeedbackToast(''), 3000);
    } finally {
      setActionInProgress(false);
    }
  };

  const openEditModal = (item: BackendDelivery) => {
    const oStatus = item.order_details?.status?.toLowerCase() || item.status.toLowerCase();
    if (oStatus === 'delivered' || item.status === 'delivered') {
      Alert.alert('Cannot Edit Order', 'Completed orders cannot be edited.');
      return;
    }
    if (oStatus === 'cancelled' || item.status === 'failed') {
      Alert.alert('Cannot Edit Order', 'Cancelled orders cannot be edited.');
      return;
    }

    setEditingDelivery(item);
    setEditNotes(item.order_details?.notes || '');
    setEditAddress(item.order_details?.delivery_address || '');
    const currentItems = (item.order_details?.items || []).map((it: OrderItemDetail) => ({
      product_id: it.product,
      product_name: it.product_name || it.product_details?.name || `Item #${it.product}`,
      quantity: it.quantity || 1,
    }));
    setEditItems(currentItems);
    setEditModalVisible(true);
  };

  const handleSaveEdit = () => {
    if (!editingDelivery) return;
    const orderId = editingDelivery.order || editingDelivery.order_details?.id;
    if (!orderId) return;

    if (editItems.some(it => it.quantity < 1)) {
      Alert.alert('Invalid Quantity', 'All items must have a quantity of at least 1.');
      return;
    }

    Alert.alert(
      'Confirm Changes',
      `Save updates to order #${orderId}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Save',
          onPress: async () => {
            try {
              setIsSubmittingEdit(true);
              await orderService.editOrder(orderId, {
                notes: editNotes.trim(),
                delivery_address: editAddress.trim(),
                items: editItems.map(it => ({
                  product_id: it.product_id,
                  quantity: it.quantity,
                })),
              });
              setEditModalVisible(false);
              AppToast.success('Order Updated', `Order #${orderId} was updated successfully.`);
              fetchDeliveries();
            } catch (err: any) {
              AppToast.error('Update Failed', err?.message || 'Failed to update order details.');
            } finally {
              setIsSubmittingEdit(false);
            }
          },
        },
      ]
    );
  };

  const openCancelModal = (item: BackendDelivery) => {
    const oStatus = item.order_details?.status?.toLowerCase() || item.status.toLowerCase();
    if (oStatus === 'delivered' || item.status === 'delivered') {
      Alert.alert('Cannot Cancel Order', 'Completed orders cannot be cancelled.');
      return;
    }
    if (oStatus === 'cancelled' || item.status === 'failed') {
      Alert.alert('Already Cancelled', 'This order has already been cancelled.');
      return;
    }

    setCancellingDelivery(item);
    setCancelReason('');
    setCancelModalVisible(true);
  };

  const handleConfirmCancel = () => {
    if (!cancellingDelivery) return;
    const orderId = cancellingDelivery.order || cancellingDelivery.order_details?.id;
    if (!orderId) return;

    const trimmedReason = cancelReason.trim();
    if (!trimmedReason) {
      Alert.alert('Mandatory Reason', 'Please provide a reason for cancelling this order.');
      return;
    }

    Alert.alert(
      'Cancel Order',
      `Are you sure you want to cancel order #${orderId}?\n\nReason: "${trimmedReason}"`,
      [
        { text: 'No, Keep Order', style: 'cancel' },
        {
          text: 'Yes, Cancel Order',
          style: 'destructive',
          onPress: async () => {
            try {
              setIsSubmittingCancel(true);
              await orderService.cancelOrder(orderId, trimmedReason);
              setCancelModalVisible(false);
              AppToast.success('Order Cancelled', `Order #${orderId} was cancelled.`);
              fetchDeliveries();
            } catch (err: any) {
              AppToast.error('Cancellation Failed', err?.message || 'Failed to cancel order.');
            } finally {
              setIsSubmittingCancel(false);
            }
          },
        },
      ]
    );
  };

  const localToday = useMemo(() => getLocalTodayDateString(), []);

  // Compute badge counts for tabs so delivery partner sees order quantities at a glance
  const tabCounts = useMemo(() => {
    let upcoming = 0;
    let inProgress = 0;
    let completed = 0;
    let cancelled = 0;

    deliveries.forEach(item => {
      const dStatus = item.status.toLowerCase();
      const oStatus = item.order_details?.status?.toLowerCase();
      const isCompleted = dStatus === 'delivered' || oStatus === 'delivered';
      const isCancelled = dStatus === 'failed' || oStatus === 'cancelled';
      const isInProgress = !isCompleted && !isCancelled && (dStatus === 'picked_up' || dStatus === 'on_the_way');
      const isUpcoming = !isCompleted && !isCancelled && !isInProgress;

      if (isCompleted) completed++;
      else if (isCancelled) cancelled++;
      else if (isInProgress) inProgress++;
      else if (isUpcoming) upcoming++;
    });

    return {
      UPCOMING: upcoming,
      IN_PROGRESS: inProgress,
      COMPLETED: completed,
      CANCELLED: cancelled,
      ALL: deliveries.length,
    };
  }, [deliveries]);

  // Filter and sort items according to the active tab, search, and date-order rule
  const filteredAndSortedList = useMemo(() => {
    // 1. Filter by Active Tab (Upcoming, In Progress, Completed, Cancelled, All)
    const tabFiltered = deliveries.filter(item => {
      const dStatus = item.status.toLowerCase();
      const oStatus = item.order_details?.status?.toLowerCase();

      const isCompleted = dStatus === 'delivered' || oStatus === 'delivered';
      const isCancelled = dStatus === 'failed' || oStatus === 'cancelled';
      const isInProgress = !isCompleted && !isCancelled && (dStatus === 'picked_up' || dStatus === 'on_the_way');
      const isUpcoming = !isCompleted && !isCancelled && !isInProgress;

      switch (activeTab) {
        case 'UPCOMING':
          return isUpcoming;
        case 'IN_PROGRESS':
          return isInProgress;
        case 'COMPLETED':
          return isCompleted;
        case 'CANCELLED':
          return isCancelled;
        case 'ALL':
          return true;
        default:
          return true;
      }
    });

    // 2. Filter by Search Query (Order #, customer/company, delivery address)
    const searchFiltered = tabFiltered.filter(item => {
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase().trim();
      const oNum = String(item.order_details?.order_number || item.order).toLowerCase();
      const cName = (
        item.order_details?.customer_name ||
        item.order_details?.company_name ||
        ''
      ).toLowerCase();
      const addr = (item.order_details?.delivery_address || '').toLowerCase();
      return oNum.includes(q) || cName.includes(q) || addr.includes(q);
    });

    // 3. Sorting: Today's orders ALWAYS appear first (sorted by delivery time ascending),
    // followed by upcoming orders sorted date-wise and time-wise.
    return [...searchFiltered].sort((a, b) => {
      const aDate = getOrderDateString(a);
      const bDate = getOrderDateString(b);

      const aIsToday = aDate === localToday;
      const bIsToday = bDate === localToday;

      if (aIsToday && !bIsToday) return -1;
      if (!aIsToday && bIsToday) return 1;

      // Both today or both not today: sort by date (descending for completed/history, but within same date sort by time ascending)
      if (aDate !== bDate) {
        return bDate.localeCompare(aDate);
      }

      // Within the same date, sort by scheduled_delivery_time ascending
      const aTime = a.order_details?.scheduled_delivery_time || '';
      const bTime = b.order_details?.scheduled_delivery_time || '';
      if (aTime && bTime && aTime !== bTime) {
        return aTime.localeCompare(bTime);
      }

      return b.id - a.id;
    });
  }, [deliveries, activeTab, searchQuery, localToday]);

  // Paginated window for the continuous single list
  const totalRecords = filteredAndSortedList.length;
  const totalPages = Math.max(1, Math.ceil(totalRecords / pageSize));
  const paginatedList = useMemo(() => {
    const startIdx = (currentPage - 1) * pageSize;
    return filteredAndSortedList.slice(startIdx, startIdx + pageSize);
  }, [filteredAndSortedList, currentPage, pageSize]);

  const renderDeliveryCard = ({ item }: { item: BackendDelivery }) => {
    const dStatus = item.status.toLowerCase();
    const oStatus = item.order_details?.status?.toLowerCase();

    const isDelivered = dStatus === 'delivered' || oStatus === 'delivered';
    const isCancelled = dStatus === 'failed' || oStatus === 'cancelled';
    const isInProgress = !isDelivered && !isCancelled && (dStatus === 'picked_up' || dStatus === 'on_the_way');
    const isUpcoming = !isDelivered && !isCancelled && !isInProgress;

    const itemDate = getOrderDateString(item);
    const isToday = itemDate === localToday;

    const orderNum = item.order_details?.order_number || `ORD-${item.order}`;
    const customerName =
      item.order_details?.customer_name || item.order_details?.company_name || 'Customer';
    const address = item.order_details?.delivery_address || 'No address provided';

    const schedDate = item.order_details?.scheduled_delivery_date || '';
    const schedTime = item.order_details?.scheduled_delivery_time || '';
    const formattedSchedTime = schedTime ? formatTime(schedTime) : '';
    const dateTimeText =
      schedDate && formattedSchedTime
        ? `${schedDate} • ${formattedSchedTime}`
        : schedDate
        ? schedDate
        : item.order_details?.created_at
        ? new Date(item.order_details.created_at).toLocaleDateString('en-IN')
        : 'Standard Delivery';

    return (
      <TouchableOpacity
        style={styles.card}
        activeOpacity={0.88}
        onPress={() => navigateToOrderDetails(item)}
      >
        {/* Top: Order Number, Today Tag, and Status Pill */}
        <View style={styles.cardHeader}>
          <View style={styles.orderNumberRow}>
            <Ionicons name="receipt-outline" size={15} color={colors.primary} />
            <Text style={styles.orderNumberText}>{orderNum}</Text>
            {isToday && (
              <View style={styles.todayPill}>
                <Text style={styles.todayPillText}>TODAY</Text>
              </View>
            )}
          </View>

          <View
            style={[
              styles.statusPill,
              isUpcoming && styles.statusUpcoming,
              isInProgress && styles.statusPickedUp,
              isDelivered && styles.statusDelivered,
              isCancelled && styles.statusCancelled,
            ]}
          >
            <Text
              style={[
                styles.statusText,
                isUpcoming && styles.statusTextUpcoming,
                isInProgress && styles.statusTextPickedUp,
                isDelivered && styles.statusTextDelivered,
                isCancelled && styles.statusTextCancelled,
              ]}
            >
              {isUpcoming ? 'Upcoming' : isInProgress ? 'In Progress' : isDelivered ? 'Completed' : 'Cancelled'}
            </Text>
          </View>
        </View>

        {/* Customer and Delivery Address (Readable Text Only) */}
        <View style={styles.cardBody}>
          <Text style={styles.customerName} numberOfLines={1}>
            {customerName}
          </Text>

          <View style={styles.metaRow}>
            <Ionicons name="location-outline" size={14} color={colors.textSecondary} />
            <Text style={styles.addressText} numberOfLines={2}>
              {address}
            </Text>
          </View>

          <View style={styles.metaRow}>
            <Ionicons name="time-outline" size={13} color={colors.textMuted} />
            <Text style={styles.dateText}>{dateTimeText}</Text>
          </View>
        </View>

        {/* Action Controls for Delivery Partner */}
        <View style={styles.cardFooter}>
          <View style={styles.actionsLeftRow}>
            {isUpcoming && (
              <>
                <TouchableOpacity
                  style={[styles.transitionBtn, { backgroundColor: colors.primary }]}
                  onPress={() =>
                    setConfirmAction({
                      visible: true,
                      title: 'Mark as Picked Up?',
                      description: `Confirm that you have picked up ${orderNum} from the store.`,
                      delivery: item,
                      targetStatus: 'picked_up',
                    })
                  }
                  activeOpacity={0.8}
                >
                  <Ionicons name="cube-outline" size={14} color="#FFFFFF" style={{ marginRight: 6 }} />
                  <Text style={styles.transitionBtnText}>Mark Picked Up</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.actionBtnOutline}
                  onPress={() => openEditModal(item)}
                  activeOpacity={0.8}
                >
                  <Ionicons name="create-outline" size={14} color={colors.primary} style={{ marginRight: 4 }} />
                  <Text style={styles.actionBtnOutlineText}>Edit</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.actionBtnOutline, styles.actionBtnDangerOutline]}
                  onPress={() => openCancelModal(item)}
                  activeOpacity={0.8}
                >
                  <Ionicons name="close-circle-outline" size={14} color="#DC2626" style={{ marginRight: 4 }} />
                  <Text style={[styles.actionBtnOutlineText, styles.actionBtnDangerOutlineText]}>Cancel</Text>
                </TouchableOpacity>
              </>
            )}

            {isInProgress && (
              <TouchableOpacity
                style={[styles.transitionBtn, { backgroundColor: '#8C331A' }]}
                onPress={() =>
                  setConfirmAction({
                    visible: true,
                    title: 'Mark as Delivered?',
                    description: `Confirm that you have successfully delivered ${orderNum} to ${customerName}.`,
                    delivery: item,
                    targetStatus: 'delivered',
                  })
                }
                activeOpacity={0.8}
              >
                <Ionicons
                  name="checkmark-done-circle-outline"
                  size={15}
                  color="#FFFFFF"
                  style={{ marginRight: 6 }}
                />
                <Text style={styles.transitionBtnText}>Mark Delivered</Text>
              </TouchableOpacity>
            )}

            {isDelivered && (
              <View style={styles.deliveredNotice}>
                <Ionicons name="checkmark-circle" size={15} color="#047857" style={{ marginRight: 4 }} />
                <Text style={[styles.deliveredNoticeText, { color: '#047857' }]}>Completed</Text>
              </View>
            )}

            {isCancelled && (
              <View style={styles.deliveredNotice}>
                <Ionicons name="close-circle" size={15} color="#DC2626" style={{ marginRight: 4 }} />
                <Text style={[styles.deliveredNoticeText, { color: '#DC2626' }]}>Cancelled</Text>
              </View>
            )}
          </View>

          <TouchableOpacity
            style={styles.detailsLink}
            onPress={() => navigateToOrderDetails(item)}
            activeOpacity={0.7}
          >
            <Text style={styles.detailsLinkText}>Details</Text>
            <Ionicons name="chevron-forward" size={14} color={colors.primary} />
          </TouchableOpacity>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* 1. Header: My Deliveries */}
      <DeliveryHeader title="My Deliveries" />

      {feedbackToast !== '' && (
        <View style={styles.toast}>
          <Ionicons name="information-circle-outline" size={18} color="#FFFFFF" />
          <Text style={styles.toastText}>{feedbackToast}</Text>
        </View>
      )}

      {/* 2. Search Bar */}
      <View style={styles.searchHeader}>
        <SearchBar
          value={searchQuery}
          onChangeText={text => {
            setSearchQuery(text);
            setCurrentPage(1);
          }}
          placeholder="Search by order #, customer, address..."
          containerStyle={{ marginVertical: 0, marginBottom: 8 }}
        />

        {/* 3. Filter Tabs in horizontal ScrollView */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabsScrollContent}
          style={styles.tabsScrollView}
        >
          {FILTER_TABS.map(tab => {
            const isActive = activeTab === tab.key;
            const count = tabCounts[tab.key] ?? 0;
            return (
              <TouchableOpacity
                key={tab.key}
                style={[styles.tabPill, isActive && styles.tabPillActive]}
                onPress={() => {
                  setActiveTab(tab.key);
                  setCurrentPage(1);
                }}
                activeOpacity={0.7}
              >
                <Text style={[styles.tabPillText, isActive && styles.tabPillTextActive]}>
                  {tab.label}
                </Text>
                <View style={[styles.tabBadge, isActive && styles.tabBadgeActive]}>
                  <Text style={[styles.tabBadgeText, isActive && styles.tabBadgeTextActive]}>
                    {count}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* 4. Below Filters: ONE Continuous Order List */}
      {loading && !refreshing ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.loadingText}>Loading deliveries...</Text>
        </View>
      ) : paginatedList.length === 0 ? (
        <EmptyState
          icon="bicycle-outline"
          title="No Deliveries Found"
          subtitle={
            searchQuery
              ? 'No orders matched your search criteria.'
              : `No orders in ${FILTER_TABS.find(t => t.key === activeTab)?.label || 'selected'} status.`
          }
        />
      ) : (
        <FlatList
          data={paginatedList}
          keyExtractor={item => String(item.id)}
          renderItem={renderDeliveryCard}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={[colors.primary]}
            />
          }
          ListFooterComponent={
            <PaginationControl
              currentPage={currentPage}
              totalPages={totalPages}
              totalRecords={totalRecords}
              pageSize={pageSize}
              pageSizeOptions={[10, 20, 30]}
              onPageChange={page => setCurrentPage(page)}
              onPageSizeChange={size => {
                setPageSize(size);
                setCurrentPage(1);
              }}
              isLoading={loading}
            />
          }
        />
      )}

      {/* Confirmation Dialog */}
      <ConfirmDialog
        visible={confirmAction.visible}
        title={confirmAction.title}
        description={confirmAction.description}
        confirmLabel={
          confirmAction.targetStatus === 'picked_up' ? 'Confirm Pick Up' : 'Confirm Delivered'
        }
        cancelLabel="Cancel"
        type={confirmAction.targetStatus === 'picked_up' ? 'warning' : 'success'}
        onConfirm={handleExecuteStatusUpdate}
        onCancel={() => setConfirmAction(prev => ({ ...prev, visible: false, delivery: null }))}
        loading={actionInProgress}
      />

      {/* Edit Order Modal */}
      <Modal
        visible={editModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => !isSubmittingEdit && setEditModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalBackdrop}
        >
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>Edit Order</Text>
                <Text style={styles.modalSubtitle}>
                  {editingDelivery?.order_details?.order_number || `ORD-${editingDelivery?.order}`}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setEditModalVisible(false)}
                disabled={isSubmittingEdit}
                style={styles.modalCloseBtn}
              >
                <Ionicons name="close" size={20} color="#718096" />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalScroll} showsVerticalScrollIndicator={false}>
              <Text style={styles.inputSectionTitle}>Order Items & Quantities</Text>
              {editItems.map((item, idx) => (
                <View key={item.product_id || idx} style={styles.editItemRow}>
                  <Text style={styles.editItemName} numberOfLines={1}>
                    {item.product_name}
                  </Text>
                  <View style={styles.qtyControlRow}>
                    <TouchableOpacity
                      style={styles.qtyBtn}
                      onPress={() => {
                        if (item.quantity > 1) {
                          const updated = [...editItems];
                          updated[idx].quantity -= 1;
                          setEditItems(updated);
                        }
                      }}
                    >
                      <Ionicons name="remove" size={16} color="#253247" />
                    </TouchableOpacity>
                    <Text style={styles.qtyValText}>{item.quantity}</Text>
                    <TouchableOpacity
                      style={styles.qtyBtn}
                      onPress={() => {
                        const updated = [...editItems];
                        updated[idx].quantity += 1;
                        setEditItems(updated);
                      }}
                    >
                      <Ionicons name="add" size={16} color="#253247" />
                    </TouchableOpacity>
                  </View>
                </View>
              ))}

              <Text style={[styles.inputSectionTitle, { marginTop: 14 }]}>Delivery Address</Text>
              <TextInput
                style={styles.textInputBox}
                value={editAddress}
                onChangeText={setEditAddress}
                placeholder="Enter delivery address..."
                placeholderTextColor="#A0AEC0"
                multiline
              />

              <Text style={[styles.inputSectionTitle, { marginTop: 14 }]}>Order Notes / Instructions</Text>
              <TextInput
                style={styles.textInputBox}
                value={editNotes}
                onChangeText={setEditNotes}
                placeholder="Enter notes or special instructions..."
                placeholderTextColor="#A0AEC0"
                multiline
              />
            </ScrollView>

            <View style={styles.modalActionsRow}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setEditModalVisible(false)}
                disabled={isSubmittingEdit}
              >
                <Text style={styles.modalCancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalSubmitBtn, { backgroundColor: colors.primary }]}
                onPress={handleSaveEdit}
                disabled={isSubmittingEdit}
              >
                {isSubmittingEdit ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.modalSubmitBtnText}>Save Changes</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Cancel Order Modal */}
      <Modal
        visible={cancelModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => !isSubmittingCancel && setCancelModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalBackdrop}
        >
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>Cancel Order</Text>
                <Text style={styles.modalSubtitle}>
                  {cancellingDelivery?.order_details?.order_number || `ORD-${cancellingDelivery?.order}`}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setCancelModalVisible(false)}
                disabled={isSubmittingCancel}
                style={styles.modalCloseBtn}
              >
                <Ionicons name="close" size={20} color="#718096" />
              </TouchableOpacity>
            </View>

            <View style={styles.cancelWarningBox}>
              <Ionicons name="alert-circle" size={18} color="#DC2626" />
              <Text style={styles.cancelWarningText}>
                Cancellation is permanent. Please provide a clear and mandatory reason.
              </Text>
            </View>

            <Text style={[styles.inputSectionTitle, { marginTop: 12 }]}>
              Cancellation Reason <Text style={{ color: '#DC2626' }}>*</Text>
            </Text>
            <TextInput
              style={[styles.textInputBox, { height: 90, textAlignVertical: 'top' }]}
              value={cancelReason}
              onChangeText={setCancelReason}
              placeholder="e.g., Customer requested cancellation, store closed, unable to reach customer..."
              placeholderTextColor="#A0AEC0"
              multiline
            />

            <View style={styles.modalActionsRow}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setCancelModalVisible(false)}
                disabled={isSubmittingCancel}
              >
                <Text style={styles.modalCancelBtnText}>Dismiss</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.modalSubmitBtn,
                  { backgroundColor: cancelReason.trim() ? '#DC2626' : '#E2E8F0' },
                ]}
                onPress={handleConfirmCancel}
                disabled={isSubmittingCancel || !cancelReason.trim()}
              >
                {isSubmittingCancel ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text
                    style={[
                      styles.modalSubmitBtnText,
                      !cancelReason.trim() && { color: '#A0AEC0' },
                    ]}
                  >
                    Cancel Order
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F7F8FA',
  },
  toast: {
    backgroundColor: '#253247',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    marginHorizontal: 16,
    marginTop: 8,
    borderRadius: radius.md,
    gap: 8,
    ...shadows.sm,
  },
  toastText: {
    fontSize: 12,
    color: '#FFFFFF',
    fontWeight: '500',
    flex: 1,
  },
  searchHeader: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#E8EDF2',
  },
  tabsScrollView: {
    marginTop: 4,
  },
  tabsScrollContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingRight: 16,
  },
  tabPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: radius.full,
    backgroundColor: '#F7F8FA',
    borderWidth: 1,
    borderColor: '#E8EDF2',
    height: 38,
  },
  tabPillActive: {
    backgroundColor: '#8C331A',
    borderColor: '#8C331A',
  },
  tabPillText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#4A5568',
    marginRight: 6,
  },
  tabPillTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  tabBadge: {
    backgroundColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 1,
    minWidth: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBadgeActive: {
    backgroundColor: '#6A2310',
  },
  tabBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#4A5568',
  },
  tabBadgeTextActive: {
    color: '#FFFFFF',
  },
  centerBox: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  loadingText: {
    marginTop: 10,
    fontSize: 13,
    color: '#718096',
  },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 24,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: radius.lg,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E8EDF2',
    ...shadows.sm,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  orderNumberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  orderNumberText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#253247',
  },
  todayPill: {
    backgroundColor: '#F7F8FA',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: '#E8EDF2',
  },
  todayPillText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#8C331A',
  },
  statusPill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: radius.full,
    borderWidth: 1,
  },
  statusUpcoming: {
    backgroundColor: '#FEF3C7',
    borderColor: '#FDE68A',
  },
  statusPending: {
    backgroundColor: '#FEF3C7',
    borderColor: '#FDE68A',
  },
  statusPickedUp: {
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
  },
  statusDelivered: {
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
  },
  statusCancelled: {
    backgroundColor: '#FEE2E2',
    borderColor: '#FECACA',
  },
  statusText: {
    fontSize: 10,
    fontWeight: '700',
  },
  statusTextUpcoming: {
    color: '#92400E',
  },
  statusTextPending: {
    color: '#92400E',
  },
  statusTextPickedUp: {
    color: '#1D4ED8',
  },
  statusTextDelivered: {
    color: '#047857',
  },
  statusTextCancelled: {
    color: '#B91C1C',
  },
  cardBody: {
    marginBottom: 10,
  },
  customerName: {
    fontSize: 13,
    fontWeight: '600',
    color: '#253247',
    marginBottom: 3,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  addressText: {
    fontSize: 12,
    color: '#718096',
    flex: 1,
  },
  dateText: {
    fontSize: 11,
    color: '#718096',
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F7F8FA',
  },
  actionsLeftRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
    flex: 1,
  },
  transitionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.md,
  },
  transitionBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  actionBtnOutline: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: '#E8EDF2',
    backgroundColor: '#FFFFFF',
  },
  actionBtnOutlineText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#8C331A',
  },
  actionBtnDangerOutline: {
    borderColor: '#FECACA',
    backgroundColor: '#FEF2F2',
  },
  actionBtnDangerOutlineText: {
    color: '#DC2626',
  },
  deliveredNotice: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  deliveredNoticeText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#8C331A',
  },
  detailsLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingVertical: 4,
  },
  detailsLinkText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#8C331A',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContent: {
    width: '100%',
    maxHeight: '85%',
    backgroundColor: '#FFFFFF',
    borderRadius: radius.lg,
    padding: 18,
    ...shadows.lg,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E8EDF2',
    marginBottom: 12,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#253247',
  },
  modalSubtitle: {
    fontSize: 12,
    color: '#718096',
    marginTop: 2,
  },
  modalCloseBtn: {
    padding: 4,
  },
  modalScroll: {
    maxHeight: 320,
  },
  inputSectionTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#253247',
    marginBottom: 6,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  editItemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F7F8FA',
  },
  editItemName: {
    fontSize: 13,
    fontWeight: '600',
    color: '#253247',
    flex: 1,
    marginRight: 10,
  },
  qtyControlRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  qtyBtn: {
    width: 28,
    height: 28,
    borderRadius: radius.sm,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  qtyValText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#253247',
    minWidth: 20,
    textAlign: 'center',
  },
  textInputBox: {
    backgroundColor: '#F7F8FA',
    borderWidth: 1,
    borderColor: '#E8EDF2',
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13,
    color: '#253247',
    minHeight: 40,
  },
  cancelWarningBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF2F2',
    padding: 10,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: '#FECACA',
    marginBottom: 8,
  },
  cancelWarningText: {
    fontSize: 12,
    color: '#B91C1C',
    flex: 1,
    lineHeight: 16,
  },
  modalActionsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 10,
    marginTop: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#E8EDF2',
  },
  modalCancelBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.md,
    backgroundColor: '#F1F5F9',
  },
  modalCancelBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
  },
  modalSubmitBtn: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: radius.md,
    minWidth: 90,
    alignItems: 'center',
  },
  modalSubmitBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
