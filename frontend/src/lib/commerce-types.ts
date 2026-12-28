export type PaymentMethodValue =
  | "MTN_MOBILE_MONEY"
  | "AIRTEL_MONEY"
  | "CARD"
  | "BANK_TRANSFER"
  | "CASH_ON_DELIVERY";

export type PaymentStatusValue =
  | "PENDING"
  | "PROCESSING"
  | "SUCCESSFUL"
  | "FAILED"
  | "CANCELLED"
  | "EXPIRED"
  | "REFUNDED";

export type PaymentInstructions = {
  title: string;
  steps: string[];
  payerHint?: string;
};

export type PaymentView = {
  id: string;
  orderId: string;
  reference: string;
  provider: string;
  method: PaymentMethodValue;
  methodLabel: string;
  amount: number;
  currency: string;
  status: PaymentStatusValue;
  providerTransactionId: string | null;
  failureReason: string | null;
  processedAt: string | null;
  createdAt: string;
  instructions?: PaymentInstructions;
  devSimulate?: boolean;
};

export type OrderStatusValue =
  | "PENDING"
  | "AWAITING_PAYMENT"
  | "CONFIRMED"
  | "PROCESSING"
  | "PACKED"
  | "DISPATCHED"
  | "OUT_FOR_DELIVERY"
  | "DELIVERED"
  | "COMPLETED"
  | "CANCELLED"
  | "DELIVERY_FAILED"
  | "RETURN_REQUESTED"
  | "RETURNED"
  | "REFUNDED"
  | "PARTIALLY_REFUNDED";

export type OrderItemView = {
  id: string;
  productId: string;
  variantId: string;
  productName: string;
  productSlug: string;
  variantTitle: string;
  sku: string;
  image: string | null;
  options: Record<string, string | null> | null;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
  returnedQuantity: number;
  returnableQuantity: number;
  sellerId?: string | null;
};

export type ShipmentSummary = {
  id: string;
  sellerOrderId: string | null;
  trackingNumber: string;
  status: string;
  statusLabel: string;
  methodName: string | null;
  zoneName: string | null;
  recipientName: string | null;
  destination: unknown;
  attempts: number;
  failureReason: string | null;
  dispatchDate: string | null;
  estimatedDeliveryAt: string | null;
  deliveredAt: string | null;
  proofNote: string | null;
  createdAt: string;
  rider: {
    id: string;
    fullName: string;
    phone: string;
    vehicleType: string | null;
    vehiclePlate: string | null;
  } | null;
  events: Array<{
    id: string;
    status: string;
    description: string | null;
    location: string | null;
    createdAt: string;
  }>;
};

export type OrderSubOrder = {
  id: string;
  code: string;
  seller: {
    id: string;
    businessName: string;
    slug: string;
    status: string;
  } | null;
  status: OrderStatusValue;
  statusLabel: string;
  currency: string;
  subtotal: number;
  couponDiscount: number;
  taxTotal: number;
  deliveryFee: number;
  grandTotal: number;
  commissionTotal: number;
  netEarning: number;
  handoverMethod: string | null;
  handedOverAt: string | null;
  handoverNote: string | null;
  trackingNumber: string | null;
  dispatchedAt: string | null;
  deliveredAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  createdAt: string;
  shipment: ShipmentSummary | null;
  handoverLogs: Array<{
    id: string;
    method: string;
    note: string | null;
    proofUrl: string | null;
    parcelCount: number;
    createdAt: string;
  }>;
};

export type OrderReturnRequest = {
  id: string;
  reference: string;
  status: ReturnStatusValue;
  reason: string;
  description: string | null;
  refundAmount: number | null;
  decisionNote: string | null;
  inspectedNote: string | null;
  receivedAt: string | null;
  createdAt: string;
  preferredMethod?: "DROP_OFF" | "PICKUP";
  scheduledAt?: string | null;
  returnShippingCost?: number;
  appealDecision?: string | null;
  appealNote?: string | null;
  canAppeal?: boolean;
  items: Array<{
    id: string;
    orderItemId: string;
    quantity: number;
    productName: string;
    variantTitle: string;
  }>;
};

