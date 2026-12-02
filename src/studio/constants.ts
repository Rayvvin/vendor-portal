import { OpeningHoursMap, ShopMetadata, StorageTemperature, UkDeliveryMode } from "./types";

export const DEFAULT_SALES_CHANNEL_ID = "sc_01JKTTMNQDSX3CY2T57GCZTCQM";
export const UK_REGION_ID = "reg_01JMWCE1MTA2V95CGR8DNH709C";
export const MEDIA_BUCKET = "rayvvin";
export const PRIMARY_CURRENCY = "gbp";
export const RAYVVIN_STOREFRONT_URL = "https://rayvvin.com";

export const CURRENCY_SYMBOLS: Record<string, string> = {
  gbp: "£",
  usd: "$",
  eur: "€",
};

export function getCurrencySymbol(code?: string | null): string {
  if (!code) return "£";
  return CURRENCY_SYMBOLS[code.toLowerCase()] || `${code.toUpperCase()} `;
}

/**
 * Formats Medusa minor units (pence -> £GBP).
 */
export function formatPence(amount?: number | string | null, currencyCode = "gbp"): string {
  const num = Number(amount || 0) / 100;
  const sym = getCurrencySymbol(currencyCode);
  return `${sym}${num.toLocaleString("en-GB", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/**
 * Formats major decimal units (pounds -> £GBP, used by wallet_account & vendor_payout).
 */
export function formatPounds(amount?: number | string | null, currencyCode = "gbp"): string {
  const num = Number(amount || 0);
  const sym = getCurrencySymbol(currencyCode);
  return `${sym}${num.toLocaleString("en-GB", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatUkDate(iso?: string | null, withTime = false): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
  });
}

