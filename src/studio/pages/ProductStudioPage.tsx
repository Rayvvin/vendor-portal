import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  CheckCircle2,
  Circle,
  Image as ImageIcon,
  Loader2,
  Plus,
  Save,
  Snowflake,
  Star,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import clsx from "clsx";
import { toast } from "sonner";
import { supabase } from "../../supabase/SupabaseConfig";
import { useMerchant } from "../context/MerchantContext";
import {
  DIETARY_TAGS,
  ORIGIN_COUNTRIES,
  STORAGE_OPTIONS,
} from "../constants";
import {
  ensureProductStorefrontBindings,
  evaluateListingReadiness,
  generateMedusaId,
  uploadMediaFile,
} from "../services/api";
import {
  HairlineCard,
  MediaLibraryDialog,
  SafePhoto,
  SkeletonRows,
  StatusPill,
  WorkbenchBackBar,
} from "../components/primitives";
import { StorageTemperature } from "../types";

interface PackVariantDraft {
  id: string;
  isNew?: boolean;
  title: string;
  sku: string;
  inventory_quantity: number;
  allow_backorder: boolean;
  priceGbp: string;
  priceId?: string;
}

export const ProductStudioPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const isNew = !id || id === "new";
  const navigate = useNavigate();
  const { identity, refreshMetrics } = useMerchant();

  const [loading, setLoading] = useState(!isNew);
  const [saving, setSaving] = useState(false);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [mediaOpen, setMediaOpen] = useState(false);

  const [allCategories, setAllCategories] = useState<Array<{ id: string; name: string }>>([]);
  const [collections, setCollections] = useState<Array<{ id: string; title: string }>>([]);

  // Core fields
  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [handle, setHandle] = useState("");
  const [handleTouched, setHandleTouched] = useState(false);
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState<"draft" | "published">("draft");
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<string[]>([]);
  const [collectionId, setCollectionId] = useState("");

  // UK Grocer / Diaspora Produce specs
  const [storageType, setStorageType] = useState<StorageTemperature>("ambient");
  const [originCountry, setOriginCountry] = useState("NG");
  const [packSize, setPackSize] = useState("");
  const [weightGrams, setWeightGrams] = useState("");
  const [brand, setBrand] = useState("");
  const [allergens, setAllergens] = useState("");
  const [shelfLife, setShelfLife] = useState("");
  const [dietaryTags, setDietaryTags] = useState<string[]>([]);

  // Media
  const [thumbnail, setThumbnail] = useState("");
  const [galleryUrls, setGalleryUrls] = useState<string[]>([]);
  const [externalUrl, setExternalUrl] = useState("");

  // Pack Variants (GBP primary)
  const makeBlankVariant = useCallback(
    (idx = 1): PackVariantDraft => ({
      id: generateMedusaId("variant"),
      isNew: true,
      title: idx === 1 ? "Standard Pack" : `Pack Option ${idx}`,
      sku: `RVN-${Date.now().toString(36).slice(-4).toUpperCase()}${Math.random()
        .toString(36)
        .slice(2, 5)
        .toUpperCase()}`,
      inventory_quantity: 20,
      allow_backorder: false,
      priceGbp: "",
    }),
    []
  );

  const [variants, setVariants] = useState<PackVariantDraft[]>(() => [makeBlankVariant(1)]);
  const [removedVariantIds, setRemovedVariantIds] = useState<string[]>([]);

  useEffect(() => {
    (async () => {
      const [cRes, colRes] = await Promise.all([
        supabase.from("product_category").select("id, name").order("name"),
        supabase
          .from("product_collection")
          .select("id, title")
          .is("deleted_at", null)
          .order("title"),
      ]);
      setAllCategories((cRes.data || []) as Array<{ id: string; name: string }>);
      setCollections((colRes.data || []) as Array<{ id: string; title: string }>);
    })();
  }, []);

  // Load existing product
  useEffect(() => {
    if (isNew || !id || !identity) return;
    (async () => {
      setLoading(true);
      try {
        const { data: prod, error } = await supabase
          .from("product")
          .select("*")
          .eq("id", id)
          .maybeSingle();

        if (error) throw error;
        if (!prod) {
          toast.error("Product not found.");
          navigate("/studio/catalogue", { replace: true });
          return;
        }
        if (identity.storeId && prod.store_id && prod.store_id !== identity.storeId) {
          toast.error("You can only edit products belonging to your own UK shop.");
          navigate("/studio/catalogue", { replace: true });
          return;
        }

        setTitle(prod.title || "");
        setSubtitle(prod.subtitle || "");
        setHandle(prod.handle || "");
        setHandleTouched(true);
        setDescription(prod.description || "");
        setStatus(prod.status === "published" ? "published" : "draft");
        setCollectionId(prod.collection_id || "");
        setOriginCountry(prod.origin_country || "NG");
        setWeightGrams(prod.weight ? String(prod.weight) : "");
        setThumbnail(prod.thumbnail || "");

        const meta = (prod.metadata && typeof prod.metadata === "object" ? prod.metadata : {}) as any;
        setStorageType(meta.storage_type || "ambient");
        setPackSize(meta.pack_size || "");
        setBrand(meta.brand || "");
        setAllergens(meta.allergens || "");
        setShelfLife(meta.shelf_life || "");
        setDietaryTags(Array.isArray(meta.dietary_tags) ? meta.dietary_tags : []);

        const [catLinks, imgLinks, varRes] = await Promise.all([
          supabase
            .from("product_category_product")
            .select("product_category_id")
            .eq("product_id", id),
          supabase.from("product_images").select("image_id").eq("product_id", id),
          supabase
            .from("product_variant")
            .select("*")
            .eq("product_id", id)
            .is("deleted_at", null)
            .order("variant_rank", { ascending: true }),
        ]);

        setSelectedCategoryIds(
          (catLinks.data || []).map((r: any) => r.product_category_id).filter(Boolean)
        );

        const imgIds = (imgLinks.data || []).map((r: any) => r.image_id).filter(Boolean);
        if (imgIds.length > 0) {
          const { data: imgs } = await supabase
            .from("image")
            .select("url")
            .in("id", imgIds)
            .is("deleted_at", null);
          const urls = (imgs || []).map((i: any) => i.url).filter(Boolean);
          if (prod.thumbnail && !urls.includes(prod.thumbnail)) urls.unshift(prod.thumbnail);
          setGalleryUrls(urls);
        } else if (prod.thumbnail) {
          setGalleryUrls([prod.thumbnail]);
        }

        const varRows = varRes.data || [];
        if (varRows.length > 0) {
          const vIds = varRows.map((v: any) => v.id);
          const { data: pvma } = await supabase
            .from("product_variant_money_amount")
            .select("variant_id, money_amount_id")
            .in("variant_id", vIds)
            .is("deleted_at", null);

          const maIds = Array.from(
            new Set((pvma || []).map((j: any) => j.money_amount_id).filter(Boolean))
          );
          const maById: Record<string, any> = {};
          if (maIds.length > 0) {
            const { data: mas } = await supabase
              .from("money_amount")
              .select("id, currency_code, amount")
              .in("id", maIds)
              .is("deleted_at", null);
            (mas || []).forEach((m: any) => {
              maById[m.id] = m;
            });
          }

          const gbpByVar: Record<string, { id: string; amount: number }> = {};
          (pvma || []).forEach((j: any) => {
            const m = maById[j.money_amount_id];
            if (!m) return;
            const isGbp = String(m.currency_code || "").toLowerCase() === "gbp";
            if (isGbp || !gbpByVar[j.variant_id]) {
              gbpByVar[j.variant_id] = { id: m.id, amount: Number(m.amount || 0) };
            }
          });

          setVariants(
            varRows.map((v: any) => {
              const pInfo = gbpByVar[v.id];
              return {
                id: v.id,
                isNew: false,
                title: v.title || "Standard Pack",
                sku: v.sku || "",
                inventory_quantity: Number(v.inventory_quantity || 0),
                allow_backorder: Boolean(v.allow_backorder),
                priceGbp: pInfo ? (pInfo.amount / 100).toFixed(2) : "",
                priceId: pInfo?.id,
              };
            })
          );
        } else {
          setVariants([makeBlankVariant(1)]);
        }
      } catch (err: any) {
        toast.error(err?.message || "Failed to load product");
      } finally {
        setLoading(false);
      }
    })();
  }, [id, isNew, identity, navigate, makeBlankVariant]);

  const handleTitleChange = (val: string) => {
    setTitle(val);
    if (!handleTouched) {
      setHandle(
        val
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "")
      );
    }
  };

  const toggleCategory = (catId: string) => {
    setSelectedCategoryIds((prev) =>
      prev.includes(catId) ? prev.filter((x) => x !== catId) : [...prev, catId]
    );
  };

  const toggleDietary = (tag: string) => {
    setDietaryTags((prev) =>
      prev.includes(tag) ? prev.filter((x) => x !== tag) : [...prev, tag]
    );
  };

  const handleUploadFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setUploadingImg(true);
    try {
      const uploaded: string[] = [];
      for (const f of files) {
        const url = await uploadMediaFile(f, "products");
        uploaded.push(url);
      }
      setGalleryUrls((prev) => [...prev, ...uploaded]);
      if (!thumbnail && uploaded[0]) setThumbnail(uploaded[0]);
      toast.success(`Uploaded ${uploaded.length} image(s).`);
    } catch (err: any) {
      toast.error(err?.message || "Image upload failed");
    } finally {
      setUploadingImg(false);
      e.target.value = "";
    }
  };

  const addExternalUrl = () => {
    const u = externalUrl.trim();
    if (!u) return;
    setGalleryUrls((prev) => (prev.includes(u) ? prev : [...prev, u]));
    if (!thumbnail) setThumbnail(u);
    setExternalUrl("");
  };

  const removeGalleryUrl = (url: string) => {
    setGalleryUrls((prev) => {
      const next = prev.filter((u) => u !== url);
      if (thumbnail === url) setThumbnail(next[0] || "");
      return next;
    });
  };

  const updateVariant = (idx: number, patch: Partial<PackVariantDraft>) => {
    setVariants((prev) => prev.map((v, i) => (i === idx ? { ...v, ...patch } : v)));
  };

  const removeVariant = (idx: number) => {
    if (variants.length <= 1) {
      toast.error("At least one pack option is required.");
      return;
    }
    const target = variants[idx];
    if (target && !target.isNew) {
      setRemovedVariantIds((prev) => [...prev, target.id]);
    }
    setVariants((prev) => prev.filter((_, i) => i !== idx));
  };

  const readiness = useMemo(
    () =>
      evaluateListingReadiness({
        title,
        variants,
        thumbnail,
        galleryUrls,
        selectedCategoryIds,
        description,
        storeId: identity?.storeId,
      }),
    [title, variants, thumbnail, galleryUrls, selectedCategoryIds, description, identity]
  );

  const previewPrice = useMemo(() => {
    const nums = variants
      .map((v) => parseFloat(v.priceGbp))
      .filter((n) => Number.isFinite(n) && n > 0);
    if (nums.length === 0) return null;
    return Math.min(...nums);
  }, [variants]);

  const handleSave = async (targetStatus: "draft" | "published") => {
    if (!identity?.storeId) {
      toast.error("No UK shop linked to your account.");
      return;
    }
    if (!title.trim()) {
      toast.error("Please enter a product title.");
      return;
    }
    let finalStatus = targetStatus;
    if (targetStatus === "published" && !readiness.hasPrice) {
      finalStatus = "draft";
      toast.warning("Saved as Draft — add a GBP (£) price greater than £0.00 to publish live.");
    }

    setSaving(true);
    try {
      const nowIso = new Date().toISOString();
      const prodId = isNew ? generateMedusaId("prod") : id!;
      const cleanHandle =
        (handle || title)
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "") +
        (isNew ? `-${Math.random().toString(36).slice(2, 6)}` : "");

      const primaryThumb = thumbnail.trim() || galleryUrls[0] || null;
      const productMetadata = {
        storage_type: storageType,
        is_perishable: storageType !== "ambient",
        pack_size: packSize.trim(),
        brand: brand.trim(),
        allergens: allergens.trim(),
        shelf_life: shelfLife.trim(),
        dietary_tags: dietaryTags,
      };

      const productPayload = {
        title: title.trim(),
        subtitle: subtitle.trim() || null,
        handle: isNew ? cleanHandle : handle.trim() || cleanHandle,
        description: description.trim() || null,
        status: finalStatus,
        thumbnail: primaryThumb,
        store_id: identity.storeId,
        collection_id: collectionId || null,
        origin_country: originCountry || "NG",
        weight: weightGrams ? Math.round(Number(weightGrams)) : null,
        discountable: true,
        metadata: productMetadata,
        updated_at: nowIso,
      };

      if (isNew) {
        const { error: pErr } = await supabase.from("product").insert({
          id: prodId,
          ...productPayload,
          created_at: nowIso,
        });
        if (pErr) throw pErr;
      } else {
        const { error: pErr } = await supabase
          .from("product")
          .update(productPayload)
          .eq("id", prodId);
        if (pErr) throw pErr;
      }

      // Sync categories
      await supabase.from("product_category_product").delete().eq("product_id", prodId);
      if (selectedCategoryIds.length > 0) {
        await supabase.from("product_category_product").insert(
          selectedCategoryIds.map((catId) => ({
            product_id: prodId,
            product_category_id: catId,
          }))
        );
      }

      // Sync gallery images
      const allUrls = Array.from(
        new Set([primaryThumb, ...galleryUrls].filter(Boolean) as string[])
      );
      await supabase.from("product_images").delete().eq("product_id", prodId);
      for (const url of allUrls) {
        const imgId = generateMedusaId("img");
        await supabase.from("image").insert({
          id: imgId,
          url,
          created_at: nowIso,
          updated_at: nowIso,
        });
        await supabase.from("product_images").insert({
          product_id: prodId,
          image_id: imgId,
        });
      }

      // Soft-delete removed variants
      if (removedVariantIds.length > 0) {
        await supabase
          .from("product_variant")
          .update({ deleted_at: nowIso })
          .in("id", removedVariantIds);
      }

      // Upsert variants + GBP money_amount
      for (let i = 0; i < variants.length; i++) {
        const v = variants[i];
        const vPayload = {
          title: v.title.trim() || "Standard Pack",
          product_id: prodId,
          sku: v.sku.trim() || null,
          inventory_quantity: Math.max(0, Math.round(Number(v.inventory_quantity || 0))),
          allow_backorder: Boolean(v.allow_backorder),
          manage_inventory: true,
          variant_rank: i,
          updated_at: nowIso,
        };

        if (v.isNew) {
          const { error: vErr } = await supabase.from("product_variant").insert({
            id: v.id,
            ...vPayload,
            created_at: nowIso,
          });
          if (vErr) throw vErr;
        } else {
          const { error: vErr } = await supabase
            .from("product_variant")
            .update(vPayload)
            .eq("id", v.id);
          if (vErr) throw vErr;
        }

        // Persist GBP price in pence
        const gbpFloat = parseFloat(v.priceGbp);
        if (Number.isFinite(gbpFloat) && gbpFloat >= 0) {
          const pence = Math.round(gbpFloat * 100);
          if (v.priceId) {
            await supabase
              .from("money_amount")
              .update({ amount: pence, currency_code: "gbp", updated_at: nowIso })
              .eq("id", v.priceId);
          } else {
            const maId = generateMedusaId("ma");
            const pvmaId = generateMedusaId("pvma");
            await supabase.from("money_amount").insert({
              id: maId,
              currency_code: "gbp",
              amount: pence,
              created_at: nowIso,
              updated_at: nowIso,
            });
            await supabase.from("product_variant_money_amount").insert({
              id: pvmaId,
              variant_id: v.id,
              money_amount_id: maId,
              created_at: nowIso,
              updated_at: nowIso,
            });
          }
        }
      }

      await ensureProductStorefrontBindings(prodId, identity.storeId);
      setStatus(finalStatus);
      refreshMetrics();

      toast.success(
        finalStatus === "published"
          ? `"${title.trim()}" is published live on Rayvvin UK!`
          : `"${title.trim()}" saved as draft.`
      );
      if (isNew) {
        navigate(`/studio/catalogue/${prodId}`, { replace: true });
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to save listing");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <WorkbenchBackBar to="/studio/catalogue" label="Back to Catalogue" />
        <SkeletonRows rows={6} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <WorkbenchBackBar
        to="/studio/catalogue"
        label="Catalogue"
        meta={
          <>
            <h1 className="font-display text-lg font-bold text-ink truncate max-w-xs sm:max-w-md">
              {isNew ? "New UK Produce Listing" : title || "Edit Product"}
            </h1>
            <StatusPill status={status} />
          </>
        }
        actions={
          <>
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave("draft")}
              className="h-9 px-3.5 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-xs font-semibold text-ink inline-flex items-center gap-1.5"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save Draft</span>
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave("published")}
              className="h-9 px-4 rounded-lg bg-[#09322C] hover:bg-[#10473f] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5" />
              )}
              <span>Publish Live (£)</span>
            </button>
          </>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* ── LEFT 8 COLS: COMPOSER ──────────────────────────────────────── */}
        <div className="lg:col-span-8 space-y-5">
          {/* 1. Core Identity */}
          <HairlineCard title="1. Product Identity & Aisles">
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-ink mb-1">
                    Product Name *
                  </label>
                  <input
                    value={title}
                    onChange={(e) => handleTitleChange(e.target.value)}
                    placeholder="e.g. Nigerian Ijebu Garri (Crispy Yellow)"
                    className="w-full h-10 px-3 rounded-lg bg-canvas border border-line text-sm focus:outline-none focus:border-brand"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">
                    Pack Size / Weight Label
                  </label>
                  <input
                    value={packSize}
                    onChange={(e) => setPackSize(e.target.value)}
                    placeholder="e.g. 2kg Bag or 4L Jerrycan"
                    className="w-full h-10 px-3 rounded-lg bg-canvas border border-line text-sm focus:outline-none focus:border-brand"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">
                    Subtitle / Short Hook
                  </label>
                  <input
                    value={subtitle}
                    onChange={(e) => setSubtitle(e.target.value)}
                    placeholder="e.g. Authentic sun-roasted cassava flakes"
                    className="w-full h-10 px-3 rounded-lg bg-canvas border border-line text-sm focus:outline-none focus:border-brand"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">
                    URL Slug (Handle)
                  </label>
                  <input
                    value={handle}
                    onChange={(e) => {
                      setHandleTouched(true);
                      setHandle(e.target.value);
                    }}
                    placeholder="nigerian-ijebu-garri"
                    className="w-full h-10 px-3 rounded-lg bg-canvas border border-line text-xs font-mono focus:outline-none focus:border-brand"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink mb-1">
                  Description, Preparation &amp; Ingredients
                </label>
                <textarea
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe freshness, provenance, best cooking uses (e.g. eba, soaking, egusi soup), and storage tips for UK households…"
                  className="w-full p-3 rounded-lg bg-canvas border border-line text-sm focus:outline-none focus:border-brand"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink mb-1.5">
                  Rayvvin Shop Aisles
                </label>
                <div className="flex flex-wrap gap-2">
                  {allCategories.map((cat) => {
                    const selected = selectedCategoryIds.includes(cat.id);
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => toggleCategory(cat.id)}
                        className={clsx(
                          "px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors",
                          selected
                            ? "bg-[#09322C] text-white border-[#09322C]"
                            : "bg-canvas text-muted-ink border-line hover:text-ink"
                        )}
                      >
                        {cat.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              {collections.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">
                    Curated Collection (Optional)
                  </label>
                  <select
                    value={collectionId}
                    onChange={(e) => setCollectionId(e.target.value)}
                    className="w-full sm:w-72 h-10 px-3 rounded-lg bg-canvas border border-line text-sm focus:outline-none focus:border-brand"
                  >
                    <option value="">None</option>
                    {collections.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </HairlineCard>

          {/* 2. GBP Pricing & Pack Variants */}
          <HairlineCard
            title="2. GBP (£) Pricing & Pack Options"
            subtitle="All Rayvvin UK prices are entered in Pounds Sterling (£ GBP)."
            action={
              <button
                type="button"
                onClick={() =>
                  setVariants((prev) => [...prev, makeBlankVariant(prev.length + 1)])
                }
                className="h-8 px-3 rounded-lg border border-line bg-canvas hover:border-brand text-xs font-semibold text-ink inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Pack Size
              </button>
            }
          >
            <div className="space-y-3">
              {variants.map((v, idx) => (
                <div
                  key={v.id}
                  className="p-4 rounded-xl bg-canvas border border-line grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
                >
                  <div className="sm:col-span-4">
                    <label className="block text-[11px] font-semibold text-muted-ink mb-1">
                      Pack / Variant Label
                    </label>
                    <input
                      value={v.title}
                      onChange={(e) => updateVariant(idx, { title: e.target.value })}
                      placeholder="e.g. 2kg Bag"
                      className="w-full h-9 px-2.5 rounded-lg bg-surface border border-line text-sm focus:outline-none focus:border-brand"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-semibold text-muted-ink mb-1">
                      Price (£ GBP) *
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-mono font-semibold text-muted-ink">
                        £
                      </span>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={v.priceGbp}
                        onChange={(e) => updateVariant(idx, { priceGbp: e.target.value })}
                        placeholder="5.00"
                        className="w-full h-9 pl-7 pr-2.5 rounded-lg bg-surface border border-line text-sm font-mono font-semibold focus:outline-none focus:border-brand"
                      />
                    </div>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-semibold text-muted-ink mb-1">
                      Stock Qty
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={v.inventory_quantity}
                      onChange={(e) =>
                        updateVariant(idx, {
                          inventory_quantity: parseInt(e.target.value || "0", 10),
                        })
                      }
                      className="w-full h-9 px-2.5 rounded-lg bg-surface border border-line text-sm font-mono focus:outline-none focus:border-brand"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-semibold text-muted-ink mb-1">
                      SKU
                    </label>
                    <input
                      value={v.sku}
                      onChange={(e) => updateVariant(idx, { sku: e.target.value })}
                      className="w-full h-9 px-2.5 rounded-lg bg-surface border border-line text-xs font-mono focus:outline-none focus:border-brand"
                    />
                  </div>
                  <div className="sm:col-span-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() => removeVariant(idx)}
                      className="h-9 w-9 rounded-lg border border-line hover:bg-rose-500/10 hover:text-rose-600 flex items-center justify-center text-muted-ink"
                      title="Remove pack option"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </HairlineCard>

          {/* 3. UK Grocer Produce Handling & Dietary Info */}
          <HairlineCard
            title="3. Cold-Chain Storage, Origin & Dietary Specs"
            subtitle="Helps UK shoppers know if produce ships ambient, chilled, or frozen."
          >
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-ink mb-1.5">
                  Storage &amp; Transit Temperature
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {STORAGE_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setStorageType(opt.value)}
                      className={clsx(
                        "p-3 rounded-lg border text-left transition-colors",
                        storageType === opt.value
                          ? "border-brand bg-surface-subtle"
                          : "border-line bg-canvas hover:border-line-strong"
                      )}
                    >
                      <p className="text-xs font-bold text-ink">{opt.label}</p>
                      <p className="text-[11px] text-muted-ink mt-0.5">{opt.hint}</p>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">
                    Origin / Heritage Country
                  </label>
                  <select
                    value={originCountry}
                    onChange={(e) => setOriginCountry(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg bg-canvas border border-line text-sm focus:outline-none focus:border-brand"
                  >
                    {ORIGIN_COUNTRIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">
                    Shipping Weight (grams)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={weightGrams}
                    onChange={(e) => setWeightGrams(e.target.value)}
                    placeholder="e.g. 2000"
                    className="w-full h-10 px-3 rounded-lg bg-canvas border border-line text-sm font-mono focus:outline-none focus:border-brand"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">
                    Brand / Producer
                  </label>
                  <input
                    value={brand}
                    onChange={(e) => setBrand(e.target.value)}
                    placeholder="e.g. Tropical Sun, Olu Olu, Homemade"
                    className="w-full h-10 px-3 rounded-lg bg-canvas border border-line text-sm focus:outline-none focus:border-brand"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">
                    UK Allergen Advice
                  </label>
                  <input
                    value={allergens}
                    onChange={(e) => setAllergens(e.target.value)}
                    placeholder="e.g. Contains Fish, Crayfish / May contain Nuts"
                    className="w-full h-10 px-3 rounded-lg bg-canvas border border-line text-sm focus:outline-none focus:border-brand"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">
                    Shelf Life / Best Before Guidance
                  </label>
                  <input
                    value={shelfLife}
                    onChange={(e) => setShelfLife(e.target.value)}
                    placeholder="e.g. Keep refrigerated, enjoy within 5 days"
                    className="w-full h-10 px-3 rounded-lg bg-canvas border border-line text-sm focus:outline-none focus:border-brand"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink mb-1.5">
                  Dietary &amp; Produce Labels
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {DIETARY_TAGS.map((tag) => {
                    const active = dietaryTags.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => toggleDietary(tag)}
                        className={clsx(
                          "px-2.5 py-1 rounded-md border text-[11px] font-semibold transition-colors",
                          active
                            ? "bg-brand/12 border-brand text-brand"
                            : "bg-canvas border-line text-muted-ink hover:text-ink"
                        )}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </HairlineCard>

          {/* 4. Media & Produce Photography */}
          <HairlineCard
            title="4. Produce Photography"
            subtitle="Stored cleanly in your Rayvvin media bucket."
            action={
              <button
                type="button"
                onClick={() => setMediaOpen(true)}
                className="h-8 px-3 rounded-lg border border-line bg-canvas hover:border-brand text-xs font-semibold text-ink inline-flex items-center gap-1.5"
              >
                <ImageIcon className="w-3.5 h-3.5" />
                Media Library
              </button>
            }
          >
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row gap-3">
                <label className="flex-1 h-12 px-4 rounded-lg border-2 border-dashed border-line-strong hover:border-brand bg-canvas flex items-center justify-center gap-2 text-xs font-semibold text-ink cursor-pointer transition-colors">
                  {uploadingImg ? (
                    <Loader2 className="w-4 h-4 animate-spin text-brand" />
                  ) : (
                    <Upload className="w-4 h-4 text-brand" />
                  )}
                  <span>{uploadingImg ? "Uploading…" : "Upload product photos"}</span>
                  <input
                    type="file"
                    multiple
                    accept="image/*"
                    onChange={handleUploadFiles}
                    className="hidden"
                    disabled={uploadingImg}
                  />
                </label>
                <div className="flex gap-2 sm:w-80">
                  <input
                    value={externalUrl}
                    onChange={(e) => setExternalUrl(e.target.value)}
                    placeholder="Or paste image URL…"
                    className="flex-1 h-12 px-3 rounded-lg bg-canvas border border-line text-xs focus:outline-none focus:border-brand"
                  />
                  <button
                    type="button"
                    onClick={addExternalUrl}
                    className="h-12 px-3.5 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-xs font-semibold"
                  >
                    Add
                  </button>
                </div>
              </div>

              {galleryUrls.length > 0 && (
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-3">
                  {galleryUrls.map((url) => {
                    const isPrimary = url === thumbnail;
                    return (
                      <div
                        key={url}
                        className={clsx(
                          "relative aspect-square rounded-lg overflow-hidden border group",
                          isPrimary ? "border-brand ring-2 ring-brand/25" : "border-line"
                        )}
                      >
                        <SafePhoto src={url} alt="Product" className="w-full h-full" />
                        <div className="absolute inset-x-1 bottom-1 flex items-center justify-between gap-1">
                          <button
                            type="button"
                            onClick={() => setThumbnail(url)}
                            className={clsx(
                              "px-1.5 py-0.5 rounded text-[10px] font-semibold inline-flex items-center gap-1",
                              isPrimary
                                ? "bg-[#09322C] text-white"
                                : "bg-white/90 text-[#09322C] hover:bg-white"
                            )}
                          >
                            <Star className="w-2.5 h-2.5" />
                            {isPrimary ? "Cover" : "Set"}
                          </button>
                          <button
                            type="button"
                            onClick={() => removeGalleryUrl(url)}
                            className="p-1 rounded bg-white/90 text-rose-600 hover:bg-white"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </HairlineCard>
        </div>

        {/* ── RIGHT 4 COLS: LIVE CUSTOMER PREVIEW & READINESS ────────────── */}
        <div className="lg:col-span-4 space-y-5 lg:sticky lg:top-28">
          <HairlineCard
            title="Live UK Storefront Preview"
            subtitle="How diaspora shoppers see this item on Rayvvin"
          >
            <div className="rounded-xl border border-line overflow-hidden bg-canvas">
              <div className="relative aspect-[4/3] bg-surface-subtle">
                <SafePhoto
                  src={thumbnail || galleryUrls[0]}
                  alt={title || "Produce preview"}
                  className="w-full h-full"
                />
                {storageType !== "ambient" && (
                  <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/95 text-[#09322C] text-[10px] font-bold shadow-sm capitalize">
                    <Snowflake className="w-3 h-3 text-sky-600" />
                    {storageType}
                  </span>
                )}
              </div>
              <div className="p-4 space-y-2">
                <p className="text-[11px] font-semibold text-brand truncate">
                  {identity?.shop?.name || "Your UK Shop"}
                </p>
                <h3 className="font-display text-base font-bold text-ink leading-snug">
                  {title.trim() || "Untitled African Produce Item"}
                </h3>
                {subtitle && (
                  <p className="text-xs text-muted-ink line-clamp-2">{subtitle}</p>
                )}
                {dietaryTags.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {dietaryTags.slice(0, 3).map((t) => (
                      <span
                        key={t}
                        className="px-1.5 py-0.5 rounded bg-surface border border-line text-[10px] font-medium text-muted-ink"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                )}
                <div className="pt-2 border-t border-line flex items-baseline justify-between">
                  <span className="tabular-money text-lg font-bold text-ink">
                    {previewPrice !== null ? `£${previewPrice.toFixed(2)}` : "£—"}
                  </span>
                  <span className="text-[11px] text-muted-ink">
                    {packSize || variants[0]?.title || "Standard"}
                  </span>
                </div>
              </div>
            </div>
          </HairlineCard>

          <HairlineCard
            title="Storefront Readiness"
            action={
              <span className="tabular-money text-xs font-bold text-brand">
                {readiness.score}%
              </span>
            }
          >
            <div className="w-full h-1.5 rounded-full bg-muted overflow-hidden mb-3">
              <div
                className="h-full bg-brand rounded-full transition-all"
                style={{ width: `${readiness.score}%` }}
              />
            </div>
            <div className="space-y-2">
              {readiness.checks.map((c) => (
                <div key={c.id} className="flex items-start gap-2 text-xs">
                  {c.passed ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-brand shrink-0 mt-0.5" />
                  ) : (
                    <Circle
                      className={clsx(
                        "w-3.5 h-3.5 shrink-0 mt-0.5",
                        c.required ? "text-[#D96B27]" : "text-muted-ink"
                      )}
                    />
                  )}
                  <span className={c.passed ? "text-muted-ink" : "text-ink font-medium"}>
                    {c.label}
                    {c.required && !c.passed && (
                      <span className="text-[#D96B27] ml-1">(required)</span>
                    )}
                  </span>
                </div>
              ))}
            </div>
          </HairlineCard>
        </div>
      </div>

      <MediaLibraryDialog
        open={mediaOpen}
        onClose={() => setMediaOpen(false)}
        onSelect={(url) => {
          setGalleryUrls((prev) => (prev.includes(url) ? prev : [...prev, url]));
          if (!thumbnail) setThumbnail(url);
        }}
      />
    </div>
  );
};
