// Shared types for Himalayan Auto Nexus Management System

/** Supported backend role slugs. */
export type RoleSlug =
  | "ADMIN"
  | "SERVICE"
  | "SALES";

/** Role values used by the UI, including users with unsupported roles. */
export type Role = RoleSlug | "UNKNOWN";

export interface AuthUser {
  id: string;
  username: string;
  email: string;
  name: string;
  role: Role;
  phone?: string | null;
  // ----- Auth-service contract fields (from /api/auth/login response) -----
  fullName?: string;
  lastLoginAt?: string | null;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

/** Raw user object returned by the auth service inside data.user */
export interface ApiAuthUser {
  id: string;
  email: string;
  fullName?: string | null;
  phone?: string | null;
  roles?: RoleSlug[];
  lastLoginAt?: string | null;
}

/** Data payload returned inside the Spring Boot ApiResponse envelope. */
export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  user: ApiAuthUser;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  email?: string | null;
  address?: string | null;
  wardNo?: string | null;
  city?: string | null;
  district?: string | null;
  province?: string | null;
  type: CustomerType;
  panOrVat?: string | null;
  consentSms?: boolean | null;
  consentEmail?: boolean | null;
  notes?: string | null;
  acquisitionSource?: string | null;
  createdAt: string;
}

export const CUSTOMER_TYPES = [
  "INDIVIDUAL",
  "CORPORATE",
  "FOREIGN_TOURIST",
] as const;
export type CustomerType = (typeof CUSTOMER_TYPES)[number];

export interface CreateCustomerRequest {
  name: string;
  phone: string;
  email?: string | null;
  address?: string | null;
  wardNo?: string | null;
  city?: string | null;
  district?: string | null;
  province?: string | null;
  type?: CustomerType | null;
  panOrVat?: string | null;
  consentSms?: boolean | null;
  consentEmail?: boolean | null;
  notes?: string | null;
  acquisitionSource?: string | null;
}

export interface UpdateCustomerRequest {
  name?: string | null;
  email?: string | null;
  address?: string | null;
  wardNo?: string | null;
  city?: string | null;
  district?: string | null;
  province?: string | null;
  type?: CustomerType | null;
  panOrVat?: string | null;
  notes?: string | null;
}

export interface Supplier {
  id: string;
  name: string;
  pan?: string | null;
  phone: string;
  email?: string | null;
  address?: string | null;
  contactPerson?: string | null;
  contactPhone?: string | null;
  isActive: boolean;
  notes?: string | null;
  createdAt: string;
}

export interface CreateSupplierRequest {
  name: string;
  pan?: string | null;
  phone: string;
  email?: string | null;
  address?: string | null;
  contactPerson?: string | null;
  contactPhone?: string | null;
  notes?: string | null;
}

export interface UpdateSupplierRequest {
  name: string;
  pan?: string | null;
  phone: string;
  email?: string | null;
  address?: string | null;
  contactPerson?: string | null;
  contactPhone?: string | null;
  isActive?: boolean;
  notes?: string | null;
}

export interface SupplierSummary {
  id: string;
  name: string;
  phone: string;
  contactPerson?: string | null;
  address?: string | null;
  isActive: boolean;
}

export interface VehicleOwnership {
  id: string;
  motorcycleId: string;
  customerId: string;
  startDate: string;
  endDate?: string | null;
  regNumber?: string | null;
  customer?: Customer;
  motorcycle?: Motorcycle;
}

