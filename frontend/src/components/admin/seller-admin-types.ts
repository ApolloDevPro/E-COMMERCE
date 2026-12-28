export type AdminSellerRow = {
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
  user: {
    id: string;
    fullName: string;
    email: string | null;
    phone: string | null;
    status?: string;
  };
  productCount: number;
  orderCount: number;
  documentCount: number;
  payoutVerified: boolean;
  payoutProvider: string | null;
};

export type AdminSellerDocument = {
  id: string;
  type: string;
  title: string;
  fileUrl: string;
  verified: boolean;
  createdAt: string;
};

export type AdminPayoutAccount = {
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

export type AdminSellerCommissionRule = {
  id: string;
  sellerId: string | null;
  seller?: { id: string; businessName: string; slug: string } | null;
  categoryId: string | null;
  category: { id: string; name: string; slug: string } | null;
  rate: number;
  isActive: boolean;
  effectiveFrom: string | null;
  effectiveTo: string | null;
  note: string | null;
  createdAt: string;
  updatedAt: string;
};

export type AdminSellerDetail = {
  seller: Omit<AdminSellerRow, "productCount" | "orderCount" | "documentCount" | "payoutVerified" | "payoutProvider"> & {
    documents: AdminSellerDocument[];
    payoutAccount: AdminPayoutAccount | null;
    commissionRules: AdminSellerCommissionRule[];
  };
  products: Array<{
    id: string;
    name: string;
    slug: string;
    sku: string;
    price: number;
    currentPrice: number;
    status: string;
    approvalStatus: string;
    rejectionReason: string | null;
    submittedAt: string | null;
    approvedAt: string | null;
    createdAt: string;
    variantCount: number;
    reviewCount: number;
  }>;
  recentOrders: Array<{
    id: string;
    code: string;
    status: string;
    statusLabel: string;
    grandTotal: number;
    netEarning: number;
    createdAt: string;
    order: { id: string; orderNumber: string; customerName: string; status: string };
  }>;
  ledger: Array<{
    id: string;
    type: string;
    amount: number;
    balanceAfter: number;
    reference: string;
    note: string | null;
    createdAt: string;
  }>;
  payouts: Array<{
    id: string;
    reference: string;
    amount: number;
    currency: string;
    status: string;
    sellerNote: string | null;
    adminNote: string | null;
    failureReason: string | null;
    createdAt: string;
  }>;
  balance: number;
};

export type AdminSellerProductRow = {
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
  approvalStatus: string;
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
  images: Array<{ id: string; url: string; alt: string | null; sortOrder: number; isPrimary: boolean }>;
  variants: Array<{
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
  }>;
  createdAt: string;
  updatedAt: string;
  seller: { id: string; businessName: string; slug: string; status: string } | null;
};

export type AdminPayoutRow = {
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
  seller: { id: string; businessName: string; slug: string; status: string };
};

export type AdminPaginated<T> = {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
};
