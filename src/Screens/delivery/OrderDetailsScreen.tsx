import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  StyleSheet,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Linking,
  ActivityIndicator,
  Modal,
  TextInput,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from 'react-native-vector-icons/Ionicons';
import DeliveryHeader from '../../components/delivery/DeliveryHeader';
import ConfirmDialog from '../../components/ConfirmDialog';
import { AppDatePicker, AppTimePicker } from '../../components/common';
import deliveryService, { BackendDelivery } from '../../services/delivery.service';
import orderService, { OrderItemDetail, DailyDeliverySchedule, DailyDeliveryScheduleSlot } from '../../services/order.service';
import { productService, BackendProduct } from '../../services/product.service';
import { AppToast } from '../../utils/toast';
import { formatTime } from '../../utils/helpers';
import { colors, typography, radius, spacing, shadows } from '../../theme';

export default function OrderDetailsScreen({ route, navigation }: any) {
  const deliveryParam: BackendDelivery | undefined = route.params?.delivery;
  const deliveryIdParam: number | string | undefined =
    route.params?.deliveryId || deliveryParam?.id || route.params?.order?.id;

  const [delivery, setDelivery] = useState<BackendDelivery | null>(deliveryParam || null);
  const [loading, setLoading] = useState<boolean>(!deliveryParam && !!deliveryIdParam);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [toastMessage, setToastMessage] = useState('');

  // Edit Order Modal States
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [editNotes, setEditNotes] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editDeliveryTime, setEditDeliveryTime] = useState('');
  const [editItems, setEditItems] = useState<
    Array<{ product_id: number; product_name: string; quantity: number }>
  >([]);
  const [isSubmittingEdit, setIsSubmittingEdit] = useState(false);

  // Products catalog for adding new items or slots
  const [productsCatalog, setProductsCatalog] = useState<BackendProduct[]>([]);

  // Add One-Time Delivery Slot Modal State
  const [addSlotModalVisible, setAddSlotModalVisible] = useState(false);
  const [newSlotDate, setNewSlotDate] = useState(new Date().toISOString().split('T')[0]);
  const [newSlotTime, setNewSlotTime] = useState('10:00');
  const [newSlotProductId, setNewSlotProductId] = useState<number | null>(null);
  const [newSlotQuantity, setNewSlotQuantity] = useState('1');
  const [newSlotNotes, setNewSlotNotes] = useState('');
  const [isSubmittingNewSlot, setIsSubmittingNewSlot] = useState(false);

  // Customer Recurring Schedule Management States
  const [customerSchedule, setCustomerSchedule] = useState<DailyDeliverySchedule | null>(null);
  const [loadingSchedule, setLoadingSchedule] = useState(false);
  const [scheduleModalVisible, setScheduleModalVisible] = useState(false);
  const [scheduleSlots, setScheduleSlots] = useState<
    Array<{ id?: number; delivery_time: string; product_id: number; quantity: number }>
  >([]);
  const [isSubmittingSchedule, setIsSubmittingSchedule] = useState(false);

  // Cancel Order Modal States
  const [cancelModalVisible, setCancelModalVisible] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [isSubmittingCancel, setIsSubmittingCancel] = useState(false);
  const [avatarLoadFailed, setAvatarLoadFailed] = useState(false);

  // Delivered Completion Modal States (Requirement 4)
  const [deliveredModalVisible, setDeliveredModalVisible] = useState(false);
  const [deliveredQuantities, setDeliveredQuantities] = useState<
    Array<{ product_id: number; product_name: string; delivered_quantity: number; notes: string }>
  >([]);
  const [isSubmittingDelivered, setIsSubmittingDelivered] = useState(false);

  // Status Action Confirmation Modal
  const [confirmModal, setConfirmModal] = useState<{
    visible: boolean;
    title: string;
    description: string;
    targetStatus: 'picked_up' | 'delivered';
  }>({
    visible: false,
    title: '',
    description: '',
    targetStatus: 'picked_up',
  });

  const fetchDeliveryDetail = useCallback(async () => {
    if (!deliveryIdParam) {
      setError('No delivery ID provided.');
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      setError(null);
      const data = await deliveryService.getDeliveryById(deliveryIdParam);
      setDelivery(data);

      // Fetch customer schedule if customer profile present
      const customerId = data?.order_details?.customer_profile || data?.order_details?.customer;
      if (customerId) {
        orderService.getDailySchedules({ customer: customerId })
          .then(schedules => {
            if (schedules && schedules.length > 0) {
              setCustomerSchedule(schedules[0]);
              if (schedules[0].slots && schedules[0].slots.length > 0) {
                setScheduleSlots(schedules[0].slots.map(s => ({
                  id: s.id,
                  delivery_time: s.delivery_time ? s.delivery_time.slice(0, 5) : '10:00',
                  product_id: s.product,
                  quantity: s.quantity || 1,
                })));
              }
            }
          })
          .catch(() => {});
      }
    } catch (err: any) {
      console.log('Failed to fetch delivery details:', err);
      if (!deliveryParam) {
        setError(err?.message || 'Unable to load delivery details.');
      }
    } finally {
      setLoading(false);
    }
  }, [deliveryIdParam, deliveryParam]);

  useEffect(() => {
    productService.getProducts()
      .then(prods => setProductsCatalog(prods || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (deliveryIdParam) {
      fetchDeliveryDetail();
    }
  }, [deliveryIdParam, fetchDeliveryDetail]);

  const triggerToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 2500);
  };

  const handleDialCustomer = (phone?: string) => {
    if (!phone) {
      triggerToast('No phone number available.');
      return;
    }
    Linking.openURL(`tel:${phone}`).catch(() => {
      triggerToast('Unable to launch dialer.');
    });
  };

  const openEditModal = () => {
    if (!delivery) return;
    const dStatus = delivery.status.toLowerCase();
    const oStatus = delivery.order_details?.status?.toLowerCase();

    if (dStatus === 'delivered' || oStatus === 'delivered') {
      Alert.alert('Cannot Edit Order', 'Completed orders cannot be edited.');
      return;
    }
    if (dStatus === 'failed' || oStatus === 'cancelled') {
      Alert.alert('Cannot Edit Order', 'Cancelled orders cannot be edited.');
      return;
    }

    setEditNotes(delivery.order_details?.notes || '');
    setEditAddress(delivery.order_details?.delivery_address || '');
    const schedT = delivery.order_details?.scheduled_delivery_time ? delivery.order_details.scheduled_delivery_time.slice(0, 5) : '10:00';
    setEditDeliveryTime(schedT);
    const currentItems = (delivery.order_details?.items || []).map((it: OrderItemDetail) => ({
      product_id: it.product,
      product_name: it.product_name || it.product_details?.name || `Item #${it.product}`,
      quantity: it.quantity || 1,
    }));
    setEditItems(currentItems);
    setEditModalVisible(true);
  };

  const handleSaveEdit = () => {
    if (!delivery) return;
    const orderId = delivery.order || delivery.order_details?.id;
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
                scheduled_delivery_time: editDeliveryTime ? `${editDeliveryTime}:00` : null,
                items: editItems.map(it => ({
                  product_id: it.product_id,
                  quantity: it.quantity,
                })),
              });
              setEditModalVisible(false);
              AppToast.success('Order Updated', `Order #${orderId} was updated successfully.`);
              await fetchDeliveryDetail();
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

  // 1. Action: Add New One-Time Delivery Slot
  const handleCreateOneTimeSlot = async () => {
    if (!delivery || !delivery.order_details) return;
    const customerId = delivery.order_details.customer_profile || delivery.order_details.customer;
    if (!customerId) {
      Alert.alert('Customer Missing', 'Customer profile is missing on this order.');
      return;
    }
    if (!newSlotProductId) {
      Alert.alert('Product Required', 'Please select a product for the new delivery slot.');
      return;
    }
    const qty = parseInt(newSlotQuantity, 10);
    if (isNaN(qty) || qty < 1) {
      Alert.alert('Invalid Quantity', 'Please enter a valid quantity of at least 1.');
      return;
    }

    try {
      setIsSubmittingNewSlot(true);
      await orderService.createOrder({
        customer_id: Number(customerId),
        scheduled_delivery_date: newSlotDate,
        scheduled_delivery_time: `${newSlotTime}:00`,
        delivery_address: delivery.order_details.delivery_address || 'Customer Address',
        notes: newSlotNotes.trim() || `One-time delivery slot added by Delivery Partner`,
        items: [
          {
            product_id: newSlotProductId,
            quantity: qty,
          },
        ],
      });

      setAddSlotModalVisible(false);
      AppToast.success('Slot Created', `One-time delivery slot scheduled for ${newSlotDate} at ${newSlotTime}.`);
      await fetchDeliveryDetail();
    } catch (err: any) {
      AppToast.error('Creation Failed', err?.message || 'Failed to create one-time delivery slot.');
    } finally {
      setIsSubmittingNewSlot(false);
    }
  };

  // 4. Action: Toggle Pause / Resume Customer Recurring Schedule
  const handleTogglePauseSchedule = async () => {
    if (!customerSchedule) return;
    const isPaused = !customerSchedule.is_active;
    const actionLabel = isPaused ? 'Resume Schedule' : 'Pause Schedule';

    Alert.alert(
      actionLabel,
      `Are you sure you want to ${isPaused ? 'resume' : 'pause'} upcoming recurring deliveries for ${customerSchedule.customer_name}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: isPaused ? 'Resume' : 'Pause',
          style: isPaused ? 'default' : 'destructive',
          onPress: async () => {
            try {
              setIsSubmittingSchedule(true);
              const res = await orderService.pauseDailySchedule(customerSchedule.id, !isPaused);
              setCustomerSchedule(res.schedule);
              AppToast.success('Schedule Updated', res.message);
            } catch (err: any) {
              AppToast.error('Action Failed', err?.message || 'Failed to update schedule status.');
            } finally {
              setIsSubmittingSchedule(false);
            }
          },
        },
      ]
    );
  };

  // 4 & 5. Action: Update Future Recurring Schedule Slots
  const handleSaveRecurringSlots = async () => {
    if (!customerSchedule) return;

    if (scheduleSlots.length === 0) {
      Alert.alert('Slot Required', 'At least one delivery slot is required for the recurring schedule.');
      return;
    }

    // Check duplicate times
    const times = scheduleSlots.map(s => s.delivery_time.slice(0, 5));
    if (new Set(times).size !== times.length) {
      Alert.alert('Duplicate Times', 'Each slot must have a unique delivery time. Duplicate times are not allowed.');
      return;
    }

    try {
      setIsSubmittingSchedule(true);
      const res = await orderService.updateDailyScheduleSlots(
        customerSchedule.id,
        scheduleSlots.map(s => ({
          delivery_time: `${s.delivery_time.slice(0, 5)}:00`,
          product_id: s.product_id,
          quantity: s.quantity,
        }))
      );
      setCustomerSchedule(res.schedule);
      setScheduleModalVisible(false);
      AppToast.success('Schedule Updated', 'Future recurring slots updated. Owner has been notified.');
    } catch (err: any) {
      AppToast.error('Update Failed', err?.message || 'Failed to update recurring slots.');
    } finally {
      setIsSubmittingSchedule(false);
    }
  };

  const openCancelModal = () => {
    if (!delivery) return;
    const dStatus = delivery.status.toLowerCase();
    const oStatus = delivery.order_details?.status?.toLowerCase();

    if (dStatus === 'delivered' || oStatus === 'delivered') {
      Alert.alert('Cannot Cancel Order', 'Completed orders cannot be cancelled.');
      return;
    }
    if (dStatus === 'failed' || oStatus === 'cancelled') {
      Alert.alert('Already Cancelled', 'This order has already been cancelled.');
      return;
    }

    setCancelReason('');
    setCancelModalVisible(true);
  };

  const handleConfirmCancel = () => {
    if (!delivery) return;
    const orderId = delivery.order || delivery.order_details?.id;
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
              await fetchDeliveryDetail();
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

  const handleUpdateStatus = async (targetStatus: 'picked_up' | 'delivered') => {
    if (!delivery) return;

    if (targetStatus === 'delivered') {
      // Open actual delivered quantities confirmation modal
      const currentItems = (delivery.order_details?.items || []).map((it: OrderItemDetail) => ({
        product_id: it.product,
        product_name: it.product_name || it.product_details?.name || `Item #${it.product}`,
        delivered_quantity: it.quantity || 1,
        notes: '',
      }));
      setDeliveredQuantities(currentItems);
      setDeliveredModalVisible(true);
      return;
    }

    try {
      setIsSubmitting(true);
      const updated = await deliveryService.updateStatus(delivery.id, targetStatus);
      setDelivery(updated);
      setConfirmModal(prev => ({ ...prev, visible: false }));
      triggerToast('Order marked as Picked Up.');
    } catch (err: any) {
      setConfirmModal(prev => ({ ...prev, visible: false }));
      triggerToast(err?.message || 'Failed to update delivery status.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmDelivered = async () => {
    if (!delivery) return;

    try {
      setIsSubmittingDelivered(true);

      // 1. Record actual delivered quantities
      if (deliveredQuantities.length > 0) {
        await deliveryService.recordDeliveredQuantities(
          delivery.id,
          deliveredQuantities.map(d => ({
            product_id: d.product_id,
            delivered_quantity: d.delivered_quantity,
            discrepancy_notes: d.notes,
          }))
        );
      }

      // 2. Mark delivery as delivered (automatically adds to customer ledger on backend)
      const updated = await deliveryService.updateStatus(delivery.id, 'delivered');
      setDelivery(updated);
      setDeliveredModalVisible(false);
      AppToast.success('Delivered', 'Order marked as delivered and recorded in customer ledger.');
      await fetchDeliveryDetail();
    } catch (err: any) {
      AppToast.error('Delivery Confirmation Failed', err?.message || 'Failed to confirm delivery.');
    } finally {
      setIsSubmittingDelivered(false);
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <DeliveryHeader title="Order Details" showBack />
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.loadingText}>Loading order details...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (error || !delivery) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <DeliveryHeader title="Order Details" showBack />
        <View style={styles.centerBox}>
          <Ionicons name="alert-circle-outline" size={48} color="#DC2626" />
          <Text style={styles.errorTitle}>Unable to load delivery</Text>
          <Text style={styles.errorSubtitle}>{error || 'Delivery record not found.'}</Text>
          <TouchableOpacity
            style={styles.retryBtn}
            onPress={fetchDeliveryDetail}
            activeOpacity={0.8}
          >
            <Text style={styles.retryBtnText}>Retry</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const orderDetails = delivery.order_details;
  const orderNumber = orderDetails?.order_number || `ORD-${delivery.order}`;
  const customerName = orderDetails?.customer_name || orderDetails?.company_name || 'Customer';
  const customerPhone = orderDetails?.customer_phone || '';
  const deliveryAddress = orderDetails?.delivery_address || 'Shop Delivery / In-Store Pickup';
  const notes = orderDetails?.notes || '';
  const scheduledDate = orderDetails?.scheduled_delivery_date || '';
  const scheduledTime = orderDetails?.scheduled_delivery_time || '';
  const orderDate = orderDetails?.created_at
    ? new Date(orderDetails.created_at).toLocaleString('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
    })
    : 'N/A';

  const customerAvatar =
    (orderDetails as any)?.customer_avatar_url ||
    (orderDetails as any)?.customer_avatar ||
    `https://ui-avatars.com/api/?name=${encodeURIComponent(customerName)}&background=8C331A&color=FFF&bold=true`;

  const items = orderDetails?.items || [];

  const dStatus = delivery.status.toLowerCase();
  const oStatus = orderDetails?.status?.toLowerCase();

  const isDelivered = dStatus === 'delivered' || oStatus === 'delivered';
  const isCancelled = dStatus === 'failed' || oStatus === 'cancelled';
  const isInProgress = !isDelivered && !isCancelled && (dStatus === 'picked_up' || dStatus === 'on_the_way');
  const isUpcoming = !isDelivered && !isCancelled && !isInProgress;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <DeliveryHeader title="Order Details" showBack />

      {toastMessage !== '' && (
        <View style={styles.toast}>
          <Ionicons name="information-circle-outline" size={18} color="#FFFFFF" />
          <Text style={styles.toastText}>{toastMessage}</Text>
        </View>
      )}

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Section 1: Order Header & Status Card */}
        <View style={styles.card}>
          <View style={styles.orderTopRow}>
            <View>
              <Text style={styles.orderNumberTitle}>{orderNumber}</Text>
              <Text style={styles.orderDateSubtitle}>Ordered: {orderDate}</Text>
            </View>

            <View
              style={[
                styles.statusBadge,
                isUpcoming && styles.badgePending,
                isInProgress && styles.badgePickedUp,
                isDelivered && styles.badgeDelivered,
                isCancelled && styles.badgeCancelled,
              ]}
            >
              <Text
                style={[
                  styles.statusBadgeText,
                  isUpcoming && styles.badgeTextPending,
                  isInProgress && styles.badgeTextPickedUp,
                  isDelivered && styles.badgeTextDelivered,
                  isCancelled && styles.badgeTextCancelled,
                ]}
              >
                {isUpcoming ? 'Upcoming' : isInProgress ? 'In Progress' : isDelivered ? 'Completed' : 'Cancelled'}
              </Text>
            </View>
          </View>

          {/* Delivery Date & Time Slot */}
          <View style={styles.scheduleRow}>
            <Ionicons name="calendar-outline" size={15} color={colors.primary} />
            <Text style={styles.scheduleLabel}>Delivery Schedule:</Text>
            <Text style={styles.scheduleValue}>
              {scheduledDate ? `${scheduledDate}${scheduledTime ? ` at ${formatTime(scheduledTime)}` : ''}` : 'Today Standard'}
            </Text>
          </View>
        </View>

        {/* Section 2: Customer Details */}
        <View style={styles.card}>
          <Text style={styles.sectionHeaderTitle}>Customer Information</Text>

          <View style={styles.customerRow}>
            {customerAvatar && !avatarLoadFailed ? (
              <Image
                source={{ uri: customerAvatar }}
                style={styles.avatarImg}
                onError={() => setAvatarLoadFailed(true)}
              />
            ) : (
              <View style={styles.avatarCircle}>
                <Text style={styles.avatarText}>
                  {customerName ? customerName.slice(0, 2).toUpperCase() : 'CU'}
                </Text>
              </View>
            )}

            <View style={{ flex: 1 }}>
              <Text style={styles.customerNameText}>{customerName}</Text>
              {customerPhone ? (
                <Text style={styles.phoneText}>{customerPhone}</Text>
              ) : (
                <Text style={styles.phoneTextMuted}>No phone number provided</Text>
              )}
            </View>

            {customerPhone ? (
              <TouchableOpacity
                style={styles.callBtn}
                onPress={() => handleDialCustomer(customerPhone)}
                activeOpacity={0.8}
              >
                <Ionicons name="call" size={16} color="#FFFFFF" />
                <Text style={styles.callBtnText}>Call</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>

        {/* Section 3: Delivery Address */}
        <View style={styles.card}>
          <Text style={styles.sectionHeaderTitle}>Delivery Address</Text>
          <View style={styles.addressBox}>
            <Ionicons name="location-sharp" size={18} color={colors.primary} style={{ marginTop: 2 }} />
            <Text style={styles.addressContentText}>{deliveryAddress}</Text>
          </View>
        </View>

        {/* Section 4: Products & Quantities */}
        <View style={styles.card}>
          <Text style={styles.sectionHeaderTitle}>Order Items ({items.length})</Text>

          {items.length === 0 ? (
            <Text style={styles.noItemsText}>No product details available.</Text>
          ) : (
            items.map((item: any, idx: number) => {
              const productName = item.product_details?.name || item.product_name || `Item #${idx + 1}`;
              const qty = item.quantity || 1;

              return (
                <View key={item.id || idx} style={styles.itemRow}>
                  <View style={styles.qtyBadge}>
                    <Text style={styles.qtyBadgeText}>{qty}x</Text>
                  </View>
                  <Text style={styles.itemNameText}>{productName}</Text>
                </View>
              );
            })
          )}
        </View>

        {/* Section 5: Order Notes / Instructions */}
        {notes ? (
          <View style={styles.card}>
            <Text style={styles.sectionHeaderTitle}>Notes & Instructions</Text>
            <View style={styles.notesBox}>
              <Ionicons name="document-text-outline" size={16} color={colors.textSecondary} />
              <Text style={styles.notesText}>{notes}</Text>
            </View>
          </View>
        ) : null}

        {/* Section 6: Customer Delivery Scheduling Management (For Assigned Delivery Boy) */}
        <View style={styles.card}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <Text style={styles.sectionHeaderTitle}>Delivery Scheduling</Text>
            {customerSchedule && (
              <View style={[styles.scheduleStatusPill, !customerSchedule.is_active && { backgroundColor: '#FEE2E2' }]}>
                <Text style={[styles.scheduleStatusPillText, !customerSchedule.is_active && { color: '#B91C1C' }]}>
                  {customerSchedule.is_active ? 'RECURRING ACTIVE' : 'RECURRING PAUSED'}
                </Text>
              </View>
            )}
          </View>

          <Text style={styles.scheduleExplainerText}>
            Manage upcoming delivery slots and future recurring delivery plans for this customer.
          </Text>

          <View style={styles.scheduleActionsGrid}>
            {/* Add One-Time Slot */}
            <TouchableOpacity
              style={styles.scheduleActionTile}
              onPress={() => {
                setNewSlotDate(new Date().toISOString().split('T')[0]);
                setNewSlotTime(scheduledTime || '10:00');
                if (productsCatalog.length > 0 && !newSlotProductId) {
                  setNewSlotProductId(productsCatalog[0].id);
                }
                setAddSlotModalVisible(true);
              }}
              activeOpacity={0.8}
            >
              <View style={styles.tileIconCircle}>
                <Ionicons name="calendar-sharp" size={18} color={colors.primary} />
              </View>
              <Text style={styles.tileTitle}>Add One-Time Slot</Text>
              <Text style={styles.tileSubtitle}>Schedule date & time</Text>
            </TouchableOpacity>

            {/* Manage Future Recurring Slots */}
            {customerSchedule ? (
              <TouchableOpacity
                style={styles.scheduleActionTile}
                onPress={() => {
                  if (customerSchedule.slots && customerSchedule.slots.length > 0) {
                    setScheduleSlots(customerSchedule.slots.map(s => ({
                      id: s.id,
                      delivery_time: s.delivery_time ? s.delivery_time.slice(0, 5) : '10:00',
                      product_id: s.product,
                      quantity: s.quantity || 1,
                    })));
                  }
                  setScheduleModalVisible(true);
                }}
                activeOpacity={0.8}
              >
                <View style={[styles.tileIconCircle, { backgroundColor: '#F3EFEA' }]}>
                  <Ionicons name="repeat" size={18} color="#8C331A" />
                </View>
                <Text style={styles.tileTitle}>Recurring Slots</Text>
                <Text style={styles.tileSubtitle}>
                  {customerSchedule.slots ? `${customerSchedule.slots.length} slots` : 'Edit slots'}
                </Text>
              </TouchableOpacity>
            ) : null}

            {/* Pause / Resume Customer Recurring Schedule */}
            {customerSchedule ? (
              <TouchableOpacity
                style={[
                  styles.scheduleActionTile,
                  !customerSchedule.is_active ? { borderColor: '#16A34A' } : { borderColor: '#E5E7EB' },
                ]}
                onPress={handleTogglePauseSchedule}
                disabled={isSubmittingSchedule}
                activeOpacity={0.8}
              >
                <View
                  style={[
                    styles.tileIconCircle,
                    { backgroundColor: customerSchedule.is_active ? '#FEF2F2' : '#DCFCE7' },
                  ]}
                >
                  <Ionicons
                    name={customerSchedule.is_active ? 'pause' : 'play'}
                    size={18}
                    color={customerSchedule.is_active ? '#DC2626' : '#16A34A'}
                  />
                </View>
                <Text style={styles.tileTitle}>
                  {customerSchedule.is_active ? 'Pause Schedule' : 'Resume Schedule'}
                </Text>
                <Text style={styles.tileSubtitle}>Future deliveries</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>

        {/* Section 7: Operational Action Workflow Controls */}
        <View style={styles.actionsContainer}>
          {isUpcoming && (
            <>
              <TouchableOpacity
                style={[styles.primaryActionBtn, { backgroundColor: colors.primary, marginBottom: 10 }]}
                onPress={() =>
                  setConfirmModal({
                    visible: true,
                    title: 'Mark as Picked Up',
                    description: `Confirm that you have picked up ${orderNumber} from the store.`,
                    targetStatus: 'picked_up',
                  })
                }
                disabled={isSubmitting}
                activeOpacity={0.8}
              >
                <Ionicons name="cube-outline" size={18} color="#FFFFFF" style={{ marginRight: 8 }} />
                <Text style={styles.primaryActionBtnText}>Mark as Picked Up</Text>
              </TouchableOpacity>

              <View style={styles.secondaryActionRow}>
                <TouchableOpacity
                  style={[styles.outlineActionBtn, { borderColor: colors.primary }]}
                  onPress={openEditModal}
                  disabled={isSubmitting}
                  activeOpacity={0.8}
                >
                  <Ionicons name="create-outline" size={16} color={colors.primary} style={{ marginRight: 6 }} />
                  <Text style={[styles.outlineActionBtnText, { color: colors.primary }]}>Edit Order</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.outlineActionBtn, { borderColor: '#DC2626', backgroundColor: '#FEF2F2' }]}
                  onPress={openCancelModal}
                  disabled={isSubmitting}
                  activeOpacity={0.8}
                >
                  <Ionicons name="close-circle-outline" size={16} color="#DC2626" style={{ marginRight: 6 }} />
                  <Text style={[styles.outlineActionBtnText, { color: '#DC2626' }]}>Cancel Order</Text>
                </TouchableOpacity>
              </View>
            </>
          )}

          {isInProgress && (
            <TouchableOpacity
              style={[styles.primaryActionBtn, { backgroundColor: '#8C331A' }]}
              onPress={() =>
                setConfirmModal({
                  visible: true,
                  title: 'Mark as Delivered',
                  description: `Confirm that you have delivered ${orderNumber} to ${customerName}.`,
                  targetStatus: 'delivered',
                })
              }
              disabled={isSubmitting}
              activeOpacity={0.8}
            >
              <Ionicons name="checkmark-done-circle-outline" size={20} color="#FFFFFF" style={{ marginRight: 8 }} />
              <Text style={styles.primaryActionBtnText}>Mark as Delivered</Text>
            </TouchableOpacity>
          )}

          {isDelivered && (
            <View style={styles.completedNoticeBox}>
              <Ionicons name="checkmark-circle" size={22} color="#047857" />
              <Text style={[styles.completedNoticeText, { color: '#047857' }]}>
                This order has been delivered successfully.
              </Text>
            </View>
          )}

          {isCancelled && (
            <View style={[styles.completedNoticeBox, { backgroundColor: '#FEF2F2', borderColor: '#FECACA' }]}>
              <Ionicons name="close-circle" size={22} color="#DC2626" />
              <Text style={[styles.completedNoticeText, { color: '#DC2626' }]}>
                This order has been cancelled.
              </Text>
            </View>
          )}
        </View>

        <View style={{ height: 40 }} />
      </ScrollView>

      {/* Confirmation Dialog */}
      <ConfirmDialog
        visible={confirmModal.visible}
        title={confirmModal.title}
        description={confirmModal.description}
        confirmLabel={confirmModal.targetStatus === 'picked_up' ? 'Confirm Pick Up' : 'Confirm Delivered'}
        cancelLabel="Cancel"
        type={confirmModal.targetStatus === 'picked_up' ? 'warning' : 'success'}
        onConfirm={() => handleUpdateStatus(confirmModal.targetStatus)}
        onCancel={() => setConfirmModal(prev => ({ ...prev, visible: false }))}
        loading={isSubmitting}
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
                <Text style={styles.modalSubtitle}>{orderNumber}</Text>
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
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={styles.inputSectionTitle}>Order Items & Quantities</Text>
              </View>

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
                    {editItems.length > 1 && (
                      <TouchableOpacity
                        style={{ marginLeft: 6, padding: 4 }}
                        onPress={() => {
                          setEditItems(prev => prev.filter((_, i) => i !== idx));
                        }}
                      >
                        <Ionicons name="trash-outline" size={16} color="#DC2626" />
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              ))}

              {/* Add Product Pill to Order */}
              <Text style={[styles.inputSectionTitle, { marginTop: 10, fontSize: 11 }]}>
                Add Another Product to Delivery
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  {productsCatalog
                    .filter(p => !editItems.some(it => it.product_id === p.id))
                    .map(p => (
                      <TouchableOpacity
                        key={p.id}
                        style={[styles.productPill, { paddingVertical: 4, paddingHorizontal: 8 }]}
                        onPress={() => {
                          setEditItems(prev => [
                            ...prev,
                            { product_id: p.id, product_name: p.name, quantity: 1 }
                          ]);
                        }}
                      >
                        <Ionicons name="add" size={12} color="#8C331A" />
                        <Text style={[styles.productPillText, { fontSize: 11, marginLeft: 2 }]}>{p.name}</Text>
                      </TouchableOpacity>
                    ))}
                </View>
              </ScrollView>

              <Text style={[styles.inputSectionTitle, { marginTop: 14 }]}>Delivery Address</Text>
              <TextInput
                style={styles.textInputBox}
                value={editAddress}
                onChangeText={setEditAddress}
                placeholder="Enter delivery address..."
                placeholderTextColor="#A0AEC0"
                multiline
              />

              <Text style={[styles.inputSectionTitle, { marginTop: 14 }]}>Scheduled Delivery Time</Text>
              <AppTimePicker
                value={editDeliveryTime || '10:00'}
                onChange={setEditDeliveryTime}
                label="Delivery Time"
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
                <Text style={styles.modalSubtitle}>{orderNumber}</Text>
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

      {/* Actual Delivered Quantities Confirmation Modal (Requirement 4) */}
      <Modal
        visible={deliveredModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => !isSubmittingDelivered && setDeliveredModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalBackdrop}
        >
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>Confirm Delivery</Text>
                <Text style={styles.modalSubtitle}>Verify actual delivered quantities for customer ledger</Text>
              </View>
              <TouchableOpacity
                onPress={() => setDeliveredModalVisible(false)}
                disabled={isSubmittingDelivered}
                style={styles.modalCloseBtn}
              >
                <Ionicons name="close" size={20} color="#718096" />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalScroll} showsVerticalScrollIndicator={false}>
              <Text style={styles.inputSectionTitle}>Actual Delivered Quantities</Text>
              {deliveredQuantities.map((item, idx) => (
                <View key={item.product_id || idx} style={styles.editItemRow}>
                  <Text style={styles.editItemName} numberOfLines={1}>
                    {item.product_name}
                  </Text>
                  <View style={styles.qtyControlRow}>
                    <TouchableOpacity
                      style={styles.qtyBtn}
                      onPress={() => {
                        if (item.delivered_quantity > 0) {
                          const updated = [...deliveredQuantities];
                          updated[idx].delivered_quantity -= 1;
                          setDeliveredQuantities(updated);
                        }
                      }}
                    >
                      <Ionicons name="remove" size={16} color="#253247" />
                    </TouchableOpacity>
                    <Text style={styles.qtyValText}>{item.delivered_quantity}</Text>
                    <TouchableOpacity
                      style={styles.qtyBtn}
                      onPress={() => {
                        const updated = [...deliveredQuantities];
                        updated[idx].delivered_quantity += 1;
                        setDeliveredQuantities(updated);
                      }}
                    >
                      <Ionicons name="add" size={16} color="#253247" />
                    </TouchableOpacity>
                  </View>
                </View>
              ))}
            </ScrollView>

            <View style={styles.modalActionsRow}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setDeliveredModalVisible(false)}
                disabled={isSubmittingDelivered}
              >
                <Text style={styles.modalCancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalSubmitBtn, { backgroundColor: '#15803D' }]}
                onPress={handleConfirmDelivered}
                disabled={isSubmittingDelivered}
              >
                {isSubmittingDelivered ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.modalSubmitBtnText}>Confirm Delivery</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Add One-Time Slot Modal */}
      <Modal
        visible={addSlotModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => !isSubmittingNewSlot && setAddSlotModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalBackdrop}
        >
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>Add One-Time Delivery Slot</Text>
                <Text style={styles.modalSubtitle}>{customerName}</Text>
              </View>
              <TouchableOpacity
                onPress={() => setAddSlotModalVisible(false)}
                disabled={isSubmittingNewSlot}
                style={styles.modalCloseBtn}
              >
                <Ionicons name="close" size={20} color="#718096" />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalScroll} showsVerticalScrollIndicator={false}>
              <AppDatePicker
                value={newSlotDate}
                onChange={setNewSlotDate}
                label="Delivery Date"
              />

              <View style={{ marginTop: 12 }}>
                <AppTimePicker
                  value={newSlotTime}
                  onChange={setNewSlotTime}
                  label="Delivery Time"
                />
              </View>

              <Text style={[styles.inputSectionTitle, { marginTop: 14 }]}>Select Product</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {productsCatalog.map(p => (
                    <TouchableOpacity
                      key={p.id}
                      style={[
                        styles.productPill,
                        newSlotProductId === p.id && styles.productPillSelected,
                      ]}
                      onPress={() => setNewSlotProductId(p.id)}
                    >
                      <Text
                        style={[
                          styles.productPillText,
                          newSlotProductId === p.id && styles.productPillTextSelected,
                        ]}
                      >
                        {p.name}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </ScrollView>

              <Text style={styles.inputSectionTitle}>Quantity</Text>
              <View style={styles.qtyInputRow}>
                <TouchableOpacity
                  style={styles.qtyBtn}
                  onPress={() => {
                    const q = Math.max(1, parseInt(newSlotQuantity, 10) - 1 || 1);
                    setNewSlotQuantity(String(q));
                  }}
                >
                  <Ionicons name="remove" size={16} color="#253247" />
                </TouchableOpacity>
                <TextInput
                  style={styles.qtyInput}
                  keyboardType="number-pad"
                  value={newSlotQuantity}
                  onChangeText={setNewSlotQuantity}
                />
                <TouchableOpacity
                  style={styles.qtyBtn}
                  onPress={() => {
                    const q = (parseInt(newSlotQuantity, 10) || 1) + 1;
                    setNewSlotQuantity(String(q));
                  }}
                >
                  <Ionicons name="add" size={16} color="#253247" />
                </TouchableOpacity>
              </View>

              <Text style={[styles.inputSectionTitle, { marginTop: 14 }]}>Slot Notes (Optional)</Text>
              <TextInput
                style={styles.textInputBox}
                value={newSlotNotes}
                onChangeText={setNewSlotNotes}
                placeholder="Special delivery instructions for this slot..."
                placeholderTextColor="#A0AEC0"
              />
            </ScrollView>

            <View style={styles.modalActionsRow}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setAddSlotModalVisible(false)}
                disabled={isSubmittingNewSlot}
              >
                <Text style={styles.modalCancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalSubmitBtn, { backgroundColor: colors.primary }]}
                onPress={handleCreateOneTimeSlot}
                disabled={isSubmittingNewSlot}
              >
                {isSubmittingNewSlot ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.modalSubmitBtnText}>Create Slot</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Manage Future Recurring Slots Modal */}
      <Modal
        visible={scheduleModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => !isSubmittingSchedule && setScheduleModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalBackdrop}
        >
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>Future Recurring Slots</Text>
                <Text style={styles.modalSubtitle}>Modifies future scheduled deliveries only</Text>
              </View>
              <TouchableOpacity
                onPress={() => setScheduleModalVisible(false)}
                disabled={isSubmittingSchedule}
                style={styles.modalCloseBtn}
              >
                <Ionicons name="close" size={20} color="#718096" />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalScroll} showsVerticalScrollIndicator={false}>
              {scheduleSlots.map((slot, index) => {
                const prod = productsCatalog.find(p => p.id === slot.product_id);
                return (
                  <View key={slot.id || index} style={styles.recurringSlotCard}>
                    <View style={styles.slotHeaderRow}>
                      <Text style={styles.slotIndexBadge}>Slot #{index + 1}</Text>
                      {scheduleSlots.length > 1 && (
                        <TouchableOpacity
                          onPress={() => {
                            setScheduleSlots(prev => prev.filter((_, i) => i !== index));
                          }}
                        >
                          <Ionicons name="trash-outline" size={16} color="#DC2626" />
                        </TouchableOpacity>
                      )}
                    </View>

                    <View style={{ marginTop: 8 }}>
                      <AppTimePicker
                        value={slot.delivery_time}
                        onChange={(newTime: string) => {
                          const updated = [...scheduleSlots];
                          updated[index].delivery_time = newTime;
                          setScheduleSlots(updated);
                        }}
                        label="Slot Delivery Time"
                      />
                    </View>

                    <Text style={[styles.inputSectionTitle, { marginTop: 10, fontSize: 11 }]}>
                      Product: {prod?.name || `Product #${slot.product_id}`}
                    </Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 6 }}>
                      <View style={{ flexDirection: 'row', gap: 6 }}>
                        {productsCatalog.map(p => (
                          <TouchableOpacity
                            key={p.id}
                            style={[
                              styles.productPill,
                              slot.product_id === p.id && styles.productPillSelected,
                              { paddingVertical: 4, paddingHorizontal: 8 },
                            ]}
                            onPress={() => {
                              const updated = [...scheduleSlots];
                              updated[index].product_id = p.id;
                              setScheduleSlots(updated);
                            }}
                          >
                            <Text
                              style={[
                                styles.productPillText,
                                slot.product_id === p.id && styles.productPillTextSelected,
                                { fontSize: 11 },
                              ]}
                            >
                              {p.name}
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                    </ScrollView>

                    <View style={styles.slotQtyRow}>
                      <Text style={{ fontSize: 12, color: '#475569', fontWeight: '600' }}>Quantity:</Text>
                      <View style={styles.qtyControlRow}>
                        <TouchableOpacity
                          style={styles.qtyBtn}
                          onPress={() => {
                            if (slot.quantity > 1) {
                              const updated = [...scheduleSlots];
                              updated[index].quantity -= 1;
                              setScheduleSlots(updated);
                            }
                          }}
                        >
                          <Ionicons name="remove" size={14} color="#253247" />
                        </TouchableOpacity>
                        <Text style={styles.qtyValText}>{slot.quantity}</Text>
                        <TouchableOpacity
                          style={styles.qtyBtn}
                          onPress={() => {
                            const updated = [...scheduleSlots];
                            updated[index].quantity += 1;
                            setScheduleSlots(updated);
                          }}
                        >
                          <Ionicons name="add" size={14} color="#253247" />
                        </TouchableOpacity>
                      </View>
                    </View>
                  </View>
                );
              })}

              <TouchableOpacity
                style={styles.addSlotBtn}
                onPress={() => {
                  const defaultPid = productsCatalog.length > 0 ? productsCatalog[0].id : 1;
                  setScheduleSlots(prev => [
                    ...prev,
                    { delivery_time: '14:00', product_id: defaultPid, quantity: 1 },
                  ]);
                }}
              >
                <Ionicons name="add-circle-outline" size={18} color={colors.primary} />
                <Text style={styles.addSlotBtnText}>Add Another Slot</Text>
              </TouchableOpacity>
            </ScrollView>

            <View style={styles.modalActionsRow}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setScheduleModalVisible(false)}
                disabled={isSubmittingSchedule}
              >
                <Text style={styles.modalCancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalSubmitBtn, { backgroundColor: colors.primary }]}
                onPress={handleSaveRecurringSlots}
                disabled={isSubmittingSchedule}
              >
                {isSubmittingSchedule ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.modalSubmitBtnText}>Save Future Slots</Text>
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
  centerBox: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  loadingText: {
    marginTop: 12,
    fontSize: 13,
    color: '#718096',
  },
  errorTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#253247',
    marginTop: 12,
  },
  errorSubtitle: {
    fontSize: 13,
    color: '#718096',
    textAlign: 'center',
    marginTop: 4,
    marginBottom: 16,
  },
  retryBtn: {
    backgroundColor: '#8C331A',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: radius.md,
  },
  retryBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13,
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
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: radius.lg,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E8EDF2',
    ...shadows.sm,
  },
  orderTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F7F8FA',
  },
  orderNumberTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#253247',
  },
  orderDateSubtitle: {
    fontSize: 12,
    color: '#718096',
    marginTop: 2,
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.full,
    borderWidth: 1,
  },
  badgePending: {
    backgroundColor: '#FEF3C7',
    borderColor: '#FDE68A',
  },
  badgePickedUp: {
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
  },
  badgeDelivered: {
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
  },
  badgeCancelled: {
    backgroundColor: '#FEE2E2',
    borderColor: '#FECACA',
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  badgeTextPending: {
    color: '#92400E',
  },
  badgeTextPickedUp: {
    color: '#1D4ED8',
  },
  badgeTextDelivered: {
    color: '#047857',
  },
  badgeTextCancelled: {
    color: '#B91C1C',
  },
  scheduleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 10,
    gap: 6,
  },
  scheduleLabel: {
    fontSize: 12,
    color: '#718096',
    fontWeight: '500',
  },
  scheduleValue: {
    fontSize: 12,
    fontWeight: '700',
    color: '#253247',
  },
  sectionHeaderTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#718096',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 10,
  },
  customerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatarCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#F7F8FA',
    borderWidth: 1,
    borderColor: '#E8EDF2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImg: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#F7F8FA',
    borderWidth: 1,
    borderColor: '#E8EDF2',
  },
  avatarText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#8C331A',
  },
  customerNameText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#253247',
  },
  phoneText: {
    fontSize: 13,
    color: '#718096',
    marginTop: 2,
  },
  phoneTextMuted: {
    fontSize: 12,
    color: '#A0AEC0',
    fontStyle: 'italic',
  },
  callBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#8C331A',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.md,
    gap: 4,
  },
  callBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 12,
  },
  addressBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#F7F8FA',
    padding: 12,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: '#E8EDF2',
  },
  addressContentText: {
    fontSize: 13,
    color: '#253247',
    lineHeight: 18,
    flex: 1,
  },
  noItemsText: {
    fontSize: 13,
    color: '#718096',
    fontStyle: 'italic',
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F7F8FA',
    gap: 10,
  },
  qtyBadge: {
    backgroundColor: '#F7F8FA',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: '#E8EDF2',
  },
  qtyBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#8C331A',
  },
  itemNameText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#253247',
    flex: 1,
  },
  notesBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#FEF3C7',
    padding: 12,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  notesText: {
    fontSize: 13,
    color: '#92400E',
    lineHeight: 18,
    flex: 1,
  },
  actionsContainer: {
    marginTop: 6,
    marginBottom: 16,
  },
  primaryActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: radius.lg,
    ...shadows.md,
  },
  primaryActionBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  completedNoticeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#ECFDF5',
    paddingVertical: 14,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  completedNoticeText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#047857',
  },
  secondaryActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  outlineActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: radius.md,
    borderWidth: 1,
    backgroundColor: '#FFFFFF',
  },
  outlineActionBtnText: {
    fontSize: 13,
    fontWeight: '700',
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
  scheduleStatusPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.full,
    backgroundColor: '#DCFCE7',
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },
  scheduleStatusPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#15803D',
  },
  scheduleExplainerText: {
    fontSize: 12,
    color: '#64748B',
    marginBottom: 12,
    lineHeight: 16,
  },
  scheduleActionsGrid: {
    gap: 10,
  },
  scheduleActionTile: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    backgroundColor: '#F8FAFC',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  tileIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F3EFEA',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  tileTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1E293B',
    flex: 1,
  },
  tileSubtitle: {
    fontSize: 11,
    color: '#64748B',
  },
  productPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.full,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  productPillSelected: {
    backgroundColor: '#8C331A',
    borderColor: '#8C331A',
  },
  productPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  productPillTextSelected: {
    color: '#FFFFFF',
  },
  qtyInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 6,
    marginBottom: 12,
  },
  qtyInput: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 6,
    fontSize: 14,
    fontWeight: '700',
    color: '#1E293B',
    textAlign: 'center',
    minWidth: 60,
  },
  recurringSlotCard: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: radius.md,
    padding: 12,
    marginBottom: 10,
  },
  slotHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  slotIndexBadge: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
  slotQtyRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  addSlotBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#8C331A',
    borderRadius: radius.md,
    backgroundColor: '#FDF8F6',
    gap: 6,
    marginTop: 6,
    marginBottom: 12,
  },
  addSlotBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#8C331A',
  },
});