export type OrderRefundView = {
  id: string;
  reference: string;
  amount: number;
  status: RefundStatusValue;
  reason: string;
  destination: string;
  decisionNote: string | null;
  destinationVerifiedAt?: string | null;
  processedAt: string | null;
  createdAt: string;
};

export type OrderView = {
  id: string;
  orderNumber: string;
  status: OrderStatusValue;
  statusLabel: string;
  paymentStatus: PaymentStatusValue;
  paymentMethod: PaymentMethodValue;
  paymentMethodLabel: string;
  currency: string;
  isGuest: boolean;
  userId: string | null;
  customer: { name: string; email: string; phone: string };
  items: OrderItemView[];
  totals: {
    subtotal: number;
    catalogSavings: number;
    couponDiscount: number;
    tax: number;
    deliveryFee: number;
    grandTotal: number;
    amountPaid: number;
    refundedTotal: number;
    balanceDue: number;
  };
  couponCode: string | null;
  shippingAddress: {
    fullName?: string;
    phone?: string;
    line1: string;
    line2?: string | null;
    city: string;
    district: string;
    notes?: string | null;
  } | null;
  notes: string | null;
  deliveryInstructions: string | null;
  delivery: {
    methodId: string | null;
    methodName: string | null;
    zoneId: string | null;
    zoneName: string | null;
  };
  trackingNumber: string | null;
  placedAt: string;
  confirmedAt: string | null;
  dispatchedAt: string | null;
  deliveredAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  returnWindowDays: number;
  returnDeadline: string | null;
  canRequestReturn: boolean;
  returnEligibleReason: string | null;
  canCancel: boolean;
  canRequestCancellation?: boolean;
  cancellation?: {
    requestedAt: string | null;
    reason: string | null;
    status: string | null;
    decisionNote: string | null;
  };
  taxInvoiceNumber?: string | null;
  payments: PaymentView[];
  statusHistory: Array<{
    id: string;
    fromStatus: string | null;
    toStatus: string;
    note: string | null;
    createdAt: string;
  }>;
  shipments: ShipmentSummary[];
  subOrders?: OrderSubOrder[];
  shipment: ShipmentSummary | null;
  returnRequests: OrderReturnRequest[];
  refunds: OrderRefundView[];
  allowedNextStatuses: OrderStatusValue[];
  refundableRemaining: number;
  refundStatusAfterNext: string | null;
};

export type CheckoutPreview = {
  items: Array<{
    id: string;
    productId: string;
    productName: string;
    productSlug: string;
    variantId: string;
    variantTitle: string;
    sku: string;
    image: string | null;
    unitPrice: number;
    quantity: number;
    lineTotal: number;
    stockWarning: string | null;
  }>;
  currency: string;
  summary: {
    itemCount: number;
    subtotal: number;
    catalogSavings: number;
    couponDiscount: number;
    tax: number;
    deliveryFee: number;
    grandTotal: number;
    couponCode: string | null;
    couponMessage: string | null;
  };
  coupon: { code: string; valid: boolean; message: string | null } | null;
  deliveryMethods: Array<{
    id: string;
    code: string;
    name: string;
    description: string | null;
    baseFee: number;
    perKgFee: number | null;
    freeThreshold: number | null;
    estimatedMinDays: number;
    estimatedMaxDays: number;
    fee: number;
  }>;
  deliveryZones: Array<{
    id: string;
    name: string;
    districts: string[];
    feeOverride: number | null;
  }>;
  delivery: {
    deliveryMethodId: string | null;
    deliveryMethodName: string | null;
    deliveryZoneId: string | null;
    deliveryZoneName: string | null;
    deliveryFee: number;
    estimatedMinDays: number | null;
    estimatedMaxDays: number | null;
    estimatedEarliest: string | null;
    estimatedLatest: string | null;
  };
  paymentMethods: Array<{
    value: PaymentMethodValue;
    label: string;
    unavailableReason: string | null;
  }>;
  guestCheckoutEnabled: boolean;
  returnWindowDays: number;
  canCheckout: boolean;
  blockers: string[];
};

