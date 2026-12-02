import apiClient from './api';

export interface BillingCustomer {
  id: number;
  name: string;
  name_hi?: string;
  address_hi?: string;
  phone: string;
  address?: string;
  created_at: string;
  total_bills: number;
  total_billed_amount: string;
  total_pending_amount: string;
}

export interface BackendInvoiceItem {
  id: number;
  product: number | null;
  product_name: string;
  unit_price: string;
  quantity: number;
  total_price: string;
}

export interface BackendPayment {
  id: number;
  customer?: number | null;
  customer_name?: string;
  invoice?: number | null;
  invoice_number?: string;
  amount: string;
  method?: string;
  received_at: string;
  reference_number?: string;
  notes?: string;
  is_reversed?: boolean;
  reversal_reason?: string;
  reversed_at?: string | null;
  reversed_by?: number | null;
  reversed_by_username?: string;
  allocations?: Array<{
    id: number;
    payment: number;
    invoice: number;
    invoice_number?: string;
    allocated_amount: string;
    allocated_at: string;
    notes?: string;
    is_reversed?: boolean;
    reversed_at?: string | null;
  }>;
}

export interface InvoiceAuditLogEntry {
  id: number;
  invoice: number;
  edited_by: number;
  edited_by_name: string;
  previous_total: string;
  updated_total: string;
  previous_values: any;
  updated_values: any;
  reason: string;
  created_at: string;
}

export interface MonthlyInvoiceDateBlock {
  date: string;
  date_str: string;
  daily_subtotal: string | number;
  daily_total_quantity: number;
  orders: Array<{
    order_id: number;
    order_number: string;
    time_str: string;
    order_subtotal: string | number;
    order_total_qty: number;
    items: Array<{
      product_id: number | null;
      product_name: string;
      quantity: number;
      unit_price: string | number;
      line_amount: string | number;
    }>;
  }>;
}

/** Date | product quantities | Total ₹, the same table as the bill PDF. */
export interface Daywise {
  products: string[];
  rows: Array<[date: string, quantities: number[], amount: string | number]>;
  totals: [quantities: number[], amount: string | number];
}

export interface MonthlyInvoiceBreakdown {
  /** null when an edited bill can't be split by date; missing on older servers. */
  daywise?: Daywise | null;
  invoice_id: number;
  invoice_number: string;
  billing_period: string;
  billing_type: 'daily' | 'monthly';
  customer_name: string;
  customer_phone: string;
  dates: MonthlyInvoiceDateBlock[];
  subtotal: string | number;
  discount_amount: string | number;
  grand_total: string | number;
  total_paid: string | number;
  pending_amount: string | number;
  payment_status: 'Paid' | 'Partially Paid' | 'Unpaid';
}

export interface BackendInvoice {
  id: number;
  invoice_number: string;
  billing_type?: 'daily' | 'monthly';
  billing_period?: string | null;
  order?: number | null;
  customer: number | null;
  customer_name: string;
  customer_phone: string;
  subtotal: string;
  discount_amount?: string;
  grand_total: string;
  status: 'unpaid' | 'partially_paid' | 'paid';
  notes?: string;
  created_at: string;
  items: BackendInvoiceItem[];
  payments: BackendPayment[];
  allocations?: Array<{
    id: number;
    payment: number;
    invoice: number;
    invoice_number: string;
    allocated_amount: string;
    allocated_at: string;
    notes?: string;
    is_reversed?: boolean;
    reversed_at?: string | null;
  }>;
  audit_logs?: InvoiceAuditLogEntry[];
  total_paid: string;
  pending_amount: string;
  is_overdue?: boolean;
  due_date?: string | null;
  finalized_at?: string | null;
}

export interface CreateInvoicePayload {
  customer_id?: number | null;
  customer_name?: string;
  customer_phone?: string;
  notes?: string;
  due_date?: string | null;
  discount_amount?: number | string;
  items: Array<{
    product_id?: number | null;
    product_name?: string;
    unit_price?: number | string;
    quantity: number;
  }>;
  initial_payment_amount?: number | string;
  initial_payment_method?: 'cash' | 'online' | 'upi';
}

