import React, { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  CheckCircle2,
  CreditCard,
  Edit3,
  ExternalLink,
  Loader2,
  Mail,
  MapPin,
  PackageCheck,
  Phone,
  Printer,
  Send,
  Truck,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "../../supabase/SupabaseConfig";
import { useMerchant } from "../context/MerchantContext";
import {
  formatPence,
  formatShopLocation,
  formatUkDate,
  formatUkPostcode,
  UK_COURIERS,
} from "../constants";
import { generateMedusaId, medusaRequest } from "../services/api";
import {
  HairlineCard,
  ModalSheet,
  SafePhoto,
  SkeletonRows,
  StatusPill,
  WorkbenchBackBar,
} from "../components/primitives";
import { AddressRecord, FulfillmentRecord, NoteRecord, OrderRecord } from "../types";

interface OrderLineItem {
  id: string;
  title: string;
  description?: string | null;
  thumbnail?: string | null;
  unit_price: number;
  quantity: number;
  fulfilled_quantity: number;
}

export const OrderWorkbenchPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { identity, refreshMetrics } = useMerchant();

  const [loading, setLoading] = useState(true);
  const [order, setOrder] = useState<OrderRecord | null>(null);
  const [items, setItems] = useState<OrderLineItem[]>([]);
  const [shippingAddr, setShippingAddr] = useState<AddressRecord | null>(null);
  const [fulfillments, setFulfillments] = useState<FulfillmentRecord[]>([]);
  const [notes, setNotes] = useState<NoteRecord[]>([]);
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>({});

  // UK Dispatch Modal
  const [dispatchOpen, setDispatchOpen] = useState(false);
  const [courierId, setCourierId] = useState(UK_COURIERS[0].id);
  const [trackingCode, setTrackingCode] = useState("");
  const [dispatchNote, setDispatchNote] = useState("");
  const [notifyCustomer, setNotifyCustomer] = useState(true);
  const [dispatching, setDispatching] = useState(false);

  // Edit UK Shipping Address Modal
  const [addrOpen, setAddrOpen] = useState(false);
  const [addrForm, setAddrForm] = useState({
    first_name: "",
    last_name: "",
    address_1: "",
    address_2: "",
    city: "",
    province: "",
    postal_code: "",
    phone: "",
  });
  const [savingAddr, setSavingAddr] = useState(false);

  // Packing Note
  const [noteText, setNoteText] = useState("");
  const [postingNote, setPostingNote] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const loadOrder = useCallback(async () => {
    if (!id || !identity) return;
    setLoading(true);
    try {
      const { data: ord, error } = await supabase
        .from("order")
        .select("*")
        .eq("id", id)
        .maybeSingle();

      if (error) throw error;
      if (!ord) {
        toast.error("Order not found.");
        navigate("/studio/orders", { replace: true });
        return;
      }
      if (identity.storeId && ord.store_id && ord.store_id !== identity.storeId) {
        toast.error("This order belongs to another shop.");
        navigate("/studio/orders", { replace: true });
        return;
      }

      setOrder(ord as OrderRecord);

      const [liRes, addrRes, fulRes, noteRes] = await Promise.all([
        supabase.from("line_item").select("*").eq("order_id", ord.id),
        ord.shipping_address_id
          ? supabase.from("address").select("*").eq("id", ord.shipping_address_id).maybeSingle()
          : Promise.resolve({ data: null }),
        supabase
          .from("fulfillment")
          .select("*")
          .eq("order_id", ord.id)
          .order("created_at", { ascending: false }),
        supabase
          .from("note")
          .select("*")
          .eq("resource_id", ord.id)
          .order("created_at", { ascending: false }),
      ]);

      setItems((liRes.data || []) as OrderLineItem[]);
      const addr = (addrRes.data as AddressRecord) || null;
      setShippingAddr(addr);
      if (addr) {
        setAddrForm({
          first_name: addr.first_name || "",
          last_name: addr.last_name || "",
          address_1: addr.address_1 || "",
          address_2: addr.address_2 || "",
          city: addr.city || "",
          province: addr.province || "",
          postal_code: addr.postal_code || "",
          phone: addr.phone || "",
        });
      }

      const fulRows = (fulRes.data || []) as FulfillmentRecord[];
      if (fulRows.length > 0) {
        const { data: tlRows } = await supabase
          .from("tracking_link")
          .select("*")
          .in(
            "fulfillment_id",
            fulRows.map((f) => f.id)
          );
        fulRows.forEach((f) => {
          f.tracking_links = (tlRows || []).filter((t: any) => t.fulfillment_id === f.id);
        });
      }
      setFulfillments(fulRows);
      setNotes((noteRes.data || []) as NoteRecord[]);
    } catch (err: any) {
      toast.error(err?.message || "Failed to load order workbench");
    } finally {
      setLoading(false);
    }
  }, [id, identity, navigate]);

  useEffect(() => {
    loadOrder();
  }, [loadOrder]);

  const subtotalMinor = items.reduce(
    (acc, it) => acc + Number(it.unit_price || 0) * Number(it.quantity || 1),
    0
  );

  const selectedCourier =
    UK_COURIERS.find((c) => c.id === courierId) || UK_COURIERS[0];

  const handleDispatchOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order) return;
    setDispatching(true);

    const trackingUrl = trackingCode.trim()
      ? selectedCourier.buildTrackingUrl(trackingCode.trim())
      : "";

    try {
      // 1. Try Medusa backend vendor dispatch route (creates fulfillment, shipment, tracking_link + emails UK shopper)
      const apiRes = await medusaRequest(`/admin/vendor/orders/${order.id}/dispatch`, {
        method: "POST",
        userId: identity?.medusaUserId,
        email: identity?.email,
        storeId: identity?.storeId,
        body: {
          carrier: selectedCourier.label,
          tracking_number: trackingCode.trim(),
          tracking_url: trackingUrl,
          dispatch_mode: selectedCourier.mode,
          notes: dispatchNote.trim(),
          notify_customer: notifyCustomer,
        },
        timeoutMs: 10000,
      });

      if (!apiRes.ok) {
        // Direct Supabase fallback if backend server is offline locally
        const nowIso = new Date().toISOString();
        const fulId = generateMedusaId("ful");
        const { error: fErr } = await supabase.from("fulfillment").insert({
          id: fulId,
          order_id: order.id,
          provider_id: "custom-fulfillment-manual",
          shipped_at: nowIso,
          data: {},
          metadata: {
            carrier: selectedCourier.label,
            tracking_number: trackingCode.trim(),
            tracking_url: trackingUrl,
            dispatch_mode: selectedCourier.mode,
            notes: dispatchNote.trim(),
          },
          created_at: nowIso,
          updated_at: nowIso,
        });
        if (fErr) throw fErr;

        if (trackingCode.trim()) {
          await supabase.from("tracking_link").insert({
            id: generateMedusaId("tlink"),
            url: trackingUrl || null,
            tracking_number: trackingCode.trim(),
            fulfillment_id: fulId,
            created_at: nowIso,
            updated_at: nowIso,
          });
        }

        await supabase
          .from("order")
          .update({ fulfillment_status: "shipped", updated_at: nowIso })
          .eq("id", order.id);
      }

      toast.success(
        selectedCourier.mode === "click_collect"
          ? `Order #${order.display_id} marked ready for in-store Click & Collect!`
          : `Order #${order.display_id} dispatched via ${selectedCourier.label}!`
      );
      setDispatchOpen(false);
      setTrackingCode("");
      setDispatchNote("");
      await loadOrder();
      refreshMetrics();
    } catch (err: any) {
      toast.error(err?.message || "Could not dispatch order");
    } finally {
      setDispatching(false);
    }
  };

  const handleUpdateOrderStatus = async (nextStatus: "completed" | "canceled") => {
    if (!order) return;
    if (
      nextStatus === "canceled" &&
      !window.confirm(`Cancel Order #${order.display_id}? This cannot be undone.`)
    ) {
      return;
    }
    setUpdatingStatus(true);
    try {
      const nowIso = new Date().toISOString();
      const patch: any = { status: nextStatus, updated_at: nowIso };
      if (nextStatus === "canceled") patch.canceled_at = nowIso;
      const { error } = await supabase.from("order").update(patch).eq("id", order.id);
      if (error) throw error;
      toast.success(
        nextStatus === "completed"
          ? `Order #${order.display_id} marked delivered & completed.`
          : `Order #${order.display_id} cancelled.`
      );
      await loadOrder();
      refreshMetrics();
    } catch (err: any) {
      toast.error(err?.message || "Status update failed");
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleSaveAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shippingAddr?.id) return;
    setSavingAddr(true);
    try {
      const { error } = await supabase
        .from("address")
        .update({
          ...addrForm,
          postal_code: formatUkPostcode(addrForm.postal_code),
          updated_at: new Date().toISOString(),
        })
        .eq("id", shippingAddr.id);
      if (error) throw error;
      toast.success("UK delivery address updated.");
      setAddrOpen(false);
      loadOrder();
    } catch (err: any) {
      toast.error(err?.message || "Could not update address");
    } finally {
      setSavingAddr(false);
    }
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order || !noteText.trim()) return;
    setPostingNote(true);
    try {
      const nowIso = new Date().toISOString();
      const { error } = await supabase.from("note").insert({
        id: generateMedusaId("note"),
        resource_type: "order",
        resource_id: order.id,
        value: noteText.trim(),
        author_id: identity?.medusaUserId || null,
        created_at: nowIso,
        updated_at: nowIso,
      });
      if (error) throw error;
      setNoteText("");
      toast.success("Packing note added.");
      loadOrder();
    } catch (err: any) {
      toast.error(err?.message || "Failed to save note");
    } finally {
      setPostingNote(false);
    }
  };

  if (loading || !order) {
    return (
      <div className="space-y-4">
        <WorkbenchBackBar to="/studio/orders" label="Orders" />
        <SkeletonRows rows={6} />
      </div>
    );
  }

  return (
    <div className="space-y-6 print-sheet">
      <WorkbenchBackBar
        to="/studio/orders"
        label="Orders Queue"
        meta={
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-lg font-bold text-ink tabular-money">
              Order #{order.display_id}
            </h1>
            <StatusPill status={order.payment_status} />
            <StatusPill
              status={order.status === "canceled" ? "canceled" : order.fulfillment_status}
            />
          </div>
        }
        actions={
          <>
            <button
              type="button"
              onClick={() => window.print()}
              className="h-9 px-3 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Packing Slip</span>
            </button>
            {order.status !== "canceled" && (
              <button
                type="button"
                onClick={() => setDispatchOpen(true)}
                className="h-9 px-4 rounded-lg bg-[#09322C] hover:bg-[#10473f] text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Truck className="w-3.5 h-3.5" />
                <span>Pack &amp; Dispatch (UK)</span>
              </button>
            )}
          </>
        }
      />

      {/* Print-Only UK Packing Slip Header */}
      <div className="hidden print:block border-b-2 border-[#09322C] pb-4 mb-4">
        <div className="flex justify-between items-start">
          <div>
            <p className="text-xl font-bold">{identity?.shop?.name || "Rayvvin UK Shop"}</p>
            <p className="text-xs">{identity?.shop?.metadata?.address || ""}</p>
            <p className="text-xs">{formatShopLocation(identity?.shop?.metadata)}</p>
          </div>
          <div className="text-right">
            <p className="text-lg font-bold">UK PACKING SLIP</p>
            <p className="text-xs font-mono">Order #{order.display_id}</p>
            <p className="text-xs">{formatUkDate(order.created_at, true)}</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* ── LEFT 8 COLS: BASKET CHECKLIST + DISPATCH HISTORY + NOTES ───── */}
        <div className="lg:col-span-8 space-y-5">
          <HairlineCard
            title={`Basket Packing Checklist (${items.length} line item${items.length === 1 ? "" : "s"})`}
            subtitle={`Placed ${formatUkDate(order.created_at, true)} · Currency: ${(
              order.currency_code || "gbp"
            ).toUpperCase()}`}
            bodyClassName="p-0"
          >
            <div className="divide-y divide-line">
              {items.map((li) => (
                <label
                  key={li.id}
                  className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-surface-subtle/40 cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <input
                      type="checkbox"
                      checked={Boolean(checkedItems[li.id])}
                      onChange={(e) =>
                        setCheckedItems((prev) => ({ ...prev, [li.id]: e.target.checked }))
                      }
                      className="no-print rounded border-line-strong text-brand focus:ring-brand"
                    />
                    <SafePhoto
                      src={li.thumbnail}
                      alt={li.title}
                      className="w-12 h-12 rounded-lg border border-line"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-ink truncate">{li.title}</p>
                      {li.description && (
                        <p className="text-xs text-muted-ink truncate">{li.description}</p>
                      )}
                      <p className="text-[11px] text-muted-ink tabular-money mt-0.5">
                        {formatPence(li.unit_price, order.currency_code || "gbp")} × {li.quantity}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="tabular-money text-sm font-bold text-ink">
                      {formatPence(
                        Number(li.unit_price || 0) * Number(li.quantity || 1),
                        order.currency_code || "gbp"
                      )}
                    </p>
                    <p className="text-[11px] text-muted-ink">Qty: {li.quantity}</p>
                  </div>
                </label>
              ))}
            </div>
            <div className="px-5 py-4 border-t border-line bg-surface-subtle/50 flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-ink">
                Order Items Total (GBP)
              </span>
              <span className="tabular-money text-lg font-bold text-ink">
                {formatPence(subtotalMinor, order.currency_code || "gbp")}
              </span>
            </div>
          </HairlineCard>

          {/* UK Dispatches & Tracking */}
          <HairlineCard
            title="UK Dispatches & Tracking References"
            subtitle="Royal Mail, DPD, Evri, Local Van & Click-and-Collect records"
            action={
              order.status !== "canceled" ? (
                <button
                  type="button"
                  onClick={() => setDispatchOpen(true)}
                  className="no-print text-xs font-semibold text-brand hover:underline"
                >
                  + Add Dispatch
                </button>
              ) : null
            }
          >
            {fulfillments.length === 0 ? (
              <div className="py-6 text-center text-xs text-muted-ink">
                Not dispatched yet. Pack the produce above and click &ldquo;Pack &amp; Dispatch (UK)&rdquo;.
              </div>
            ) : (
              <div className="space-y-3">
                {fulfillments.map((f) => {
                  const carrier = f.metadata?.carrier || "UK Courier";
                  const trackNum =
                    f.metadata?.tracking_number || f.tracking_links?.[0]?.tracking_number || "";
                  const trackUrl =
                    f.metadata?.tracking_url || f.tracking_links?.[0]?.url || "";
                  return (
                    <div
                      key={f.id}
                      className="p-4 rounded-xl bg-canvas border border-line flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <PackageCheck className="w-4 h-4 text-brand" />
                          <span className="text-sm font-bold text-ink">{carrier}</span>
                          <StatusPill status={f.shipped_at ? "shipped" : "fulfilled"} />
                        </div>
                        {trackNum && (
                          <p className="text-xs font-mono text-ink">
                            Tracking: <strong>{trackNum}</strong>
                          </p>
                        )}
                        {f.metadata?.notes && (
                          <p className="text-xs text-muted-ink">{f.metadata.notes}</p>
                        )}
                        <p className="text-[11px] text-muted-ink">
                          Logged {formatUkDate(f.shipped_at || f.created_at, true)}
                        </p>
                      </div>
                      {trackUrl && (
                        <a
                          href={trackUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="h-8 px-3 rounded-lg border border-line bg-surface hover:border-brand text-xs font-semibold text-brand inline-flex items-center gap-1.5 shrink-0"
                        >
                          Track Parcel <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </HairlineCard>

          {/* Packing Notes */}
          <HairlineCard
            className="no-print"
            title="Internal Packing Notes"
            subtitle="Chilled ice-pack notes, substitution details, or courier handoff reminders"
          >
            <form onSubmit={handleAddNote} className="flex gap-2 mb-4">
              <input
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder="e.g. Added 2 gel ice packs for fresh ugu & okra…"
                className="flex-1 h-9 px-3 rounded-lg bg-canvas border border-line text-xs focus:outline-none focus:border-brand"
              />
              <button
                type="submit"
                disabled={postingNote || !noteText.trim()}
                className="h-9 px-3.5 rounded-lg bg-[#09322C] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" /> Save
              </button>
            </form>
            {notes.length === 0 ? (
              <p className="text-xs text-muted-ink">No internal notes on this order.</p>
            ) : (
              <div className="space-y-2">
                {notes.map((n) => (
                  <div
                    key={n.id}
                    className="p-3 rounded-lg bg-canvas border border-line text-xs"
                  >
                    <p className="text-ink">{n.value}</p>
                    <p className="text-[10px] text-muted-ink mt-1">
                      {formatUkDate(n.created_at, true)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </HairlineCard>
        </div>

        {/* ── RIGHT 4 COLS: SHOPPER, UK ADDRESS & ORDER ACTIONS ──────────── */}
        <div className="lg:col-span-4 space-y-5">
          <HairlineCard
            title="UK Shopper & Delivery Address"
            action={
              shippingAddr ? (
                <button
                  type="button"
                  onClick={() => setAddrOpen(true)}
                  className="no-print text-xs font-semibold text-brand hover:underline inline-flex items-center gap-1"
                >
                  <Edit3 className="w-3 h-3" /> Edit
                </button>
              ) : null
            }
          >
            <div className="space-y-3 text-xs">
              <div className="flex items-center gap-2 text-ink">
                <Mail className="w-3.5 h-3.5 text-muted-ink shrink-0" />
                <span className="font-medium truncate">{order.email}</span>
              </div>
              {shippingAddr?.phone && (
                <div className="flex items-center gap-2 text-ink">
                  <Phone className="w-3.5 h-3.5 text-muted-ink shrink-0" />
                  <span className="font-mono">{shippingAddr.phone}</span>
                </div>
              )}
              <div className="pt-3 border-t border-line flex items-start gap-2">
                <MapPin className="w-3.5 h-3.5 text-brand shrink-0 mt-0.5" />
                {shippingAddr ? (
                  <div className="space-y-0.5 text-ink leading-relaxed">
                    <p className="font-semibold">
                      {[shippingAddr.first_name, shippingAddr.last_name]
                        .filter(Boolean)
                        .join(" ") || "UK Recipient"}
                    </p>
                    <p>{shippingAddr.address_1}</p>
                    {shippingAddr.address_2 && <p>{shippingAddr.address_2}</p>}
                    <p>
                      {[shippingAddr.city, shippingAddr.province].filter(Boolean).join(", ")}
                    </p>
                    <p className="font-mono font-bold uppercase">
                      {shippingAddr.postal_code || "UK"}
                    </p>
                  </div>
                ) : (
                  <p className="text-muted-ink">No shipping address recorded on this order.</p>
                )}
              </div>
            </div>
          </HairlineCard>

          <HairlineCard title="Settlement & Lifecycle" className="no-print">
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-muted-ink flex items-center gap-1.5">
                  <CreditCard className="w-3.5 h-3.5" /> Payment
                </span>
                <StatusPill status={order.payment_status} />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-ink">Order Status</span>
                <StatusPill status={order.status} />
              </div>

              <div className="pt-3 border-t border-line space-y-2">
                {order.status !== "completed" && order.status !== "canceled" && (
                  <button
                    type="button"
                    disabled={updatingStatus}
                    onClick={() => handleUpdateOrderStatus("completed")}
                    className="w-full h-9 rounded-lg border border-brand/40 bg-surface-subtle hover:bg-brand/15 text-brand text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Mark Delivered &amp; Completed</span>
                  </button>
                )}
                {order.status !== "canceled" && order.status !== "completed" && (
                  <button
                    type="button"
                    disabled={updatingStatus}
                    onClick={() => handleUpdateOrderStatus("canceled")}
                    className="w-full h-9 rounded-lg border border-rose-500/30 hover:bg-rose-500/10 text-rose-600 dark:text-rose-400 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Cancel Order</span>
                  </button>
                )}
              </div>
            </div>
          </HairlineCard>
        </div>
      </div>

      {/* ── UK Courier Dispatch Modal ──────────────────────────────────────── */}
      <ModalSheet
        open={dispatchOpen}
        onClose={() => setDispatchOpen(false)}
        title={`Dispatch Order #${order.display_id}`}
        subtitle="Select your UK courier or in-store collection method."
      >
        <form onSubmit={handleDispatchOrder} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-ink mb-1.5">
              UK Carrier / Handover Method
            </label>
            <select
              value={courierId}
              onChange={(e) => setCourierId(e.target.value)}
              className="w-full h-10 px-3 rounded-lg bg-canvas border border-line text-sm focus:outline-none focus:border-brand"
            >
              {UK_COURIERS.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label} — {c.eta}
                </option>
              ))}
            </select>
          </div>

          {selectedCourier.mode !== "click_collect" && (
            <div>
              <label className="block text-xs font-semibold text-ink mb-1">
                Courier Tracking Reference
              </label>
              <input
                value={trackingCode}
                onChange={(e) => setTrackingCode(e.target.value)}
                placeholder="e.g. RM984210459GB or DPD15501234"
                className="w-full h-10 px-3 rounded-lg bg-canvas border border-line text-sm font-mono focus:outline-none focus:border-brand"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-ink mb-1">
              Note for Shopper (Optional)
            </label>
            <input
              value={dispatchNote}
              onChange={(e) => setDispatchNote(e.target.value)}
              placeholder={
                selectedCourier.mode === "click_collect"
                  ? "Ready at counter Mon–Sat 9am–7pm"
                  : "Packed in insulated cold-box with gel ice packs"
              }
              className="w-full h-10 px-3 rounded-lg bg-canvas border border-line text-sm focus:outline-none focus:border-brand"
            />
          </div>

          <label className="flex items-center gap-2 text-xs text-ink cursor-pointer">
            <input
              type="checkbox"
              checked={notifyCustomer}
              onChange={(e) => setNotifyCustomer(e.target.checked)}
              className="rounded border-line-strong text-brand"
            />
            <span>Email dispatch &amp; tracking confirmation to {order.email}</span>
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setDispatchOpen(false)}
              className="h-9 px-4 rounded-lg border border-line text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={dispatching}
              className="h-9 px-4 rounded-lg bg-[#09322C] text-white text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-60"
            >
              {dispatching && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Confirm UK Dispatch</span>
            </button>
          </div>
        </form>
      </ModalSheet>

      {/* ── Edit UK Address Modal ──────────────────────────────────────────── */}
      <ModalSheet
        open={addrOpen}
        onClose={() => setAddrOpen(false)}
        title="Edit UK Delivery Address"
      >
        <form onSubmit={handleSaveAddress} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">First Name</label>
              <input
                value={addrForm.first_name}
                onChange={(e) => setAddrForm((p) => ({ ...p, first_name: e.target.value }))}
                className="w-full h-9 px-3 rounded-lg bg-canvas border border-line text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Last Name</label>
              <input
                value={addrForm.last_name}
                onChange={(e) => setAddrForm((p) => ({ ...p, last_name: e.target.value }))}
                className="w-full h-9 px-3 rounded-lg bg-canvas border border-line text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Address Line 1</label>
            <input
              value={addrForm.address_1}
              onChange={(e) => setAddrForm((p) => ({ ...p, address_1: e.target.value }))}
              className="w-full h-9 px-3 rounded-lg bg-canvas border border-line text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">City / Town</label>
              <input
                value={addrForm.city}
                onChange={(e) => setAddrForm((p) => ({ ...p, city: e.target.value }))}
                className="w-full h-9 px-3 rounded-lg bg-canvas border border-line text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">UK Postcode</label>
              <input
                value={addrForm.postal_code}
                onChange={(e) =>
                  setAddrForm((p) => ({ ...p, postal_code: e.target.value.toUpperCase() }))
                }
                className="w-full h-9 px-3 rounded-lg bg-canvas border border-line text-sm font-mono uppercase"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Phone</label>
            <input
              value={addrForm.phone}
              onChange={(e) => setAddrForm((p) => ({ ...p, phone: e.target.value }))}
              className="w-full h-9 px-3 rounded-lg bg-canvas border border-line text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAddrOpen(false)}
              className="h-9 px-4 rounded-lg border border-line text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingAddr}
              className="h-9 px-4 rounded-lg bg-[#09322C] text-white text-xs font-semibold"
            >
              {savingAddr ? "Saving…" : "Save Address"}
            </button>
          </div>
        </form>
      </ModalSheet>
    </div>
  );
};