export type OrderListResponse = {
  items: OrderView[];
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
};

export type ReturnStatusValue =
  | "REQUESTED"
  | "APPROVED"
  | "REJECTED"
  | "RECEIVED"
  | "INSPECTED"
  | "INSPECTION_FAILED"
  | "REFUNDED"
  | "COMPLETED"
  | "CANCELLED";

export type RefundStatusValue =
  | "REQUESTED"
  | "APPROVED"
  | "REJECTED"
  | "PROCESSING"
  | "PROCESSED"
  | "FAILED";

export type ReturnView = {
  id: string;
  reference: string;
  orderId: string;
  orderNumber: string;
  customerName: string;
  email: string;
  phone: string;
  orderStatus: OrderStatusValue;
  orderGrandTotal: number;
  orderAmountPaid: number;
  currency: string;
  reason: string;
  description: string | null;
  evidenceUrls: string[];
  status: ReturnStatusValue;
  refundAmount: number | null;
  decisionNote: string | null;
  inspectedNote: string | null;
  receivedAt: string | null;
  preferredMethod?: "DROP_OFF" | "PICKUP";
  scheduledAt?: string | null;
  returnShippingCost?: number;
  appealDecision?: string | null;
  appealNote?: string | null;
  canAppeal?: boolean;
  createdAt: string;
  updatedAt: string;
  items: Array<{
    id: string;
    orderItemId: string;
    quantity: number;
    reason: string | null;
    productName: string;
    variantTitle: string;
    sku: string;
    image: string | null;
    unitPrice: number;
    lineTotal: number;
  }>;
  refunds: Array<{
    id: string;
    reference: string;
    amount: number;
    status: RefundStatusValue;
    destination: string;
    processedAt: string | null;
    createdAt: string;
  }>;
};

export type RefundAdminView = {
  id: string;
  reference: string;
  orderId: string;
  orderNumber: string;
  customerName: string;
  email: string;
  amount: number;
  reason: string;
  status: RefundStatusValue;
  destination: string;
  decisionNote: string | null;
  destinationVerifiedAt?: string | null;
  otpVerifiedAt?: string | null;
  processedAt: string | null;
  createdAt: string;
  updatedAt: string;
  paymentMethod: PaymentMethodValue;
  orderGrandTotal: number;
  orderAmountPaid: number;
  orderRefundedTotal: number;
  refundableRemaining: number;
  returnRequest: { id: string; reference: string; status: string } | null;
  payment: { id: string; reference: string; status: string } | null;
};

export type DeliveryMethodAdmin = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  baseFee: number;
  perKgFee: number | null;
  freeThreshold: number | null;
  estimatedMinDays: number;
  estimatedMaxDays: number;
  isActive: boolean;
  sortOrder: number;
  orderCount?: number;
};

export type DeliveryZoneAdmin = {
  id: string;
  name: string;
  districts: string[];
  feeOverride: number | null;
  isActive: boolean;
  orderCount: number;
};

export type RiderAdmin = {
  id: string;
  userId: string | null;
  fullName: string;
  phone: string;
  vehicleType: string | null;
  vehiclePlate: string | null;
  zone: string | null;
  isActive: boolean;
  shipmentCount: number;
  orderCount: number;
};

