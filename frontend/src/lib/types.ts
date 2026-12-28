export type ProductCardData = {
  id: string;
  name: string;
  slug: string;
  sku: string;
  price: number;
  discountPrice: number | null;
  currentPrice: number;
  discountPercent: number;
  currency: string;
  status: string;
  isFeatured: boolean;
  ratingAvg: number;
  ratingCount: number;
  salesCount: number;
  image: { url: string; alt: string | null } | null;
  category: { id: string; name: string; slug: string };
  brand: { id: string; name: string; slug: string; logoUrl: string | null } | null;
  seller?: { id: string; businessName: string; slug: string } | null;
  inStock: boolean;
  totalStock: number;
  availability: "in_stock" | "low_stock" | "out_of_stock";
  colors: string[];
  sizes: string[];
  createdAt: string;
};

export type ProductListResult = {
  items: ProductCardData[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
    hasNext: boolean;
    hasPrevious: boolean;
  };
  sort: string;
};

export type CategoryNode = {
  id: string;
  name: string;
  slug: string;
  imageUrl: string | null;
  parentId: string | null;
  productCount: number;
  children: CategoryNode[];
};

export type CategoriesResult = {
  tree: CategoryNode[];
  totalProducts: number;
  totalCategories: number;
};

export type BrandPublic = {
  id: string;
  name: string;
  slug: string;
  logoUrl: string | null;
  productCount: number;
};

export type Testimonial = {
  id: string;
  rating: number;
  title: string | null;
  body: string;
  author: string;
  productName: string;
  productSlug: string;
  createdAt: string;
};

export type PublicFaq = {
  id: string;
  question: string;
  answer: string;
  category: string | null;
  sortOrder: number;
};

export type FlashSale = {
  title: string;
  endsAt: string;
  products: ProductCardData[];
};

export type HomepageData = {
  featured: ProductCardData[];
  newArrivals: ProductCardData[];
  bestSellers: ProductCardData[];
  discounted: ProductCardData[];
  popular?: ProductCardData[];
  recommended?: ProductCardData[];
  flashSale?: FlashSale | null;
  testimonials?: Testimonial[];
  faqs?: PublicFaq[];
  categories: CategoriesResult;
  brands: BrandPublic[];
};

export type PublicSettings = {
  siteName: string;
  siteTagline: string;
  siteDescription: string;
  currency: string;
  contactEmail: string;
  contactPhone: string;
  contactAddress: string;
  operatingStatus: "OPEN" | "MAINTENANCE";
  maintenanceMessage: string;
  country: string;
  districts: string[];
  supportedLanguages: string[];
  defaultLanguage: string;
  timezone: string;
  socialFacebook: string | null;
  socialInstagram: string | null;
  socialTwitter: string | null;
  supportWhatsApp: string | null;
  newsletterEnabled: boolean;
  metadataTitle: string;
  metadataDescription: string;
  availableDistricts?: string[];
};

export type ReviewView = {
  id: string;
  rating: number;
  title: string | null;
  body: string;
  status?: string;
  images: string[];
  videos: string[];
  helpfulCount: number;
  verifiedPurchase: boolean;
  adminReply: string | null;
  adminRepliedAt: string | null;
  helpfulByMe?: boolean;
  author: string;
  createdAt: string;
};

export type ReviewEligibility = {
  eligible: boolean;
  purchased: boolean;
  alreadyReviewed: { id: string; status: string } | null;
};

export type ProductVariantDetail = {
  id: string;
  sku: string;
  title: string;
  size: string | null;
  color: string | null;
  model: string | null;
  material: string | null;
  storageCapacity: string | null;
  price: number;
  stockQuantity: number;
  isActive: boolean;
  availability: "in_stock" | "low_stock" | "out_of_stock";
  maxQuantity: number;
};

