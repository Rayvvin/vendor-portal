import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  CheckCircle2,
  ExternalLink,
  Loader2,
  Package,
  RefreshCw,
  Save,
  Snowflake,
  Store,
  Truck,
} from "lucide-react";
import clsx from "clsx";
import { toast } from "sonner";
import { supabase } from "../../supabase/SupabaseConfig";
import { useMerchant } from "../context/MerchantContext";
import {
  DELIVERY_MODE_META,
  formatPence,
  formatUkDate,
} from "../constants";
import {
  EmptyPanel,
  HairlineCard,
  PageMasthead,
  SkeletonRows,
  StatusPill,
  UnderlineTabs,
} from "../components/primitives";
import { UkDeliveryMode } from "../types";

interface DispatchBoardRow {
  id: string;
  order_id: string;
  display_id?: number;
  email?: string;
  carrier: string;
  tracking_number: string;
  tracking_url: string;
  dispatch_mode: string;
  shipped_at?: string | null;
  created_at: string;
}

export const DispatchHubPage: React.FC = () => {
  const { identity, refreshIdentity } = useMerchant();
  const navigate = useNavigate();

  const [tab, setTab] = useState("shipments");
  const [loading, setLoading] = useState(true);
  const [dispatches, setDispatches] = useState<DispatchBoardRow[]>([]);
  const [shippingOptions, setShippingOptions] = useState<any[]>([]);

  // Shop delivery configuration persisted in store.metadata
  const meta = identity?.shop?.metadata || {};
  const [deliveryModes, setDeliveryModes] = useState<UkDeliveryMode[]>(
    Array.isArray(meta.delivery_modes) && meta.delivery_modes.length > 0
      ? meta.delivery_modes
      : ["uk_courier", "click_collect"]
  );
  const [localPostcodes, setLocalPostcodes] = useState(meta.local_postcodes || "SW9, SE15, SE5");
  const [freeThreshold, setFreeThreshold] = useState(
    meta.free_delivery_threshold_gbp !== undefined ? String(meta.free_delivery_threshold_gbp) : "50"
  );
  const [collectLeadTime, setCollectLeadTime] = useState(
    meta.click_collect_lead_time || "Ready in 2 hours during shop hours"
  );
  const [collectInstructions, setCollectInstructions] = useState(
    meta.click_collect_instructions || "Show your Rayvvin order # at the front counter."
  );
  const [chilledNote, setChilledNote] = useState(
    meta.chilled_packaging_note ||
      "Chilled & frozen items ship Monday–Thursday in insulated foil liners with gel ice packs."
  );
  const [savingConfig, setSavingConfig] = useState(false);

  const loadBoard = useCallback(async () => {
    if (!identity?.storeId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [ordRes, soRes] = await Promise.all([
        supabase
          .from("order")
          .select("id, display_id, email")
          .eq("store_id", identity.storeId)
          .order("created_at", { ascending: false })
          .limit(150),
        supabase
          .from("shipping_option")
          .select("id, name, provider_id, amount, price_type")
          .is("deleted_at", null),
      ]);

      setShippingOptions(soRes.data || []);

      const ordRows = ordRes.data || [];
      if (ordRows.length > 0) {
        const ordMap: Record<string, { display_id: number; email: string }> = {};
        ordRows.forEach((o: any) => {
          ordMap[o.id] = { display_id: o.display_id, email: o.email };
        });

        const { data: fulRows } = await supabase
          .from("fulfillment")
          .select("*")
          .in(
            "order_id",
            ordRows.map((o: any) => o.id)
          )
          .order("created_at", { ascending: false })
          .limit(120);

        const fulIds = (fulRows || []).map((f: any) => f.id);
        const tlMap: Record<string, { tracking_number: string; url: string }> = {};
        if (fulIds.length > 0) {
          const { data: tlRows } = await supabase
            .from("tracking_link")
            .select("fulfillment_id, tracking_number, url")
            .in("fulfillment_id", fulIds);
          (tlRows || []).forEach((t: any) => {
            if (!tlMap[t.fulfillment_id]) {
              tlMap[t.fulfillment_id] = {
                tracking_number: t.tracking_number || "",
                url: t.url || "",
              };
            }
          });
        }

        setDispatches(
          (fulRows || []).map((f: any) => ({
            id: f.id,
            order_id: f.order_id,
            display_id: ordMap[f.order_id]?.display_id,
            email: ordMap[f.order_id]?.email,
            carrier: f.metadata?.carrier || "UK Courier",
            tracking_number: f.metadata?.tracking_number || tlMap[f.id]?.tracking_number || "",
            tracking_url: f.metadata?.tracking_url || tlMap[f.id]?.url || "",
            dispatch_mode: f.metadata?.dispatch_mode || "uk_courier",
            shipped_at: f.shipped_at,
            created_at: f.created_at,
          }))
        );
      } else {
        setDispatches([]);
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to load UK dispatch board");
    } finally {
      setLoading(false);
    }
  }, [identity]);

  useEffect(() => {
    loadBoard();
  }, [loadBoard]);

  const toggleMode = (m: UkDeliveryMode) => {
    setDeliveryModes((prev) =>
      prev.includes(m) ? prev.filter((x) => x !== m) : [...prev, m]
    );
  };

  const saveDeliverySettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identity?.storeId) return;
    setSavingConfig(true);
    try {
      const nextMeta = {
        ...(identity.shop?.metadata || {}),
        delivery_modes: deliveryModes,
        local_postcodes: localPostcodes.trim().toUpperCase(),
        free_delivery_threshold_gbp: parseFloat(freeThreshold || "0") || 0,
        click_collect_lead_time: collectLeadTime.trim(),
        click_collect_instructions: collectInstructions.trim(),
        chilled_packaging_note: chilledNote.trim(),
      };
      const { error } = await supabase
        .from("store")
        .update({ metadata: nextMeta, updated_at: new Date().toISOString() })
        .eq("id", identity.storeId);
      if (error) throw error;
      await refreshIdentity();
      toast.success("UK delivery & Click & Collect settings saved.");
    } catch (err: any) {
      toast.error(err?.message || "Could not save delivery settings");
    } finally {
      setSavingConfig(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageMasthead
        eyebrow="UK Fulfilment & Cold-Chain"
        title="UK Dispatch & Click-and-Collect"
        subtitle="Track all outgoing Royal Mail, DPD, Evri, and local van parcels, and manage your shop's UK delivery coverage."
        actions={
          <button
            type="button"
            onClick={loadBoard}
            className="h-9 px-3 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <RefreshCw className={clsx("w-3.5 h-3.5", loading && "animate-spin")} />
            <span>Refresh</span>
          </button>
        }
      />

      <UnderlineTabs
        active={tab}
        onChange={setTab}
        tabs={[
          { id: "shipments", label: "Dispatched Parcels", count: dispatches.length },
          { id: "settings", label: "Delivery Modes & Click & Collect" },
        ]}
      />

      {tab === "shipments" ? (
        loading ? (
          <SkeletonRows rows={5} />
        ) : dispatches.length === 0 ? (
          <EmptyPanel
            icon={Truck}
            title="No parcels dispatched yet"
            description="Open any order from your packing queue to print a UK packing slip and book Royal Mail, DPD, Evri, local van, or Click & Collect."
            action={
              <button
                type="button"
                onClick={() => navigate("/studio/orders")}
                className="h-9 px-4 rounded-lg bg-[#09322C] text-white text-xs font-semibold"
              >
                Open Orders Queue
              </button>
            }
          />
        ) : (
          <div className="bg-surface border border-line rounded-xl overflow-hidden shadow-hairline">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-line bg-surface-subtle/60 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-ink">
                    <th className="py-3 px-4">Order</th>
                    <th className="py-3 px-4">UK Carrier / Mode</th>
                    <th className="py-3 px-4">Tracking Reference</th>
                    <th className="py-3 px-4">Dispatched</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Track</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line text-sm">
                  {dispatches.map((d) => (
                    <tr
                      key={d.id}
                      onClick={() => navigate(`/studio/orders/${d.order_id}`)}
                      className="hover:bg-surface-subtle/50 cursor-pointer"
                    >
                      <td className="py-3.5 px-4">
                        <p className="tabular-money text-xs font-bold text-ink">
                          #{d.display_id || d.order_id.slice(-6)}
                        </p>
                        <p className="text-[11px] text-muted-ink">{d.email || "UK Shopper"}</p>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="text-xs font-semibold text-ink">{d.carrier}</span>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-ink">
                        {d.tracking_number || "—"}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-muted-ink">
                        {formatUkDate(d.shipped_at || d.created_at, true)}
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusPill status={d.shipped_at ? "shipped" : "fulfilled"} />
                      </td>
                      <td className="py-3.5 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                        {d.tracking_url ? (
                          <a
                            href={d.tracking_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
                          >
                            Track <ExternalLink className="w-3 h-3" />
                          </a>
                        ) : (
                          <span className="text-xs text-muted-ink">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )
      ) : (
        <form onSubmit={saveDeliverySettings} className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-8 space-y-5">
            <HairlineCard
              title="Active UK Fulfilment Modes"
              subtitle="Choose which UK delivery and collection methods shoppers see for your shop."
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(Object.keys(DELIVERY_MODE_META) as UkDeliveryMode[]).map((m) => {
                  const active = deliveryModes.includes(m);
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => toggleMode(m)}
                      className={clsx(
                        "p-4 rounded-xl border text-left transition-colors flex items-start gap-3",
                        active
                          ? "border-brand bg-surface-subtle"
                          : "border-line bg-canvas hover:border-line-strong"
                      )}
                    >
                      <CheckCircle2
                        className={clsx(
                          "w-4 h-4 shrink-0 mt-0.5",
                          active ? "text-brand" : "text-muted-ink/40"
                        )}
                      />
                      <div>
                        <p className="text-xs font-bold text-ink">
                          {DELIVERY_MODE_META[m].label}
                        </p>
                        <p className="text-[11px] text-muted-ink mt-1 leading-relaxed">
                          {DELIVERY_MODE_META[m].description}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </HairlineCard>

            <HairlineCard title="Local Postcodes, Cold-Chain & Click-and-Collect Policy">
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-ink mb-1">
                      Local Van Delivery Postcode Prefixes
                    </label>
                    <input
                      value={localPostcodes}
                      onChange={(e) => setLocalPostcodes(e.target.value)}
                      placeholder="e.g. SW9, SE15, SE5, E8"
                      className="w-full h-10 px-3 rounded-lg bg-canvas border border-line text-sm font-mono uppercase focus:outline-none focus:border-brand"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-ink mb-1">
                      Free UK Delivery Threshold (£ GBP)
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 font-mono text-xs text-muted-ink">
                        £
                      </span>
                      <input
                        type="number"
                        min="0"
                        step="0.50"
                        value={freeThreshold}
                        onChange={(e) => setFreeThreshold(e.target.value)}
                        className="w-full h-10 pl-7 pr-3 rounded-lg bg-canvas border border-line text-sm font-mono focus:outline-none focus:border-brand"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-ink mb-1 flex items-center gap-1.5">
                    <Store className="w-3.5 h-3.5 text-brand" />
                    In-Store Click &amp; Collect Lead Time
                  </label>
                  <input
                    value={collectLeadTime}
                    onChange={(e) => setCollectLeadTime(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg bg-canvas border border-line text-sm focus:outline-none focus:border-brand"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">
                    Click &amp; Collect Counter Instructions
                  </label>
                  <input
                    value={collectInstructions}
                    onChange={(e) => setCollectInstructions(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg bg-canvas border border-line text-sm focus:outline-none focus:border-brand"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-ink mb-1 flex items-center gap-1.5">
                    <Snowflake className="w-3.5 h-3.5 text-sky-600" />
                    Fresh / Chilled Cold-Chain Cut-Off Note
                  </label>
                  <textarea
                    rows={2}
                    value={chilledNote}
                    onChange={(e) => setChilledNote(e.target.value)}
                    className="w-full p-3 rounded-lg bg-canvas border border-line text-sm focus:outline-none focus:border-brand"
                  />
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={savingConfig}
                    className="h-10 px-5 rounded-lg bg-[#09322C] hover:bg-[#10473f] text-white text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-60"
                  >
                    {savingConfig ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Save className="w-3.5 h-3.5" />
                    )}
                    <span>Save UK Delivery Rules</span>
                  </button>
                </div>
              </div>
            </HairlineCard>
          </div>

          <div className="lg:col-span-4 space-y-5">
            <HairlineCard
              title="Rayvvin UK Checkout Shipping Rates"
              subtitle="Active platform shipping options for Region: United Kingdom (GBP)"
            >
              {shippingOptions.length === 0 ? (
                <p className="text-xs text-muted-ink">No shipping options configured.</p>
              ) : (
                <div className="space-y-2.5">
                  {shippingOptions.map((so) => (
                    <div
                      key={so.id}
                      className="p-3 rounded-lg bg-canvas border border-line flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-ink truncate">{so.name}</p>
                        <p className="text-[11px] text-muted-ink font-mono">{so.provider_id}</p>
                      </div>
                      <span className="tabular-money text-xs font-bold text-brand shrink-0">
                        {formatPence(so.amount, "gbp")}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </HairlineCard>
          </div>
        </form>
      )}
    </div>
  );
};