export type ShipmentAdmin = {
  id: string;
  orderId: string;
  orderNumber: string;
  trackingNumber: string;
  status: string;
  statusLabel: string;
  orderStatus: OrderStatusValue;
  methodName: string | null;
  zoneName: string | null;
  recipientName: string | null;
  destination: unknown;
  attempts: number;
  failureReason: string | null;
  dispatchDate: string | null;
  estimatedDeliveryAt: string | null;
  deliveredAt: string | null;
  proofNote: string | null;
  maxAttempts?: number;
  proofPhotoUrl?: string | null;
  proofSignature?: string | null;
  hasProofCode?: boolean;
  codCollected?: number | null;
  codHandoverAt?: string | null;
  codHandoverBy?: string | null;
  codShortfall?: number | null;
  codShortfallNote?: string | null;
  createdAt: string;
  rider: {
    id: string;
    fullName: string;
    phone: string;
    vehicleType: string | null;
    vehiclePlate: string | null;
  } | null;
  order: {
    id: string;
    orderNumber: string;
    customerName: string;
    email: string;
    phone: string;
    status: OrderStatusValue;
    paymentMethod: PaymentMethodValue;
    paymentStatus: PaymentStatusValue;
    currency: string;
    grandTotal: number;
    amountPaid: number;
    placedAt: string;
    shippingAddress: {
      line1?: string;
      line2?: string | null;
      city?: string;
      district?: string;
    } | null;
    deliveryInstructions: string | null;
  };
  events: Array<{
    id: string;
    status: string;
    statusLabel: string;
    description: string | null;
    location: string | null;
    createdAt: string;
  }>;
};

export type SupportTicketView = {
  id: string;
  reference: string;
  userId: string | null;
  guestName: string | null;
  email: string;
  phone: string | null;
  subject: string;
  category: string;
  status: string;
  priority: string;
  orderId: string | null;
  order: {
    id: string;
    orderNumber: string;
    status: string;
    grandTotal: number;
    currency: string;
  } | null;
  assignedToId: string | null;
  closedAt: string | null;
  createdAt: string;
  updatedAt: string;
  messages: Array<{
    id: string;
    authorId: string | null;
    authorName: string;
    authorType: string;
    body: string;
    isInternal: boolean;
    createdAt: string;
  }>;
  lastMessage: {
    id: string;
    authorName: string;
    authorType: string;
    body: string;
    createdAt: string;
  } | null;
};

export type Paginated<T> = {
  items: T[];
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
};

export type NotificationItem = {
  id: string;
  type: string;
  title: string;
  body: string;
  data: unknown;
  readAt: string | null;
  createdAt: string;
};

export type ReportData = {
  range: { from: string; to: string; fromDate: string; toDate: string };
  period?: "daily" | "weekly" | "monthly" | "annual";
  series?: Array<{ label: string; orders: number; grossSales: number; netRevenue: number }>;
  summary: {
    totalOrders: number;
    salesOrders: number;
    cancelledOrders: number;
    cancelledValue: number;
    grossSales: number;
    discounts: number;
    tax: number;
    deliveryFees: number;
    totalRevenue: number;
    refunds: number;
    netRevenue: number;
    averageOrderValue: number;
    cogs: number;
    grossProfit: number;
    marginPercent: number;
    returnsCount: number;
    refundCount: number;
    cancellationRate: number;
    refundRate: number;
    returnRate: number;
  };
  comparison: {
    fromDate: string;
    toDate: string;
    totalOrders: number;
    salesOrders: number;
    grossSales: number;
    netRevenue: number;
    refunds: number;
    averageOrderValue: number;
  };
  ordersByStatus: Array<{ status: string; label: string; count: number; value: number }>;
  daily: Array<{
    date: string;
    orders: number;
    grossSales: number;
    discounts: number;
    tax: number;
    deliveryFees: number;
    totalRevenue: number;
    refunds: number;
    netRevenue: number;
  }>;
  topProducts: Array<{
    productName: string;
    sku: string;
    quantity: number;
    revenue: number;
    cost: number;
    profit: number;
  }>;
  categorySales: Array<{ categoryName: string; quantity: number; revenue: number }>;
  brandSales: Array<{ brandName: string; quantity: number; revenue: number }>;
  topCustomers: Array<{
    name: string;
    email: string;
    orders: number;
    revenue: number;
    lastOrderAt: string;
  }>;
  couponUsage: Array<{ code: string; orders: number; discount: number }>;
  cancellationReasons: Array<{ reason: string; count: number; value: number }>;
  delivery: {
    averageDeliveryHours: number | null;
    deliveredShipments: number;
    failedDeliveries: number;
    byMethod: Array<{ method: string; orders: number; revenue: number }>;
    byZone: Array<{ zone: string; orders: number; revenue: number }>;
    byRider: Array<{ rider: string; orders: number; revenue: number }>;
  };
  weekdaySales: Array<{ day: string; orders: number; revenue: number }>;
  hourlySales: Array<{ hour: number; orders: number; revenue: number }>;
  paymentSummary: Array<{
    method: string;
    label: string;
    orders: number;
    revenue: number;
    paid: number;
    outstanding: number;
  }>;
  paymentTransactions: Array<{
    method: string;
    label: string;
    status: string;
    count: number;
    amount: number;
  }>;
  refundSummary: Array<{ status: string; count: number; amount: number }>;
  returnSummary: Array<{ status: string; count: number }>;
  customerSummary: {
    uniqueCustomers: number;
    repeatCustomers: number;
    newRegisteredUsers: number;
    guestOrders: number;
    registeredOrders: number;
  };
  inventory: {
    valuation: number;
    lowStockCount: number;
    outOfStockCount: number;
    deadStockCount: number;
    slowMovers: Array<{
      id: string;
      name: string;
      sku: string;
      slug: string;
      salesCount: number;
      viewCount: number;
    }>;
    lowStockItems: Array<{
      id: string;
      sku: string;
      title: string;
      stockQuantity: number;
      lowStockThreshold: number;
      productName: string;
    }>;
  };
};