export interface Motorcycle {
  id: string;
  brandName: string;
  modelName: string;
  year: number;
  modelYear?: number | null;
  displacement?: number | null;
  color: string;
  variantName?: string | null;
  vin: string;
  engineNo: string;
  regNo?: string | null;
  description?: string | null;
  costPrice: number;
  sellingPrice: number;
  discount: number;
  status: MotorcycleStatus;
  isPricePublished?: boolean;
  customerId?: string | null;
  events?: {
    id: string;
    eventType: string;
    occurredAt: string;
    userId: string | null;
    reason: string | null;
  }[];
  warranty?: string | null;
  supplierId?: string | null;
  supplier?: Supplier | null;
  purchaseDate?: string | null;
  soldDate?: string | null;
  notes?: string | null;
  createdAt: string;
  // Website listing (present when created/edited via the website-aware endpoints)
  websiteStatus?: string;
  websiteFeatured?: boolean;
  websiteDescription?: string | null;
  websiteImages?: string;
  websiteHighlights?: string;
  websitePrice?: number | null;
  websiteDiscountPercent?: number;
  websitePublishedAt?: string | null;
  // Website detail page sections (JSON string columns unless noted)
  websiteHeroImage?: string | null;
  websiteTagline?: string | null;
  websiteOverview?: string | null;
  websiteDesignGallery?: string;
  websiteEngineSpecs?: string;
  websiteFeatures?: string;
  websiteLifestyleImages?: string;
  websiteColors?: string;
  websiteTechSpecs?: string;
}

// ===== Website detail page content shapes (stored as JSON string columns) =====

/** Engine & performance row: {label, value} */
export interface SpecRow {
  label: string;
  value: string;
}

/** Feature & technology card: {title, description} */
export interface FeatureItem {
  title: string;
  description: string;
}

/** Available color option: {name, hex, image?} */
export interface ColorOption {
  name: string;
  hex: string;
  image?: string;
}

/** Technical specification row: {group, label, value} */
export interface GroupedSpecRow {
  group: string;
  label: string;
  value: string;
}

export interface Product {
  id: string;
  name: string;
  sku: string;
  color?: string | null;
  barcode?: string | null;
  category: string; // PART | ACCESSORY
  subCategory?: string | null;
  brand?: string | null;
  size?: string | null;
  material?: string | null;
  warrantyMonths?: number | null;
  description?: string | null;
  unit: string;
  compatibleBrands: string;
  compatibleModels: string;
  costPrice: number;
  sellingPrice: number;
  discountType: string; // NONE | PERCENT | FIXED
  discountValue: number;
  minSellingPrice?: number | null;
  stock: number;
  minStock: number;
  location?: string | null;
  status: string; // ACTIVE | DISCONTINUED | ARCHIVED
  supplierId?: string | null;
  supplier?: Supplier | null;
  createdAt: string;
  // Website visibility (present via the product-details endpoint)
  websiteVisible?: boolean;
  websiteDescription?: string | null;
  websiteImages?: string;
  websitePrice?: number | null;
}

export interface InventoryItemRecord {
  id: string;
  itemType: "SPARE_PART" | "ACCESSORY";
  categoryId?: string | null;
  categoryName?: string | null;
  sku: string;
  barcode?: string | null;
  name: string;
  brand?: string | null;
  warrantyMonths?: number | null;
  manufacturerPartNo?: string | null;
  costPrice: number;
  sellingPrice: number;
  minPrice?: number | null;
  qtyOnHand: number;
  minStock: number;
  maxStock?: number | null;
  location?: string | null;
  imageUrl?: string | null;
  description?: string | null;
  isPublished: boolean;
  attributes?: string | null;
  defaultSupplierId?: string | null;
  defaultSupplierName?: string | null;
  createdAt: string;
}

export interface InventoryItemListResponse {
  id: string;
  name: string;
  size: string | null;
  sku: string;
  brandName: string | null;
  qtyOnHand: number;
  sellingPrice: number;
  costPrice: number;
  stockValue: number;
  location: string | null;
  minStock: number;
  maxStock: number | null;
  statusCategories: string[];
}

export interface InventoryCompatibilityResponse {
  modelId: string;
  modelName: string;
  modelSlug: string;
  notes: string | null;
  isOem: boolean;
}

