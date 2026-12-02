import React, { useCallback, useEffect, useState } from "react";
import {
  Edit3,
  Loader2,
  Percent,
  Plus,
  PoundSterling,
  RefreshCw,
  Tag,
  Trash2,
} from "lucide-react";
import clsx from "clsx";
import { toast } from "sonner";
import { supabase } from "../../supabase/SupabaseConfig";
import { useMerchant } from "../context/MerchantContext";
import { formatPence, formatUkDate, UK_REGION_ID } from "../constants";
import { generateMedusaId } from "../services/api";
import {
  EmptyPanel,
  PageMasthead,
  SkeletonRows,
  SlideDrawer,
  StatusPill,
} from "../components/primitives";
import { PromotionRecord } from "../types";

export const PromotionsPage: React.FC = () => {
  const { identity, refreshMetrics } = useMerchant();

  const [loading, setLoading] = useState(true);
  const [promos, setPromos] = useState<PromotionRecord[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<PromotionRecord | null>(null);

  const [code, setCode] = useState("");
  const [description, setDescription] = useState("");
  const [type, setType] = useState<"percentage" | "fixed">("percentage");
  const [valueInput, setValueInput] = useState("10");
  const [usageLimit, setUsageLimit] = useState("100");
  const [endsAt, setEndsAt] = useState("");
  const [saving, setSaving] = useState(false);

  const loadPromos = useCallback(async () => {
    if (!identity?.storeId) {
      setPromos([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [dRes, rRes] = await Promise.all([
        supabase
          .from("discount")
          .select("*")
          .is("deleted_at", null)
          .order("created_at", { ascending: false })
          .limit(120),
        supabase.from("discount_rule").select("*").is("deleted_at", null).limit(200),
      ]);

      const ruleMap: Record<string, any> = {};
      (rRes.data || []).forEach((r: any) => {
        ruleMap[r.id] = r;
      });

      const storePromos = (dRes.data || [])
        .filter((d: any) => d?.metadata?.store_id === identity.storeId)
        .map((d: any) => ({
          ...d,
          rule: ruleMap[d.rule_id] || null,
        })) as PromotionRecord[];

      setPromos(storePromos);
    } catch (err: any) {
      toast.error(err?.message || "Failed to load promotions");
    } finally {
      setLoading(false);
    }
  }, [identity]);

  useEffect(() => {
    loadPromos();
  }, [loadPromos]);

  const openCreate = () => {
    setEditing(null);
    setCode("");
    setDescription("");
    setType("percentage");
    setValueInput("10");
    setUsageLimit("100");
    setEndsAt("");
    setDrawerOpen(true);
  };

  const openEdit = (p: PromotionRecord) => {
    setEditing(p);
    setCode(p.code);
    setDescription(p.rule?.description || "");
    const t = p.rule?.type === "fixed" ? "fixed" : "percentage";
    setType(t);
    setValueInput(
      t === "fixed"
        ? (Number(p.rule?.value || 0) / 100).toFixed(2)
        : String(p.rule?.value || 10)
    );
    setUsageLimit(p.usage_limit ? String(p.usage_limit) : "");
    setEndsAt(p.ends_at ? p.ends_at.slice(0, 10) : "");
    setDrawerOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identity?.storeId) return;
    const cleanCode = code.trim().toUpperCase().replace(/\s+/g, "");
    const numVal = parseFloat(valueInput);
    if (!cleanCode || !Number.isFinite(numVal) || numVal <= 0) {
      toast.error("Enter a valid promo code and positive discount value.");
      return;
    }

    setSaving(true);
    try {
      const nowIso = new Date().toISOString();
      const storedVal = type === "fixed" ? Math.round(numVal * 100) : Math.round(numVal);

      if (editing) {
        await supabase
          .from("discount_rule")
          .update({
            type,
            value: storedVal,
            description: description.trim() || `${cleanCode} store discount`,
            allocation: "total",
            updated_at: nowIso,
          })
          .eq("id", editing.rule_id);

        const { error } = await supabase
          .from("discount")
          .update({
            code: cleanCode,
            usage_limit: usageLimit ? parseInt(usageLimit, 10) : null,
            ends_at: endsAt ? new Date(`${endsAt}T23:59:59Z`).toISOString() : null,
            updated_at: nowIso,
          })
          .eq("id", editing.id);
        if (error) throw error;
        toast.success(`Updated promo code ${cleanCode}.`);
      } else {
        const ruleId = generateMedusaId("dru");
        const discId = generateMedusaId("disc");

        const { error: rErr } = await supabase.from("discount_rule").insert({
          id: ruleId,
          type,
          value: storedVal,
          description: description.trim() || `${cleanCode} UK shop offer`,
          allocation: "total",
          created_at: nowIso,
          updated_at: nowIso,
        });
        if (rErr) throw rErr;

        const { error: dErr } = await supabase.from("discount").insert({
          id: discId,
          code: cleanCode,
          is_dynamic: false,
          is_disabled: false,
          rule_id: ruleId,
          starts_at: nowIso,
          ends_at: endsAt ? new Date(`${endsAt}T23:59:59Z`).toISOString() : null,
          usage_limit: usageLimit ? parseInt(usageLimit, 10) : null,
          usage_count: 0,
          metadata: {
            store_id: identity.storeId,
            currency: "gbp",
          },
          created_at: nowIso,
          updated_at: nowIso,
        });
        if (dErr) throw dErr;

        // Bind to Rayvvin UK GBP Region
        await supabase
          .from("discount_regions")
          .upsert(
            { discount_id: discId, region_id: UK_REGION_ID },
            { onConflict: "discount_id,region_id", ignoreDuplicates: true }
          );

        toast.success(`Created UK promo code ${cleanCode}!`);
      }

      setDrawerOpen(false);
      await loadPromos();
      refreshMetrics();
    } catch (err: any) {
      toast.error(err?.message || "Could not save promotion");
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (p: PromotionRecord) => {
    const { error } = await supabase
      .from("discount")
      .update({ is_disabled: !p.is_disabled, updated_at: new Date().toISOString() })
      .eq("id", p.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(p.is_disabled ? `${p.code} activated.` : `${p.code} paused.`);
    loadPromos();
    refreshMetrics();
  };

  const deletePromo = async (p: PromotionRecord) => {
    if (!window.confirm(`Delete promo code ${p.code}?`)) return;
    const { error } = await supabase
      .from("discount")
      .update({ deleted_at: new Date().toISOString(), is_disabled: true })
      .eq("id", p.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(`Deleted ${p.code}.`);
    loadPromos();
    refreshMetrics();
  };

  return (
    <div className="space-y-5">
      <PageMasthead
        eyebrow="GBP Offers & Seasonal Bundles"
        title="Shop Promotions"
        subtitle="Create percentage or £ GBP off voucher codes for diaspora weekend cooking, bulk sacks, and festive offers."
        actions={
          <>
            <button
              type="button"
              onClick={loadPromos}
              className="h-9 px-3 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <RefreshCw className={clsx("w-3.5 h-3.5", loading && "animate-spin")} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={openCreate}
              className="h-9 px-4 rounded-lg bg-[#09322C] hover:bg-[#10473f] text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Promo Code</span>
            </button>
          </>
        }
      />

      {loading ? (
        <SkeletonRows rows={4} />
      ) : promos.length === 0 ? (
        <EmptyPanel
          icon={Tag}
          title="No store promotions yet"
          description="Launch your first UK discount code like SUNDAYJOLLOF10 or FRESH5 (£5 off baskets) to drive repeat orders."
          action={
            <button
              type="button"
              onClick={openCreate}
              className="h-9 px-4 rounded-lg bg-[#09322C] text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" /> Create Promo Code
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {promos.map((p) => (
            <div
              key={p.id}
              className="bg-surface border border-line rounded-xl p-5 shadow-hairline flex flex-col justify-between gap-4"
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <span className="font-mono text-base font-bold tracking-wider px-2.5 py-1 rounded-md bg-surface-subtle border border-line text-ink">
                    {p.code}
                  </span>
                  <StatusPill status={p.is_disabled ? "paused" : "active"} />
                </div>

                <p className="text-sm font-bold text-brand tabular-money">
                  {p.rule?.type === "fixed"
                    ? `${formatPence(p.rule.value, "gbp")} off basket`
                    : `${p.rule?.value || 0}% off basket`}
                </p>

                {p.rule?.description && (
                  <p className="text-xs text-muted-ink">{p.rule.description}</p>
                )}

                <div className="text-[11px] text-muted-ink flex items-center justify-between pt-2 border-t border-line">
                  <span>
                    Redemptions:{" "}
                    <strong className="text-ink tabular-money">
                      {p.usage_count || 0}
                      {p.usage_limit ? ` / ${p.usage_limit}` : ""}
                    </strong>
                  </span>
                  <span>
                    {p.ends_at ? `Ends ${formatUkDate(p.ends_at)}` : "No expiry"}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-line">
                <button
                  type="button"
                  onClick={() => toggleActive(p)}
                  className="text-xs font-semibold text-ink hover:text-brand"
                >
                  {p.is_disabled ? "Activate" : "Pause"}
                </button>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openEdit(p)}
                    className="p-1.5 rounded-md border border-line hover:bg-surface-subtle text-muted-ink hover:text-ink"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => deletePromo(p)}
                    className="p-1.5 rounded-md border border-line hover:bg-rose-500/10 text-muted-ink hover:text-rose-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <SlideDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={editing ? `Edit ${editing.code}` : "Create GBP Promo Code"}
        subtitle="Automatically bound to Rayvvin United Kingdom (GBP) checkout."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-ink mb-1">
              Promo Code *
            </label>
            <input
              required
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="e.g. SUNDAYJOLLOF10"
              className="w-full h-10 px-3 rounded-lg bg-canvas border border-line text-sm font-mono uppercase focus:outline-none focus:border-brand"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink mb-1.5">
              Discount Type
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setType("percentage")}
                className={clsx(
                  "h-10 rounded-lg border text-xs font-semibold inline-flex items-center justify-center gap-1.5",
                  type === "percentage"
                    ? "bg-[#09322C] text-white border-[#09322C]"
                    : "bg-canvas border-line text-muted-ink"
                )}
              >
                <Percent className="w-3.5 h-3.5" /> Percentage (%)
              </button>
              <button
                type="button"
                onClick={() => setType("fixed")}
                className={clsx(
                  "h-10 rounded-lg border text-xs font-semibold inline-flex items-center justify-center gap-1.5",
                  type === "fixed"
                    ? "bg-[#09322C] text-white border-[#09322C]"
                    : "bg-canvas border-line text-muted-ink"
                )}
              >
                <PoundSterling className="w-3.5 h-3.5" /> Fixed GBP (£)
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-ink mb-1">
                {type === "fixed" ? "Amount (£ GBP) *" : "Percentage (%) *"}
              </label>
              <input
                type="number"
                required
                min="0.5"
                step={type === "fixed" ? "0.50" : "1"}
                max={type === "percentage" ? "100" : undefined}
                value={valueInput}
                onChange={(e) => setValueInput(e.target.value)}
                className="w-full h-10 px-3 rounded-lg bg-canvas border border-line text-sm font-mono focus:outline-none focus:border-brand"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink mb-1">
                Max Redemptions
              </label>
              <input
                type="number"
                min="1"
                value={usageLimit}
                onChange={(e) => setUsageLimit(e.target.value)}
                placeholder="Unlimited"
                className="w-full h-10 px-3 rounded-lg bg-canvas border border-line text-sm font-mono focus:outline-none focus:border-brand"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink mb-1">
              Expiry Date (Optional)
            </label>
            <input
              type="date"
              value={endsAt}
              onChange={(e) => setEndsAt(e.target.value)}
              className="w-full h-10 px-3 rounded-lg bg-canvas border border-line text-sm focus:outline-none focus:border-brand"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink mb-1">
              Description
            </label>
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. 10% off weekend produce orders"
              className="w-full h-10 px-3 rounded-lg bg-canvas border border-line text-sm focus:outline-none focus:border-brand"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3">
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="h-9 px-4 rounded-lg border border-line text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-9 px-5 rounded-lg bg-[#09322C] text-white text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-60"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{editing ? "Save Changes" : "Create Code"}</span>
            </button>
          </div>
        </form>
      </SlideDrawer>
    </div>
  );
};
