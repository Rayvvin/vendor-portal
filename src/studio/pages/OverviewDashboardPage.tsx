import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Circle,
  Package,
  Plus,
  PoundSterling,
  RefreshCw,
  ShoppingBag,
  Store,
  Truck,
} from "lucide-react";
import clsx from "clsx";
import { toast } from "sonner";
import { supabase } from "../../supabase/SupabaseConfig";
import { useMerchant } from "../context/MerchantContext";
import {
  formatPence,
  formatPounds,
  formatShopLocation,
  formatUkDate,
} from "../constants";
import {
  HairlineCard,
  MetricTile,
  PageMasthead,
  SafePhoto,
  SkeletonRows,
  StatusPill,
} from "../components/primitives";
import { OrderRecord } from "../types";

interface LowStockRow {
  variantId: string;
  productId: string;
  productTitle: string;
  variantTitle: string;
  thumbnail?: string | null;
  quantity: number;
}

export const OverviewDashboardPage: React.FC = () => {
  const { identity, refreshMetrics } = useMerchant();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [range, setRange] = useState<"7d" | "30d" | "90d" | "all">("30d");
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [productCount, setProductCount] = useState(0);
  const [publishedCount, setPublishedCount] = useState(0);
  const [lowStock, setLowStock] = useState<LowStockRow[]>([]);
  const [gbpBalance, setGbpBalance] = useState(0);
  const [hasUkBank, setHasUkBank] = useState(false);
  const [restockingId, setRestockingId] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    if (!identity) return;
    setLoading(true);
    try {
      const storeId = identity.storeId;
      const userId = identity.medusaUserId || identity.authUserId;

      if (!storeId) {
        setOrders([]);
        setProductCount(0);
        setPublishedCount(0);
        setLowStock([]);
        setLoading(false);
        return;
      }

      const [ordRes, prodRes, bankRes] = await Promise.all([
        supabase
          .from("order")
          .select("*")
          .eq("store_id", storeId)
          .order("created_at", { ascending: false })
          .limit(150),
        supabase
          .from("product")
          .select("id, title, status, thumbnail")
          .eq("store_id", storeId)
          .is("deleted_at", null)
          .limit(200),
        supabase
          .from("vendor_bank_account")
          .select("id, is_verified")
          .or(`user_id.eq.${userId},store_id.eq.${storeId}`)
          .limit(1),
      ]);

      setHasUkBank(Boolean(bankRes.data && bankRes.data.length > 0));

      // Hydrate order totals from payment, line_item (order_id or cart_id), and PayHelp metadata
      const rawOrders = (ordRes.data || []) as OrderRecord[];
      if (rawOrders.length > 0) {
        const orderIds = rawOrders.map((o) => o.id);
        const cartIds = Array.from(
          new Set(
            rawOrders
              .map((o: any) => o.cart_id || o.metadata?.cart_id)
              .filter(Boolean) as string[]
          )
        );
        const [itemsRes, cartItemsRes, payRes] = await Promise.all([
          supabase.from("line_item").select("order_id, unit_price, quantity").in("order_id", orderIds),
          cartIds.length > 0
            ? supabase.from("line_item").select("cart_id, unit_price, quantity").in("cart_id", cartIds)
            : Promise.resolve({ data: [] }),
          supabase.from("payment").select("order_id, amount").in("order_id", orderIds),
        ]);

        const sums: Record<string, { amt: number; cnt: number }> = {};
        (itemsRes.data || []).forEach((li: any) => {
          if (!sums[li.order_id]) sums[li.order_id] = { amt: 0, cnt: 0 };
          sums[li.order_id].amt += Number(li.unit_price || 0) * Number(li.quantity || 1);
          sums[li.order_id].cnt += Number(li.quantity || 1);
        });
        const cartSums: Record<string, { amt: number; cnt: number }> = {};
        (cartItemsRes.data || []).forEach((li: any) => {
          if (!cartSums[li.cart_id]) cartSums[li.cart_id] = { amt: 0, cnt: 0 };
          cartSums[li.cart_id].amt += Number(li.unit_price || 0) * Number(li.quantity || 1);
          cartSums[li.cart_id].cnt += Number(li.quantity || 1);
        });
        const payMap: Record<string, number> = {};
        (payRes.data || []).forEach((p: any) => {
          if (p.order_id && Number(p.amount || 0) > 0 && !payMap[p.order_id]) {
            payMap[p.order_id] = Number(p.amount);
          }
        });

        rawOrders.forEach((o: any) => {
          const cid = o.cart_id || o.metadata?.cart_id;
          const liAmt = sums[o.id]?.amt || (cid ? cartSums[cid]?.amt || 0 : 0);
          const metaGbpPence =
            o.metadata?.amount_gbp != null
              ? Math.round(Number(o.metadata.amount_gbp) * 100)
              : o.metadata?.amount_usd != null
              ? Math.round((Number(o.metadata.amount_usd) / 1.3) * 100)
              : 0;
          o.total_amount = payMap[o.id] || liAmt || metaGbpPence;
          o.items_count = sums[o.id]?.cnt || (cid ? cartSums[cid]?.cnt || 0 : 0) || (o.total_amount > 0 ? 1 : 0);
        });
      }
      setOrders(rawOrders);

      // Products + low stock variants
      const prodRows = prodRes.data || [];
      setProductCount(prodRows.length);
      setPublishedCount(prodRows.filter((p: any) => p.status === "published").length);

      if (prodRows.length > 0) {
        const prodMap: Record<string, { title: string; thumbnail?: string | null }> = {};
        prodRows.forEach((p: any) => {
          prodMap[p.id] = { title: p.title, thumbnail: p.thumbnail };
        });
        const { data: vRows } = await supabase
          .from("product_variant")
          .select("id, product_id, title, inventory_quantity")
          .in(
            "product_id",
            prodRows.map((p: any) => p.id)
          )
          .is("deleted_at", null)
          .lte("inventory_quantity", 5)
          .order("inventory_quantity", { ascending: true })
          .limit(10);

        setLowStock(
          (vRows || []).map((v: any) => ({
            variantId: v.id,
            productId: v.product_id,
            productTitle: prodMap[v.product_id]?.title || "Product",
            variantTitle: v.title || "Standard",
            thumbnail: prodMap[v.product_id]?.thumbnail,
            quantity: Number(v.inventory_quantity || 0),
          }))
        );
      } else {
        setLowStock([]);
      }

      // Wallet GBP balance
      let walletId = identity.walletId;
      if (!walletId && identity.medusaUserId) {
        const { data: wRow } = await supabase
          .from("wallet")
          .select("id")
          .eq("user_id", identity.medusaUserId)
          .maybeSingle();
        walletId = wRow?.id || null;
      }
      if (walletId) {
        const { data: wAccs } = await supabase
          .from("wallet_account")
          .select("currency, balance")
          .eq("wallet_id", walletId);
        const gbpAcc = (wAccs || []).find(
          (a: any) => String(a.currency || "").toLowerCase() === "gbp"
        );
        const fallbackAcc = (wAccs || [])[0];
        setGbpBalance(Number((gbpAcc || fallbackAcc)?.balance || 0));
      } else {
        setGbpBalance(0);
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to load shop briefing");
    } finally {
      setLoading(false);
    }
  }, [identity]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const handleQuickRestock = async (row: LowStockRow, delta = 10) => {
    setRestockingId(row.variantId);
    try {
      const nextQty = Math.max(0, row.quantity + delta);
      const { error } = await supabase
        .from("product_variant")
        .update({ inventory_quantity: nextQty, updated_at: new Date().toISOString() })
        .eq("id", row.variantId);
      if (error) throw error;
      toast.success(`Restocked "${row.productTitle}" to ${nextQty} units.`);
      await loadOverview();
      refreshMetrics();
    } catch (err: any) {
      toast.error(err?.message || "Restock failed");
    } finally {
      setRestockingId(null);
    }
  };

  const filteredOrders = useMemo(() => {
    if (range === "all") return orders;
    const days = range === "7d" ? 7 : range === "30d" ? 30 : 90;
    const cutoff = Date.now() - days * 86400000;
    return orders.filter((o) => new Date(o.created_at).getTime() >= cutoff);
  }, [orders, range]);

  const grossSalesMinor = useMemo(
    () =>
      filteredOrders
        .filter((o) => o.status !== "canceled")
        .reduce((acc, o) => acc + Number(o.total_amount || 0), 0),
    [filteredOrders]
  );

  const ordersAwaitingPack = useMemo(
    () =>
      orders.filter(
        (o) => o.fulfillment_status === "not_fulfilled" && o.status !== "canceled"
      ),
    [orders]
  );

  const chartData = useMemo(() => {
    const bucket: Record<string, { label: string; revenue: number; orders: number }> = {};
    const sorted = [...filteredOrders]
      .filter((o) => o.status !== "canceled")
      .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());

    sorted.forEach((o) => {
      const d = new Date(o.created_at);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
        d.getDate()
      ).padStart(2, "0")}`;
      const label = d.toLocaleDateString("en-GB", { day: "2-digit", month: "short" });
      if (!bucket[key]) bucket[key] = { label, revenue: 0, orders: 0 };
      bucket[key].revenue += Number(o.total_amount || 0) / 100;
      bucket[key].orders += 1;
    });

    return Object.values(bucket).slice(-24);
  }, [filteredOrders]);

  const checklist = useMemo(() => {
    const meta = identity?.shop?.metadata || {};
    return [
      {
        label: "Add UK shop address & postcode",
        done: Boolean(meta.address && (meta.postcode || meta.city)),
        to: "/studio/shop",
      },
      {
        label: "Publish your first produce listing (£ GBP)",
        done: publishedCount > 0,
        to: "/studio/catalogue/new",
      },
      {
        label: "Configure UK courier or Click & Collect modes",
        done: Array.isArray(meta.delivery_modes) && meta.delivery_modes.length > 0,
        to: "/studio/dispatch",
      },
      {
        label: "Verify UK bank Sort Code for GBP payouts",
        done: hasUkBank,
        to: "/studio/payouts",
      },
    ];
  }, [identity, publishedCount, hasUkBank]);

  const doneCount = checklist.filter((c) => c.done).length;

  const greeting = useMemo(() => {
    const hr = new Date().getHours();
    if (hr < 12) return "Good morning";
    if (hr < 18) return "Good afternoon";
    return "Good evening";
  }, []);

  return (
    <div className="space-y-6">
      <PageMasthead
        eyebrow={`${identity?.shop?.name || "UK Merchant Shop"} · ${formatShopLocation(
          identity?.shop?.metadata
        )}`}
        title={`${greeting}, ${identity?.firstName || "Merchant"}`}
        subtitle="Your live UK diaspora shop performance, packing queue, and GBP settlement snapshot."
        actions={
          <>
            <button
              type="button"
              onClick={() => {
                loadOverview();
                refreshMetrics();
              }}
              className="h-9 px-3 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-xs font-semibold text-ink inline-flex items-center gap-1.5"
            >
              <RefreshCw className={clsx("w-3.5 h-3.5", loading && "animate-spin")} />
              <span>Refresh</span>
            </button>
            <Link
              to="/studio/catalogue/new"
              className="h-9 px-4 rounded-lg bg-[#09322C] hover:bg-[#10473f] text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Produce Listing</span>
            </Link>
          </>
        }
      />

      {/* KPI Bento Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <MetricTile
          label={`Gross Sales (${range.toUpperCase()})`}
          value={formatPence(grossSalesMinor, "gbp")}
          badge={`${filteredOrders.length} orders`}
          hint="Settled in GBP (£) on Rayvvin UK"
          tone="brand"
          icon={PoundSterling}
          onClick={() => navigate("/studio/orders")}
        />
        <MetricTile
          label="Orders to Pack"
          value={ordersAwaitingPack.length}
          badge={ordersAwaitingPack.length > 0 ? "Action needed" : "Clear"}
          hint={
            ordersAwaitingPack.length > 0
              ? "Ready for packing slip & UK courier dispatch"
              : "All orders packed & dispatched"
          }
          tone={ordersAwaitingPack.length > 0 ? "saffron" : "default"}
          icon={ShoppingBag}
          onClick={() => navigate("/studio/orders")}
        />
        <MetricTile
          label="GBP Wallet Balance"
          value={formatPounds(gbpBalance, "gbp")}
          badge={hasUkBank ? "UK Bank Ready" : "Add Sort Code"}
          hint="Withdraw anytime via UK Faster Payments"
          tone="brand"
          icon={Truck}
          onClick={() => navigate("/studio/payouts")}
        />
        <MetricTile
          label="Live Catalogue"
          value={`${publishedCount} / ${productCount}`}
          badge={lowStock.length > 0 ? `${lowStock.length} low stock` : "In stock"}
          hint="Published vs total listings in your shop"
          tone={lowStock.length > 0 ? "saffron" : "default"}
          icon={Package}
          onClick={() => navigate("/studio/catalogue")}
        />
      </div>

      {/* Main Analytics + Shop Readiness Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <HairlineCard
          className="lg:col-span-8"
          title="GBP Sales Trajectory"
          subtitle="Daily shop order revenue across UK shoppers"
          action={
            <div className="inline-flex rounded-lg border border-line p-0.5 bg-canvas">
              {(["7d", "30d", "90d", "all"] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRange(r)}
                  className={clsx(
                    "px-2.5 py-1 rounded-md text-[11px] font-semibold uppercase transition-colors",
                    range === r
                      ? "bg-[#09322C] text-white"
                      : "text-muted-ink hover:text-ink"
                  )}
                >
                  {r}
                </button>
              ))}
            </div>
          }
        >
          {loading ? (
            <div className="h-64 flex items-center justify-center text-xs text-muted-ink">
              Loading GBP sales data…
            </div>
          ) : chartData.length === 0 ? (
            <div className="h-64 flex flex-col items-center justify-center text-center rayvvin-grid-bg rounded-lg border border-line p-6">
              <PoundSterling className="w-6 h-6 text-brand mb-2" />
              <p className="font-display text-sm font-bold text-ink">
                No sales recorded in this period yet
              </p>
              <p className="text-xs text-muted-ink mt-1 max-w-sm">
                Switch timeframe to &ldquo;ALL&rdquo; or publish produce listings to start receiving UK orders.
              </p>
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 8, right: 12, left: -10, bottom: 0 }}>
                  <defs>
                    <linearGradient id="rayvvinGbpGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#2C7865" stopOpacity={0.28} />
                      <stop offset="100%" stopColor="#2C7865" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--line))" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: "hsl(var(--muted-ink))" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: "hsl(var(--muted-ink))" }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => `£${v}`}
                  />
                  <Tooltip
                    formatter={(val: any) => [`£${Number(val || 0).toFixed(2)}`, "Sales"]}
                    contentStyle={{
                      backgroundColor: "hsl(var(--surface))",
                      borderColor: "hsl(var(--line))",
                      borderRadius: "8px",
                      fontSize: "12px",
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="revenue"
                    stroke="#2C7865"
                    strokeWidth={2.2}
                    fill="url(#rayvvinGbpGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </HairlineCard>

        {/* UK Shop Readiness Panel */}
        <HairlineCard
          className="lg:col-span-4"
          title="UK Shop Readiness"
          subtitle={`${doneCount} of ${checklist.length} milestones complete`}
          action={
            <span className="tabular-money text-xs font-bold text-brand">
              {Math.round((doneCount / checklist.length) * 100)}%
            </span>
          }
        >
          <div className="w-full h-1.5 rounded-full bg-muted overflow-hidden mb-4">
            <div
              className="h-full bg-brand rounded-full transition-all"
              style={{ width: `${(doneCount / checklist.length) * 100}%` }}
            />
          </div>

          <div className="space-y-2">
            {checklist.map((item) => (
              <Link
                key={item.label}
                to={item.to}
                className="flex items-center justify-between gap-2.5 p-2.5 rounded-lg border border-line hover:border-line-strong hover:bg-surface-subtle/60 transition-colors"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {item.done ? (
                    <CheckCircle2 className="w-4 h-4 text-brand shrink-0" />
                  ) : (
                    <Circle className="w-4 h-4 text-muted-ink shrink-0" />
                  )}
                  <span
                    className={clsx(
                      "text-xs font-medium truncate",
                      item.done ? "text-muted-ink line-through" : "text-ink"
                    )}
                  >
                    {item.label}
                  </span>
                </div>
                <ArrowRight className="w-3.5 h-3.5 text-muted-ink shrink-0" />
              </Link>
            ))}
          </div>

          <div className="mt-4 pt-4 border-t border-line flex items-center justify-between text-xs">
            <span className="text-muted-ink flex items-center gap-1.5">
              <Store className="w-3.5 h-3.5" /> Currency
            </span>
            <span className="tabular-money font-semibold text-ink">GBP (£) · United Kingdom</span>
          </div>
        </HairlineCard>
      </div>

      {/* Bottom Operational Split: Packing Queue + Low-Stock Restock */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <HairlineCard
          className="lg:col-span-7"
          title="Recent Orders & Packing Queue"
          subtitle="Click any order to print a UK packing slip and book Royal Mail, DPD, or Click & Collect"
          action={
            <Link
              to="/studio/orders"
              className="text-xs font-semibold text-brand hover:underline inline-flex items-center gap-1"
            >
              View all <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          }
          bodyClassName="p-0"
        >
          {loading ? (
            <div className="p-5">
              <SkeletonRows rows={4} />
            </div>
          ) : orders.length === 0 ? (
            <div className="p-8 text-center text-xs text-muted-ink">
              No orders yet. Once UK shoppers checkout your produce, they appear here immediately.
            </div>
          ) : (
            <div className="divide-y divide-line">
              {orders.slice(0, 6).map((ord) => (
                <button
                  key={ord.id}
                  type="button"
                  onClick={() => navigate(`/studio/orders/${ord.id}`)}
                  className="w-full px-5 py-3.5 text-left hover:bg-surface-subtle/60 flex items-center justify-between gap-3 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="tabular-money text-xs font-bold text-ink">
                        #{ord.display_id}
                      </span>
                      <StatusPill status={ord.fulfillment_status} />
                    </div>
                    <p className="text-xs text-muted-ink truncate mt-1">
                      {ord.email} · {ord.items_count || 0} item(s) · {formatUkDate(ord.created_at)}
                    </p>
                  </div>
                  <div className="text-right shrink-0 flex items-center gap-3">
                    <span className="tabular-money text-sm font-semibold text-ink">
                      {formatPence(ord.total_amount, ord.currency_code || "gbp")}
                    </span>
                    <ArrowRight className="w-4 h-4 text-muted-ink" />
                  </div>
                </button>
              ))}
            </div>
          )}
        </HairlineCard>

        <HairlineCard
          className="lg:col-span-5"
          title="Low-Stock Restock Watchlist"
          subtitle="Items with 5 or fewer units left — tap +10 to restock fast"
          action={
            <Link
              to="/studio/catalogue"
              className="text-xs font-semibold text-brand hover:underline"
            >
              Catalogue
            </Link>
          }
          bodyClassName="p-0"
        >
          {loading ? (
            <div className="p-5">
              <SkeletonRows rows={4} />
            </div>
          ) : lowStock.length === 0 ? (
            <div className="p-8 text-center text-xs text-muted-ink">
              All products are well-stocked right now.
            </div>
          ) : (
            <div className="divide-y divide-line">
              {lowStock.slice(0, 6).map((row) => (
                <div
                  key={row.variantId}
                  className="px-5 py-3 flex items-center justify-between gap-3"
                >
                  <Link
                    to={`/studio/catalogue/${row.productId}`}
                    className="flex items-center gap-3 min-w-0 flex-1"
                  >
                    <SafePhoto
                      src={row.thumbnail}
                      alt={row.productTitle}
                      className="w-10 h-10 rounded-lg border border-line"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-ink truncate">
                        {row.productTitle}
                      </p>
                      <p className="text-[11px] text-muted-ink flex items-center gap-1.5 mt-0.5">
                        <AlertTriangle className="w-3 h-3 text-[#D96B27]" />
                        <span>
                          {row.variantTitle} ·{" "}
                          <strong className="text-ink">{row.quantity} left</strong>
                        </span>
                      </p>
                    </div>
                  </Link>
                  <button
                    type="button"
                    disabled={restockingId === row.variantId}
                    onClick={() => handleQuickRestock(row, 10)}
                    className="h-8 px-2.5 rounded-md border border-line bg-canvas hover:border-brand hover:text-brand text-[11px] font-semibold tabular-money shrink-0 disabled:opacity-50 transition-colors"
                  >
                    {restockingId === row.variantId ? "…" : "+10 stock"}
                  </button>
                </div>
              ))}
            </div>
          )}
        </HairlineCard>
      </div>
    </div>
  );
};