export const ORDER_STATUS_OPTIONS: Array<{ value: OrderStatusValue; label: string }> = [
  { value: "PENDING", label: "Pending" },
  { value: "AWAITING_PAYMENT", label: "Awaiting payment" },
  { value: "CONFIRMED", label: "Confirmed" },
  { value: "PROCESSING", label: "Processing" },
  { value: "PACKED", label: "Packed" },
  { value: "DISPATCHED", label: "Dispatched" },
  { value: "OUT_FOR_DELIVERY", label: "Out for delivery" },
  { value: "DELIVERED", label: "Delivered" },
  { value: "COMPLETED", label: "Completed" },
  { value: "CANCELLED", label: "Cancelled" },
  { value: "DELIVERY_FAILED", label: "Delivery failed" },
  { value: "RETURN_REQUESTED", label: "Return requested" },
  { value: "RETURNED", label: "Returned" },
  { value: "REFUNDED", label: "Refunded" },
  { value: "PARTIALLY_REFUNDED", label: "Partially refunded" },
];

export function statusLabel(value: string): string {
  const known = ORDER_STATUS_OPTIONS.find((o) => o.value === value);
  if (known) return known.label;
  return value
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function statusBadgeClass(status: string): string {
  switch (status) {
    case "DELIVERED":
    case "COMPLETED":
    case "CONFIRMED":
    case "SUCCESSFUL":
    case "APPROVED":
    case "PROCESSED":
    case "REFUNDED":
    case "ACTIVE":
    case "RESOLVED":
      return "bg-emerald-100 text-emerald-700";
    case "PENDING":
    case "PENDING_PAYMENT":
    case "AWAITING_PAYMENT":
    case "PROCESSING":
    case "PACKED":
    case "DISPATCHED":
    case "OUT_FOR_DELIVERY":
    case "REQUESTED":
      return "bg-amber-100 text-amber-800";
    case "CANCELLED":
    case "FAILED":
    case "REJECTED":
    case "DELIVERY_FAILED":
    case "INSPECTION_FAILED":
    case "INACTIVE":
    case "SUSPENDED":
      return "bg-red-100 text-red-700";
    case "CLOSED":
    case "NOT_SUBMITTED":
      return "bg-slate-200 text-slate-600";
    case "PAID":
      return "bg-emerald-100 text-emerald-700";
    default:
      return "bg-sky-100 text-sky-700";
  }
}
