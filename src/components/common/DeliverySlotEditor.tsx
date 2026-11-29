import React, { useState, useMemo } from 'react';
import {
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  TextInput,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { AppTimePicker } from './AppTimePicker';
import ConfirmDialog from '../ConfirmDialog';
import { AddProductsPopup } from '../product';
import { BackendProduct } from '../../services/product.service';
import { colors, radius, shadows } from '../../theme';

export interface SlotProductItem {
  productId: string;
  name: string;
  qty: number; // integer >= 1
  rawQtyStr: string;
  price: number;
  unit?: string;
}

export interface DeliverySlot {
  id: string;
  deliveryTime: string; // 'HH:MM' 24-hour format
  items: SlotProductItem[];
}

export interface ConsolidatedProductSummary {
  productId: string;
  name: string;
  totalQty: number;
  unitPrice: number;
  totalAmount: number;
  unit?: string;
}

export interface ConsolidatedSummary {
  productSummary: ConsolidatedProductSummary[];
  subtotal: number;
  discountAmount: number;
  grandTotal: number;
  totalItemsCount: number;
}

export function calculateSlotSubtotal(slot: DeliverySlot): number {
  return slot.items.reduce((sum, it) => sum + it.qty * it.price, 0);
}

export function calculateConsolidatedSummary(
  slots: DeliverySlot[],
  discountRupees: number = 0
): ConsolidatedSummary {
  const productMap = new Map<string, ConsolidatedProductSummary>();
  let subtotal = 0;
  let totalItemsCount = 0;

  slots.forEach(slot => {
    slot.items.forEach(it => {
      const qty = Math.max(1, Math.floor(it.qty || 1));
      const amount = qty * it.price;
      subtotal += amount;
      totalItemsCount += qty;

      const existing = productMap.get(it.productId);
      if (existing) {
        existing.totalQty += qty;
        existing.totalAmount += amount;
      } else {
        productMap.set(it.productId, {
          productId: it.productId,
          name: it.name,
          totalQty: qty,
          unitPrice: it.price,
          totalAmount: amount,
          unit: it.unit,
        });
      }
    });
  });

  const safeDiscount = isNaN(discountRupees) ? 0 : Math.max(0, discountRupees);
  const discountAmount = Math.min(safeDiscount, subtotal);
  const grandTotal = Math.max(0, subtotal - discountAmount);

  return {
    productSummary: Array.from(productMap.values()),
    subtotal,
    discountAmount,
    grandTotal,
    totalItemsCount,
  };
}

interface DeliverySlotEditorProps {
  slots: DeliverySlot[];
  onChangeSlots: (slots: DeliverySlot[]) => void;
  catalogProducts: BackendProduct[];
  customUnitPrices?: { [productId: string]: string };
  discountRupees?: string;
  onChangeDiscountRupees?: (val: string) => void;
  showConsolidatedSummary?: boolean;
  showDiscountInput?: boolean;
  onCreateNewProduct?: () => void;
}

export default function DeliverySlotEditor({
  slots,
  onChangeSlots,
  catalogProducts,
  customUnitPrices = {},
  discountRupees = '0',
  onChangeDiscountRupees,
  showConsolidatedSummary = true,
  showDiscountInput = true,
  onCreateNewProduct,
}: DeliverySlotEditorProps) {
  const [activeSlotIdForPopup, setActiveSlotIdForPopup] = useState<string | null>(null);
  const [showProductsPopup, setShowProductsPopup] = useState<boolean>(false);
  const [slotToDelete, setSlotToDelete] = useState<{ id: string; index: number } | null>(null);

  const summary = useMemo(() => {
    const parsedDiscount = parseFloat(discountRupees || '0') || 0;
    return calculateConsolidatedSummary(slots, parsedDiscount);
  }, [slots, discountRupees]);

  const handleAddSlot = () => {
    const nextNum = slots.length + 1;
    let defTime = '09:00';
    if (nextNum === 2) defTime = '13:00';
    else if (nextNum === 3) defTime = '17:00';
    else if (nextNum > 3) defTime = '19:00';

    const newSlot: DeliverySlot = {
      id: `slot_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      deliveryTime: defTime,
      items: [],
    };
    onChangeSlots([...slots, newSlot]);
  };

  const handleConfirmDeleteSlot = () => {
    if (!slotToDelete) return;
    onChangeSlots(slots.filter(s => s.id !== slotToDelete.id));
    setSlotToDelete(null);
  };

  const handleUpdateSlotTime = (slotId: string, newTime: string) => {
    onChangeSlots(
      slots.map(s => (s.id === slotId ? { ...s, deliveryTime: newTime } : s))
    );
  };

  const handleOpenAddProducts = (slotId: string) => {
    setActiveSlotIdForPopup(slotId);
    setShowProductsPopup(true);
  };

  const handleProductsConfirmed = (selectedIds: string[]) => {
    if (!activeSlotIdForPopup) return;
    const uniqueIds = Array.from(new Set(selectedIds.map(String)));

    onChangeSlots(
      slots.map(slot => {
        if (slot.id !== activeSlotIdForPopup) return slot;
        const existingMap = new Map(slot.items.map(it => [it.productId, it]));
        const updatedItems: SlotProductItem[] = [];

        uniqueIds.forEach(pId => {
          if (existingMap.has(pId)) {
            updatedItems.push(existingMap.get(pId)!);
          } else {
            const prod = catalogProducts.find(p => String(p.id) === pId);
            const customP = customUnitPrices[pId];
            const basePrice =
              customP !== undefined && !isNaN(parseFloat(customP))
                ? parseFloat(customP)
                : prod
                ? parseFloat(prod.price || '0')
                : 0;

            updatedItems.push({
              productId: pId,
              name: prod ? prod.name : `Product #${pId}`,
              qty: 1,
              rawQtyStr: '1',
              price: basePrice,
              unit: prod?.unit,
            });
          }
        });

        return { ...slot, items: updatedItems };
      })
    );

    setShowProductsPopup(false);
    setActiveSlotIdForPopup(null);
  };

  const handleQtyChange = (slotId: string, productId: string, text: string) => {
    // Whole numbers only: strip non-digits (no decimals, no negative)
    const digitsOnly = text.replace(/[^0-9]/g, '');
    const parsed = parseInt(digitsOnly, 10);

    onChangeSlots(
      slots.map(slot => {
        if (slot.id !== slotId) return slot;
        return {
          ...slot,
          items: slot.items.map(it => {
            if (it.productId !== productId) return it;
            // Do not allow invalid/zero/empty values to corrupt totals
            const validQty = !isNaN(parsed) && parsed >= 1 ? parsed : it.qty;
            return {
              ...it,
              rawQtyStr: digitsOnly,
              qty: validQty,
            };
          }),
        };
      })
    );
  };

  const handleQtyBlur = (slotId: string, productId: string) => {
    onChangeSlots(
      slots.map(slot => {
        if (slot.id !== slotId) return slot;
        return {
          ...slot,
          items: slot.items.map(it => {
            if (it.productId !== productId) return it;
            const parsed = parseInt(it.rawQtyStr, 10);
            const safeQty = !isNaN(parsed) && parsed >= 1 ? parsed : 1;
            return {
              ...it,
              qty: safeQty,
              rawQtyStr: String(safeQty),
            };
          }),
        };
      })
    );
  };

  const handleRemoveProductFromSlot = (slotId: string, productId: string) => {
    onChangeSlots(
      slots.map(slot => {
        if (slot.id !== slotId) return slot;
        return {
          ...slot,
          items: slot.items.filter(it => it.productId !== productId),
        };
      })
    );
  };

  const handleDiscountChange = (text: string) => {
    if (!onChangeDiscountRupees) return;
    const clean = text.replace(/[^0-9.]/g, '');
    const num = parseFloat(clean);
    if (!isNaN(num) && num > summary.subtotal && summary.subtotal > 0) {
      onChangeDiscountRupees(String(summary.subtotal));
    } else {
      onChangeDiscountRupees(clean);
    }
  };

  return (
    <View style={styles.container}>
      {/* Slot Cards */}
      {slots.map((slot, index) => {
        const slotSub = calculateSlotSubtotal(slot);
        return (
          <View key={slot.id} style={styles.slotCard}>
            {/* Slot Header */}
            <View style={styles.slotHeader}>
              <View style={styles.slotHeaderLeft}>
                <View style={styles.slotBadge}>
                  <Text style={styles.slotBadgeText}>Slot #{index + 1}</Text>
                </View>
                <View style={styles.timePickerWrap}>
                  <AppTimePicker
                    value={slot.deliveryTime}
                    onChange={newTime => handleUpdateSlotTime(slot.id, newTime)}
                    placeholder="Select Time"
                    outputFormat="HH:MM"
                  />
                </View>
              </View>

              <View style={styles.slotHeaderRight}>
                <Text style={styles.slotSubtotal}>₹{slotSub}</Text>
                <TouchableOpacity
                  style={styles.deleteSlotBtn}
                  onPress={() => setSlotToDelete({ id: slot.id, index })}
                  activeOpacity={0.7}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Ionicons name="trash-outline" size={16} color="#DC2626" />
                  <Text style={styles.deleteSlotText}>Delete</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Slot Products */}
            {slot.items.length > 0 && (
              <View style={styles.productsList}>
                {slot.items.map(item => (
                  <View key={item.productId} style={styles.productRow}>
                    <View style={styles.productInfo}>
                      <Text style={styles.productName} numberOfLines={1}>
                        {item.name}
                      </Text>
                      <Text style={styles.productMeta}>
                        ₹{item.price}
                        {item.unit ? ` / ${item.unit}` : ''} • ₹{item.price * item.qty}
                      </Text>
                    </View>

                    <View style={styles.productActions}>
                      <TextInput
                        style={styles.qtyInput}
                        keyboardType="number-pad"
                        value={item.rawQtyStr}
                        onChangeText={txt => handleQtyChange(slot.id, item.productId, txt)}
                        onBlur={() => handleQtyBlur(slot.id, item.productId)}
                        selectTextOnFocus
                        maxLength={4}
                      />
                      <TouchableOpacity
                        style={styles.removeProdBtn}
                        onPress={() => handleRemoveProductFromSlot(slot.id, item.productId)}
                        activeOpacity={0.7}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      >
                        <Ionicons name="close-circle-outline" size={20} color="#DC2626" />
                      </TouchableOpacity>
                    </View>
                  </View>
                ))}
              </View>
            )}

            {/* + Add Product Button */}
            <TouchableOpacity
              style={styles.addProductBtn}
              onPress={() => handleOpenAddProducts(slot.id)}
              activeOpacity={0.7}
            >
              <Ionicons name="add-circle-outline" size={18} color={colors.primary} style={{ marginRight: 6 }} />
              <Text style={styles.addProductBtnText}>+ Add Product</Text>
            </TouchableOpacity>
          </View>
        );
      })}

      {/* + Add Slot Button */}
      <TouchableOpacity
        style={styles.addSlotBtn}
        onPress={handleAddSlot}
        activeOpacity={0.7}
      >
        <Ionicons name="add" size={20} color={colors.primary} style={{ marginRight: 6 }} />
        <Text style={styles.addSlotBtnText}>Add Delivery Slot</Text>
      </TouchableOpacity>

      {/* Consolidated Daily Summary */}
      {showConsolidatedSummary && summary.productSummary.length > 0 && (
        <View style={styles.summaryCard}>
          <Text style={styles.summaryTitle}>Daily Summary</Text>

          {summary.productSummary.map(prod => (
            <View key={prod.productId} style={styles.summaryRow}>
              <Text style={styles.summaryProdName} numberOfLines={1}>
                {prod.name} × {prod.totalQty}
              </Text>
              <Text style={styles.summaryProdAmt}>₹{prod.totalAmount}</Text>
            </View>
          ))}

          <View style={styles.summaryDivider} />

          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Subtotal</Text>
            <Text style={styles.summaryValue}>₹{summary.subtotal}</Text>
          </View>

          {showDiscountInput && onChangeDiscountRupees && (
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Discount (₹)</Text>
              <View style={styles.discountBox}>
                <Text style={styles.discountPrefix}>₹</Text>
                <TextInput
                  style={styles.discountInput}
                  keyboardType="numeric"
                  value={discountRupees}
                  onChangeText={handleDiscountChange}
                  placeholder="0"
                  placeholderTextColor="#9CA3AF"
                  selectTextOnFocus
                />
              </View>
            </View>
          )}

          <View style={[styles.summaryRow, styles.grandTotalRow]}>
            <Text style={styles.grandTotalLabel}>Grand Total</Text>
            <Text style={styles.grandTotalValue}>₹{summary.grandTotal}</Text>
          </View>
        </View>
      )}

      {/* Add Products Popup */}
      <AddProductsPopup
        visible={showProductsPopup}
        catalogProducts={catalogProducts}
        selectedProductIds={
          activeSlotIdForPopup
            ? slots.find(s => s.id === activeSlotIdForPopup)?.items.map(it => it.productId) || []
            : []
        }
        onClose={() => {
          setShowProductsPopup(false);
          setActiveSlotIdForPopup(null);
        }}
        onConfirm={handleProductsConfirmed}
        onCreateNewProduct={onCreateNewProduct}
      />

      {/* Delete Slot Confirmation */}
      <ConfirmDialog
        visible={slotToDelete !== null}
        title="Delete Delivery Slot?"
        description={
          slotToDelete
            ? `Are you sure you want to remove Slot #${slotToDelete.index + 1} and its products?`
            : ''
        }
        type="danger"
        icon="trash-outline"
        confirmLabel="Delete"
        cancelLabel="Cancel"
        onConfirm={handleConfirmDeleteSlot}
        onCancel={() => setSlotToDelete(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginTop: 4,
  },
  slotCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: radius.md,
    padding: 12,
    marginBottom: 10,
    ...shadows.sm,
  },
  slotHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
    marginBottom: 8,
  },
  slotHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  slotBadge: {
    backgroundColor: '#F3EFEA',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  slotBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.primary,
  },
  timePickerWrap: {
    width: 135,
    marginLeft: 8,
  },
  slotHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  slotSubtotal: {
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
    marginRight: 10,
  },
  deleteSlotBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 6,
    backgroundColor: '#FEF2F2',
  },
  deleteSlotText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#DC2626',
    marginLeft: 4,
  },
  productsList: {
    marginBottom: 8,
  },
  productRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F9FAFB',
  },
  productInfo: {
    flex: 1,
    marginRight: 10,
  },
  productName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1F2937',
  },
  productMeta: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 2,
  },
  productActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  qtyInput: {
    width: 56,
    height: 40,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 8,
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
    backgroundColor: '#F9FAFB',
    marginRight: 10,
  },
  removeProdBtn: {
    padding: 6,
  },
  addProductBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 44,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderStyle: 'dashed',
    backgroundColor: '#FAF8F5',
  },
  addProductBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.primary,
  },
  addSlotBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 48,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: '#FFFFFF',
    marginBottom: 12,
  },
  addSlotBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.primary,
  },
  summaryCard: {
    backgroundColor: '#FAF8F5',
    borderWidth: 1,
    borderColor: '#EFEAE4',
    borderRadius: radius.md,
    padding: 12,
    marginBottom: 8,
  },
  summaryTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 8,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  summaryProdName: {
    fontSize: 13,
    color: '#374151',
    flex: 1,
    marginRight: 8,
  },
  summaryProdAmt: {
    fontSize: 13,
    fontWeight: '600',
    color: '#111827',
  },
  summaryDivider: {
    height: 1,
    backgroundColor: '#E5E7EB',
    marginVertical: 8,
  },
  summaryLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#4B5563',
  },
  summaryValue: {
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
  },
  discountBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
    height: 38,
    minWidth: 90,
  },
  discountPrefix: {
    fontSize: 13,
    fontWeight: '700',
    color: '#6B7280',
    marginRight: 4,
  },
  discountInput: {
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
    minWidth: 50,
    textAlign: 'right',
    paddingVertical: 0,
  },
  grandTotalRow: {
    marginTop: 4,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
    marginBottom: 0,
  },
  grandTotalLabel: {
    fontSize: 15,
    fontWeight: '700',
    color: '#111827',
  },
  grandTotalValue: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.primary,
  },
});