export function formatSortCode(raw: string): string {
  const digits = String(raw || "").replace(/\D/g, "").slice(0, 6);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}-${digits.slice(2)}`;
  return `${digits.slice(0, 2)}-${digits.slice(2, 4)}-${digits.slice(4, 6)}`;
}

export function isValidUkSortCode(raw: string): boolean {
  return String(raw || "").replace(/\D/g, "").length === 6;
}

export function isValidUkAccountNumber(raw: string): boolean {
  return /^\d{8}$/.test(String(raw || "").replace(/\D/g, ""));
}

export function formatUkPostcode(raw: string): string {
  const clean = String(raw || "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
  if (clean.length > 3) {
    return `${clean.slice(0, -3)} ${clean.slice(-3)}`;
  }
  return clean;
}

export function extractSafeString(val: any): string {
  if (val == null) return "";
  if (typeof val === "string") {
    const t = val.trim();
    return t === "[object Object]" || t === "{}" ? "" : t;
  }
  if (typeof val === "number" || typeof val === "boolean") return String(val);
  if (typeof val === "object" && !Array.isArray(val)) {
    for (const k of ["name", "label", "title", "value", "country", "address"]) {
      if (typeof val[k] === "string" && val[k].trim()) return val[k].trim();
    }
  }
  return "";
}

export function normalizeShopMetadata(raw?: Record<string, any> | null): ShopMetadata {
  if (!raw || typeof raw !== "object") return {};
  return {
    ...raw,
    address: extractSafeString(raw.address),
    city: extractSafeString(raw.city),
    province: extractSafeString(raw.province || raw.county),
    county: extractSafeString(raw.county || raw.province),
    postcode: extractSafeString(raw.postcode || raw.postal_code).toUpperCase(),
    country: extractSafeString(raw.country) || "United Kingdom",
    country_code: extractSafeString(raw.country_code) || "gb",
    phone: extractSafeString(raw.phone),
    banner: extractSafeString(raw.banner || raw.banner_url),
    logo: extractSafeString(raw.logo),
  };
}

export function formatShopLocation(meta?: ShopMetadata | null): string {
  if (!meta) return "United Kingdom";
  const parts = [
    extractSafeString(meta.city),
    extractSafeString(meta.postcode),
  ].filter(Boolean);
  if (parts.length > 0) return parts.join(" · ");
  const fallback = extractSafeString(meta.province || meta.county || meta.address);
  return fallback || "United Kingdom";
}

export const UK_DIASPORA_CITIES = [
  "London (Peckham / Southwark)",
  "London (Brixton / Lambeth)",
  "London (Barking & Dagenham)",
  "London (Thamesmead / Greenwich)",
  "London (Tottenham / Haringey)",
  "London (Hackney / Dalston)",
  "London (Lewisham / Deptford)",
  "London (Croydon)",
  "Manchester",
  "Birmingham",
  "Leeds",
  "Liverpool",
  "Bristol",
  "Nottingham",
  "Sheffield",
  "Leicester",
  "Coventry",
  "Lincoln",
  "Glasgow",
  "Edinburgh",
  "Aberdeen",
  "Cardiff",
  "Newcastle upon Tyne",
  "Milton Keynes",
  "Luton",
  "Reading",
  "Southampton",
  "Belfast",
];

export const UK_SHOP_SPECIALTIES = [
  { value: "african_groceries", label: "African & Nigerian Supermarket" },
  { value: "fresh_produce", label: "Fresh Yams, Plantain & Leafy Greens" },
  { value: "butcher_fish", label: "Halal Meats, Dried & Smoked Fish" },
  { value: "swallow_grains", label: "Swallow Flours, Garri, Rice & Grains" },
  { value: "spices_oils", label: "Palm Oil, Soup Condiments & Spices" },
  { value: "snacks_drinks", label: "Nigerian Snacks, Bakery & Beverages" },
  { value: "herbal_wellness", label: "Herbal Extracts, Natural Oils & Wellness" },
  { value: "beauty_hair", label: "Afro Haircare, Cosmetics & Skincare" },
  { value: "heritage_fashion", label: "Ankara, Aso-Oke & Diaspora Fashion" },
];

export const UK_BANKS = [
  { name: "Barclays UK", code: "BARC" },
  { name: "HSBC UK", code: "HSBC" },
  { name: "Lloyds Bank", code: "LOYD" },
  { name: "NatWest", code: "NWBK" },
  { name: "Santander UK", code: "ABBY" },
  { name: "Monzo Business", code: "MONZ" },
  { name: "Starling Bank", code: "SRLG" },
  { name: "Revolut Business UK", code: "REVOGB21" },
  { name: "Tide Business", code: "TIDE" },
  { name: "Metro Bank", code: "MYMB" },
  { name: "Halifax", code: "HLFX" },
  { name: "Royal Bank of Scotland", code: "RBOS" },
  { name: "Nationwide Building Society", code: "NAIA" },
  { name: "TSB Bank", code: "TSBS" },
  { name: "Virgin Money UK", code: "CLYD" },
  { name: "Wise Business UK", code: "TRWIGB2L" },
  { name: "Co-operative Bank", code: "CPBK" },
];

export interface UkCourierOption {
  id: string;
  label: string;
  eta: string;
  mode: UkDeliveryMode;
  coldChain?: boolean;
  buildTrackingUrl: (code: string) => string;
}

export const UK_COURIERS: UkCourierOption[] = [
  {
    id: "royal_mail_24",
    label: "Royal Mail Tracked 24",
    eta: "Next working day",
    mode: "uk_courier",
    buildTrackingUrl: (c) =>
      `https://www.royalmail.com/track-your-item#/tracking-results/${encodeURIComponent(c)}`,
  },
  {
    id: "royal_mail_48",
    label: "Royal Mail Tracked 48",
    eta: "2–3 working days",
    mode: "uk_courier",
    buildTrackingUrl: (c) =>
      `https://www.royalmail.com/track-your-item#/tracking-results/${encodeURIComponent(c)}`,
  },
  {
    id: "dpd_next_day",
    label: "DPD Next Day (1-hr slot)",
    eta: "Next day UK-wide",
    mode: "uk_courier",
    buildTrackingUrl: (c) =>
      `https://track.dpd.co.uk/search?reference=${encodeURIComponent(c)}`,
  },
  {
    id: "dpd_chilled",
    label: "DPD Fresh / Chilled Box",
    eta: "Next day insulated",
    mode: "chilled_courier",
    coldChain: true,
    buildTrackingUrl: (c) =>
      `https://track.dpd.co.uk/search?reference=${encodeURIComponent(c)}`,
  },
  {
    id: "evri_standard",
    label: "Evri ParcelShop / Standard",
    eta: "2–4 working days",
    mode: "uk_courier",
    buildTrackingUrl: (c) =>
      `https://www.evri.com/track/parcel/${encodeURIComponent(c)}`,
  },
  {
    id: "parcelforce_24",
    label: "Parcelforce Express 24 (Heavy Sacks)",
    eta: "Next working day · up to 30kg",
    mode: "uk_courier",
    buildTrackingUrl: (c) =>
      `https://www.parcelforce.com/track-trace?trackNumber=${encodeURIComponent(c)}`,
  },
  {
    id: "local_van",
    label: "Local Shop Van / Same-Day Delivery",
    eta: "Same day in local postcodes",
    mode: "local_van",
    coldChain: true,
    buildTrackingUrl: () => "",
  },
  {
    id: "click_collect",
    label: "In-Store Click & Collect",
    eta: "Ready at shop counter",
    mode: "click_collect",
    buildTrackingUrl: () => "",
  },
];

