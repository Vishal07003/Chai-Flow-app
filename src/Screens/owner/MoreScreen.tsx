import React, { useState } from 'react';
import {
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { Header } from '../../components/common';
import { useApp } from '../../context/AppContext';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { colors, fontFamilies } from '../../theme';

interface NavTile {
  id: string;
  label: string;
  icon: string;
  badge?: string;
  route?: string;
  params?: any;
  onPress?: () => void;
}

export default function MoreScreen() {
  const navigation = useNavigation<any>();
  const { logout } = useApp();
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const { width } = useWindowDimensions();

  // Exactly 3 navigation tiles per row
  const HORIZONTAL_PADDING = 16;
  const GRID_GAP = 10;
  const numColumns = 3;
  const tileWidth = Math.floor(
    (width - HORIZONTAL_PADDING * 2 - GRID_GAP * (numColumns - 1)) / numColumns
  );

  // Verified existing routes in OwnerNavigator & BottomTabs
  const tiles: NavTile[] = [
    {
      id: 'customers',
      label: 'Customers',
      icon: 'people-outline',
      route: 'Customers',
    },
    {
      id: 'customer-ledger',
      label: 'Customer Ledger',
      icon: 'book-outline',
      route: 'CustomerLedger',
    },
    {
      id: 'orders',
      label: 'Orders',
      icon: 'receipt-outline',
      route: 'Orders',
    },
    {
      id: 'daily-bills',
      label: 'Daily Billing',
      icon: 'newspaper-outline',
      route: 'DailyBills',
    },
    {
      id: 'quick-billing',
      label: 'Quick Billing',
      icon: 'flash-outline',
      route: 'QuickBilling',
    },
    {
      id: 'daily-schedule',
      label: 'Schedules',
      icon: 'calendar-outline',
      route: 'DailySchedule',
    },
    {
      id: 'invoices',
      label: 'Invoices',
      icon: 'document-text-outline',
      route: 'Invoices',
    },
    {
      id: 'payments',
      label: 'Payments',
      icon: 'cash-outline',
      route: 'PendingPayments',
    },
    {
      id: 'products',
      label: 'Products',
      icon: 'cube-outline',
      route: 'Products',
    },
    {
      id: 'delivery',
      label: 'Partners',
      icon: 'bicycle-outline',
      route: 'Delivery',
    },
    {
      id: 'reports',
      label: 'Reports',
      icon: 'bar-chart-outline',
      route: 'Reports',
    },
    {
      id: 'notifications',
      label: 'Alerts',
      icon: 'notifications-outline',
      route: 'Notifications',
    },
    {
      id: 'settings',
      label: 'Settings',
      icon: 'settings-outline',
      route: 'Settings',
    },
    {
      id: 'profile',
      label: 'Store Profile',
      icon: 'storefront-outline',
      route: 'Profile',
    },
  ];

  const handleTilePress = (tile: NavTile) => {
    if (tile.onPress) {
      tile.onPress();
    } else if (tile.route) {
      navigation.navigate(tile.route, tile.params);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      {/* Header */}
      <Header title="More Tools" showBack={false} showNotification={true} />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Section title */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>OWNER SHORTCUTS</Text>
          <Text style={styles.sectionSubtitle}>Quick access to all operations</Text>
        </View>

        {/* 3-Column Grid */}
        <View style={styles.gridContainer}>
          {tiles.map(tile => (
            <TouchableOpacity
              key={tile.id}
              activeOpacity={0.7}
              style={[styles.tileCard, { width: tileWidth }]}
              onPress={() => handleTilePress(tile)}
            >
              <View style={styles.tileIconContainer}>
                <Ionicons name={tile.icon} size={22} color={colors.primary} />
              </View>
              <Text style={styles.tileLabel} numberOfLines={2}>
                {tile.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Bottom Logout Button */}
        <View style={styles.logoutSection}>
          <TouchableOpacity
            activeOpacity={0.8}
            style={styles.logoutBtn}
            onPress={() => setShowLogoutConfirm(true)}
          >
            <View style={styles.logoutIconCircle}>
              <Ionicons name="log-out-outline" size={18} color="#DC2626" />
            </View>
            <View style={styles.logoutTextContainer}>
              <Text style={styles.logoutTitle}>Logout</Text>
              <Text style={styles.logoutSubtitle}>Sign out of owner account</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color="#DC2626" />
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* Logout Confirmation Dialog */}
      <ConfirmDialog
        visible={showLogoutConfirm}
        title="Confirm Logout"
        description="Are you sure you want to logout from your account?"
        confirmLabel="Logout"
        cancelLabel="Cancel"
        type="danger"
        icon="log-out-outline"
        onConfirm={async () => {
          setShowLogoutConfirm(false);
          await logout();
        }}
        onCancel={() => setShowLogoutConfirm(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FAF8F5',
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 40,
  },
  sectionHeader: {
    marginBottom: 14,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '800',
    fontFamily: fontFamilies.bold,
    color: '#8C331A',
    letterSpacing: 0.8,
  },
  sectionSubtitle: {
    fontSize: 12,
    fontFamily: fontFamilies.regular,
    color: '#6B5E55',
    marginTop: 2,
  },
  gridContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  tileCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#EFEAE4',
    minHeight: 96,
    shadowColor: '#2A2421',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 1.5,
  },
  tileIconContainer: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FDEBE4',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  tileLabel: {
    fontSize: 12,
    fontWeight: '700',
    fontFamily: fontFamilies.semiBold,
    color: '#2A2421',
    textAlign: 'center',
    lineHeight: 15,
  },
  logoutSection: {
    marginTop: 24,
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: '#FECACA',
    shadowColor: '#DC2626',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
  },
  logoutIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FEF2F2',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  logoutTextContainer: {
    flex: 1,
  },
  logoutTitle: {
    fontSize: 13,
    fontWeight: '700',
    fontFamily: fontFamilies.bold,
    color: '#DC2626',
  },
  logoutSubtitle: {
    fontSize: 11,
    fontFamily: fontFamilies.regular,
    color: '#9CA3AF',
    marginTop: 1,
  },
});