export interface InventoryItemResponse {
  id: string;
  itemType: "SPARE_PART" | "ACCESSORY";
  categorySlug: string;
  categoryName: string;
  subcategorySlug: string | null;
  subcategoryName: string | null;
  sku: string;
  barcode: string | null;
  name: string;
  size: string | null;
  brandName: string | null;
  manufacturerPartNo: string | null;
  costPrice: number;
  sellingPrice: number;
  minPrice: number | null;
  qtyOnHand: number;
  minStock: number;
  maxStock: number | null;
  location: string | null;
  secondaryLocation: string | null;
  warrantyMonths: number | null;
  imageUrl: string | null;
  description: string | null;
  isPublished: boolean;
  attributes: string | Record<string, unknown> | null;
  defaultSupplierId: string | null;
  defaultSupplierName: string | null;
  createdAt: string;
  updatedAt: string;
  compatibilities: InventoryCompatibilityResponse[] | null;
}
export type PurchaseOrderStatus =
  | "DRAFT"
  | "SUBMITTED"
  | "APPROVED"
  | "ORDERED"
  | "PARTIAL_RECEIVED"
  | "RECEIVED"
  | "CLOSED"
  | "CANCELLED";

export interface PurchaseOrderListRecord {
  id: string;
  poNo: string;
  supplierName: string;
  poDate: string;
  invoiceNo: string | null;
  itemCount: number;
  grandTotal: number;
  paymentStatus: PaymentStatus;
  status: PurchaseOrderStatus;
}

export interface PurchaseOrderItemRecord {
  id: string;
  inventoryItemId?: string | null;
  itemSku?: string | null;
  itemName?: string | null;
  isMotorcycle: boolean;
  variantId?: string | null;
  description: string;
  qty: number;
  qtyReceived: number;
  registeredCount: number;
  unitCost: number;
  lineTotal: number;
  supplierPartNo?: string | null;
}

export interface PurchaseOrderRecord {
  id: string;
  poNo: string;
  supplierId: string;
  supplierName: string;
  createdBy: string;
  createdByName?: string | null;
  approvedBy?: string | null;
  poDate: string;
  expectedDelivery?: string | null;
  status: PurchaseOrderStatus;
  subtotal: number;
  taxAmount: number;
  shippingCost: number;
  paymentStatus: PaymentStatus;
  grandTotal: number;
  paidAmount: number;
  orderedAt?: string | null;
  receivedAt?: string | null;
  closedAt?: string | null;
  notes?: string | null;
  items: PurchaseOrderItemRecord[];
  createdAt: string;
}

export interface CreatePurchaseOrderItemRequest {
  inventoryItemId?: string | null;
  motorcycleVariantId?: string | null;
  qty: number;
  unitCost: number;
  supplierPartNo?: string | null;
}

export interface CreatePurchaseOrderRequest {
  supplierId: string;
  invoiceNo?: string | null;
  expectedDelivery?: string | null;
  shippingCost?: number;
  notes?: string | null;
  items: CreatePurchaseOrderItemRequest[];
}

export type StockMovementType =
  | "RECEIVE"
  | "SALE"
  | "ISSUE"
  | "ADJUST"
  | "DAMAGE"
  | "TRANSFER"
  | "RETURN";

export interface StockMovement {
  id: string;
  itemId: string;
  itemSku: string;
  itemName: string;
  movementType: StockMovementType;
  qtyDelta: number;
  qtyAfter: number;
  refType?: string | null;
  refDisplay?: string | null;
  userId: string;
  userName?: string | null;
  reason?: string | null;
  unitCost?: number | null;
  createdAt: string;
}

export interface CreateStockMovementRequest {
  itemId: string;
  movementType: StockMovementType;
  qty: number;
  reason: string;
}

export interface StockAdjustmentRequest {
  qtyOnHand: number;
  location: string;
  reason: string;
}

