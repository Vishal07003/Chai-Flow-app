import React from 'react';
import { View, StyleSheet } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import Icon from '../components/common/Icon';
import { useApp } from '../context/AppContext';
import { colors } from '../theme';
import { useT } from '../i18n/LanguageContext';
import { FONT_FAMILY } from '../components/common/AppText';

// Owner: Home · Orders · Customers · More
import DashboardScreen from '../Screens/owner/DashboardScreen';
import CustomersScreen from '../Screens/owner/CustomersScreen';
import OrdersScreen from '../Screens/owner/OrdersScreen';
import MoreScreen from '../Screens/owner/MoreScreen';

// Delivery partner: Today · History · Profile
import HomeScreen from '../Screens/delivery/HomeScreen';
import DeliveryHistoryScreen from '../Screens/delivery/HistoryScreen';
import DeliveryProfileScreen from '../Screens/delivery/ProfileScreen';

const Tab = createBottomTabNavigator();

export default function BottomTabs() {
  const { userRole } = useApp();
  const { t } = useT();
  const isDeliveryPartner = userRole === 'DELIVERY_PARTNER';

  // Unified Basant Foods Brand Identity across both Owner and Delivery Partner apps
  const activeColor = colors.primary; // #0E6B2C

  return (
    <Tab.Navigator
      initialRouteName={isDeliveryPartner ? 'Home' : 'Dashboard'}
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: activeColor,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: {
          height: 80,
          paddingBottom: 12,
          paddingTop: 8,
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          borderTopWidth: StyleSheet.hairlineWidth,
        },
        tabBarLabelStyle: {
          fontFamily: FONT_FAMILY,
          fontSize: 13,
          fontWeight: '700',
        },
        tabBarIcon: ({ color, focused }) => {
          let iconName = 'stats-chart-outline';

          switch (route.name) {
            case 'Home': // partner "Today"
              iconName = focused ? 'bicycle' : 'bicycle-outline';
              break;
            case 'History':
              iconName = focused ? 'time' : 'time-outline';
              break;
            case 'DeliveryProfile':
              iconName = focused ? 'person' : 'person-outline';
              break;
            case 'Dashboard':
              iconName = focused ? 'home' : 'home-outline';
              break;
            case 'Customers':
              iconName = focused ? 'people' : 'people-outline';
              break;
            case 'Orders':
              iconName = focused ? 'cart' : 'cart-outline';
              break;
            case 'More':
              iconName = focused ? 'grid' : 'grid-outline';
              break;
          }

          return (
            <View style={styles.iconContainer}>
              <Icon name={iconName} size={26} color={color} />
            </View>
          );
        },
      })}
    >
      {isDeliveryPartner ? (
        <>
          <Tab.Screen
            name="Home"
            component={HomeScreen}
            options={{ tabBarLabel: t('tab.today') }}
          />
          <Tab.Screen
            name="History"
            component={DeliveryHistoryScreen}
            options={{ tabBarLabel: t('tab.history') }}
          />
          <Tab.Screen
            name="DeliveryProfile"
            component={DeliveryProfileScreen}
            options={{ tabBarLabel: t('tab.profile') }}
          />
        </>
      ) : (
        <>
          <Tab.Screen
            name="Dashboard"
            component={DashboardScreen}
            options={{ tabBarLabel: t('tab.home') }}
          />
          <Tab.Screen
            name="Orders"
            component={OrdersScreen}
            options={{ tabBarLabel: t('tab.orders') }}
          />
          <Tab.Screen
            name="Customers"
            component={CustomersScreen}
            options={{ tabBarLabel: t('tab.customers') }}
          />
          <Tab.Screen
            name="More"
            component={MoreScreen}
            options={{ tabBarLabel: t('tab.more') }}
          />
        </>
      )}
    </Tab.Navigator>
  );
}

const styles = StyleSheet.create({
  iconContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    height: 30,
    width: 30,
  },
});
