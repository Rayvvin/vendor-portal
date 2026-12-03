import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  CheckCircle2,
  ChevronDown,
  Edit3,
  Eye,
  EyeOff,
  LayoutGrid,
  List,
  Minus,
  Package,
  Plus,
  RefreshCw,
  Snowflake,
  Trash2,
} from "lucide-react";
import clsx from "clsx";
import { toast } from "sonner";
import { supabase } from "../../supabase/SupabaseConfig";
import { useMerchant } from "../context/MerchantContext";
import { formatPence } from "../constants";
import { ensureProductStorefrontBindings } from "../services/api";
import {
  EmptyPanel,
  PageMasthead,
  SafePhoto,
  SearchField,
  SkeletonRows,
  StatusPill,
  UnderlineTabs,
} from "../components/primitives";
import { ProductRecord, ProductVariantSummary } from "../types";

export const CataloguePage: React.FC = () => {
  const { identity, refreshMetrics } = useMerchant();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [categories, setCategories] = useState<Array<{ id: string; name: string }>>([]);

  const [statusTab, setStatusTab] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [view, setView] = useState<"table" | "grid">("table");
  const [syncingChannels, setSyncingChannels] = useState(false);
  const [expandedStockId, setExpandedStockId] = useState<string | null>(null);

  const loadCatalogue = useCallback(async () => {
    if (!identity?.storeId) {
      setProducts([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [pRes, catRes] = await Promise.all([
        supabase
          .from("product")
          .select("*")
          .eq("store_id", identity.storeId)
          .is("deleted_at", null)
          .order("created_at", { ascending: false })
          .limit(200),
        supabase.from("product_category").select("id, name").order("name"),
      ]);

      setCategories((catRes.data || []) as Array<{ id: string; name: string }>);
      const rawProducts = (pRes.data || []) as ProductRecord[];

      if (rawProducts.length > 0) {
        const pIds = rawProducts.map((p) => p.id);
        const [varRes, pCatRes, pScRes] = await Promise.all([
          supabase
            .from("product_variant")
            .select("id, title, product_id, sku, inventory_quantity")
            .is("deleted_at", null)
            .in("product_id", pIds),
          supabase
            .from("product_category_product")
            .select("product_id, product_category_id")
            .in("product_id", pIds),
          supabase
            .from("product_sales_channel")
            .select("product_id")
            .in("product_id", pIds),
        ]);

        const variants = varRes.data || [];
        const vIds = variants.map((v: any) => v.id);
        const priceByVariant: Record<
          string,
          Array<{ id?: string; currency_code: string; amount: number }>
        > = {};

        if (vIds.length > 0) {
          const { data: joinRows } = await supabase
            .from("product_variant_money_amount")
            .select("variant_id, money_amount_id")
            .is("deleted_at", null)
            .in("variant_id", vIds);

          const maIds = Array.from(
            new Set((joinRows || []).map((j: any) => j.money_amount_id).filter(Boolean))
          );

          if (maIds.length > 0) {
            const { data: maRows } = await supabase
              .from("money_amount")
              .select("id, currency_code, amount")
              .is("deleted_at", null)
              .in("id", maIds);

            const maLookup: Record<string, any> = {};
            (maRows || []).forEach((m: any) => {
              maLookup[m.id] = m;
            });

            (joinRows || []).forEach((j: any) => {
              const m = maLookup[j.money_amount_id];
              if (!m) return;
              if (!priceByVariant[j.variant_id]) priceByVariant[j.variant_id] = [];
              if (!priceByVariant[j.variant_id].some((x) => x.id === m.id)) {
                priceByVariant[j.variant_id].push({
                  id: m.id,
                  currency_code: m.currency_code,
                  amount: Number(m.amount || 0),
                });
              }
            });
          }
        }

        const catLookup: Record<string, string> = {};
        (catRes.data || []).forEach((c: any) => {
          catLookup[c.id] = c.name;
        });

        const scSet = new Set((pScRes.data || []).map((r: any) => r.product_id));
        const varsByProd: Record<string, ProductVariantSummary[]> = {};
        variants.forEach((v: any) => {
          if (!varsByProd[v.product_id]) varsByProd[v.product_id] = [];
          varsByProd[v.product_id].push({
            id: v.id,
            title: v.title || "Standard",
            sku: v.sku,
            inventory_quantity: Number(v.inventory_quantity || 0),
            prices: priceByVariant[v.id] || [],
          });
        });

        const catsByProd: Record<string, Array<{ id: string; name: string }>> = {};
        (pCatRes.data || []).forEach((pc: any) => {
          if (!catsByProd[pc.product_id]) catsByProd[pc.product_id] = [];
          if (catLookup[pc.product_category_id]) {
            catsByProd[pc.product_id].push({
              id: pc.product_category_id,
              name: catLookup[pc.product_category_id],
            });
          }
        });

        rawProducts.forEach((p) => {
          p.variants = varsByProd[p.id] || [];
          p.categories = catsByProd[p.id] || [];
          p.has_sales_channel = scSet.has(p.id);
        });
      }

      setProducts(rawProducts);
    } catch (err: any) {
      toast.error(err?.message || "Failed to load catalogue");
    } finally {
      setLoading(false);
    }
  }, [identity]);

  useEffect(() => {
    loadCatalogue();
  }, [loadCatalogue]);

  const getPrimaryPrice = (p: ProductRecord) => {
    const allPrices = (p.variants || []).flatMap((v) => v.prices || []);
    const gbp = allPrices.find((pr) => pr.currency_code?.toLowerCase() === "gbp" && pr.amount > 0);
    if (gbp) return gbp;
    return allPrices.find((pr) => pr.amount > 0) || null;
  };

  const getTotalStock = (p: ProductRecord) =>
    (p.variants || []).reduce((acc, v) => acc + Number(v.inventory_quantity || 0), 0);

  const handleAdjustStock = async (
    e: React.MouseEvent,
    p: ProductRecord,
    delta: number,
    variantId?: string
  ) => {
    e.stopPropagation();
    const targetVar = variantId
      ? p.variants?.find((v) => v.id === variantId)
      : p.variants?.[0];
    if (!targetVar) return;
    const nextQty = Math.max(0, Number(targetVar.inventory_quantity || 0) + delta);
    // Optimistic update
    setProducts((prev) =>
      prev.map((item) =>
        item.id === p.id
          ? {
              ...item,
              variants: (item.variants || []).map((v) =>
                v.id === targetVar.id ? { ...v, inventory_quantity: nextQty } : v
              ),
            }
          : item
      )
    );
    const { error } = await supabase
      .from("product_variant")
      .update({ inventory_quantity: nextQty, updated_at: new Date().toISOString() })
      .eq("id", targetVar.id);
    if (error) {
      toast.error("Could not update stock");
      loadCatalogue();
    } else {
      refreshMetrics();
    }
  };

  const handleTogglePublish = async (e: React.MouseEvent, p: ProductRecord) => {
    e.stopPropagation();
    const nextStatus = p.status === "published" ? "draft" : "published";
    if (nextStatus === "published" && !getPrimaryPrice(p)) {
      toast.error(`Add a GBP (£) price to "${p.title}" before publishing live.`);
      return;
    }
    try {
      const { error } = await supabase
        .from("product")
        .update({ status: nextStatus, updated_at: new Date().toISOString() })
        .eq("id", p.id);
      if (error) throw error;
      if (nextStatus === "published") {
        await ensureProductStorefrontBindings(p.id, p.store_id);
      }
      toast.success(
        nextStatus === "published" ? `"${p.title}" is now live on Rayvvin UK.` : `"${p.title}" moved to draft.`
      );
      loadCatalogue();
      refreshMetrics();
    } catch (err: any) {
      toast.error(err?.message || "Status update failed");
    }
  };

  const handleDelete = async (e: React.MouseEvent, p: ProductRecord) => {
    e.stopPropagation();
    if (!window.confirm(`Archive and remove "${p.title}" from your shop catalogue?`)) return;
    try {
      const { error } = await supabase
        .from("product")
        .update({ deleted_at: new Date().toISOString(), status: "draft" })
        .eq("id", p.id);
      if (error) throw error;
      toast.success(`Removed "${p.title}".`);
      loadCatalogue();
      refreshMetrics();
    } catch (err: any) {
      toast.error(err?.message || "Could not remove product");
    }
  };

  const unlinkedCount = useMemo(
    () => products.filter((p) => !p.has_sales_channel).length,
    [products]
  );

  const handleRepairChannels = async () => {
    setSyncingChannels(true);
    try {
      const targets = products.filter((p) => !p.has_sales_channel);
      for (const p of targets) {
        await ensureProductStorefrontBindings(p.id, p.store_id);
      }
      toast.success(`Synced ${targets.length} listing(s) to the Rayvvin UK storefront channel.`);
      loadCatalogue();
    } finally {
      setSyncingChannels(false);
    }
  };

  const filtered = useMemo(() => {
    return products.filter((p) => {
      if (statusTab === "published" && p.status !== "published") return false;
      if (statusTab === "draft" && p.status !== "draft") return false;
      if (statusTab === "low_stock" && getTotalStock(p) > 5) return false;
      if (
        categoryFilter !== "all" &&
        !(p.categories || []).some((c) => c.id === categoryFilter)
      ) {
        return false;
      }
      if (query.trim()) {
        const q = query.toLowerCase();
        const skuMatch = (p.variants || []).some((v) =>
          (v.sku || "").toLowerCase().includes(q)
        );
        return (
          p.title.toLowerCase().includes(q) ||
          (p.handle || "").toLowerCase().includes(q) ||
          skuMatch
        );
      }
      return true;
    });
  }, [products, statusTab, categoryFilter, query]);

  return (
    <div className="space-y-5">
      <PageMasthead
        eyebrow="UK Produce & Grocer Inventory"
        title="Shop Catalogue"
        subtitle="Manage your GBP (£) prices, pack weights, ambient/chilled/frozen tags, and live stock counts."
        actions={
          <>
            {unlinkedCount > 0 && (
              <button
                type="button"
                disabled={syncingChannels}
                onClick={handleRepairChannels}
                className="h-9 px-3 rounded-lg border border-[#D96B27]/40 bg-[#D96B27]/10 text-[#A84812] dark:text-orange-300 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Sync {unlinkedCount} to Storefront</span>
              </button>
            )}
            <button
              type="button"
              onClick={loadCatalogue}
              className="h-9 px-3 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <RefreshCw className={clsx("w-3.5 h-3.5", loading && "animate-spin")} />
              <span>Refresh</span>
            </button>
            <Link
              to="/studio/catalogue/new"
              className="h-9 px-4 rounded-lg bg-[#09322C] hover:bg-[#10473f] text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Product</span>
            </Link>
          </>
        }
      />

      {/* Filter & View Bar */}
      <div className="space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <UnderlineTabs
            active={statusTab}
            onChange={setStatusTab}
            tabs={[
              { id: "all", label: "All Items", count: products.length },
              {
                id: "published",
                label: "Live",
                count: products.filter((p) => p.status === "published").length,
              },
              {
                id: "draft",
                label: "Drafts",
                count: products.filter((p) => p.status === "draft").length,
              },
              {
                id: "low_stock",
                label: "Low Stock",
                count: products.filter((p) => getTotalStock(p) <= 5).length,
              },
            ]}
          />

          <div className="flex items-center gap-2">
            <SearchField
              value={query}
              onChange={setQuery}
              placeholder="Search garri, palm oil, SKU…"
              className="w-full md:w-64"
            />
            <div className="inline-flex rounded-lg border border-line bg-surface p-0.5 shrink-0">
              <button
                type="button"
                onClick={() => setView("table")}
                className={clsx(
                  "p-1.5 rounded-md",
                  view === "table" ? "bg-[#09322C] text-white" : "text-muted-ink hover:text-ink"
                )}
                aria-label="Table view"
              >
                <List className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setView("grid")}
                className={clsx(
                  "p-1.5 rounded-md",
                  view === "grid" ? "bg-[#09322C] text-white" : "text-muted-ink hover:text-ink"
                )}
                aria-label="Grid view"
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Rayvvin Aisles / Category Pills */}
        {categories.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 studio-scroll">
            <button
              type="button"
              onClick={() => setCategoryFilter("all")}
              className={clsx(
                "px-3 py-1 rounded-md text-xs font-semibold border whitespace-nowrap transition-colors",
                categoryFilter === "all"
                  ? "bg-[#09322C] text-white border-[#09322C]"
                  : "bg-surface text-muted-ink border-line hover:text-ink"
              )}
            >
              All Aisles
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategoryFilter(cat.id)}
                className={clsx(
                  "px-3 py-1 rounded-md text-xs font-semibold border whitespace-nowrap transition-colors",
                  categoryFilter === cat.id
                    ? "bg-[#09322C] text-white border-[#09322C]"
                    : "bg-surface text-muted-ink border-line hover:text-ink"
                )}
              >
                {cat.name}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Catalogue Content */}
      {loading ? (
        <SkeletonRows rows={6} />
      ) : filtered.length === 0 ? (
        <EmptyPanel
          icon={Package}
          title="No matching listings"
          description="Add your first authentic African produce, pantry staple, or grocery item priced in GBP (£)."
          action={
            <Link
              to="/studio/catalogue/new"
              className="h-9 px-4 rounded-lg bg-[#09322C] text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              Add First Product
            </Link>
          }
        />
      ) : view === "table" ? (
        <>
          {/* Mobile Stacked Catalogue Cards */}
          <div className="md:hidden space-y-3">
            {filtered.map((p) => {
              const pr = getPrimaryPrice(p);
              const totalStock = getTotalStock(p);
              const storage = p.metadata?.storage_type;
              return (
                <div
                  key={p.id}
                  onClick={() => navigate(`/studio/catalogue/${p.id}`)}
                  className="bg-surface border border-line rounded-xl p-3.5 shadow-hairline space-y-3 cursor-pointer active:bg-surface-subtle/50 transition-colors"
                >
                  <div className="flex items-start gap-3">
                    <SafePhoto
                      src={p.thumbnail}
                      alt={p.title}
                      className="w-14 h-14 rounded-lg border border-line shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-bold text-ink line-clamp-2 leading-snug">
                          {p.title}
                        </p>
                        <StatusPill status={p.status} />
                      </div>
                      <p className="text-[11px] text-muted-ink truncate mt-0.5">
                        {(p.categories || []).map((c) => c.name).join(" · ") || "Uncategorised"}
                        {p.metadata?.pack_size ? ` · ${p.metadata.pack_size}` : ""}
                      </p>
                      <div className="flex items-center gap-2 mt-1.5">
                        {pr ? (
                          <span className="tabular-money text-sm font-bold text-ink">
                            {formatPence(pr.amount, pr.currency_code)}
                          </span>
                        ) : (
                          <span className="text-xs text-[#D96B27] font-semibold">No GBP price</span>
                        )}
                        {storage && storage !== "ambient" && <StatusPill status={storage} />}
                      </div>
                    </div>
                  </div>

                  <div
                    className="flex items-center justify-between gap-2 pt-2.5 border-t border-line"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {(p.variants || []).length === 1 ? (
                      <div className="inline-flex items-center rounded-lg border border-line bg-canvas h-8">
                        <button
                          type="button"
                          onClick={(e) => handleAdjustStock(e, p, -1)}
                          className="w-8 h-full flex items-center justify-center text-muted-ink hover:text-ink"
                          aria-label="Decrease stock"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span
                          className={clsx(
                            "tabular-money text-xs font-bold px-2.5 min-w-[36px] text-center",
                            totalStock <= 5 ? "text-[#D96B27]" : "text-ink"
                          )}
                        >
                          {totalStock}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => handleAdjustStock(e, p, 1)}
                          className="w-8 h-full flex items-center justify-center text-muted-ink hover:text-ink"
                          aria-label="Increase stock"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (p.variants || []).length > 1 ? (
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedStockId((cur) => (cur === p.id ? null : p.id))
                        }
                        className="inline-flex items-center gap-2 rounded-lg border border-line bg-canvas h-8 px-2.5 hover:border-line-strong transition-colors"
                      >
                        <span
                          className={clsx(
                            "tabular-money text-xs font-bold",
                            totalStock <= 5 ? "text-[#D96B27]" : "text-ink"
                          )}
                        >
                          {totalStock}
                        </span>
                        <span className="text-[11px] text-muted-ink font-medium">
                          {(p.variants || []).length} packs
                        </span>
                        <ChevronDown
                          className={clsx(
                            "w-3.5 h-3.5 text-muted-ink transition-transform",
                            expandedStockId === p.id && "rotate-180"
                          )}
                        />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => navigate(`/studio/catalogue/${p.id}`)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-line bg-canvas h-8 px-2.5 text-[11px] font-semibold text-muted-ink hover:text-ink"
                      >
                        0 · Add pack
                      </button>
                    )}

                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={(e) => handleTogglePublish(e, p)}
                        title={p.status === "published" ? "Move to draft" : "Publish live"}
                        className="w-8 h-8 rounded-lg border border-line flex items-center justify-center text-muted-ink hover:text-ink"
                      >
                        {p.status === "published" ? (
                          <EyeOff className="w-3.5 h-3.5" />
                        ) : (
                          <Eye className="w-3.5 h-3.5 text-brand" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate(`/studio/catalogue/${p.id}`)}
                        title="Edit listing"
                        className="w-8 h-8 rounded-lg border border-line flex items-center justify-center text-muted-ink hover:text-ink"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => handleDelete(e, p)}
                        title="Remove listing"
                        className="w-8 h-8 rounded-lg border border-line flex items-center justify-center text-muted-ink hover:text-rose-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {expandedStockId === p.id && (p.variants || []).length > 1 && (
                    <div
                      className="pt-2.5 border-t border-line space-y-2"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {(p.variants || []).map((v) => {
                        const qty = Number(v.inventory_quantity || 0);
                        return (
                          <div
                            key={v.id}
                            className="flex items-center justify-between gap-2 bg-canvas/80 rounded-lg px-2.5 py-1.5"
                          >
                            <span className="text-xs font-medium text-ink truncate">
                              {v.title || "Standard Pack"}
                            </span>
                            <div className="inline-flex items-center rounded-md border border-line bg-surface h-7 shrink-0">
                              <button
                                type="button"
                                onClick={(e) => handleAdjustStock(e, p, -1, v.id)}
                                className="w-7 h-full flex items-center justify-center text-muted-ink hover:text-ink"
                                aria-label={`Decrease ${v.title} stock`}
                              >
                                <Minus className="w-3 h-3" />
                              </button>
                              <span
                                className={clsx(
                                  "tabular-money text-xs font-bold px-2 min-w-[32px] text-center",
                                  qty <= 5 ? "text-[#D96B27]" : "text-ink"
                                )}
                              >
                                {qty}
                              </span>
                              <button
                                type="button"
                                onClick={(e) => handleAdjustStock(e, p, 1, v.id)}
                                className="w-7 h-full flex items-center justify-center text-muted-ink hover:text-ink"
                                aria-label={`Increase ${v.title} stock`}
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block bg-surface border border-line rounded-xl overflow-hidden shadow-hairline">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-line bg-surface-subtle/60 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-ink">
                    <th className="py-3 px-4">Product</th>
                    <th className="py-3 px-4">Aisle &amp; Storage</th>
                    <th className="py-3 px-4">GBP Price</th>
                    <th className="py-3 px-4">Quick Stock</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line text-sm">
                  {filtered.map((p) => {
                    const pr = getPrimaryPrice(p);
                    const totalStock = getTotalStock(p);
                    const storage = p.metadata?.storage_type;
                    const variantList = p.variants || [];
                    const isStockExpanded = expandedStockId === p.id && variantList.length > 1;
                    return (
                      <React.Fragment key={p.id}>
                        <tr
                          onClick={() => navigate(`/studio/catalogue/${p.id}`)}
                          className="hover:bg-surface-subtle/50 cursor-pointer transition-colors"
                        >
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-3 min-w-[220px]">
                              <SafePhoto
                                src={p.thumbnail}
                                alt={p.title}
                                className="w-11 h-11 rounded-lg border border-line"
                              />
                              <div className="min-w-0">
                                <p className="text-xs sm:text-sm font-semibold text-ink truncate max-w-[260px]">
                                  {p.title}
                                </p>
                                <p className="text-[11px] text-muted-ink truncate">
                                  {variantList.length} pack option(s)
                                  {p.metadata?.pack_size ? ` · ${p.metadata.pack_size}` : ""}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {(p.categories || []).slice(0, 2).map((c) => (
                                <span
                                  key={c.id}
                                  className="px-2 py-0.5 rounded bg-muted text-ink text-[11px] font-medium"
                                >
                                  {c.name}
                                </span>
                              ))}
                              {storage && storage !== "ambient" && (
                                <StatusPill status={storage} />
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            {pr ? (
                              <span className="tabular-money text-sm font-semibold text-ink">
                                {formatPence(pr.amount, pr.currency_code)}
                              </span>
                            ) : (
                              <span className="text-xs text-[#D96B27] font-semibold">
                                No GBP price
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4" onClick={(e) => e.stopPropagation()}>
                            {variantList.length === 1 ? (
                              <div className="inline-flex items-center justify-between w-[112px] h-[30px] rounded-lg border border-line bg-canvas">
                                <button
                                  type="button"
                                  onClick={(e) => handleAdjustStock(e, p, -1)}
                                  className="w-7 h-full flex items-center justify-center text-muted-ink hover:text-ink"
                                  aria-label="Decrease stock"
                                >
                                  <Minus className="w-3 h-3" />
                                </button>
                                <span
                                  className={clsx(
                                    "tabular-money text-xs font-semibold px-1 text-center",
                                    totalStock <= 5 ? "text-[#D96B27]" : "text-ink"
                                  )}
                                >
                                  {totalStock}
                                </span>
                                <button
                                  type="button"
                                  onClick={(e) => handleAdjustStock(e, p, 1)}
                                  className="w-7 h-full flex items-center justify-center text-muted-ink hover:text-ink"
                                  aria-label="Increase stock"
                                >
                                  <Plus className="w-3 h-3" />
                                </button>
                              </div>
                            ) : variantList.length > 1 ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedStockId((cur) => (cur === p.id ? null : p.id))
                                }
                                title="Adjust stock for each pack option"
                                className={clsx(
                                  "inline-flex items-center justify-between w-[112px] h-[30px] px-2.5 rounded-lg border bg-canvas transition-colors",
                                  isStockExpanded
                                    ? "border-[#09322C] ring-1 ring-[#09322C]/20"
                                    : "border-line hover:border-line-strong"
                                )}
                              >
                                <span
                                  className={clsx(
                                    "tabular-money text-xs font-semibold",
                                    totalStock <= 5 ? "text-[#D96B27]" : "text-ink"
                                  )}
                                >
                                  {totalStock}
                                </span>
                                <span className="inline-flex items-center gap-0.5 text-[10.5px] font-medium text-muted-ink">
                                  {variantList.length} packs
                                  <ChevronDown
                                    className={clsx(
                                      "w-3 h-3 transition-transform",
                                      isStockExpanded && "rotate-180"
                                    )}
                                  />
                                </span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => navigate(`/studio/catalogue/${p.id}`)}
                                className="inline-flex items-center justify-center w-[112px] h-[30px] px-2 rounded-lg border border-dashed border-line bg-canvas text-[11px] font-semibold text-muted-ink hover:text-ink"
                              >
                                0 · Add pack
                              </button>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            <StatusPill status={p.status} />
                          </td>
                          <td className="py-3 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={(e) => handleTogglePublish(e, p)}
                                title={p.status === "published" ? "Move to draft" : "Publish live"}
                                className="p-1.5 rounded-md border border-line hover:bg-surface-subtle text-muted-ink hover:text-ink"
                              >
                                {p.status === "published" ? (
                                  <EyeOff className="w-3.5 h-3.5" />
                                ) : (
                                  <Eye className="w-3.5 h-3.5 text-brand" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => navigate(`/studio/catalogue/${p.id}`)}
                                title="Edit listing"
                                className="p-1.5 rounded-md border border-line hover:bg-surface-subtle text-muted-ink hover:text-ink"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => handleDelete(e, p)}
                                title="Remove listing"
                                className="p-1.5 rounded-md border border-line hover:bg-rose-500/10 text-muted-ink hover:text-rose-600"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                        {isStockExpanded && (
                          <tr className="bg-surface-subtle/50">
                            <td colSpan={6} className="px-4 py-3">
                              <div className="flex flex-wrap items-center gap-2.5 pl-14">
                                <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-ink mr-1">
                                  Pack Stock:
                                </span>
                                {variantList.map((v) => {
                                  const qty = Number(v.inventory_quantity || 0);
                                  return (
                                    <div
                                      key={v.id}
                                      className="inline-flex items-center gap-2.5 pl-3 pr-1.5 py-1 rounded-lg border border-line bg-surface shadow-hairline"
                                    >
                                      <span className="text-xs font-semibold text-ink">
                                        {v.title || "Standard Pack"}
                                      </span>
                                      <div className="inline-flex items-center rounded-md border border-line bg-canvas h-7">
                                        <button
                                          type="button"
                                          onClick={(e) => handleAdjustStock(e, p, -1, v.id)}
                                          className="w-6 h-full flex items-center justify-center text-muted-ink hover:text-ink"
                                          aria-label={`Decrease ${v.title} stock`}
                                        >
                                          <Minus className="w-3 h-3" />
                                        </button>
                                        <span
                                          className={clsx(
                                            "tabular-money text-xs font-semibold px-2 min-w-[30px] text-center",
                                            qty <= 5 ? "text-[#D96B27]" : "text-ink"
                                          )}
                                        >
                                          {qty}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={(e) => handleAdjustStock(e, p, 1, v.id)}
                                          className="w-6 h-full flex items-center justify-center text-muted-ink hover:text-ink"
                                          aria-label={`Increase ${v.title} stock`}
                                        >
                                          <Plus className="w-3 h-3" />
                                        </button>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4">
          {filtered.map((p) => {
            const pr = getPrimaryPrice(p);
            const stock = getTotalStock(p);
            return (
              <div
                key={p.id}
                onClick={() => navigate(`/studio/catalogue/${p.id}`)}
                className="group bg-surface border border-line hover:border-line-strong rounded-xl overflow-hidden cursor-pointer shadow-hairline flex flex-col transition-all"
              >
                <div className="relative aspect-[4/3] bg-surface-subtle overflow-hidden">
                  <SafePhoto
                    src={p.thumbnail}
                    alt={p.title}
                    className="w-full h-full group-hover:scale-[1.03] transition-transform duration-300"
                  />
                  <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                    <StatusPill status={p.status} />
                    {p.metadata?.storage_type && p.metadata.storage_type !== "ambient" && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/90 text-[#09322C] text-[10px] font-semibold shadow-sm">
                        <Snowflake className="w-3 h-3 text-sky-600" />
                        {p.metadata.storage_type}
                      </span>
                    )}
                  </div>
                </div>
                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-ink line-clamp-2 leading-snug">
                      {p.title}
                    </p>
                    <p className="text-[11px] text-muted-ink mt-1">
                      {(p.categories || []).map((c) => c.name).join(" · ") || "Uncategorised"}
                    </p>
                  </div>
                  <div className="flex items-center justify-between pt-2.5 border-t border-line">
                    <span className="tabular-money text-sm font-bold text-ink">
                      {pr ? formatPence(pr.amount, pr.currency_code) : "Unpriced"}
                    </span>
                    <span
                      className={clsx(
                        "tabular-money text-[11px] font-semibold",
                        stock <= 5 ? "text-[#D96B27]" : "text-muted-ink"
                      )}
                    >
                      {stock} in stock
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
