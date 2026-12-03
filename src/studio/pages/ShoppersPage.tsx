import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Mail, MapPin, Phone, RefreshCw, Users } from "lucide-react";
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
  SlideDrawer,
  StatusPill,
} from "../components/primitives";
import { OrderRecord, ShopperSummary } from "../types";

export const ShoppersPage: React.FC = () => {
  const { identity } = useMerchant();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [shoppers, setShoppers] = useState<ShopperSummary[]>([]);
  const [ordersByCustomer, setOrdersByCustomer] = useState<Record<string, OrderRecord[]>>({});
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<ShopperSummary | null>(null);

  const loadShoppers = useCallback(async () => {
    if (!identity?.storeId) {
      setShoppers([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const { data: ordRows, error } = await supabase
        .from("order")
        .select("*")
        .eq("store_id", identity.storeId)
        .order("created_at", { ascending: false })
        .limit(250);

      if (error) throw error;
      const orders = (ordRows || []) as OrderRecord[];
      if (orders.length === 0) {
        setShoppers([]);
        setOrdersByCustomer({});
        setLoading(false);
        return;
      }

      const oIds = orders.map((o) => o.id);
      const cIds = Array.from(new Set(orders.map((o) => o.customer_id).filter(Boolean) as string[]));
      const addrIds = Array.from(
        new Set(orders.map((o) => o.shipping_address_id).filter(Boolean) as string[])
      );

      const [liRes, custRes, addrRes] = await Promise.all([
        supabase.from("line_item").select("order_id, unit_price, quantity").in("order_id", oIds),
        cIds.length > 0
          ? supabase.from("customer").select("*").in("id", cIds).is("deleted_at", null)
          : Promise.resolve({ data: [] }),
        addrIds.length > 0
          ? supabase.from("address").select("id, city, postal_code").in("id", addrIds)
          : Promise.resolve({ data: [] }),
      ]);

      const orderTotals: Record<string, number> = {};
      (liRes.data || []).forEach((li: any) => {
        orderTotals[li.order_id] =
          (orderTotals[li.order_id] || 0) + Number(li.unit_price || 0) * Number(li.quantity || 1);
      });

      const custMap: Record<string, any> = {};
      (custRes.data || []).forEach((c: any) => {
        custMap[c.id] = c;
      });

      const addrMap: Record<string, any> = {};
      (addrRes.data || []).forEach((a: any) => {
        addrMap[a.id] = a;
      });

      const grouped: Record<string, ShopperSummary> = {};
      const orderGroups: Record<string, OrderRecord[]> = {};

      orders.forEach((o) => {
        const key = o.customer_id || o.email.toLowerCase();
        const total = orderTotals[o.id] || 0;
        const enrichedOrder: OrderRecord = { ...o, total_amount: total };
        if (!orderGroups[key]) orderGroups[key] = [];
        orderGroups[key].push(enrichedOrder);

        const cust = o.customer_id ? custMap[o.customer_id] : null;
        const addr = o.shipping_address_id ? addrMap[o.shipping_address_id] : null;

        if (!grouped[key]) {
          grouped[key] = {
            id: key,
            email: cust?.email || o.email,
            first_name: cust?.first_name || null,
            last_name: cust?.last_name || null,
            phone: cust?.phone || null,
            created_at: cust?.created_at || o.created_at,
            orderCount: 0,
            totalSpentMinor: 0,
            lastOrderAt: o.created_at,
            lastCity: addr?.city || null,
            lastPostcode: addr?.postal_code || null,
          };
        }
        grouped[key].orderCount += 1;
        if (o.status !== "canceled") {
          grouped[key].totalSpentMinor += total;
        }
      });

      setOrdersByCustomer(orderGroups);
      setShoppers(
        Object.values(grouped).sort((a, b) => b.totalSpentMinor - a.totalSpentMinor)
      );
    } catch (err: any) {
      toast.error(err?.message || "Failed to load shoppers");
    } finally {
      setLoading(false);
    }
  }, [identity]);

  useEffect(() => {
    loadShoppers();
  }, [loadShoppers]);

  const filtered = useMemo(() => {
    if (!query.trim()) return shoppers;
    const q = query.toLowerCase();
    return shoppers.filter(
      (s) =>
        s.email.toLowerCase().includes(q) ||
        `${s.first_name || ""} ${s.last_name || ""}`.toLowerCase().includes(q) ||
        (s.lastPostcode || "").toLowerCase().includes(q) ||
        (s.lastCity || "").toLowerCase().includes(q)
    );
  }, [shoppers, query]);

  return (
    <div className="space-y-5">
      <PageMasthead
        eyebrow="Shop Patrons & Retention"
        title="UK Shoppers Directory"
        subtitle="Diaspora households who have ordered from your shop — strictly isolated to your storefront."
        actions={
          <button
            type="button"
            onClick={loadShoppers}
            className="h-9 px-3 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <RefreshCw className={clsx("w-3.5 h-3.5", loading && "animate-spin")} />
            <span>Refresh</span>
          </button>
        }
      />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p className="text-xs text-muted-ink">
          Showing <strong className="text-ink">{filtered.length}</strong> shopper(s)
        </p>
        <SearchField
          value={query}
          onChange={setQuery}
          placeholder="Search shopper name, email, UK postcode…"
          className="w-full sm:w-72"
        />
      </div>

      {loading ? (
        <SkeletonRows rows={5} />
      ) : filtered.length === 0 ? (
        <EmptyPanel
          icon={Users}
          title="No shoppers recorded yet"
          description="As UK customers purchase African produce from your shop, their spend history and delivery postcodes will appear here."
        />
      ) : (
        <>
          {/* Mobile Shopper Cards */}
          <div className="md:hidden space-y-2.5">
            {filtered.map((s) => {
              const fullName =
                [s.first_name, s.last_name].filter(Boolean).join(" ") ||
                s.email.split("@")[0];
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSelected(s)}
                  className="w-full text-left bg-surface border border-line rounded-xl p-3.5 shadow-hairline active:bg-surface-subtle/50 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-ink truncate">{fullName}</p>
                      <p className="text-[11px] text-muted-ink truncate">{s.email}</p>
                    </div>
                    <p className="tabular-money text-sm font-bold text-ink shrink-0">
                      {formatPence(s.totalSpentMinor, "gbp")}
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-line text-[11px] text-muted-ink">
                    <span className="font-mono truncate">
                      {[s.lastCity, s.lastPostcode].filter(Boolean).join(" · ") ||
                        "United Kingdom"}
                    </span>
                    <span className="inline-flex items-center gap-1 font-semibold text-brand shrink-0">
                      {s.orderCount} order(s) <ArrowRight className="w-3 h-3" />
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Desktop Shopper Table */}
          <div className="hidden md:block bg-surface border border-line rounded-xl overflow-hidden shadow-hairline">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-line bg-surface-subtle/60 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-ink">
                    <th className="py-3 px-4">Shopper</th>
                    <th className="py-3 px-4">UK Location</th>
                    <th className="py-3 px-4">Orders</th>
                    <th className="py-3 px-4">Lifetime Spend (£)</th>
                    <th className="py-3 px-4">Last Order</th>
                    <th className="py-3 px-4 text-right">History</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line text-sm">
                  {filtered.map((s) => {
                    const fullName =
                      [s.first_name, s.last_name].filter(Boolean).join(" ") ||
                      s.email.split("@")[0];
                    return (
                      <tr
                        key={s.id}
                        onClick={() => setSelected(s)}
                        className="hover:bg-surface-subtle/50 cursor-pointer transition-colors"
                      >
                        <td className="py-3.5 px-4">
                          <p className="text-xs sm:text-sm font-semibold text-ink">{fullName}</p>
                          <p className="text-[11px] text-muted-ink">{s.email}</p>
                        </td>
                        <td className="py-3.5 px-4 text-xs font-mono text-muted-ink">
                          {[s.lastCity, s.lastPostcode].filter(Boolean).join(" · ") || "United Kingdom"}
                        </td>
                        <td className="py-3.5 px-4 tabular-money text-xs font-semibold text-ink">
                          {s.orderCount}
                        </td>
                        <td className="py-3.5 px-4 tabular-money text-sm font-bold text-ink">
                          {formatPence(s.totalSpentMinor, "gbp")}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-muted-ink">
                          {formatUkDate(s.lastOrderAt)}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-brand">
                            Inspect <ArrowRight className="w-3.5 h-3.5" />
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Shopper Order History SlideDrawer */}
      <SlideDrawer
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={
          selected
            ? [selected.first_name, selected.last_name].filter(Boolean).join(" ") ||
              selected.email
            : "Shopper"
        }
        subtitle={selected ? `${selected.orderCount} order(s) · Lifetime spend ${formatPence(selected.totalSpentMinor, "gbp")}` : ""}
      >
        {selected && (
          <div className="space-y-5">
            <div className="p-4 rounded-xl bg-canvas border border-line space-y-2 text-xs">
              <p className="flex items-center gap-2 text-ink">
                <Mail className="w-3.5 h-3.5 text-muted-ink" />
                {selected.email}
              </p>
              {selected.phone && (
                <p className="flex items-center gap-2 text-ink font-mono">
                  <Phone className="w-3.5 h-3.5 text-muted-ink" />
                  {selected.phone}
                </p>
              )}
              <p className="flex items-center gap-2 text-ink font-mono">
                <MapPin className="w-3.5 h-3.5 text-brand" />
                {[selected.lastCity, selected.lastPostcode].filter(Boolean).join(" · ") ||
                  "United Kingdom"}
              </p>
            </div>

            <div className="space-y-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-ink">
                Orders with your shop
              </p>
              {(ordersByCustomer[selected.id] || []).map((o) => (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => {
                    setSelected(null);
                    navigate(`/studio/orders/${o.id}`);
                  }}
                  className="w-full p-3.5 rounded-xl bg-surface border border-line hover:border-brand text-left flex items-center justify-between gap-3 transition-colors"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="tabular-money text-xs font-bold text-ink">
                        #{o.display_id}
                      </span>
                      <StatusPill status={o.fulfillment_status} />
                    </div>
                    <p className="text-[11px] text-muted-ink mt-1">
                      {formatUkDate(o.created_at, true)}
                    </p>
                  </div>
                  <span className="tabular-money text-sm font-bold text-ink">
                    {formatPence(o.total_amount, o.currency_code || "gbp")}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </SlideDrawer>
    </div>
  );
};
