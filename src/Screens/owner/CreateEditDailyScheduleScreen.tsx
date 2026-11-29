import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  TextInput,
  Modal,
  FlatList,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { Header, DeliveryPartnerDropdown, AppDatePicker, AppTimePicker, format24To12, DeliverySlotEditor, calculateConsolidatedSummary, type DeliverySlot } from '../../components/common';
import { AddCustomerModal, type AddCustomerFormData } from '../../components/customer';
import { AddProductsPopup } from '../../components/product';
import { useApp } from '../../context/AppContext';
import billingService, { BillingCustomer } from '../../services/billing.service';
import deliveryService, { DeliveryPartnerProfile } from '../../services/delivery.service';
import productService, { BackendProduct } from '../../services/product.service';
import orderService, {
  DailyDeliverySchedule,
  CreateDailySchedulePayload,
} from '../../services/order.service';
import AppToast from '../../utils/toast';
import { colors, typography, radius, spacing, shadows } from '../../theme';

interface CreateEditDailyScheduleScreenProps {
  navigation: any;
  route: any;
}

const WEEKDAYS = [
  { day: 0, label: 'Mon' },
  { day: 1, label: 'Tue' },
  { day: 2, label: 'Wed' },
  { day: 3, label: 'Thu' },
  { day: 4, label: 'Fri' },
  { day: 5, label: 'Sat' },
  { day: 6, label: 'Sun' },
];

export interface DeliverySlotItem {
  id: string; // unique local ID e.g. 'slot_1'
  deliveryTime: string; // 'HH:MM' (24-hour format)
}