export const STORAGE_OPTIONS: Array<{
  value: StorageTemperature;
  label: string;
  hint: string;
}> = [
  { value: "ambient", label: "Ambient / Pantry", hint: "Dry grains, garri, tins, oils, spices" },
  { value: "chilled", label: "Chilled (0–5°C)", hint: "Fresh okra, ugu, ewedu, fresh meats" },
  { value: "frozen", label: "Frozen (-18°C)", hint: "Frozen fish, goat meat, ponmo, snail" },
];

export const DIETARY_TAGS = [
  "Halal",
  "Vegan",
  "Vegetarian",
  "Gluten-Free",
  "Fresh Produce",
  "Sun-Dried",
  "Smoked",
  "Organic",
  "No Preservatives",
  "Bulk / Family Pack",
];

export const ORIGIN_COUNTRIES = [
  { code: "NG", label: "Nigeria" },
  { code: "GB", label: "United Kingdom" },
  { code: "GH", label: "Ghana" },
  { code: "CM", label: "Cameroon" },
  { code: "KE", label: "Kenya" },
  { code: "ZA", label: "South Africa" },
  { code: "CI", label: "Côte d'Ivoire" },
  { code: "SL", label: "Sierra Leone" },
  { code: "UG", label: "Uganda" },
  { code: "ZW", label: "Zimbabwe" },
  { code: "JM", label: "Jamaica" },
];

export const DEFAULT_OPENING_HOURS: OpeningHoursMap = {
  mon: "09:00 - 19:00",
  tue: "09:00 - 19:00",
  wed: "09:00 - 19:00",
  thu: "09:00 - 19:00",
  fri: "09:00 - 20:00",
  sat: "09:00 - 20:00",
  sun: "11:00 - 17:00",
};

export const DELIVERY_MODE_META: Record<
  UkDeliveryMode,
  { label: string; description: string }
> = {
  uk_courier: {
    label: "UK Nationwide Courier",
    description: "Royal Mail Tracked 24/48, DPD, Evri, or Parcelforce across England, Scotland, Wales & NI",
  },
  chilled_courier: {
    label: "Chilled & Frozen Cold-Chain",
    description: "Insulated ice-pack boxes for fresh vegetables, meats, fish & perishable produce",
  },
  local_van: {
    label: "Local Same-Day Van Delivery",
    description: "Direct doorstep drop-off within your surrounding UK postcodes",
  },
  click_collect: {
    label: "In-Store Click & Collect",
    description: "Shoppers order online in GBP and collect packed bags straight from your shop counter",
  },
};
