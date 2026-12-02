import imageCompression from "browser-image-compression";
import { supabase } from "../../supabase/SupabaseConfig";
import { MerchantIdentity, ShopRecord } from "../types";
import {
  DEFAULT_SALES_CHANNEL_ID,
  MEDIA_BUCKET,
  normalizeShopMetadata,
} from "../constants";

const STORAGE_MEDUSA_URL_KEY = "rayvvin_medusa_base_url";
const STORAGE_MEDUSA_JWT_KEY = "rayvvin_medusa_jwt";

export function getMedusaBaseUrl(): string {
  const stored = localStorage.getItem(STORAGE_MEDUSA_URL_KEY);
  if (stored && stored.trim()) return stored.trim().replace(/\/+$/, "");
  const envUrl = (import.meta as any).env?.VITE_MEDUSA_URL;
  if (envUrl && envUrl.trim()) return envUrl.trim().replace(/\/+$/, "");
  return "http://localhost:9000";
}

export function setMedusaBaseUrl(url: string) {
  const clean = url.trim().replace(/\/+$/, "");
  if (!clean) {
    localStorage.removeItem(STORAGE_MEDUSA_URL_KEY);
  } else {
    localStorage.setItem(STORAGE_MEDUSA_URL_KEY, clean);
  }
}