export default function CreateEditDailyScheduleScreen({
  navigation,
  route,
}: CreateEditDailyScheduleScreenProps) {
  const existingSchedule: DailyDeliverySchedule | undefined = route?.params?.schedule;
  const initialCustomer = route?.params?.customer;
  const initialCustomerId = route?.params?.customerId || initialCustomer?.id;

  const { refreshBackendData } = useApp();

  // Loading state
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [loadingInitial, setLoadingInitial] = useState<boolean>(true);

  // Backend Products
  const [catalogProducts, setCatalogProducts] = useState<BackendProduct[]>([]);

  // Section 1: Customer
  const [customersList, setCustomersList] = useState<BillingCustomer[]>([]);
  const [customerSearchQuery, setCustomerSearchQuery] = useState<string>('');
  const [selectedCustomer, setSelectedCustomer] = useState<BillingCustomer | null>(null);
  const [isCustomerModalVisible, setIsCustomerModalVisible] = useState<boolean>(false);
  const [loadingCustomers, setLoadingCustomers] = useState<boolean>(false);
  const [isAddCustomerModalVisible, setIsAddCustomerModalVisible] = useState<boolean>(false);

  // Section 2: Delivery Partner
  const [partners, setPartners] = useState<DeliveryPartnerProfile[]>([]);
  const [selectedPartnerId, setSelectedPartnerId] = useState<number | null>(null);

  // Section 3: Delivery Timing & Schedule
  const [useMultiSlot, setUseMultiSlot] = useState<boolean>(false);
  const [deliveryTime, setDeliveryTime] = useState<string>('10:00'); // for single slot
  const [deliverySlots, setDeliverySlots] = useState<DeliverySlotItem[]>([
    { id: 'slot_1', deliveryTime: '10:00' },
  ]);
  const [multiSlots, setMultiSlots] = useState<DeliverySlot[]>([
    { id: 'slot_1', deliveryTime: '10:00', items: [] },
  ]);
  const [discountRupees, setDiscountRupees] = useState<string>('0');
  const [selectedDays, setSelectedDays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const [startDate, setStartDate] = useState<string>(
    new Date().toISOString().split('T')[0]
  );
  const [endDate, setEndDate] = useState<string>('');
  const [leadTimeMinutes, setLeadTimeMinutes] = useState<string>('30');

  // Section 4: Products & Commercial Pricing
  const [configuredProductIds, setConfiguredProductIds] = useState<string[]>([]);
  const [customUnitPrices, setCustomUnitPrices] = useState<{ [productId: string]: string }>({});
  const [showAddProductsPopup, setShowAddProductsPopup] = useState<boolean>(false);

  // Section 5: Delivery Slot Breakdown
  const [slotProductQuantities, setSlotProductQuantities] = useState<{
    [slotId: string]: { [productId: string]: string };
  }>({});

  // Single-slot fallback quantity map: productId -> quantity string
  const [singleSlotQuantities, setSingleSlotQuantities] = useState<{ [productId: string]: string }>({});

  // Section 6 & Settings: Discounts & Settings
  const [discountPercent, setDiscountPercent] = useState<string>('0');
  const [isActive, setIsActive] = useState<boolean>(true);
  const [deliveryAddress, setDeliveryAddress] = useState<string>('');
  const [notes, setNotes] = useState<string>('');

  // Initial Data Load
  useEffect(() => {
    let isMounted = true;
    setLoadingInitial(true);

    Promise.all([
      productService.getProducts().catch(() => []),
      billingService.getCustomers().catch(() => []),
      deliveryService.getDeliveryPartners().catch(() => []),
    ])
      .then(([prods, custs, parts]) => {
        if (!isMounted) return;
        setCatalogProducts(prods || []);
        setCustomersList(custs || []);
        setPartners(parts || []);

        if (existingSchedule) {
          const matchedCust = (custs || []).find(
            c => c.id === existingSchedule.customer_profile
          );
          if (matchedCust) {
            setSelectedCustomer(matchedCust);
          } else {
            setSelectedCustomer({
              id: existingSchedule.customer_profile,
              name: existingSchedule.customer_name,
              phone: existingSchedule.customer_phone || '',
              address: existingSchedule.delivery_address || '',
            } as any);
          }

          setSelectedPartnerId(existingSchedule.delivery_partner);
          const baseTime = existingSchedule.delivery_time
            ? existingSchedule.delivery_time.substring(0, 5)
            : '10:00';
          setDeliveryTime(baseTime);
          setLeadTimeMinutes(String(existingSchedule.notification_lead_time_minutes || 30));

          const days = existingSchedule.weekdays
            ? existingSchedule.weekdays
                .split(',')
                .map(s => parseInt(s.trim(), 10))
                .filter(n => !isNaN(n))
            : [0, 1, 2, 3, 4, 5, 6];
          setSelectedDays(days);
          setStartDate(existingSchedule.start_date || new Date().toISOString().split('T')[0]);
          setEndDate(existingSchedule.end_date || '');
          setIsActive(existingSchedule.is_active);
          setDeliveryAddress(existingSchedule.delivery_address || '');
          setNotes(existingSchedule.notes || '');

          // Populate products & custom prices from existingSchedule.items
          const pIds: string[] = [];
          const pPrices: { [pId: string]: string } = {};
          const singleQtys: { [pId: string]: string } = {};

          (existingSchedule.items || []).forEach(it => {
            const pIdStr = String(it.product);
            if (!pIds.includes(pIdStr)) {
              pIds.push(pIdStr);
            }
            pPrices[pIdStr] = String(
              parseFloat(it.unit_price) || parseFloat(it.product_price) || 0
            );
            singleQtys[pIdStr] = String(it.quantity || 1);
          });

          // Populate multiSlots from existingSchedule.slots (or fallback to existingSchedule.items)
          if (existingSchedule.slots && existingSchedule.slots.length > 0) {
            const slotMap = new Map<string, DeliverySlot>();
            let slotIdxCounter = 1;
            existingSchedule.slots.forEach(s => {
              const timeStr = s.delivery_time ? s.delivery_time.substring(0, 5) : '10:00';
              if (!slotMap.has(timeStr)) {
                slotMap.set(timeStr, {
                  id: `slot_${slotIdxCounter++}`,
                  deliveryTime: timeStr,
                  items: [],
                });
              }
              const slotObj = slotMap.get(timeStr)!;
              const pIdStr = String(s.product);
              const prod = (prods || []).find((p: BackendProduct) => String(p.id) === pIdStr);
              const unitPrice = parseFloat(s.unit_price || prod?.price || '0') || 0;
              const qty = Math.max(1, s.quantity || 1);
              slotObj.items.push({
                productId: pIdStr,
                name: s.product_name || prod?.name || `Product #${pIdStr}`,
                qty,
                rawQtyStr: String(qty),
                price: unitPrice,
                unit: prod?.unit,
              });
            });
            setMultiSlots(Array.from(slotMap.values()));
          } else if (existingSchedule.items && existingSchedule.items.length > 0) {
            const fallbackItems = existingSchedule.items.map(it => {
              const pIdStr = String(it.product);
              const prod = (prods || []).find((p: BackendProduct) => String(p.id) === pIdStr);
              const unitPrice = parseFloat(it.unit_price || it.product_price || prod?.price || '0') || 0;
              const qty = Math.max(1, it.quantity || 1);
              return {
                productId: pIdStr,
                name: it.product_name || prod?.name || `Product #${pIdStr}`,
                qty,
                rawQtyStr: String(qty),
                price: unitPrice,
                unit: prod?.unit,
              };
            });
            setMultiSlots([{ id: 'slot_1', deliveryTime: baseTime, items: fallbackItems }]);
          } else {
            setMultiSlots([{ id: 'slot_1', deliveryTime: baseTime, items: [] }]);
          }

          setConfiguredProductIds(pIds);
          setCustomUnitPrices(pPrices);
          setSingleSlotQuantities(singleQtys);
        } else if (initialCustomerId) {
          const matched = (custs || []).find(c => c.id === Number(initialCustomerId));
          if (matched) {
            setSelectedCustomer(matched);
            setDeliveryAddress(matched.address || '');
          } else if (initialCustomer) {
            setSelectedCustomer(initialCustomer);
            setDeliveryAddress(initialCustomer.address || '');
          }
        }
      })
      .finally(() => {
        if (isMounted) setLoadingInitial(false);
      });

    return () => {
      isMounted = false;
    };
  }, [existingSchedule, initialCustomerId, initialCustomer]);

  // Customer search loader
  const fetchCustomerSearchResults = useCallback(async (query: string) => {
    setLoadingCustomers(true);
    try {
      const res = await billingService.getCustomers(query);
      setCustomersList(res || []);
    } catch {
      // ignore
    } finally {
      setLoadingCustomers(false);
    }
  }, []);

  useEffect(() => {
    const handler = setTimeout(() => {
      if (customerSearchQuery.trim()) {
        fetchCustomerSearchResults(customerSearchQuery);
      }
    }, 300);
    return () => clearTimeout(handler);
  }, [customerSearchQuery, fetchCustomerSearchResults]);

  // Product helper to get full product info by ID
  const getProductById = useCallback(
    (id: string | number): BackendProduct | undefined => {
      return catalogProducts.find(p => String(p.id) === String(id));
    },
    [catalogProducts]
  );

  // Configured products list with backend details
  const configuredProducts = useMemo(() => {
    return configuredProductIds
      .map(id => getProductById(id))
      .filter((p): p is BackendProduct => Boolean(p));
  }, [configuredProductIds, getProductById]);

  // Toggle Weekday
  const toggleWeekday = (day: number) => {
    if (selectedDays.includes(day)) {
      if (selectedDays.length === 1) {
        AppToast.warning('Required', 'At least one delivery day must be selected.');
        return;
      }
      setSelectedDays(selectedDays.filter(d => d !== day));
    } else {
      setSelectedDays([...selectedDays, day].sort());
    }
  };

  // Section 3 Slots Management
  const handleAddSlot = () => {
    const nextSlotNum = deliverySlots.length + 1;
    let nextHour = (9 + nextSlotNum) % 24;
    let defaultTime = `${nextHour.toString().padStart(2, '0')}:00`;

    // Ensure unique default time
    const existingTimes = new Set(deliverySlots.map(s => s.deliveryTime));
    while (existingTimes.has(defaultTime)) {
      nextHour = (nextHour + 1) % 24;
      defaultTime = `${nextHour.toString().padStart(2, '0')}:00`;
    }

    const newSlotId = `slot_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const newSlot: DeliverySlotItem = {
      id: newSlotId,
      deliveryTime: defaultTime,
    };

    setDeliverySlots(prev => [...prev, newSlot]);

    // Initialize slot product quantities with 1 for all configured products by default
    setSlotProductQuantities(prev => {
      const slotQtys: { [pId: string]: string } = {};
      configuredProductIds.forEach(pId => {
        slotQtys[pId] = '1';
      });
      return { ...prev, [newSlotId]: slotQtys };
    });
  };

  const handleRemoveSlot = (slotId: string) => {
    if (deliverySlots.length <= 1) {
      AppToast.warning('Minimum Slot', 'At least one delivery slot is required.');
      return;
    }
    setDeliverySlots(prev => prev.filter(s => s.id !== slotId));
    setSlotProductQuantities(prev => {
      const next = { ...prev };
      delete next[slotId];
      return next;
    });
  };

  const handleUpdateSlotTime = (slotId: string, newTime: string) => {
    // Check if another slot already uses this time
    const isDuplicate = deliverySlots.some(
      s => s.id !== slotId && s.deliveryTime === newTime
    );
    if (isDuplicate) {
      AppToast.warning('Duplicate Time', 'Another delivery slot already uses this exact time.');
      return;
    }

    setDeliverySlots(prev =>
      prev.map(s => (s.id === slotId ? { ...s, deliveryTime: newTime } : s))
    );
  };

  // Section 4: Product Selection & Pricing Handlers
  const handleProductsPopupDone = (selectedIds: string[]) => {
    setConfiguredProductIds(selectedIds);

    setCustomUnitPrices(prev => {
      const next = { ...prev };
      selectedIds.forEach(pId => {
        if (!next[pId]) {
          const prod = getProductById(pId);
          next[pId] = prod?.price ? String(prod.price) : '0';
        }
      });
      Object.keys(next).forEach(pId => {
        if (!selectedIds.includes(pId)) {
          delete next[pId];
        }
      });
      return next;
    });

    setSingleSlotQuantities(prev => {
      const next = { ...prev };
      selectedIds.forEach(pId => {
        if (!next[pId]) next[pId] = '1';
      });
      Object.keys(next).forEach(pId => {
        if (!selectedIds.includes(pId)) delete next[pId];
      });
      return next;
    });

    setSlotProductQuantities(prev => {
      const next = { ...prev };
      deliverySlots.forEach(slot => {
        if (!next[slot.id]) next[slot.id] = {};
        selectedIds.forEach(pId => {
          if (next[slot.id][pId] === undefined) {
            next[slot.id][pId] = '1';
          }
        });
        Object.keys(next[slot.id]).forEach(pId => {
          if (!selectedIds.includes(pId)) {
            delete next[slot.id][pId];
          }
        });
      });
      return next;
    });

    setShowAddProductsPopup(false);
  };

  const handleRemoveProduct = (productId: string) => {
    setConfiguredProductIds(prev => prev.filter(id => id !== productId));
    setCustomUnitPrices(prev => {
      const next = { ...prev };
      delete next[productId];
      return next;
    });
    setSingleSlotQuantities(prev => {
      const next = { ...prev };
      delete next[productId];
      return next;
    });
    setSlotProductQuantities(prev => {
      const next = { ...prev };
      Object.keys(next).forEach(slotId => {
        if (next[slotId]) {
          delete next[slotId][productId];
        }
      });
      return next;
    });
  };

  const handleUpdateProductPrice = (productId: string, priceStr: string) => {
    setCustomUnitPrices(prev => ({
      ...prev,
      [productId]: priceStr,
    }));
  };

  // Section 5: Slot Product Quantity Change Handler
  const handleUpdateSlotQty = (slotId: string, productId: string, qtyStr: string) => {
    const cleanQty = qtyStr.replace(/[^0-9]/g, '');
    setSlotProductQuantities(prev => ({
      ...prev,
      [slotId]: {
        ...(prev[slotId] || {}),
        [productId]: cleanQty,
      },
    }));
  };

  const handleUpdateSingleQty = (productId: string, qtyStr: string) => {
    const cleanQty = qtyStr.replace(/[^0-9]/g, '');
    setSingleSlotQuantities(prev => ({
      ...prev,
      [productId]: cleanQty,
    }));
  };

  // Calculations: Subtotals & Summaries
  const getSlotSubtotal = useCallback(
    (slotId: string) => {
      let subtotal = 0;
      const slotQtys = slotProductQuantities[slotId] || {};
      configuredProductIds.forEach(pId => {
        const qty = parseInt(slotQtys[pId] || '0', 10);
        if (qty > 0) {
          const rate = parseFloat(customUnitPrices[pId] || '0') || 0;
          subtotal += qty * rate;
        }
      });
      return subtotal;
    },
    [slotProductQuantities, configuredProductIds, customUnitPrices]
  );

  const handleCreateCustomerSubmit = async (formData: AddCustomerFormData) => {
    try {
      const created = await billingService.createCustomer({
        name: formData.name,
        phone: formData.phone,
        address: formData.address,
      });
      setCustomersList(prev => [created, ...prev]);
      setSelectedCustomer(created);
      if (created.address && !deliveryAddress) {
        setDeliveryAddress(created.address);
      }
      setIsAddCustomerModalVisible(false);
      setIsCustomerModalVisible(false);
      AppToast.success('Customer Added', `${created.name} selected for schedule.`);
    } catch (err: any) {
      AppToast.error('Error', err?.message || 'Failed to create customer.');
    }
  };

  const handleSaveSchedule = async () => {
    if (!selectedCustomer) {
      AppToast.warning('Required Field', 'Please select a Customer for this delivery schedule.');
      return;
    }
    if (!selectedPartnerId) {
      AppToast.warning('Required Field', 'Please assign a fixed Delivery Partner.');
      return;
    }
    if (multiSlots.length === 0) {
      AppToast.warning('Required Field', 'Please add at least one delivery slot.');
      return;
    }
    if (selectedDays.length === 0) {
      AppToast.warning('Required Field', 'Please select at least one delivery day.');
      return;
    }
    if (!startDate.trim()) {
      AppToast.warning('Required Field', 'Please select a start date.');
      return;
    }

    let builtItems: Array<{ product_id: number; quantity: number; unit_price: number }> = [];
    let builtSlots: Array<{
      delivery_time: string;
      product_id: number;
      quantity: number;
      unit_price: number;
    }> = [];

    const times = multiSlots.map(s => s.deliveryTime.trim());
    const uniqueTimes = new Set(times);
    if (uniqueTimes.size !== times.length) {
      AppToast.warning(
        'Duplicate Slot Time',
        'Each delivery slot must have a unique delivery time. Please adjust identical slot times.'
      );
      return;
    }

    for (const slot of multiSlots) {
      if (slot.items.length === 0) {
        AppToast.warning(
          'Empty Slot Allocation',
          `Slot (${format24To12(slot.deliveryTime)}) has 0 items allocated. Please add at least one product.`
        );
        return;
      }
      const timeFormatted =
        slot.deliveryTime.length === 5 ? `${slot.deliveryTime}:00` : slot.deliveryTime;
      slot.items.forEach(it => {
        builtSlots.push({
          delivery_time: timeFormatted,
          product_id: Number(it.productId),
          quantity: it.qty,
          unit_price: it.price,
        });
      });
    }

    const consolidated = calculateConsolidatedSummary(
      multiSlots,
      parseFloat(discountRupees || '0') || 0
    );
    builtItems = consolidated.productSummary.map(pt => ({
      product_id: Number(pt.productId),
      quantity: pt.totalQty,
      unit_price: pt.unitPrice,
    }));

    const primaryDeliveryTime = multiSlots[0]?.deliveryTime
      ? multiSlots[0].deliveryTime.length === 5
        ? `${multiSlots[0].deliveryTime}:00`
        : multiSlots[0].deliveryTime
      : '10:00:00';

    const payload: CreateDailySchedulePayload = {
      customer_id: Number(selectedCustomer.id),
      delivery_partner_id: selectedPartnerId,
      delivery_time: primaryDeliveryTime,
      notification_lead_time_minutes: parseInt(leadTimeMinutes || '30', 10) || 30,
      weekdays: selectedDays.join(','),
      delivery_address: deliveryAddress.trim() || selectedCustomer.address || 'Store Route',
      start_date: startDate,
      end_date: endDate.trim() ? endDate.trim() : null,
      is_active: isActive,
      notes: notes.trim(),
      items: builtItems,
      slots: builtSlots,
    };

    setSubmitting(true);
    try {
      if (existingSchedule) {
        await orderService.updateDailySchedule(existingSchedule.id, payload);
        AppToast.success('Schedule Updated', 'Daily delivery schedule updated successfully.');
      } else {
        await orderService.createDailySchedule(payload);
        AppToast.success('Schedule Created', 'Daily delivery schedule created successfully.');
      }

      refreshBackendData();
      setTimeout(() => {
        navigation.goBack();
      }, 400);
    } catch (err: any) {
      console.error('Failed to save daily delivery schedule:', err);
      const errorMsg =
        err?.response?.data?.error ||
        err?.response?.data?.detail ||
        err?.message ||
        'Failed to save daily schedule. Please verify your connection.';
      AppToast.error('Save Error', errorMsg);
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingInitial) {
    return (
      <SafeAreaView style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.loadingText}>Loading schedule details...</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <Header
        title={existingSchedule ? 'Edit Daily Schedule' : 'Create Daily Schedule'}
        showBack
      />

      <KeyboardAwareScrollView
        contentContainerStyle={styles.scrollContent}
        enableOnAndroid={true}
        extraScrollHeight={Platform.OS === 'ios' ? 40 : 80}
        keyboardShouldPersistTaps="handled"
      >
        {/* ================= SECTION 1: CUSTOMER SELECTION ================= */}
        <View style={styles.card}>
          <View style={styles.sectionHeaderRow}>
            <View style={styles.sectionNumberBadge}>
              <Text style={styles.sectionNumberText}>1</Text>
            </View>
            <Text style={styles.cardTitle}>CUSTOMER INFORMATION</Text>
            <Text style={styles.requiredAsterisk}>*</Text>
          </View>

          {selectedCustomer ? (
            <View style={styles.selectedCustomerCard}>
              <View style={styles.customerInfoLeft}>
                <View style={styles.avatarPlaceholder}>
                  <Text style={styles.avatarText}>
                    {selectedCustomer.name ? selectedCustomer.name.charAt(0).toUpperCase() : 'C'}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.selectedCustomerName}>{selectedCustomer.name}</Text>
                  <Text style={styles.selectedCustomerPhone}>
                    {selectedCustomer.phone || 'No phone provided'}
                  </Text>
                  <Text style={styles.selectedCustomerAddress} numberOfLines={2}>
                    {selectedCustomer.address || 'No address registered'}
                  </Text>
                </View>
              </View>
              <TouchableOpacity
                style={styles.changeCustomerButton}
                onPress={() => setIsCustomerModalVisible(true)}
              >
                <Ionicons name="swap-horizontal" size={16} color={colors.primary} />
                <Text style={styles.changeCustomerText}>Change</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <TouchableOpacity
              style={styles.selectCustomerPlaceholder}
              onPress={() => setIsCustomerModalVisible(true)}
            >
              <Ionicons name="person-add-outline" size={22} color={colors.primary} />
              <Text style={styles.selectCustomerPlaceholderText}>
                Select Customer from Directory
              </Text>
            </TouchableOpacity>
          )}
        </View>

        {/* ================= SECTION 2: FIXED DELIVERY PARTNER ASSIGNMENT ================= */}
        <View style={styles.card}>
          <View style={styles.sectionHeaderRow}>
            <View style={styles.sectionNumberBadge}>
              <Text style={styles.sectionNumberText}>2</Text>
            </View>
            <Text style={styles.cardTitle}>ASSIGN FIXED DELIVERY PARTNER</Text>
            <Text style={styles.requiredAsterisk}>*</Text>
          </View>

          <DeliveryPartnerDropdown
            selectedPartnerId={selectedPartnerId}
            onSelectPartner={id => setSelectedPartnerId(id)}
            label="DELIVERY PARTNER"
            placeholder="Select Delivery Partner"
            optional={false}
          />
        </View>

        {/* ================= SECTION 3: DELIVERY TIMING & SCHEDULE ================= */}
        <View style={styles.card}>
          <View style={styles.sectionHeaderRow}>
            <View style={styles.sectionNumberBadge}>
              <Text style={styles.sectionNumberText}>3</Text>
            </View>
            <Text style={styles.cardTitle}>DELIVERY TIMING & SCHEDULE</Text>
          </View>

          {/* Weekday Selection */}
          <Text style={[styles.inputLabel, { marginTop: spacing.md }]}>DELIVERY DAYS</Text>
          <View style={styles.weekdaysRow}>
            {WEEKDAYS.map(w => {
              const isSelected = selectedDays.includes(w.day);
              return (
                <TouchableOpacity
                  key={w.day}
                  style={[styles.weekdayChip, isSelected && styles.weekdayChipActive]}
                  onPress={() => toggleWeekday(w.day)}
                >
                  <Text
                    style={[styles.weekdayChipText, isSelected && styles.weekdayChipTextActive]}
                  >
                    {w.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Start and End Date */}
          <View style={styles.datePickerRow}>
            <View style={{ flex: 1 }}>
              <AppDatePicker
                label="START DATE"
                value={startDate}
                onChange={setStartDate}
                placeholder="YYYY-MM-DD"
              />
            </View>
            <View style={{ flex: 1 }}>
              <AppDatePicker
                label="END DATE (OPTIONAL)"
                value={endDate}
                onChange={setEndDate}
                placeholder="Indefinite if empty"
              />
            </View>
          </View>

          {/* Reminder Lead Time */}
          <View style={{ marginTop: spacing.md }}>
            <Text style={styles.inputLabel}>FCM REMINDER LEAD TIME (MINUTES)</Text>
            <TextInput
              style={styles.textInput}
              keyboardType="numeric"
              value={leadTimeMinutes}
              onChangeText={setLeadTimeMinutes}
              placeholder="30"
              placeholderTextColor={colors.textMuted}
            />
          </View>
        </View>

        {/* ================= SECTION 4: DELIVERY SLOTS ================= */}
        <View style={styles.card}>
          <View style={styles.sectionHeaderRow}>
            <View style={styles.sectionNumberBadge}>
              <Text style={styles.sectionNumberText}>4</Text>
            </View>
            <Text style={styles.cardTitle}>DELIVERY SLOTS *</Text>
          </View>

          <DeliverySlotEditor
            slots={multiSlots}
            onChangeSlots={setMultiSlots}
            catalogProducts={catalogProducts}
            customUnitPrices={customUnitPrices}
            showConsolidatedSummary={false}
            showDiscountInput={false}
          />
        </View>

        {/* ================= SECTION 5: DAILY SUMMARY ================= */}
        <View style={styles.card}>
          <View style={styles.sectionHeaderRow}>
            <View style={styles.sectionNumberBadge}>
              <Text style={styles.sectionNumberText}>5</Text>
            </View>
            <Text style={styles.cardTitle}>DAILY SUMMARY</Text>
          </View>

          {(() => {
            const summary = calculateConsolidatedSummary(
              multiSlots,
              parseFloat(discountRupees || '0') || 0
            );
            return (
              <View>
                {summary.productSummary.length === 0 ? (
                  <Text style={styles.noSummaryText}>No products added to slots yet</Text>
                ) : (
                  summary.productSummary.map(prod => (
                    <View key={prod.productId} style={styles.totalRow}>
                      <Text style={styles.summaryCellName} numberOfLines={1}>
                        {prod.name} × {prod.totalQty}
                      </Text>
                      <Text style={styles.summaryCellAmount}>₹{prod.totalAmount}</Text>
                    </View>
                  ))
                )}

                <View style={styles.divider} />

                <View style={styles.totalRow}>
                  <Text style={styles.totalRowLabel}>Subtotal</Text>
                  <Text style={styles.totalRowValue}>₹{summary.subtotal}</Text>
                </View>

                <View style={styles.discountRow}>
                  <Text style={styles.discountLabel}>Discount (₹)</Text>
                  <TextInput
                    style={styles.discountInput}
                    keyboardType="numeric"
                    value={discountRupees}
                    onChangeText={text => {
                      const clean = text.replace(/[^0-9.]/g, '');
                      const num = parseFloat(clean);
                      if (!isNaN(num) && num > summary.subtotal && summary.subtotal > 0) {
                        setDiscountRupees(String(summary.subtotal));
                      } else {
                        setDiscountRupees(clean);
                      }
                    }}
                    placeholder="0"
                    placeholderTextColor={colors.textMuted}
                  />
                </View>

                <View style={styles.grandTotalContainer}>
                  <Text style={styles.grandTotalLabel}>Grand Total</Text>
                  <Text style={styles.grandTotalValue}>₹{summary.grandTotal}</Text>
                </View>
              </View>
            );
          })()}
        </View>

        {/* ================= SECTION 6: DELIVERY ADDRESS & INSTRUCTIONS ================= */}
        <View style={styles.card}>
          <View style={styles.sectionHeaderRow}>
            <View style={styles.sectionNumberBadge}>
              <Text style={styles.sectionNumberText}>6</Text>
            </View>
            <Text style={styles.cardTitle}>DELIVERY ADDRESS & INSTRUCTIONS</Text>
          </View>

          <Text style={styles.inputLabel}>DELIVERY ADDRESS</Text>
          <TextInput
            style={[styles.textInput, { height: 60, textAlignVertical: 'top' }]}
            multiline
            value={deliveryAddress}
            onChangeText={setDeliveryAddress}
            placeholder="Specific room, floor, or gate address..."
            placeholderTextColor={colors.textMuted}
          />

          <Text style={[styles.inputLabel, { marginTop: spacing.md }]}>SCHEDULE NOTES</Text>
          <TextInput
            style={[styles.textInput, { height: 60, textAlignVertical: 'top' }]}
            multiline
            value={notes}
            onChangeText={setNotes}
            placeholder="e.g., Leave tea outside office door, ring bell twice..."
            placeholderTextColor={colors.textMuted}
          />

          <View style={styles.toggleRow}>
            <View>
              <Text style={styles.toggleLabel}>Schedule Active Status</Text>
            </View>
            <TouchableOpacity
              style={[styles.switchTrack, isActive && styles.switchTrackActive]}
              onPress={() => setIsActive(!isActive)}
              activeOpacity={0.8}
            >
              <View style={[styles.switchThumb, isActive && styles.switchThumbActive]} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Submit Button */}
        <TouchableOpacity
          style={[styles.saveButton, submitting && styles.saveButtonDisabled]}
          onPress={handleSaveSchedule}
          disabled={submitting}
        >
          {submitting ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <>
              <Ionicons name="checkmark-circle-outline" size={20} color="#FFFFFF" />
              <Text style={styles.saveButtonText}>
                {existingSchedule ? 'Update Schedule' : 'Create Daily Schedule'}
              </Text>
            </>
          )}
        </TouchableOpacity>
      </KeyboardAwareScrollView>

      {/* Customer Selection Modal */}
      <Modal
        visible={isCustomerModalVisible}
        animationType="fade"
        transparent={true}
        onRequestClose={() => setIsCustomerModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalOverlay}
        >
          <View style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select Customer</Text>
              <TouchableOpacity onPress={() => setIsCustomerModalVisible(false)}>
                <Ionicons name="close" size={24} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <View style={styles.modalSearchBox}>
              <Ionicons name="search-outline" size={18} color={colors.textSecondary} />
              <TextInput
                style={styles.modalSearchInput}
                placeholder="Search by name or phone..."
                placeholderTextColor={colors.textMuted}
                value={customerSearchQuery}
                onChangeText={setCustomerSearchQuery}
              />
              {customerSearchQuery ? (
                <TouchableOpacity onPress={() => setCustomerSearchQuery('')}>
                  <Ionicons name="close-circle" size={18} color={colors.textSecondary} />
                </TouchableOpacity>
              ) : null}
            </View>

            <TouchableOpacity
              style={styles.modalAddNewBtn}
              onPress={() => {
                setIsCustomerModalVisible(false);
                setIsAddCustomerModalVisible(true);
              }}
            >
              <Ionicons name="person-add-outline" size={18} color={colors.primary} />
              <Text style={styles.modalAddNewBtnText}>+ Add New Customer</Text>
            </TouchableOpacity>

            {loadingCustomers ? (
              <ActivityIndicator style={{ marginTop: 20 }} color={colors.primary} />
            ) : (
              <FlatList
                data={customersList}
                keyExtractor={item => String(item.id)}
                keyboardShouldPersistTaps="handled"
                renderItem={({ item }) => (
                  <TouchableOpacity
                    style={styles.customerListItem}
                    onPress={() => {
                      setSelectedCustomer(item);
                      if (item.address && !deliveryAddress) {
                        setDeliveryAddress(item.address);
                      }
                      setIsCustomerModalVisible(false);
                    }}
                  >
                    <View style={styles.avatarPlaceholderSmall}>
                      <Text style={styles.avatarTextSmall}>
                        {item.name ? item.name.charAt(0).toUpperCase() : 'C'}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.customerItemName}>{item.name}</Text>
                      <Text style={styles.customerItemPhone}>{item.phone || 'No phone'}</Text>
                      <Text style={styles.customerItemAddress} numberOfLines={1}>
                        {item.address || 'No address registered'}
                      </Text>
                    </View>
                  </TouchableOpacity>
                )}
                ListEmptyComponent={
                  <Text style={styles.emptyListText}>No customers found matching search.</Text>
                }
              />
            )}
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Add Customer Modal */}
      <AddCustomerModal
        visible={isAddCustomerModalVisible}
        onClose={() => setIsAddCustomerModalVisible(false)}
        onSubmit={handleCreateCustomerSubmit}
      />

      {/* Reusable Add Products Popup */}
      <AddProductsPopup
        visible={showAddProductsPopup}
        catalogProducts={catalogProducts}
        selectedProductIds={configuredProductIds}
        onClose={() => setShowAddProductsPopup(false)}
        onConfirm={handleProductsPopupDone}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#FAF8F5',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#FAF8F5',
  },
  loadingText: {
    ...typography.body,
    marginTop: 12,
    fontSize: 14,
    color: colors.textSecondary,
  },
  scrollContent: {
    padding: spacing.md,
    paddingBottom: 60,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.md,
    ...shadows.sm,
    borderWidth: 1,
    borderColor: '#F0ECE6',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  sectionNumberBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 8,
  },
  sectionNumberText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: 'bold',
  },
  cardTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.primary,
    letterSpacing: 0.5,
  },
  requiredAsterisk: {
    color: colors.danger,
    fontSize: 14,
    marginLeft: 4,
    fontWeight: 'bold',
  },
  sectionSubtext: {
    ...typography.caption,
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 2,
    marginBottom: spacing.sm,
  },
  selectedCustomerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FBF9F7',
    padding: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: '#EFEAE3',
  },
  customerInfoLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatarPlaceholder: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primary + '20',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  avatarText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: colors.primary,
  },
  selectedCustomerName: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  selectedCustomerPhone: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 2,
  },
  selectedCustomerAddress: {
    fontSize: 11,
    color: colors.textMuted,
    marginTop: 2,
  },
  changeCustomerButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.sm,
    backgroundColor: colors.primary + '15',
    marginLeft: 8,
  },
  changeCustomerText: {
    fontSize: 12,
    color: colors.primary,
    fontWeight: '600',
    marginLeft: 4,
  },
  selectCustomerPlaceholder: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.primary + '50',
    borderStyle: 'dashed',
    backgroundColor: '#FAF5F2',
  },
  selectCustomerPlaceholderText: {
    fontSize: 14,
    color: colors.primary,
    fontWeight: '600',
    marginLeft: 8,
  },
  toggleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
  },
  toggleLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  toggleSubtext: {
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 2,
  },
  switchTrack: {
    width: 48,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#D1C7BD',
    padding: 2,
    justifyContent: 'center',
  },
  switchTrackActive: {
    backgroundColor: colors.primary,
  },
  switchThumb: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#FFFFFF',
  },
  switchThumbActive: {
    transform: [{ translateX: 22 }],
  },
  timePickerContainer: {
    marginTop: spacing.sm,
  },
  slotsContainer: {
    marginTop: spacing.sm,
  },
  slotsHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  slotsHeaderTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textSecondary,
    letterSpacing: 0.5,
  },
  addSlotButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radius.sm,
    backgroundColor: colors.primary + '15',
  },
  addSlotButtonText: {
    fontSize: 12,
    color: colors.primary,
    fontWeight: '600',
    marginLeft: 4,
  },
  slotRowItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  slotIndexBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F0ECE6',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 8,
    marginTop: 18,
  },
  slotIndexBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  deleteSlotButton: {
    padding: 8,
    marginTop: 18,
  },
  inputLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textSecondary,
    marginBottom: 6,
    letterSpacing: 0.5,
  },
  weekdaysRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  weekdayChip: {
    flex: 1,
    paddingVertical: 8,
    marginHorizontal: 2,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: '#DCD4CC',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
  },
  weekdayChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  weekdayChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  weekdayChipTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  datePickerRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: spacing.xs,
  },
  textInput: {
    backgroundColor: '#FBF9F7',
    borderWidth: 1,
    borderColor: '#E2DBD2',
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: colors.textPrimary,
  },
  addProductBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primary,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.sm,
  },
  addProductBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
    marginLeft: 4,
  },
  emptyProductsPlaceholder: {
    padding: spacing.lg,
    borderWidth: 1.5,
    borderColor: '#E2DBD2',
    borderStyle: 'dashed',
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FAF8F5',
  },
  emptyProductsPlaceholderText: {
    fontSize: 12,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: 8,
  },
  productListContainer: {
    marginTop: spacing.xs,
  },
  productListTableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#EFEAE3',
    marginBottom: 6,
  },
  tableHeaderCell: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.textSecondary,
    letterSpacing: 0.5,
  },
  productTableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F4EFEB',
  },
  productRowName: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  productRowUnit: {
    fontSize: 11,
    color: colors.textMuted,
  },
  productRowStdRate: {
    fontSize: 13,
    color: colors.textSecondary,
  },
  rateInputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FBF9F7',
    borderWidth: 1,
    borderColor: '#DCD4CC',
    borderRadius: radius.sm,
    paddingHorizontal: 6,
    height: 34,
    width: 80,
  },
  currencyPrefix: {
    fontSize: 12,
    color: colors.textSecondary,
    marginRight: 2,
  },
  rateInput: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: colors.textPrimary,
    paddingVertical: 2,
    textAlign: 'right',
  },
  removeProductBtn: {
    marginLeft: 8,
    padding: 4,
  },
  singleSlotQuantitySection: {
    marginTop: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: '#EFEAE3',
  },
  slotBreakdownHeaderTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textSecondary,
    letterSpacing: 0.5,
    marginBottom: spacing.xs,
  },
  breakdownNoticeText: {
    fontSize: 12,
    color: colors.textSecondary,
    fontStyle: 'italic',
    padding: spacing.md,
    textAlign: 'center',
  },
  slotBreakdownCard: {
    backgroundColor: '#FDFBF9',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: '#ECE5DC',
    padding: spacing.sm,
    marginBottom: spacing.sm,
  },
  slotBreakdownHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#EFEAE3',
    paddingBottom: 6,
    marginBottom: 8,
  },
  slotBreakdownTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  slotBadgeSmall: {
    backgroundColor: colors.primary + '20',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    marginRight: 6,
  },
  slotBadgeSmallText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.primary,
  },
  slotBreakdownTime: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  slotSubtotalBadge: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  slotSubtotalLabel: {
    fontSize: 11,
    color: colors.textSecondary,
  },
  slotSubtotalValue: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.primary,
  },
  slotProductsList: {
    gap: 6,
  },
  slotProductRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
  },
  slotProductName: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  slotProductRate: {
    fontSize: 11,
    color: colors.textSecondary,
  },
  slotQtyControls: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  qtyLabel: {
    fontSize: 12,
    color: colors.textSecondary,
    marginRight: 4,
  },
  slotQtyInput: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DCD4CC',
    borderRadius: radius.sm,
    width: 50,
    height: 32,
    textAlign: 'center',
    fontSize: 13,
    fontWeight: '700',
    color: colors.textPrimary,
    paddingVertical: 2,
    marginRight: 8,
  },
  slotLineTotal: {
    width: 65,
    textAlign: 'right',
    fontSize: 12,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  summaryTable: {
    backgroundColor: '#FBF9F7',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: '#ECE5DC',
    padding: spacing.sm,
    marginTop: spacing.xs,
  },
  summaryTableHeader: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#E2DBD2',
    paddingBottom: 6,
    marginBottom: 6,
  },
  summaryHeaderCell: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.textSecondary,
    letterSpacing: 0.5,
  },
  summaryTableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
  },
  summaryCellName: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  summaryCellRate: {
    fontSize: 12,
    color: colors.textSecondary,
  },
  summaryCellQty: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  summaryCellAmount: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.primary,
  },
  noSummaryText: {
    fontSize: 12,
    color: colors.textMuted,
    fontStyle: 'italic',
    textAlign: 'center',
    paddingVertical: 6,
  },
  slotSubtotalsList: {
    marginTop: spacing.sm,
    padding: spacing.sm,
    backgroundColor: '#FAF5F2',
    borderRadius: radius.sm,
  },
  slotSubtotalsTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.primary,
    marginBottom: 4,
  },
  slotSubtotalItemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 2,
  },
  slotSubtotalItemLabel: {
    fontSize: 11,
    color: colors.textSecondary,
  },
  slotSubtotalItemValue: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  divider: {
    height: 1,
    backgroundColor: '#ECE5DC',
    marginVertical: spacing.sm,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 3,
  },
  totalRowLabel: {
    fontSize: 13,
    color: colors.textSecondary,
  },
  totalRowValue: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  discountRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 3,
  },
  discountLabel: {
    fontSize: 12,
    color: colors.textSecondary,
    marginRight: 6,
  },
  discountInput: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DCD4CC',
    borderRadius: radius.sm,
    width: 44,
    height: 28,
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '600',
    color: colors.textPrimary,
    paddingVertical: 2,
  },
  discountValue: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.danger,
  },
  grandTotalContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: 1.5,
    borderTopColor: colors.primary,
  },
  grandTotalLabel: {
    fontSize: 14,
    fontWeight: 'bold',
    color: colors.primary,
  },
  grandTotalValue: {
    fontSize: 18,
    fontWeight: 'bold',
    color: colors.primary,
  },
  billingNote: {
    fontSize: 10,
    color: colors.textMuted,
    fontStyle: 'italic',
    marginTop: 6,
    textAlign: 'center',
  },
  saveButton: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderRadius: radius.lg,
    paddingVertical: 14,
    marginTop: spacing.sm,
    ...shadows.md,
  },
  saveButtonDisabled: {
    opacity: 0.6,
  },
  saveButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: 'bold',
    marginLeft: 8,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContainer: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    maxHeight: '80%',
    padding: spacing.md,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: colors.textPrimary,
  },
  modalSearchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F5F2EE',
    borderRadius: radius.md,
    paddingHorizontal: 10,
    marginBottom: spacing.sm,
    height: 40,
  },
  modalSearchInput: {
    flex: 1,
    fontSize: 13,
    color: colors.textPrimary,
    marginLeft: 6,
  },
  modalAddNewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.primary,
    marginBottom: spacing.sm,
  },
  modalAddNewBtnText: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: '600',
    marginLeft: 6,
  },
  customerListItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F0ECE6',
  },
  avatarPlaceholderSmall: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.primary + '15',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  avatarTextSmall: {
    fontSize: 14,
    fontWeight: 'bold',
    color: colors.primary,
  },
  customerItemName: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  customerItemPhone: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 1,
  },
  customerItemAddress: {
    fontSize: 11,
    color: colors.textMuted,
    marginTop: 1,
  },
  emptyListText: {
    textAlign: 'center',
    color: colors.textMuted,
    fontSize: 13,
    marginVertical: 20,
  },
});
