import React, { useEffect, useState } from "react";
import {
  Activity,
  CheckCircle2,
  Clock,
  Image as ImageIcon,
  Loader2,
  MapPin,
  Save,
  Server,
  ShieldCheck,
  Store,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "../../supabase/SupabaseConfig";
import { useMerchant } from "../context/MerchantContext";
import {
  DEFAULT_OPENING_HOURS,
  DEFAULT_SALES_CHANNEL_ID,
  formatUkPostcode,
  UK_DIASPORA_CITIES,
  UK_SHOP_SPECIALTIES,
} from "../constants";
import {
  getMedusaBaseUrl,
  medusaRequest,
  setMedusaBaseUrl,
  uploadMediaFile,
} from "../services/api";
import {
  HairlineCard,
  MediaLibraryDialog,
  PageMasthead,
  SafePhoto,
  StatusPill,
  UnderlineTabs,
} from "../components/primitives";
import { OpeningHoursMap } from "../types";

const DAY_LABELS: Array<{ key: keyof OpeningHoursMap; label: string }> = [
  { key: "mon", label: "Monday" },
  { key: "tue", label: "Tuesday" },
  { key: "wed", label: "Wednesday" },
  { key: "thu", label: "Thursday" },
  { key: "fri", label: "Friday" },
  { key: "sat", label: "Saturday" },
  { key: "sun", label: "Sunday" },
];

export const ShopProfilePage: React.FC = () => {
  const { identity, refreshIdentity } = useMerchant();

  const [tab, setTab] = useState("shop");
  const [mediaTarget, setMediaTarget] = useState<"banner" | "logo" | null>(null);
  const [uploading, setUploading] = useState(false);

  // Shop fields
  const [shopName, setShopName] = useState("");
  const [tagline, setTagline] = useState("");
  const [description, setDescription] = useState("");
  const [specialty, setSpecialty] = useState("african_groceries");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [county, setCounty] = useState("");
  const [postcode, setPostcode] = useState("");
  const [shopPhone, setShopPhone] = useState("");
  const [bannerUrl, setBannerUrl] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [hygieneRating, setHygieneRating] = useState("5");
  const [localAuthority, setLocalAuthority] = useState("");
  const [vatNumber, setVatNumber] = useState("");
  const [companyNumber, setCompanyNumber] = useState("");
  const [hours, setHours] = useState<OpeningHoursMap>(DEFAULT_OPENING_HOURS);
  const [savingShop, setSavingShop] = useState(false);

  // Owner & Security
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [ownerPhone, setOwnerPhone] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [savingOwner, setSavingOwner] = useState(false);

  // API Diagnostics
  const [apiUrl, setApiUrl] = useState(getMedusaBaseUrl());
  const [probing, setProbing] = useState(false);
  const [backendAlive, setBackendAlive] = useState<boolean | null>(null);
  const [sbMs, setSbMs] = useState<number | null>(null);

  useEffect(() => {
    if (!identity) return;
    setFirstName(identity.firstName || "");
    setLastName(identity.lastName || "");
    setOwnerPhone(identity.phone || "");
    if (identity.shop) {
      const m = identity.shop.metadata || {};
      setShopName(identity.shop.name || "");
      setTagline(m.tagline || "");
      setDescription(m.description || "");
      setSpecialty(m.specialty || "african_groceries");
      setAddress(m.address || "");
      setCity(m.city || "");
      setCounty(m.county || m.province || "");
      setPostcode(m.postcode || "");
      setShopPhone(m.phone || identity.phone || "");
      setBannerUrl(m.banner || m.banner_url || "");
      setLogoUrl(m.logo || "");
      setHygieneRating(m.food_hygiene_rating || "5");
      setLocalAuthority(m.local_authority || "");
      setVatNumber(m.vat_number || "");
      setCompanyNumber(m.company_number || "");
      setHours({
        ...DEFAULT_OPENING_HOURS,
        ...(m.opening_hours || {}),
      });
    }
  }, [identity]);

  const handleUploadAsset = async (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: "banner" | "logo"
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadMediaFile(file, "store_assets");
      if (kind === "banner") setBannerUrl(url);
      else setLogoUrl(url);
      toast.success(`${kind === "banner" ? "Shop banner" : "Shop logo"} uploaded.`);
    } catch (err: any) {
      toast.error(err?.message || "Upload failed");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const handleSaveShop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identity?.storeId) {
      toast.error("No shop record linked to your account.");
      return;
    }
    if (!shopName.trim()) {
      toast.error("Shop name is required.");
      return;
    }
    setSavingShop(true);
    try {
      const cleanPostcode = formatUkPostcode(postcode);
      const nextMeta = {
        ...(identity.shop?.metadata || {}),
        tagline: tagline.trim(),
        description: description.trim(),
        specialty,
        address: address.trim(),
        city: city.trim(),
        county: county.trim(),
        province: county.trim() || city.trim() || "United Kingdom",
        postcode: cleanPostcode,
        country: "United Kingdom",
        country_code: "gb",
        phone: shopPhone.trim(),
        banner: bannerUrl.trim(),
        banner_url: bannerUrl.trim(),
        logo: logoUrl.trim(),
        food_hygiene_rating: hygieneRating,
        local_authority: localAuthority.trim(),
        vat_number: vatNumber.trim().toUpperCase(),
        company_number: companyNumber.trim().toUpperCase(),
        opening_hours: hours,
      };

      const { error } = await supabase
        .from("store")
        .update({
          name: shopName.trim(),
          default_currency_code: "gbp",
          default_sales_channel_id:
            identity.shop?.default_sales_channel_id || DEFAULT_SALES_CHANNEL_ID,
          metadata: nextMeta,
          updated_at: new Date().toISOString(),
        })
        .eq("id", identity.storeId);

      if (error) throw error;

      // Guarantee GBP in store_currencies
      await supabase
        .from("store_currencies")
        .upsert(
          { store_id: identity.storeId, currency_code: "gbp" },
          { onConflict: "store_id,currency_code", ignoreDuplicates: true }
        );

      await refreshIdentity();
      toast.success("UK shop profile, hours & compliance details saved.");
    } catch (err: any) {
      toast.error(err?.message || "Failed to save shop profile");
    } finally {
      setSavingShop(false);
    }
  };

  const handleSaveOwner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identity) return;
    setSavingOwner(true);
    try {
      if (identity.medusaUserId) {
        await supabase
          .from("user")
          .update({
            first_name: firstName.trim(),
            last_name: lastName.trim(),
            metadata: {
              ...(identity.metadata || {}),
              phone: ownerPhone.trim(),
            },
            updated_at: new Date().toISOString(),
          })
          .eq("id", identity.medusaUserId);
      }

      if (newPassword.trim()) {
        if (newPassword.trim().length < 6) {
          throw new Error("New password must be at least 6 characters.");
        }
        const { error: pwErr } = await supabase.auth.updateUser({
          password: newPassword.trim(),
        });
        if (pwErr) throw pwErr;
        setNewPassword("");
      }

      await refreshIdentity();
      toast.success("Merchant account settings saved.");
    } catch (err: any) {
      toast.error(err?.message || "Could not update account");
    } finally {
      setSavingOwner(false);
    }
  };

  const probeConnections = async () => {
    setProbing(true);
    setMedusaBaseUrl(apiUrl);
    try {
      const t0 = performance.now();
      await supabase.from("region").select("id").limit(1);
      setSbMs(Math.round(performance.now() - t0));

      const ping = await medusaRequest("/admin/ping", { timeoutMs: 4500 });
      setBackendAlive(ping.ok);
      if (ping.ok) toast.success("Connected to Rayvvin Medusa API!");
      else toast.warning("Rayvvin Medusa API is unreachable at this URL (direct Supabase mode active).");
    } finally {
      setProbing(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageMasthead
        eyebrow="UK Retail Identity & Compliance"
        title="Shop Profile & Settings"
        subtitle="Manage your UK high-street address, FSA Food Hygiene badge, opening hours, GBP settlement currency, and login security."
      />

      <UnderlineTabs
        active={tab}
        onChange={setTab}
        tabs={[
          { id: "shop", label: "UK Shop & Opening Hours" },
          { id: "compliance", label: "Food Hygiene & UK Tax" },
          { id: "security", label: "Account & API Health" },
        ]}
      />

      {tab === "shop" && (
        <form onSubmit={handleSaveShop} className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-8 space-y-5">
            <HairlineCard title="Shopfront Identity">
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-ink mb-1">
                      Shop Display Name *
                    </label>
                    <input
                      required
                      value={shopName}
                      onChange={(e) => setShopName(e.target.value)}
                      className="w-full h-10 px-3 rounded-lg bg-canvas border border-line text-sm focus:outline-none focus:border-brand"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-ink mb-1">
                      Shop Specialty
                    </label>
                    <select
                      value={specialty}
                      onChange={(e) => setSpecialty(e.target.value)}
                      className="w-full h-10 px-3 rounded-lg bg-canvas border border-line text-sm focus:outline-none focus:border-brand"
                    >
                      {UK_SHOP_SPECIALTIES.map((s) => (
                        <option key={s.value} value={s.value}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">
                    Short Tagline
                  </label>
                  <input
                    value={tagline}
                    onChange={(e) => setTagline(e.target.value)}
                    placeholder="e.g. Fresh Nigerian produce & halal meats delivered from South London"
                    className="w-full h-10 px-3 rounded-lg bg-canvas border border-line text-sm focus:outline-none focus:border-brand"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">
                    About Your Shop
                  </label>
                  <textarea
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Tell UK diaspora shoppers what makes your produce authentic and fresh…"
                    className="w-full p-3 rounded-lg bg-canvas border border-line text-sm focus:outline-none focus:border-brand"
                  />
                </div>
              </div>
            </HairlineCard>

            <HairlineCard
              title="UK Street Address & Contact"
              subtitle="Shown on customer packing slips and Click & Collect confirmation emails."
            >
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">
                    Street Address
                  </label>
                  <input
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="e.g. Unit 6, Holles House, Overton Road"
                    className="w-full h-10 px-3 rounded-lg bg-canvas border border-line text-sm focus:outline-none focus:border-brand"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-ink mb-1">
                      UK City / Borough
                    </label>
                    <input
                      list="uk-cities-list"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="e.g. Lambeth, London"
                      className="w-full h-10 px-3 rounded-lg bg-canvas border border-line text-sm focus:outline-none focus:border-brand"
                    />
                    <datalist id="uk-cities-list">
                      {UK_DIASPORA_CITIES.map((c) => (
                        <option key={c} value={c} />
                      ))}
                    </datalist>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-ink mb-1">
                      County / Region
                    </label>
                    <input
                      value={county}
                      onChange={(e) => setCounty(e.target.value)}
                      placeholder="e.g. Greater London"
                      className="w-full h-10 px-3 rounded-lg bg-canvas border border-line text-sm focus:outline-none focus:border-brand"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-ink mb-1">
                      UK Postcode
                    </label>
                    <input
                      value={postcode}
                      onChange={(e) => setPostcode(e.target.value.toUpperCase())}
                      placeholder="SW9 7AP"
                      className="w-full h-10 px-3 rounded-lg bg-canvas border border-line text-sm font-mono uppercase focus:outline-none focus:border-brand"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-ink mb-1">
                      Shop Phone (+44)
                    </label>
                    <input
                      value={shopPhone}
                      onChange={(e) => setShopPhone(e.target.value)}
                      placeholder="+44 7429 918913"
                      className="w-full h-10 px-3 rounded-lg bg-canvas border border-line text-sm font-mono focus:outline-none focus:border-brand"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-ink mb-1">
                      Primary Trading Currency
                    </label>
                    <div className="h-10 px-3 rounded-lg bg-surface-subtle border border-line text-sm font-mono font-semibold text-ink flex items-center justify-between">
                      <span>GBP (£) — British Pound</span>
                      <StatusPill status="active" label="Primary" />
                    </div>
                  </div>
                </div>
              </div>
            </HairlineCard>

            <HairlineCard
              title="Opening & Collection Hours (UK Time)"
              action={<Clock className="w-4 h-4 text-muted-ink" />}
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {DAY_LABELS.map((d) => (
                  <div
                    key={d.key}
                    className="flex items-center justify-between gap-3 p-2.5 rounded-lg bg-canvas border border-line"
                  >
                    <span className="text-xs font-semibold text-ink w-24">{d.label}</span>
                    <input
                      value={hours[d.key] || ""}
                      onChange={(e) =>
                        setHours((prev) => ({ ...prev, [d.key]: e.target.value }))
                      }
                      placeholder="09:00 - 19:00 or Closed"
                      className="flex-1 h-8 px-2.5 rounded-md bg-surface border border-line text-xs font-mono focus:outline-none focus:border-brand"
                    />
                  </div>
                ))}
              </div>
            </HairlineCard>
          </div>

          {/* Right 4 Cols: Branding Assets + Save */}
          <div className="lg:col-span-4 space-y-5">
            <HairlineCard title="Shop Banner & Logo">
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1.5">
                    Storefront Cover Banner
                  </label>
                  <div className="aspect-[16/9] rounded-lg overflow-hidden border border-line bg-canvas mb-2">
                    <SafePhoto src={bannerUrl} alt="Shop Banner" className="w-full h-full" />
                  </div>
                  <div className="flex gap-2">
                    <label className="flex-1 h-9 px-3 rounded-lg border border-line bg-canvas hover:border-brand text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{uploading ? "…" : "Upload"}</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => handleUploadAsset(e, "banner")}
                        className="hidden"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => setMediaTarget("banner")}
                      className="h-9 px-3 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <ImageIcon className="w-3.5 h-3.5" /> Library
                    </button>
                  </div>
                </div>

                <div className="pt-3 border-t border-line">
                  <label className="block text-xs font-semibold text-ink mb-1.5">
                    Shop Square Logo
                  </label>
                  <div className="flex items-center gap-3">
                    <SafePhoto
                      src={logoUrl}
                      alt="Shop Logo"
                      className="w-16 h-16 rounded-xl border border-line"
                    />
                    <div className="flex flex-col gap-1.5 flex-1">
                      <label className="h-8 px-3 rounded-lg border border-line bg-canvas hover:border-brand text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer">
                        <Upload className="w-3.5 h-3.5" /> Upload Logo
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => handleUploadAsset(e, "logo")}
                          className="hidden"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => setMediaTarget("logo")}
                        className="h-8 px-3 rounded-lg border border-line bg-surface text-xs font-semibold"
                      >
                        Choose from Library
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </HairlineCard>

            <button
              type="submit"
              disabled={savingShop}
              className="w-full h-11 rounded-lg bg-[#09322C] hover:bg-[#10473f] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {savingShop ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>Save UK Shop Profile</span>
            </button>
          </div>
        </form>
      )}

      {tab === "compliance" && (
        <form onSubmit={handleSaveShop} className="max-w-2xl space-y-5">
          <HairlineCard
            title="UK Food Hygiene & Business Compliance"
            subtitle="Displays trust badges to UK shoppers ordering fresh produce, meats & frozen foods."
          >
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">
                    FSA Food Hygiene Rating
                  </label>
                  <select
                    value={hygieneRating}
                    onChange={(e) => setHygieneRating(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg bg-canvas border border-line text-sm focus:outline-none focus:border-brand"
                  >
                    <option value="5">5 — Very Good</option>
                    <option value="4">4 — Good</option>
                    <option value="3">3 — Generally Satisfactory</option>
                    <option value="awaiting">Awaiting Inspection</option>
                    <option value="na">Not Applicable (Non-Food)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">
                    UK Local Council / Authority
                  </label>
                  <input
                    value={localAuthority}
                    onChange={(e) => setLocalAuthority(e.target.value)}
                    placeholder="e.g. London Borough of Lambeth"
                    className="w-full h-10 px-3 rounded-lg bg-canvas border border-line text-sm focus:outline-none focus:border-brand"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">
                    Companies House Number (Optional)
                  </label>
                  <input
                    value={companyNumber}
                    onChange={(e) => setCompanyNumber(e.target.value.toUpperCase())}
                    placeholder="e.g. 14209876"
                    className="w-full h-10 px-3 rounded-lg bg-canvas border border-line text-sm font-mono focus:outline-none focus:border-brand"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">
                    UK VAT Registration No. (Optional)
                  </label>
                  <input
                    value={vatNumber}
                    onChange={(e) => setVatNumber(e.target.value.toUpperCase())}
                    placeholder="e.g. GB 123 4567 89"
                    className="w-full h-10 px-3 rounded-lg bg-canvas border border-line text-sm font-mono focus:outline-none focus:border-brand"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={savingShop}
                className="h-10 px-5 rounded-lg bg-[#09322C] text-white text-xs font-semibold inline-flex items-center gap-2"
              >
                {savingShop ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}
                <span>Save Compliance Details</span>
              </button>
            </div>
          </HairlineCard>
        </form>
      )}

      {tab === "security" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <HairlineCard title="Merchant Account & Password">
            <form onSubmit={handleSaveOwner} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">First Name</label>
                  <input
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg bg-canvas border border-line text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">Last Name</label>
                  <input
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg bg-canvas border border-line text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-ink mb-1">Email Address</label>
                <input
                  disabled
                  value={identity?.email || ""}
                  className="w-full h-10 px-3 rounded-lg bg-muted border border-line text-sm text-muted-ink"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-ink mb-1">Phone Number</label>
                <input
                  value={ownerPhone}
                  onChange={(e) => setOwnerPhone(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg bg-canvas border border-line text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-ink mb-1">
                  New Password (leave blank to keep current)
                </label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Min 6 characters"
                  className="w-full h-10 px-3 rounded-lg bg-canvas border border-line text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={savingOwner}
                className="h-10 px-5 rounded-lg bg-[#09322C] text-white text-xs font-semibold inline-flex items-center gap-2"
              >
                {savingOwner && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Update Account</span>
              </button>
            </form>
          </HairlineCard>

          <HairlineCard
            title="Rayvvin Backend & API Health"
            subtitle="Configure your Medusa backend endpoint for OTP emails, UK bank verification & dispatch."
          >
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-ink mb-1 flex items-center gap-1.5">
                  <Server className="w-3.5 h-3.5 text-brand" /> Medusa Backend URL
                </label>
                <input
                  value={apiUrl}
                  onChange={(e) => setApiUrl(e.target.value)}
                  placeholder="http://localhost:9000"
                  className="w-full h-10 px-3 rounded-lg bg-canvas border border-line text-xs font-mono"
                />
              </div>

              <button
                type="button"
                disabled={probing}
                onClick={probeConnections}
                className="h-9 px-4 rounded-lg border border-line bg-surface hover:border-brand text-xs font-semibold inline-flex items-center gap-2"
              >
                {probing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Activity className="w-3.5 h-3.5 text-brand" />
                )}
                <span>Save URL &amp; Test Connection</span>
              </button>

              {(backendAlive !== null || sbMs !== null) && (
                <div className="p-3.5 rounded-lg bg-canvas border border-line space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-muted-ink">Supabase Data Layer</span>
                    <span className="font-mono font-semibold text-brand">
                      Connected ({sbMs ?? 0}ms)
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-ink">Rayvvin Medusa API</span>
                    <StatusPill
                      status={backendAlive ? "active" : "pending"}
                      label={backendAlive ? "Online" : "Offline (Supabase Fallback)"}
                    />
                  </div>
                </div>
              )}
            </div>
          </HairlineCard>
        </div>
      )}

      <MediaLibraryDialog
        open={mediaTarget !== null}
        onClose={() => setMediaTarget(null)}
        folder="store_assets"
        onSelect={(url) => {
          if (mediaTarget === "banner") setBannerUrl(url);
          if (mediaTarget === "logo") setLogoUrl(url);
        }}
      />
    </div>
  );
};
