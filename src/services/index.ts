import authService from './auth.service';
import customerService from './customer.service';
import productService from './product.service';
import deliveryService from './delivery.service';
import orderService from './order.service';
import scheduleService from './schedule.service';
import profileService from './profile.service';
import notificationService from './notification.service';
import billingService from './billing.service';
import reportsService from './reports.service';
import apiClient from './api';

export {
  apiClient,
  authService,
  customerService,
  productService,
  deliveryService,
  orderService,
  scheduleService,
  profileService,
  notificationService,
  billingService,
  reportsService,
};

export default {
  api: apiClient,
  auth: authService,
  customer: customerService,
  product: productService,
  delivery: deliveryService,
  order: orderService,
  schedule: scheduleService,
  profile: profileService,
  notification: notificationService,
  billing: billingService,
  reports: reportsService,
};