export type ProductDetail = {
  id: string;
  name: string;
  slug: string;
  sku: string;
  description: string;
  price: number;
  discountPrice: number | null;
  currentPrice: number;
  discountPercent: number;
  currency: string;
  status: string;
  isFeatured: boolean;
  weightGrams: number | null;
  dimensions: unknown;
  specifications: unknown;
  ratingAvg: number;
  ratingCount: number;
  salesCount: number;
  viewCount: number;
  category: { id: string; name: string; slug: string; parentId: string | null };
  brand: { id: string; name: string; slug: string; logoUrl: string | null } | null;
  seller: {
    id: string;
    businessName: string;
    slug: string;
    description: string | null;
    logoUrl: string | null;
  } | null;
  images: Array<{ id: string; url: string; alt: string | null; sortOrder: number; isPrimary: boolean }>;
  videos: Array<{ id: string; url: string; title: string | null }>;
  variants: ProductVariantDetail[];
  inStock: boolean;
  availability: "in_stock" | "low_stock" | "out_of_stock";
  reviews: ReviewView[];
  metaTitle: string | null;
  metaDescription: string | null;
  related: ProductCardData[];
  wishlisted: boolean;
  createdAt: string;
  updatedAt: string;
};

export type CartTotals = {
  itemCount: number;
  subtotal: number;
  catalogSavings: number;
  couponDiscount: number;
  tax: number;
  deliveryFee: number;
  grandTotal: number;
  couponCode: string | null;
};

export type CartItemView = {
  id: string;
  state: "ACTIVE" | "SAVED_FOR_LATER";
  productId: string;
  categoryId?: string;
  productName: string;
  productSlug: string;
  variantId: string;
  variantTitle: string;
  options: {
    size: string | null;
    color: string | null;
    model: string | null;
    material: string | null;
    storageCapacity: string | null;
  };
  sku: string;
  image: string | null;
  unitPrice: number;
  originalPrice: number;
  quantity: number;
  lineTotal: number;
  stockQuantity: number;
  maxQuantity: number;
  available: boolean;
  availability: "in_stock" | "low_stock" | "out_of_stock";
  stockWarning: string | null;
  availabilityMessage: string | null;
};

export type CartView = {
  id: string | null;
  items: CartItemView[];
  savedItems: CartItemView[];
  summary: CartTotals & { couponMessage: string | null; hasIssues: boolean };
  coupon: { code: string; valid: boolean; message: string | null } | null;
};

export type HeroBanner = {
  id: string;
  type: "OFFER" | "NEW_ARRIVALS" | "FEATURED_CATEGORIES";
  title: string;
  subtitle: string | null;
  eyebrow: string | null;
  offerText: string | null;
  discountPercent: number | null;
  theme: string;
  imageDesktopUrl: string;
  imageMobileUrl: string | null;
  imageAlt: string | null;
  ctaLabel: string;
  ctaUrl: string;
  startsAt: string;
  endsAt: string;
  countdownEnabled: boolean;
  displayOrder: number;
};

export type HeroResponse = {
  banners: HeroBanner[];
  serverTime: string;
  autoplayMs: number;
};

export type AdminBanner = {
  id: string;
  type: "OFFER" | "NEW_ARRIVALS" | "FEATURED_CATEGORIES";
  title: string;
  subtitle: string | null;
  eyebrow: string | null;
  offerText: string | null;
  discountPercent: number | null;
  theme: string;
  imageDesktopUrl: string;
  imageMobileUrl: string | null;
  imageAlt: string | null;
  ctaLabel: string;
  ctaUrl: string;
  startsAt: string;
  endsAt: string;
  isActive: boolean;
  displayOrder: number;
  countdownEnabled: boolean;
  impressions: number;
  clicks: number;
  ctr: number;
  status: "LIVE" | "SCHEDULED" | "EXPIRED" | "INACTIVE";
  createdAt: string;
  updatedAt: string;
};

export type AdminBannersResponse = {
  banners: AdminBanner[];
  activeCount: number;
  maxActive: number;
  serverTime: string;
};

export type SharedWishlist = {
  name: string;
  sharedBy: string;
  items: Array<{
    id: string;
    addedAt: string;
    product: {
      id: string;
      name: string;
      slug: string;
      sku: string;
      price: number;
      discountPrice: number | null;
      currentPrice: number;
      currency: string;
      status: string;
      ratingAvg: number;
      ratingCount: number;
      image: { url: string; alt: string | null } | null;
      inStock: boolean;
      availability: string;
    };
  }>;
  updatedAt: string;
};