export interface PurchaseItem {
  id: string;
  purchaseId: string;
  productId?: string | null;
  product?: Product | null;
  motorcycleId?: string | null;
  motorcycle?: Motorcycle | null;
  description?: string | null;
  quantity: number;
  receivedQty: number;
  costPrice: number;
  sellingPrice: number;
  discount: number;
  total: number;
}

export interface Purchase {
  id: string;
  number: string;
  supplierId?: string | null;
  supplier?: Supplier | null;
  date: string;
  invoiceNumber?: string | null;
  status: string;
  paymentStatus: PaymentStatus;
  total: number;
  notes?: string | null;
  userName?: string | null;
  items: PurchaseItem[];
  createdAt: string;
}

export interface SaleItem {
  id: string;
  motorcycleId: string | null;
  inventoryItemId: string | null;
  itemSku: string | null;
  description: string;
  qty: number;
  unitPrice: number;
  lineDiscount: number;
  lineTotal: number;
}

export interface Payment {
  id: string;
  method: PaymentMethod;
  amount: number;
  status: PaymentStatus;
  reference: string | null;
  bankOrPayer: string | null;
  instrumentDate: string | null;
  clearedAt: string | null;
  recordedBy: string | null;
  createdAt: string;
}

export interface Sale {
  id: string;
  invoiceNo: string;
  customerId: string | null;
  customerName: string | null;
  salespersonId: string | null;
  salespersonName: string | null;
  subtotal: number;
  discount: number;
  taxableAmount: number;
  vatAmount: number;
  grandTotal: number;
  status: SaleStatus;
  paidAmount: number;
  outstanding: number;
  invoicedAt: string | null;
  paidAt: string | null;
  items: SaleItem[];
  payments: Payment[];
  createdAt: string;
}

export interface SaleSummary {
  id: string;
  invoiceNo: string;
  customerName: string | null;
  salespersonName: string | null;
  subtotal: number;
  discount: number;
  grandTotal: number;
  paidAmount: number;
  outstanding: number;
  status: SaleStatus;
  invoicedAt: string | null;
  createdAt: string;
}

export interface PaymentListItem extends Payment {
  saleId: string;
  invoiceNo: string;
  customerName: string | null;
}

export const SALE_STATUSES = [
  "DRAFT",
  "INVOICED",
  "PAID",
  "PARTIAL",
  "REFUNDED",
  "CANCELLED",
] as const;

export type SaleStatus = (typeof SALE_STATUSES)[number];

export const PAYMENT_STATUSES = [
  "UNPAID",
  "PENDING",
  "PARTIAL",
  "PAID",
  "CLEARED",
  "BOUNCED",
  "REFUNDED",
] as const;

export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export interface JobCardPart {
  id: string;
  jobId: string;
  productId?: string | null;
  product?: { id: string; name: string; sku: string; costPrice: number; stock: number } | null;
  name: string;
  sku?: string | null;
  quantity: number;
  unitPrice: number;
  discount: number;
  total: number;
  deducted: boolean;
}

export interface JobCard {
  id: string;
  number: string;
  customerId: string;
  customer?: Customer | null;
  customerName?: string;
  customerPhone?: string;
  motorcycleId?: string | null;
  motorcycle?: Motorcycle | null;
  bikeBrand?: string | null;
  bikeModel?: string | null;
  bikeColor?: string | null;
  bikeRegNumber?: string | null;
  bikeChassis?: string | null;
  bikeEngine?: string | null;
  date: string;
  odometer?: number | null;
  serviceType: string;
  technicianId?: string | null;
  technicianName?: string | null;
  status: string;
  complaints: string; // JSON array
  diagnosis?: string | null;
  workPerformed: string; // JSON array
  laborDesc?: string | null;
  laborCharge: number;
  timeSpent?: number | null;
  notes?: string | null;
  internalNotes?: string | null;
  warrantyClaim: boolean;
  generated: boolean;
  partsTotal: number;
  total: number;
  paidAmount: number;
  completedAt?: string | null;
  deliveredAt?: string | null;
  parts: JobCardPart[];
  createdAt: string;
}