export async function medusaRequest<T = any>(
  endpoint: string,
  options: {
    method?: string;
    body?: any;
    userId?: string | null;
    email?: string | null;
    storeId?: string | null;
    timeoutMs?: number;
  } = {}
): Promise<{ ok: boolean; status: number; data: T | null; error?: string }> {
  const baseUrl = getMedusaBaseUrl();
  const url = `${baseUrl}${endpoint.startsWith("/") ? endpoint : "/" + endpoint}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs || 9000);

  try {
    const { data: sessionRes } = await supabase.auth.getSession();
    const sbToken = sessionRes?.session?.access_token;
    const medusaJwt = localStorage.getItem(STORAGE_MEDUSA_JWT_KEY);

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (medusaJwt) headers["Authorization"] = `Bearer ${medusaJwt}`;
    if (sbToken) headers["sb-access-token"] = sbToken;

    const res = await fetch(url, {
      method: options.method || "GET",
      headers,
      credentials: "include",
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });
    clearTimeout(timer);

    const json = await res.json().catch(() => null);
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        data: json,
        error: json?.message || json?.error || `HTTP ${res.status}`,
      };
    }
    return { ok: true, status: res.status, data: json };
  } catch (err: any) {
    clearTimeout(timer);
    return {
      ok: false,
      status: 0,
      data: null,
      error:
        err?.name === "AbortError"
          ? "Backend server timed out"
          : err?.message || "Could not reach backend server",
    };
  }
}

export async function tryMedusaLogin(email: string, password: string): Promise<string | null> {
  try {
    const res = await medusaRequest<{ access_token?: string }>("/admin/auth/token", {
      method: "POST",
      body: { email, password },
      timeoutMs: 5000,
    });
    if (res.ok && res.data?.access_token) {
      localStorage.setItem(STORAGE_MEDUSA_JWT_KEY, res.data.access_token);
      return res.data.access_token;
    }
    await medusaRequest("/admin/auth", {
      method: "POST",
      body: { email, password },
      timeoutMs: 5000,
    });
  } catch (_) {}
  return null;
}

export function clearMedusaAuth() {
  localStorage.removeItem(STORAGE_MEDUSA_JWT_KEY);
}

export function generateMedusaId(prefix: string): string {
  const chars = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
  let rand = "";
  for (let i = 0; i < 26; i++) {
    rand += chars[Math.floor(Math.random() * chars.length)];
  }
  return `${prefix}_${rand}`;
}

export async function resolveMerchantIdentity(authUser: {
  id: string;
  email?: string | null;
  user_metadata?: any;
}): Promise<MerchantIdentity> {
  const email = (authUser.email || "").trim().toLowerCase();

  const [medusaUserRes, sbProfileRes] = await Promise.all([
    email
      ? supabase
          .from("user")
          .select("*")
          .ilike("email", email)
          .is("deleted_at", null)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    email
      ? supabase.from("users").select("*").ilike("email", email).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const medusaUser: any = medusaUserRes.data || null;
  const sbProfile: any = sbProfileRes.data || null;

  const dbMeta: Record<string, any> =
    medusaUser?.metadata && typeof medusaUser.metadata === "object"
      ? medusaUser.metadata
      : {};
  const meta: Record<string, any> = {
    ...(authUser.user_metadata || {}),
    ...dbMeta,
  };

  let shop: ShopRecord | null = null;
  const candidateStoreId = medusaUser?.store_id || dbMeta.store_id || meta.store_id || null;

  if (candidateStoreId) {
    const { data: st } = await supabase
      .from("store")
      .select("*")
      .eq("id", candidateStoreId)
      .maybeSingle();
    if (st) shop = st as ShopRecord;
  } else if (medusaUser?.id) {
    const { data: owned } = await supabase
      .from("store")
      .select("*")
      .contains("metadata", { vendor_user_id: medusaUser.id })
      .limit(1);
    if (owned && owned.length > 0) shop = owned[0] as ShopRecord;
  }

  if (shop) {
    shop = {
      ...shop,
      default_currency_code: (shop.default_currency_code || "gbp").toLowerCase(),
      metadata: normalizeShopMetadata(shop.metadata),
    };
  }

  const dbRole = String(medusaUser?.role || "member").toLowerCase();
  const isPlatformAdmin = dbRole === "admin" || dbMeta.is_super_admin === true;

  const firstName =
    medusaUser?.first_name ||
    sbProfile?.first_name ||
    meta.first_name ||
    (shop?.name ? shop.name.split(" ")[0] : "") ||
    (email ? email.split("@")[0] : "Merchant");

  const lastName = medusaUser?.last_name || sbProfile?.last_name || meta.last_name || "";
  const fullName = `${firstName} ${lastName}`.trim() || shop?.name || email || "Rayvvin Merchant";
  const phone = String(meta.phone || sbProfile?.phone || shop?.metadata?.phone || "").trim();

  // Resolve wallet id if missing on user row
  let walletId = medusaUser?.wallet_id || null;
  if (!walletId && medusaUser?.id) {
    const { data: wRow } = await supabase
      .from("wallet")
      .select("id")
      .eq("user_id", medusaUser.id)
      .maybeSingle();
    if (wRow?.id) walletId = wRow.id;
  }

  return {
    authUserId: authUser.id,
    medusaUserId: medusaUser?.id || null,
    email,
    fullName,
    firstName,
    lastName,
    phone,
    avatarUrl: sbProfile?.photoURL || meta.avatar_url || null,
    role: dbRole,
    isPlatformAdmin,
    shop,
    storeId: shop?.id || null,
    walletId,
    metadata: meta,
  };
}

const MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/svg+xml": "svg",
  "image/avif": "avif",
};

export async function uploadMediaFile(file: File, folder = "products"): Promise<string> {
  if (!file) throw new Error("No file selected.");

  let uploadBlob: File | Blob = file;
  const origMime = (file.type || "").toLowerCase();

  if (
    origMime.startsWith("image/") &&
    !origMime.includes("svg") &&
    !origMime.includes("gif") &&
    file.size > 350 * 1024
  ) {
    try {
      const compressed = await imageCompression(file, {
        maxSizeMB: 0.85,
        maxWidthOrHeight: 1600,
        useWebWorker: false,
      });
      if (compressed && compressed.size > 0) uploadBlob = compressed;
    } catch (_) {
      uploadBlob = file;
    }
  }

  const finalMime = (uploadBlob.type || origMime || "image/jpeg").toLowerCase();
  const rawExt = (file.name.split(".").pop() || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const ext = MIME_TO_EXT[finalMime] || (rawExt && rawExt.length <= 5 ? rawExt : "jpg");
  const cleanFolder = folder.replace(/[^a-zA-Z0-9/_-]/g, "").replace(/^\/+|\/+$/g, "") || "products";
  const filePath = `${cleanFolder}/${Date.now()}-${Math.random().toString(36).slice(2, 9)}.${ext}`;

  const { error } = await supabase.storage.from(MEDIA_BUCKET).upload(filePath, uploadBlob, {
    cacheControl: "3600",
    upsert: true,
    contentType: finalMime,
  });

  if (error) throw new Error(`Image upload failed: ${error.message}`);

  const { data } = supabase.storage.from(MEDIA_BUCKET).getPublicUrl(filePath);
  if (!data?.publicUrl) throw new Error("Could not resolve uploaded image URL.");
  return data.publicUrl;
}

export async function ensureProductStorefrontBindings(
  productId: string,
  storeId?: string | null
) {
  try {
    let salesChannelId = DEFAULT_SALES_CHANNEL_ID;
    const { data: sc } = await supabase
      .from("sales_channel")
      .select("id")
      .eq("id", DEFAULT_SALES_CHANNEL_ID)
      .maybeSingle();

    if (!sc) {
      const { data: anySc } = await supabase
        .from("sales_channel")
        .select("id")
        .is("deleted_at", null)
        .limit(1);
      if (anySc?.[0]?.id) salesChannelId = anySc[0].id;
    }

    await supabase
      .from("product_sales_channel")
      .upsert(
        { product_id: productId, sales_channel_id: salesChannelId },
        { onConflict: "product_id,sales_channel_id", ignoreDuplicates: true }
      );

    if (storeId) {
      await supabase
        .from("store")
        .update({ default_sales_channel_id: salesChannelId })
        .eq("id", storeId)
        .is("default_sales_channel_id", null);
    }

    const { data: sp } = await supabase
      .from("shipping_profile")
      .select("id")
      .eq("type", "default")
      .limit(1);

    if (sp?.[0]?.id) {
      await supabase
        .from("product_shipping_profile")
        .upsert(
          { product_id: productId, profile_id: sp[0].id },
          { onConflict: "profile_id,product_id", ignoreDuplicates: true }
        );
    }
  } catch (err) {
    console.warn("Storefront binding notice:", err);
  }
}

/**
 * Evaluates storefront readiness for a UK produce/grocery product.
 * Hard blocker: Title, positive GBP price (> £0.00), and assigned shop.
 */
export function evaluateListingReadiness(input: {
  title: string;
  variants: Array<{
    title?: string;
    inventory_quantity?: number;
    priceGbp?: string;
  }>;
  thumbnail?: string;
  galleryUrls?: string[];
  selectedCategoryIds?: string[];
  description?: string;
  storeId?: string | null;
}) {
  const hasTitle = Boolean(input.title?.trim());
  const hasPrice = (input.variants || []).some((v) => {
    const n = parseFloat(String(v.priceGbp || "").trim());
    return Number.isFinite(n) && n > 0;
  });
  const hasStore = Boolean(input.storeId);
  const hasImage = Boolean(
    input.thumbnail?.trim() || (input.galleryUrls && input.galleryUrls.length > 0)
  );
  const hasCategory = Boolean(
    input.selectedCategoryIds && input.selectedCategoryIds.length > 0
  );
  const hasStock = (input.variants || []).some((v) => Number(v.inventory_quantity ?? 0) > 0);
  const hasDescription = Boolean(input.description && input.description.trim().length >= 12);

  const checks = [
    { id: "title", label: "Product name", passed: hasTitle, required: true, hint: "Enter a clear product name" },
    { id: "price", label: "GBP retail price (> £0.00)", passed: hasPrice, required: true, hint: "Add a GBP price to publish live" },
    { id: "store", label: "Assigned UK shop", passed: hasStore, required: true, hint: "Must belong to an active shop" },
    { id: "image", label: "Product photo", passed: hasImage, required: false, hint: "Listings with photos sell 4x faster" },
    { id: "category", label: "Shop aisle / category", passed: hasCategory, required: false, hint: "Helps UK shoppers find your produce" },
    { id: "stock", label: "Available stock", passed: hasStock, required: false, hint: "Add stock quantity > 0" },
    { id: "description", label: "Description & weight", passed: hasDescription, required: false, hint: "Include weight, origin, or cooking notes" },
  ];

  const blockers = checks.filter((c) => c.required && !c.passed).map((c) => c.hint);
  const score = Math.round((checks.filter((c) => c.passed).length / checks.length) * 100);

  return {
    canPublish: blockers.length === 0,
    hasPrice,
    blockers,
    score,
    checks,
  };
}
