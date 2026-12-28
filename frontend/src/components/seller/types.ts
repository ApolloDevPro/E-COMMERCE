export type SellerDocument = {
  id: string;
  type: string;
  title: string;
  fileUrl: string;
  verified: boolean;
  createdAt: string;
};

export type PayoutAccount = {
  id: string;
  provider: string;
  providerLabel: string;
  accountName: string;
  accountNumber: string;
  branchName: string | null;
  verified: boolean;
  verifiedAt: string | null;
  pendingChange: {
    provider: string;
    accountName: string;
    accountNumber: string;
    branchName: string | null;
  } | null;
  otpRequestedAt: string | null;
};

export type SellerOwn = {
  id: string;
  userId: string;
  businessName: string;
  slug: string;
  businessType: string | null;
  description: string | null;
  businessPhone: string;
  businessEmail: string | null;
  businessAddress: string;
  district: string;
  city: string;
  categoryFocus: string | null;
  website: string | null;
  logoUrl: string | null;
  taxId: string | null;
  status: "PENDING" | "APPROVED" | "REJECTED" | "SUSPENDED" | "CLOSED";
  statusLabel: string;
  agreementVersion: string | null;
  agreementAcceptedAt: string | null;
  agreementCurrent: boolean;
  rejectionReason: string | null;
  suspensionReason: string | null;
  commissionRate: number | null;
  approvedAt: string | null;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
  documents: SellerDocument[];
  payoutAccount: PayoutAccount | null;
  user: { id: string; fullName: string; email: string | null; phone: string | null };
};

export type SellerMeResponse = {
  seller: SellerOwn | null;
  agreementVersion: string;
  agreementCurrent: boolean;
};

export type Agreement = {
  version: string;
  title: string;
  updatedAt: string;
  summary: string;
  sections: Array<{ heading: string; body: string }>;
};

export type Paginated<T> = {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
};

export type SellerVariant = {
  id: string;
  sku: string;
  title: string;
  size: string | null;
  color: string | null;
  model: string | null;
  material: string | null;
  storageCapacity: string | null;
  priceOverride: number | null;
  stockQuantity: number;
  lowStockThreshold: number;
  isActive: boolean;
};

export type SellerProduct = {
  id: string;
  sellerId: string | null;
  name: string;
  slug: string;
  sku: string;
  description: string;
  categoryId: string;
  category: { id: string; name: string; slug: string } | null;
  brandId: string | null;
  brand: { id: string; name: string; slug: string } | null;
  price: number;
  discountPrice: number | null;
  currentPrice: number;
  currency: string;
  status: string;
  approvalStatus: "NOT_SUBMITTED" | "PENDING" | "APPROVED" | "REJECTED";
  rejectionReason: string | null;
  submittedAt: string | null;
  approvedAt: string | null;
  isFeatured: boolean;
  weightGrams: number | null;
  specifications: unknown;
  ratingAvg: number;
  ratingCount: number;
  salesCount: number;
  totalStock: number;
  images: Array<{
    id: string;
    url: string;
    alt: string | null;
    sortOrder: number;
    isPrimary: boolean;
  }>;
  variants: SellerVariant[];
  createdAt: string;
  updatedAt: string;
};

export type SellerOrderItem = {
  id: string;
  productId: string | null;
  variantId: string | null;
  productName: string;
  productSlug: string;
  variantTitle: string;
  sku: string;
  image: string | null;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
  commissionRate: number | null;
  commissionAmount: number | null;
  sellerEarning: number | null;
};

export type SellerOrder = {
  id: string;
  code: string;
  status: string;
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
  handoverMethodLabel: string | null;
  handedOverAt: string | null;
  handoverNote: string | null;
  trackingNumber: string | null;
  dispatchedAt: string | null;
  deliveredAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  createdAt: string;
  allowedActions: string[];
  order: {
    id: string;
    orderNumber: string;
    status: string;
    statusLabel: string;
    paymentMethod: string;
    paymentStatus: string;
    currency: string;
    grandTotal: number;
    amountPaid: number;
    placedAt: string;
    trackingNumber: string | null;
    deliveryInstructions: string | null;
    notes: string | null;
  };
  customer: {
    name: string;
    email: string;
    phone: string;
    shippingAddress: unknown;
  };
  items: SellerOrderItem[];
  shipment: {
    id: string;
    trackingNumber: string;
    status: string;
    statusLabel: string;
    methodName: string | null;
    recipientName: string | null;
    destination: unknown;
    attempts: number;
    failureReason: string | null;
    dispatchDate: string | null;
    deliveredAt: string | null;
    codCollected: number | null;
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
      description: string;
      location: string | null;
      createdAt: string;
    }>;
  } | null;
  handoverLogs: Array<{
    id: string;
    method: string;
    methodLabel: string;
    note: string | null;
    proofUrl: string | null;
    parcelCount: number;
    createdAt: string;
  }>;
};

export type SellerLedgerEntry = {
  id: string;
  type: string;
  amount: number;
  balanceAfter: number;
  currency: string;
  reference: string;
  note: string | null;
  sellerOrderId: string | null;
  createdAt: string;
};

export type SellerPayout = {
  id: string;
  reference: string;
  amount: number;
  currency: string;
  status: string;
  accountSnapshot: unknown;
  sellerNote: string | null;
  adminNote: string | null;
  failureReason: string | null;
  decidedAt: string | null;
  processedAt: string | null;
  createdAt: string;
};

export type SellerFinance = {
  balance: number;
  pendingClearance: number;
  lifetimeNetEarned: number;
  totalSales: number;
  totalCommission: number;
  netOrderValue: number;
  orderCount: number;
  pendingPayouts: number;
  minPayoutAmount: number;
  payoutAccount: PayoutAccount | null;
  ledger: SellerLedgerEntry[];
  payouts: SellerPayout[];
};

export type SellerDashboardData = {
  products: { total: number; active: number; pendingApproval: number; rejected: number };
  orders: {
    total: number;
    byStatus: Record<string, number>;
    needsAction: number;
    inTransit: number;
    delivered: number;
    cancelled: number;
  };
  sales: {
    lifetimeSales: number;
    lifetimeCommission: number;
    lifetimeNet: number;
    totalOrders: number;
    deliveredNet: number;
    inProgressNet: number;
    inProgressOrders: number;
  };
  balance: number;
  pendingClearance: number;
  openPayoutCount: number;
  rating: { average: number; count: number };
  lowStock: Array<{
    variantId: string;
    productId: string;
    productName: string;
    productSlug: string;
    sku: string;
    title: string;
    stockQuantity: number;
    lowStockThreshold: number;
  }>;
  recentOrders: SellerOrder[];
};

export type SellerReviewRow = {
  id: string;
  rating: number;
  title: string | null;
  body: string;
  images: string[];
  status: string;
  verifiedPurchase: boolean;
  adminReply: string | null;
  createdAt: string;
  product: { id: string; name: string; slug: string };
  customer: string;
};

export type SellerReviewsResponse = {
  items: SellerReviewRow[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  stats: { count: number; average: number; distribution: Record<string, number> };
};

export type SellerTab =
  | "overview"
  | "orders"
  | "products"
  | "inventory"
  | "earnings"
  | "reviews"
  | "payoutAccount"
  | "profile";

export type SellerCategory = {
  id: string;
  name: string;
  children?: SellerCategory[];
};

export type SellerBrand = { id: string; name: string; slug: string };