// ===== Website Management =====

export interface WebsiteBanner {
  id: string;
  title: string;
  subtitle?: string | null;
  imageUrl?: string | null;
  ctaLabel?: string | null;
  ctaView?: string | null;
  sortOrder: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface WebsiteSection {
  id: string;
  key: string;
  page: string; // HOME, ABOUT, CONTACT, SERVICES
  title: string;
  body?: string | null;
  imageUrl?: string | null;
  ctaLabel?: string | null;
  ctaView?: string | null;
  sortOrder: number;
  published: boolean;
  updatedBy?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface WebsiteSetting {
  id: string;
  siteTitle: string;
  tagline: string;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  facebook?: string | null;
  instagram?: string | null;
  sitePublished: boolean;
  updatedBy?: string | null;
  updatedAt: string;
}

export interface WebsiteInquiry {
  id: string;
  number: string;
  type: string; // TEST_RIDE, PRICE_QUOTE, GENERAL, SERVICE_BOOKING
  name: string;
  phone: string;
  email?: string | null;
  message?: string | null;
  motorcycleId?: string | null;
  motorcycle?: { id: string; brand: string; model: string; color: string; year: number } | null;
  productId?: string | null;
  product?: { id: string; name: string; sku: string } | null;
  status: string; // NEW, CONTACTED, TEST_SCHEDULED, CONVERTED, CLOSED
  internalNotes?: string | null;
  handledBy?: string | null;
  source: string;
  createdAt: string;
  updatedAt: string;
}

/** Motorcycle model + website listing fields (model-based, no physical inventory) */
export interface WebsiteMotorcycle {
  id: string;
  brand?: string | null;
  model?: string | null;
  slug?: string | null;
  year?: number | null;
  displacement?: number | null;
  category?: string | null;
  warranty?: string | null;
  createdAt: string;
  // website fields
  websiteStatus: string; // PUBLISHED, UNPUBLISHED
  websiteFeatured: boolean;
  websiteDescription?: string | null;
  websiteImages: string; // JSON array of image URLs
  websiteHighlights: string; // JSON array of strings
  websitePublishedAt?: string | null;
  // Website detail page sections (JSON string columns unless noted)
  websiteHeroImage?: string | null;
  websiteTagline?: string | null;
  websiteOverview?: string | null;
  websiteDesignGallery: string; // JSON array of image URLs
  websiteEngineSpecs: string; // JSON SpecRow[]
  websiteFeatures: string; // JSON FeatureItem[]
  websiteLifestyleImages: string; // JSON array of image URLs
  websiteTechSpecs: string; // JSON GroupedSpecRow[]
}

/** Product + website visibility fields (same record as inventory — no duplicates) */
export interface WebsiteProduct extends Product {
  websiteVisible: boolean;
  websiteFeatured: boolean;
  websiteDescription?: string | null;
  websiteImages: string; // JSON array of image URLs
  websitePrice?: number | null;
}

export interface WebsiteOverviewStats {
  publishedModels: number;
  featuredModels: number;
  visibleAccessories: number;
  featuredAccessories: number;
  visibleSpareparts: number;
  featuredSpareparts: number;
  activeBanners: number;
  publishedSections: number;
  newInquiries: number;
  openInquiries: number;
  totalInquiries: number;
  sitePublished: boolean;
}

export interface StaffUser {
  id: string;
  fullName: string;
  isActive: boolean;
  roles: string[];
}

export interface StaffUserDetails extends StaffUser {
  email: string;
  phone: string | null;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface StaffRole {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  permissions: string[];
}

export interface CreateStaffUserRequest {
  email: string;
  password: string;
  fullName: string;
  phone: string | null;
  roleIds: string[];
}

export interface UpdateStaffUserRequest {
  fullName: string;
  phone: string;
  roleIds: string[];
}

// ===== Navigation =====

export type ViewKey =
  | "dashboard"
  | "inventory"
  | "motorcycles"
  | "product-details"
  | "motorcycle-details"
  | "movements"
  | "purchases"
  | "purchase-details"
  | "suppliers"
  | "customers"
  | "customer-details"
  | "jobcards"
  | "jobcard-details"
  | "pos"
  | "sales"
  | "invoice-details"
  | "payments"
  | "users"
  | "settings"
  // Website Management
  | "website"
  | "website-motorcycles"
  | "website-products"
  | "website-homepage"
  | "website-content"
  | "website-inquiries"
  | "website-preview"
  | "catalog";

export interface NavState {
  view: ViewKey;
  params: Record<string, string>;
}
export const MOTORCYCLE_STATUSES = [
  "RECEIVED",
  "INSPECTED",
  "AVAILABLE",
  "RESERVED",
  "SOLD",
  "DELIVERED",
  "DAMAGED",
  "RETURNED",
  "OUTSIDER",
  "DISCONTINUED",
  "WRITTEN_OFF",
] as const;

export type MotorcycleStatus = (typeof MOTORCYCLE_STATUSES)[number];

export const JOB_STATUSES = [
  "CREATED",
  "DIAGNOSING",
  "AWAITING_APPROVAL",
  "APPROVED",
  "IN_PROGRESS",
  "QUALITY_CHECK",
  "READY_FOR_DELIVERY",
  "DELIVERED",
  "CANCELLED_BY_CUSTOMER",
  "CANCELLED_BY_SHOWROOM",
] as const;

export const SERVICE_TYPES = [
  "REGULAR_SERVICE",
  "REPAIR",
  "WARRANTY_SERVICE",
  "ACCIDENT_REPAIR",
  "PRE_DELIVERY_INSPECTION",
  "PARTS_FITTING",
  "ELECTRICAL_WORK",
  "OTHER",
] as const;

export type ServiceType = (typeof SERVICE_TYPES)[number];

export const SERVICE_TYPE_LABELS: Record<ServiceType, string> = {
  REGULAR_SERVICE: "Regular Service",
  REPAIR: "Repair",
  WARRANTY_SERVICE: "Warranty Service",
  ACCIDENT_REPAIR: "Accident Repair",
  PRE_DELIVERY_INSPECTION: "Pre-Delivery Inspection",
  PARTS_FITTING: "Parts Fitting",
  ELECTRICAL_WORK: "Electrical Work",
  OTHER: "Other",
};

export const PAYMENT_METHODS = [
  "CASH",
  "BANK_TRANSFER",
  "CHEQUE",
  "ESEWA",
  "KHALTI",
  "FONEPAY",
  "FINANCE_COMPANY_DISBURSEMENT",
] as const;

export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const SALES_VAT_RATE = 0.13;


// ===== Catalog =====
export interface Brand {
  id: string;
  name: string;
  slug: string;
  logoUrl?: string | null;
  description?: string | null;
  displayOrder?: number | null;
  isActive?: boolean;
}

export interface CatalogModel {
  id: string;
  brandId: string;
  brandName: string;
  name: string;
  slug: string;
  modelYear: number;
  displacement: number;
  category: string;
  warranty?: string | null;
  isActive: boolean;
  isPublished: boolean;
}

export interface CatalogSpec {
  id?: string;
  key: string;
  value: string;
  unit?: string | null;
  group?: string | null;
  displayOrder?: number | null;
}

export interface CatalogVariant {
  id: string;
  modelId: string;
  modelName: string;
  name: string;
  color: string;
  colorHex?: string | null;
  priceNpr: number;
  sellingPrice?: number | null;
  isPublished: boolean;
  displayOrder?: number | null;
  specifications: CatalogSpec[];
}