export interface DashboardStats {
  date: string;
  total_sales: string;
  invoices_count: number;
  cash_received: string;
  online_received: string;
  total_received: string;
  total_pending: string;
  paid_invoices_count?: number;
  partially_paid_invoices_count?: number;
  unpaid_invoices_count?: number;
  defaulters_count?: number;
  today_orders_count?: number;
  pending_orders_count?: number;
}

export const billingService = {
  /**
   * Search customers by name or phone, or list all
   */
  async getCustomers(search?: string): Promise<BillingCustomer[]> {
    const qs = search ? `?search=${encodeURIComponent(search)}` : '';
    return apiClient.get<BillingCustomer[]>(`/billing/customers/${qs}`);
  },

  /**
   * Get single customer by ID
   */
  async getCustomerById(customerId: number | string): Promise<BillingCustomer> {
    return apiClient.get<BillingCustomer>(`/billing/customers/${customerId}/`);
  },

  /**
   * Get customer financial summary
   */
  async getCustomerSummary(customerId: number | string): Promise<{
    customer_id: number;
    name: string;
    phone: string;
    address: string;
    total_invoices: number;
    total_orders: number;
    total_billed: string;
    total_paid: string;
    total_pending: string;
    last_purchase_date: string | null;
  }> {
    return apiClient.get(`/billing/customers/${customerId}/summary/`);
  },

  /**
   * Get dynamic customer ledger statement
   */
  async getCustomerLedger(customerId: number | string, year?: number, month?: number): Promise<any> {
    const qs = year && month ? `?year=${year}&month=${month}` : '';
    return apiClient.get(`/billing/customers/${customerId}/ledger/${qs}`);
  },

  /**
   * Get comprehensive customer-wise monthly records, past unpaid invoices, and payment history
   */
  async getCustomerMonthlyLedger(customerId: number | string): Promise<{
    customer: { id: number; name: string; phone: string };
    total_outstanding: string;
    monthly_records: Array<{
      invoice_id: number;
      invoice_number: string;
      billing_type: 'daily' | 'monthly';
      billing_month: string;
      total_bill: string;
      amount_received: string;
      remaining_balance: string;
      status: string;
      created_at: string | null;
      allocations: Array<{
        allocation_id: number;
        payment_id: number;
        allocated_amount: string;
        payment_method: string;
        allocated_at: string;
        notes?: string;
      }>;
    }>;
    payment_history: Array<{
      payment_id: number;
      amount: string;
      method: string;
      received_at: string;
      total_allocated: string;
      unallocated_amount: string;
      reference_number: string;
      notes: string;
    }>;
  }> {
    return apiClient.get(`/billing/customers/${customerId}/monthly-ledger/`);
  },

  /**
   * Update customer profile
   */
  async updateCustomer(
    customerId: number | string,
    data: { name?: string; name_hi?: string; phone?: string; address?: string },
  ): Promise<BillingCustomer> {
    return apiClient.patch<BillingCustomer>(`/billing/customers/${customerId}/`, data);
  },

  /**
   * Collect payment from customer with FIFO invoice allocation
   */
  async collectCustomerPayment(
    customerId: number | string,
    data: { amount: number | string; method?: string; notes?: string },
  ): Promise<{
    success: boolean;
    customer_id: number;
    amount_requested: string;
    amount_allocated: string;
    unallocated_credit: string;
    invoices_settled: any[];
  }> {
    return apiClient.post(`/billing/customers/${customerId}/collect-payment/`, data);
  },

  /**
   * Reverse an existing payment safely with mandatory reason
   */
  async reversePayment(
    paymentId: number | string,
    reason: string,
  ): Promise<BackendPayment> {
    return apiClient.post<BackendPayment>(`/billing/payments/${paymentId}/reverse/`, { reason });
  },

  /**
   * Create or save new customer
   */
  async createCustomer(data: {
    name: string;
    phone?: string;
    address?: string;
    opening_balance?: number;
  }): Promise<BillingCustomer> {
    const customer = await apiClient.post<BillingCustomer>('/billing/customers/', {
      name: data.name,
      phone: data.phone || '',
      address: data.address || '',
    });
    if (data.opening_balance && data.opening_balance > 0) {
      await billingService.addPreviousDues(customer.id, data.opening_balance);
    }
    return customer;
  },

  /**
   * Record money the customer already owed before using the app, as a one-line bill.
   * It then counts in what they owe, the statement and payment allocation like any bill.
   * ponytail: it also counts in that day's sales; add a backend opening-balance field if that matters.
   */
  async addPreviousDues(customerId: number, amount: number, note?: string): Promise<BackendInvoice> {
    return apiClient.post<BackendInvoice>('/billing/invoices/', {
      customer_id: customerId,
      items: [{ product_name: 'Previous dues', unit_price: amount, quantity: 1 }],
      notes: note || 'Previous dues',
    });
  },

  /**
   * Get invoices belonging to a specific customer with optional date filter
   */
  async getCustomerInvoices(customerId: number | string, date?: string): Promise<BackendInvoice[]> {
    const qs = date ? `?date=${date}` : '';
    return apiClient.get<BackendInvoice[]>(`/billing/customers/${customerId}/invoices/${qs}`);
  },

  /**
   * List invoices with optional search, status, and date filters
   */
  async getInvoices(params?: {
    search?: string;
    status?: 'unpaid' | 'partially_paid' | 'paid';
    date?: string;
    customer?: number;
  }): Promise<BackendInvoice[]> {
    const query = new URLSearchParams();
    if (params?.search) query.append('search', params.search);
    if (params?.status) query.append('status', params.status);
    if (params?.date) query.append('date', params.date);
    if (params?.customer) query.append('customer', String(params.customer));
    const qs = query.toString();
    return apiClient.get<BackendInvoice[]>(`/billing/invoices/${qs ? `?${qs}` : ''}`);
  },

  /**
   * Get single invoice detail
   */
  async getInvoiceDetail(invoiceId: number | string): Promise<BackendInvoice> {
    return apiClient.get<BackendInvoice>(`/billing/invoices/${invoiceId}/`);
  },

  /**
   * Get the date-wise table and order-wise breakdown for a bill
   */
  async getInvoiceBreakdown(invoiceId: number | string): Promise<MonthlyInvoiceBreakdown> {
    return apiClient.get<MonthlyInvoiceBreakdown>(`/billing/invoices/${invoiceId}/breakdown/`);
  },

  /**
   * Save Quick Bill (creates invoice, line items, and optional upfront payment atomically)
   */
  async createInvoice(payload: CreateInvoicePayload): Promise<BackendInvoice> {
    return apiClient.post<BackendInvoice>('/billing/invoices/', payload);
  },

  /**
   * Part 4: Edit saved bill with audit history and ledger synchronization
   */
  async editBill(
    invoiceId: number | string,
    payload: {
      items?: Array<{ product_id?: number | null; product_name?: string; unit_price?: string | number; quantity: number }>;
      discount_amount?: string | number;
      notes?: string;
      due_date?: string | null;
      reason?: string;
    },
  ): Promise<BackendInvoice> {
    return apiClient.patch<BackendInvoice>(`/billing/invoices/${invoiceId}/edit_bill/`, payload);
  },

  /**
   * Add subsequent payment to invoice (Cash or Online)
   */
  async addPayment(
    invoiceId: number | string,
    data: { amount: number | string; method: 'cash' | 'online'; notes?: string },
  ): Promise<BackendInvoice> {
    return apiClient.post<BackendInvoice>(`/billing/invoices/${invoiceId}/payments/`, data);
  },

  /**
   * Get dashboard sales, cash/online collections, and pending totals
   */
  async getDashboardStats(date?: string): Promise<DashboardStats> {
    const qs = date ? `?date=${date}` : '';
    return apiClient.get<DashboardStats>(`/billing/invoices/dashboard_stats/${qs}`);
  },

};

export default billingService;

