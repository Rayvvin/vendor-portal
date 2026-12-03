import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Download,
  PackageCheck,
  RefreshCw,
  ShoppingBag,
} from "lucide-react";
import clsx from "clsx";
import { toast } from "sonner";
import { supabase } from "../../supabase/SupabaseConfig";
import { useMerchant } from "../context/MerchantContext";
import { formatPence, formatUkDate } from "../constants";
import {
  EmptyPanel,
  PageMasthead,
  SearchField,
  SkeletonRows,
  StatusPill,
  UnderlineTabs,
} from "../components/primitives";
import { OrderRecord } from "../types";

export const OrdersQueuePage: React.FC = () => {
  const { identity, refreshMetrics } = useMerchant();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [tab, setTab] = useState("all");
  const [query, setQuery] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);

  const loadOrders = useCallback(async () => {
    if (!identity?.storeId) {
      setOrders([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const { data: raw, error } = await supabase
        .from("order")
        .select("*")
        .eq("store_id", identity.storeId)
        .order("created_at", { ascending: false })
        .limit(180);

      if (error) throw error;
      const list = (raw || []) as OrderRecord[];

      if (list.length > 0) {
        const oIds = list.map((o) => o.id);
        const cIds = Array.from(
          new Set(
            list
              .map((o: any) => o.cart_id || o.metadata?.cart_id)
              .filter(Boolean) as string[]
          )
        );
        const addrIds = Array.from(
          new Set(list.map((o) => o.shipping_address_id).filter(Boolean) as string[])
        );

        const [liRes, cartLiRes, payRes, addrRes] = await Promise.all([
          supabase.from("line_item").select("order_id, unit_price, quantity").in("order_id", oIds),
          cIds.length > 0
            ? supabase.from("line_item").select("cart_id, unit_price, quantity").in("cart_id", cIds)
            : Promise.resolve({ data: [] }),
          supabase.from("payment").select("order_id, cart_id, provider_id, amount").in("order_id", oIds),
          addrIds.length > 0
            ? supabase.from("address").select("id, city, postal_code").in("id", addrIds)
            : Promise.resolve({ data: [] }),
        ]);

        const sums: Record<string, { amt: number; cnt: number }> = {};
        (liRes.data || []).forEach((li: any) => {
          if (!sums[li.order_id]) sums[li.order_id] = { amt: 0, cnt: 0 };
          sums[li.order_id].amt += Number(li.unit_price || 0) * Number(li.quantity || 1);
          sums[li.order_id].cnt += Number(li.quantity || 1);
        });

        const cartSums: Record<string, { amt: number; cnt: number }> = {};
        (cartLiRes.data || []).forEach((li: any) => {
          if (!cartSums[li.cart_id]) cartSums[li.cart_id] = { amt: 0, cnt: 0 };
          cartSums[li.cart_id].amt += Number(li.unit_price || 0) * Number(li.quantity || 1);
          cartSums[li.cart_id].cnt += Number(li.quantity || 1);
        });

        const payMap: Record<string, { amount: number; provider_id?: string }> = {};
        (payRes.data || []).forEach((p: any) => {
          if (p.order_id && !payMap[p.order_id]) {
            payMap[p.order_id] = { amount: Number(p.amount || 0), provider_id: p.provider_id };
          }
        });

        const addrMap: Record<string, { city?: string; postal_code?: string }> = {};
        (addrRes.data || []).forEach((a: any) => {
          addrMap[a.id] = a;
        });

        list.forEach((o: any) => {
          const cid = o.cart_id || o.metadata?.cart_id;
          const payAmt = payMap[o.id]?.amount || 0;
          const liAmt = sums[o.id]?.amt || (cid ? cartSums[cid]?.amt || 0 : 0);
          const metaGbpPence =
            o.metadata?.amount_gbp != null
              ? Math.round(Number(o.metadata.amount_gbp) * 100)
              : o.metadata?.amount_usd != null
              ? Math.round((Number(o.metadata.amount_usd) / 1.3) * 100)
              : 0;
          o.total_amount = payAmt > 0 ? payAmt : liAmt > 0 ? liAmt : metaGbpPence;
          o.items_count = sums[o.id]?.cnt || (cid ? cartSums[cid]?.cnt || 0 : 0) || (o.total_amount > 0 ? 1 : 0);
          if (o.shipping_address_id && addrMap[o.shipping_address_id]) {
            o.shipping_city = addrMap[o.shipping_address_id].city || null;
            o.shipping_postcode = addrMap[o.shipping_address_id].postal_code || null;
          }
        });
      }

      setOrders(list);
    } catch (err: any) {
      toast.error(err?.message || "Failed to load orders");
    } finally {
      setLoading(false);
    }
  }, [identity]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const filtered = useMemo(() => {
    return orders.filter((o) => {
      if (tab === "unfulfilled" && (o.fulfillment_status !== "not_fulfilled" || o.status === "canceled")) return false;
      if (tab === "packed" && o.fulfillment_status !== "fulfilled") return false;
      if (tab === "shipped" && o.fulfillment_status !== "shipped") return false;
      if (tab === "completed" && o.status !== "completed") return false;
      if (tab === "canceled" && o.status !== "canceled") return false;

      if (query.trim()) {
        const q = query.toLowerCase().replace(/^#/, "");
        return (
          String(o.display_id || "").includes(q) ||
          (o.email || "").toLowerCase().includes(q) ||
          (o.shipping_postcode || "").toLowerCase().includes(q) ||
          (o.shipping_city || "").toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [orders, tab, query]);

  const toggleSelect = (e: React.ChangeEvent<HTMLInputElement>, id: string) => {
    e.stopPropagation();
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleBulkMarkPacked = async () => {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    try {
      const { error } = await supabase
        .from("order")
        .update({ fulfillment_status: "fulfilled", updated_at: new Date().toISOString() })
        .in("id", selectedIds);
      if (error) throw error;
      toast.success(`Marked ${selectedIds.length} order(s) as packed & ready for UK dispatch.`);
      setSelectedIds([]);
      await loadOrders();
      refreshMetrics();
    } catch (err: any) {
      toast.error(err?.message || "Bulk update failed");
    } finally {
      setBulkBusy(false);
    }
  };

  const exportCsv = () => {
    const header = ["Order #", "Date", "Shopper Email", "UK Destination", "Items", "Total (GBP)", "Payment", "Fulfillment", "Status"];
    const rows = filtered.map((o) => [
      `#${o.display_id}`,
      formatUkDate(o.created_at),
      o.email || "",
      [o.shipping_city, o.shipping_postcode].filter(Boolean).join(" "),
      String(o.items_count || 0),
      (Number(o.total_amount || 0) / 100).toFixed(2),
      o.payment_status,
      o.fulfillment_status,
      o.status,
    ]);
    const csv = [header, ...rows]
      .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `rayvvin-uk-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <PageMasthead
        eyebrow="UK Order Operations"
        title="Orders & Packing Queue"
        subtitle="Inspect shopper baskets, print UK packing slips, and dispatch via Royal Mail, DPD, Evri, local van, or Click & Collect."
        actions={
          <>
            {selectedIds.length > 0 && (
              <button
                type="button"
                disabled={bulkBusy}
                onClick={handleBulkMarkPacked}
                className="h-9 px-3.5 rounded-lg bg-[#D96B27] hover:bg-[#c15d1f] text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <PackageCheck className="w-3.5 h-3.5" />
                <span>Mark Packed ({selectedIds.length})</span>
              </button>
            )}
            <button
              type="button"
              onClick={exportCsv}
              className="h-9 px-3 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={loadOrders}
              className="h-9 px-3 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <RefreshCw className={clsx("w-3.5 h-3.5", loading && "animate-spin")} />
              <span>Refresh</span>
            </button>
          </>
        }
      />

      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <UnderlineTabs
          active={tab}
          onChange={setTab}
          tabs={[
            { id: "all", label: "All Orders", count: orders.length },
            {
              id: "unfulfilled",
              label: "Needs Packing",
              count: orders.filter(
                (o) => o.fulfillment_status === "not_fulfilled" && o.status !== "canceled"
              ).length,
            },
            {
              id: "packed",
              label: "Packed",
              count: orders.filter((o) => o.fulfillment_status === "fulfilled").length,
            },
            {
              id: "shipped",
              label: "Dispatched",
              count: orders.filter((o) => o.fulfillment_status === "shipped").length,
            },
            {
              id: "completed",
              label: "Completed",
              count: orders.filter((o) => o.status === "completed").length,
            },
          ]}
        />

        <SearchField
          value={query}
          onChange={setQuery}
          placeholder="Search #order, email, postcode…"
          className="w-full lg:w-72"
        />
      </div>

      {loading ? (
        <SkeletonRows rows={6} />
      ) : filtered.length === 0 ? (
        <EmptyPanel
          icon={ShoppingBag}
          title="No orders in this queue"
          description="When UK shoppers buy produce from your Rayvvin shop, orders appear here ready for packing and dispatch."
        />
      ) : (
        <>
          {/* Mobile Stacked Order Cards */}
          <div className="md:hidden space-y-3">
            {filtered.map((o) => (
              <div
                key={o.id}
                onClick={() => navigate(`/studio/orders/${o.id}`)}
                className="bg-surface border border-line rounded-xl p-4 shadow-hairline active:bg-surface-subtle/60 transition-colors cursor-pointer space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(o.id)}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => toggleSelect(e, o.id)}
                      className="w-4 h-4 rounded border-line-strong text-brand focus:ring-brand shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="tabular-money text-sm font-bold text-ink">#{o.display_id}</p>
                      <p className="text-[11px] text-muted-ink">
                        {formatUkDate(o.created_at, true)}
                      </p>
                    </div>
                  </div>
                  <p className="tabular-money text-base font-bold text-ink shrink-0">
                    {formatPence(o.total_amount, o.currency_code || "gbp")}
                  </p>
                </div>

                <div className="text-xs space-y-0.5">
                  <p className="font-semibold text-ink truncate">{o.email}</p>
                  <p className="text-[11px] text-muted-ink font-mono">
                    {[o.shipping_city, o.shipping_postcode].filter(Boolean).join(" · ") ||
                      "United Kingdom"}{" "}
                    · {o.items_count || 0} item(s)
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-line">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <StatusPill status={o.payment_status} />
                    <StatusPill
                      status={o.status === "canceled" ? "canceled" : o.fulfillment_status}
                    />
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-brand shrink-0">
                    Pack <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block bg-surface border border-line rounded-xl overflow-hidden shadow-hairline">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-line bg-surface-subtle/60 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-ink">
                    <th className="py-3 px-4 w-10"></th>
                    <th className="py-3 px-4">Order</th>
                    <th className="py-3 px-4">Shopper &amp; UK Destination</th>
                    <th className="py-3 px-4">Items</th>
                    <th className="py-3 px-4">Total (£)</th>
                    <th className="py-3 px-4">Payment</th>
                    <th className="py-3 px-4">Fulfillment</th>
                    <th className="py-3 px-4 text-right">Open</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line text-sm">
                  {filtered.map((o) => (
                    <tr
                      key={o.id}
                      onClick={() => navigate(`/studio/orders/${o.id}`)}
                      className="hover:bg-surface-subtle/50 cursor-pointer transition-colors"
                    >
                      <td className="py-3.5 px-4" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(o.id)}
                          onChange={(e) => toggleSelect(e, o.id)}
                          className="rounded border-line-strong text-brand focus:ring-brand"
                        />
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="tabular-money text-xs font-bold text-ink">
                          #{o.display_id}
                        </p>
                        <p className="text-[11px] text-muted-ink mt-0.5">
                          {formatUkDate(o.created_at, true)}
                        </p>
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="text-xs font-semibold text-ink truncate max-w-[220px]">
                          {o.email}
                        </p>
                        <p className="text-[11px] text-muted-ink font-mono mt-0.5">
                          {[o.shipping_city, o.shipping_postcode].filter(Boolean).join(" · ") ||
                            "United Kingdom"}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 tabular-money text-xs font-semibold text-ink">
                        {o.items_count || 0}
                      </td>
                      <td className="py-3.5 px-4 tabular-money text-sm font-bold text-ink">
                        {formatPence(o.total_amount, o.currency_code || "gbp")}
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusPill status={o.payment_status} />
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusPill status={o.status === "canceled" ? "canceled" : o.fulfillment_status} />
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-brand">
                          Pack <ArrowRight className="w-3.5 h-3.5" />
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
