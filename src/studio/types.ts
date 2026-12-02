export type TradingStatus = "open" | "busy" | "paused";

export type StorageTemperature = "ambient" | "chilled" | "frozen";

export type UkDeliveryMode =
  | "uk_courier"
  | "chilled_courier"
  | "local_van"
  | "click_collect";

export interface OpeningHoursMap {
  mon: string;
  tue: string;
  wed: string;
  thu: string;
  fri: string;
  sat: string;
  sun: string;
}

export interface ShopMetadata {
  tagline?: string;
  description?: string;
  address?: string;
  address_line_2?: string;
  city?: string;
  province?: string;
  county?: string;
  postcode?: string;
  country_code?: string;
  country?: string;
  phone?: string;
  whatsapp?: string;
  logo?: string;
  banner?: string;
  banner_url?: string;
  specialty?: string;
  food_hygiene_rating?: string;
  local_authority?: string;
  company_number?: string;
  vat_number?: string;
  trading_status?: TradingStatus;
  delivery_modes?: UkDeliveryMode[];
  local_postcodes?: string;
  free_delivery_threshold_gbp?: number;
  click_collect_lead_time?: string;
  click_collect_instructions?: string;
  chilled_packaging_note?: string;
  opening_hours?: OpeningHoursMap;
  vendor_user_id?: string;
  [key: string]: any;
}

export interface ShopRecord {
  id: string;
  name: string;
  default_currency_code: string;
  default_sales_channel_id?: string | null;
  default_location_id?: string | null;
  metadata?: ShopMetadata | null;
  created_at?: string;
  updated_at?: string;
}

export interface MerchantIdentity {
  authUserId: string;
  medusaUserId: string | null;
  email: string;
  fullName: string;
  firstName: string;
  lastName: string;
  phone: string;
  avatarUrl: string | null;
  role: string;
  isPlatformAdmin: boolean;
  shop: ShopRecord | null;
  storeId: string | null;
  walletId: string | null;
  metadata: Record<string, any>;
}

export interface ProductOptionRecord {
  id: string;
  title: string;
  product_id: string;
  values?: Array<{
    id: string;
    value: string;
    option_id: string;
    variant_id: string;
  }>;
}

export interface ProductVariantSummary {
  id: string;
  title: string;
  sku?: string | null;
  barcode?: string | null;
  inventory_quantity: number;
  allow_backorder?: boolean;
  manage_inventory?: boolean;
  prices: Array<{
    id?: string;
    currency_code: string;
    amount: number;
  }>;
  options?: Record<string, string>;
}

export interface ProductImageRecord {
  id: string;
  url: string;
  created_at?: string;
}

export interface ProductMetadata {
  storage_type?: StorageTemperature;
  pack_size?: string;
  dietary_tags?: string[];
  allergens?: string;
  shelf_life?: string;
  brand?: string;
  is_perishable?: boolean;
  [key: string]: any;
}

export interface ProductRecord {
  id: string;
  title: string;
  subtitle?: string | null;
  description?: string | null;
  handle?: string | null;
  status: "draft" | "proposed" | "published" | "rejected";
  thumbnail?: string | null;
  store_id?: string | null;
  weight?: number | null;
  length?: number | null;
  height?: number | null;
  width?: number | null;
  hs_code?: string | null;
  material?: string | null;
  origin_country?: string | null;
  collection_id?: string | null;
  discountable?: boolean;
  created_at?: string;
  updated_at?: string;
  metadata?: ProductMetadata | null;
  variants?: ProductVariantSummary[];
  options?: ProductOptionRecord[];
  images?: ProductImageRecord[];
  categories?: Array<{ id: string; name: string }>;
  has_sales_channel?: boolean;
}

export interface AddressRecord {
  id: string;
  customer_id?: string | null;
  company?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  address_1?: string | null;
  address_2?: string | null;
  city?: string | null;
  country_code?: string | null;
  province?: string | null;
  postal_code?: string | null;
  phone?: string | null;
  metadata?: Record<string, any> | null;
}

export interface OrderRecord {
  id: string;
  display_id: number;
  status: string;
  fulfillment_status: string;
  payment_status: string;
  email: string;
  currency_code: string;
  store_id?: string | null;
  customer_id?: string | null;
  shipping_address_id?: string | null;
  billing_address_id?: string | null;
  region_id?: string | null;
  created_at: string;
  updated_at?: string;
  canceled_at?: string | null;
  total_amount?: number;
  items_count?: number;
  shipping_postcode?: string | null;
  shipping_city?: string | null;
  metadata?: Record<string, any> | null;
}

export interface FulfillmentRecord {
  id: string;
  order_id: string;
  provider_id: string;
  location_id?: string | null;
  shipped_at?: string | null;
  canceled_at?: string | null;
  data?: Record<string, any> | null;
  metadata?: Record<string, any> | null;
  created_at: string;
  tracking_links?: Array<{
    id?: string;
    tracking_number: string;
    url?: string | null;
  }>;
  items?: Array<{
    fulfillment_id: string;
    item_id: string;
    quantity: number;
  }>;
}

export interface NoteRecord {
  id: string;
  resource_type: string;
  resource_id: string;
  value: string;
  author_id?: string | null;
  created_at: string;
}

export interface UkBankAccountRecord {
  id: string;
  user_id: string;
  store_id: string;
  bank_name: string;
  bank_code?: string;
  sort_code: string;
  account_number: string;
  account_name: string;
  iban?: string;
  bic?: string;
  currency: string;
  country_code: string;
  is_verified: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface WalletAccountRecord {
  id: string;
  wallet_id: string;
  currency: string;
  balance: number;
  account_numbers?: string[] | null;
}

export interface WalletTransactionRecord {
  id: string;
  wallet_account_id: string;
  transaction_id: string;
  amount: number;
  type: string;
  status: string;
  metadata?: Record<string, any> | null;
  wallet_account?: { currency?: string | null } | null;
  created_at: string;
}

export interface PayoutRecord {
  id: string;
  user_id: string;
  store_id: string;
  wallet_account_id?: string | null;
  amount: number;
  currency: string;
  status: string;
  reference: string;
  note?: string;
  bank_account_snapshot?: {
    bank_name?: string;
    sort_code?: string;
    account_number?: string;
    account_name?: string;
    iban?: string;
  } | null;
  processed_at?: string | null;
  created_at: string;
}

export interface ShopperSummary {
  id: string;
  email: string;
  first_name?: string | null;
  last_name?: string | null;
  phone?: string | null;
  created_at?: string;
  orderCount: number;
  totalSpentMinor: number;
  lastOrderAt?: string | null;
  lastCity?: string | null;
  lastPostcode?: string | null;
}

export interface PromotionRecord {
  id: string;
  code: string;
  is_disabled: boolean;
  is_dynamic: boolean;
  rule_id: string;
  starts_at?: string | null;
  ends_at?: string | null;
  usage_limit?: number | null;
  usage_count: number;
  metadata?: Record<string, any> | null;
  created_at?: string;
  rule?: {
    id: string;
    type: "percentage" | "fixed" | "free_shipping";
    value: number;
    description?: string | null;
    allocation?: string | null;
  } | null;
}
