import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import BottomTabs from './BottomTabs';
import OrderDetailsScreen from '../Screens/delivery/OrderDetailsScreen';
import NotificationsScreen from '../Screens/delivery/NotificationsScreen';
import NewOrderScreen from '../Screens/delivery/NewOrderScreen';

export type DeliveryStackParamList = {
  MainTabs: undefined;
  OrderDetails: {
    delivery?: any;
    deliveryId?: number | string;
    openDeliver?: boolean;
  };
  Notifications: undefined;
  NewOrder: undefined;
};

const Stack = createNativeStackNavigator<DeliveryStackParamList>();

/** Partner app: three tabs (Today, History, Profile) + order detail and notifications on top. */
export default function DeliveryNavigator() {
  return (
    <Stack.Navigator
      initialRouteName="MainTabs"
      screenOptions={{
        headerShown: false,
        animation: 'slide_from_right',
        contentStyle: { backgroundColor: '#FFFFFF' },
      }}
    >
      <Stack.Screen name="MainTabs" component={BottomTabs} />
      <Stack.Screen name="OrderDetails" component={OrderDetailsScreen} />
      <Stack.Screen name="Notifications" component={NotificationsScreen} />
      <Stack.Screen name="NewOrder" component={NewOrderScreen} />
    </Stack.Navigator>
  );
}
