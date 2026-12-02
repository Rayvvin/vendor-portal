import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  Moon,
  Package,
  PoundSterling,
  Send,
  ShieldCheck,
  Snowflake,
  Store,
  Sun,
  Truck,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "../../supabase/SupabaseConfig";
import { useMerchant } from "../context/MerchantContext";
import { RAYVVIN_STOREFRONT_URL } from "../constants";
import { generateMedusaId } from "../services/api";
import { RayvvinLogo } from "../components/primitives";

const UK_HUBS = [
  "Peckham & Brixton",
  "Barking & Dagenham",
  "Manchester",
  "Birmingham",
  "Leeds & Bradford",
  "Lincoln",
  "Glasgow & Edinburgh",
  "Bristol & Cardiff",
  "Nottingham & Leicester",
  "Liverpool",
];

export const LandingGatewayPage: React.FC = () => {
  const { isAuthenticated, theme, toggleTheme } = useMerchant();

  const [stats, setStats] = useState({ shops: 0, products: 0, categories: 0 });
  const [name, setName] = useState("");
  const [shopName, setShopName] = useState("");
  const [city, setCity] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const [stRes, prRes, catRes] = await Promise.all([
          supabase.from("store").select("id", { count: "exact", head: true }),
          supabase
            .from("product")
            .select("id", { count: "exact", head: true })
            .is("deleted_at", null),
          supabase
            .from("product_category")
            .select("id", { count: "exact", head: true }),
        ]);
        setStats({
          shops: stRes.count ?? 0,
          products: prRes.count ?? 0,
          categories: catRes.count ?? 0,
        });
      } catch (_) {}
    })();
  }, []);

  const handleInquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim()) {
      toast.error("Please provide your name and email address.");
      return;
    }
    setSubmitting(true);
    try {
      const { error } = await supabase.from("vendor_inquiries").insert({
        id: generateMedusaId("inq"),
        name: name.trim(),
        shop_name: shopName.trim(),
        city: city.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        message: message.trim() || "Interested in listing our UK African produce store on Rayvvin.",
      });
      if (error) throw error;
      toast.success("Thank you! Our UK merchant onboarding team will reach out within 24 hours.");
      setName("");
      setShopName("");
      setCity("");
      setEmail("");
      setPhone("");
      setMessage("");
    } catch (err: any) {
      toast.error(err?.message || "Could not send inquiry right now.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas text-ink">
      {/* Crisp Top Navigation */}
      <header className="sticky top-0 z-40 bg-surface/95 backdrop-blur-md border-b border-line">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-3">
            <RayvvinLogo variant={theme === "dark" ? "light" : "dark"} className="h-6" />
            <span className="hidden sm:inline-block text-[11px] font-semibold uppercase tracking-[0.14em] text-brand border-l border-line pl-3">
              Merchant Studio UK
            </span>
          </Link>

          <div className="hidden md:flex items-center gap-7 text-xs font-semibold text-muted-ink">
            <a href="#workbench" className="hover:text-ink transition-colors">
              Workbench
            </a>
            <a href="#uk-dispatch" className="hover:text-ink transition-colors">
              UK Dispatch
            </a>
            <a href="#payouts" className="hover:text-ink transition-colors">
              GBP Payouts
            </a>
            <a href="#partner" className="hover:text-ink transition-colors">
              Talk to Us
            </a>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={toggleTheme}
              className="w-9 h-9 rounded-lg border border-line bg-surface hover:bg-surface-subtle flex items-center justify-center text-muted-ink hover:text-ink transition-colors"
              aria-label="Toggle theme"
            >
              {theme === "dark" ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            </button>

            {isAuthenticated ? (
              <Link
                to="/studio"
                className="h-9 px-4 rounded-lg bg-[#09322C] hover:bg-[#10473f] text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors"
              >
                <span>Open Studio</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            ) : (
              <>
                <Link
                  to="/auth"
                  className="h-9 px-3.5 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-xs font-semibold text-ink inline-flex items-center transition-colors"
                >
                  Sign In
                </Link>
                <Link
                  to="/auth?mode=signup"
                  className="h-9 px-4 rounded-lg bg-[#09322C] hover:bg-[#10473f] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                >
                  <span>List Your Shop</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Editorial Asymmetric Hero */}
      <section className="border-b border-line rayvvin-grid-bg">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-14 sm:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-surface border border-line text-[11px] font-semibold text-brand">
              <MapPin className="w-3.5 h-3.5" />
              <span>Built for UK African & Nigerian Produce Retailers</span>
            </div>

            <h1 className="font-display text-4xl sm:text-5xl lg:text-[54px] font-bold tracking-tight text-ink leading-[1.06]">
              Your UK African grocery shop, wired for{" "}
              <span className="text-[#2C7865]">nationwide diaspora demand.</span>
            </h1>

            <p className="text-base sm:text-lg text-muted-ink max-w-xl leading-relaxed">
              From Ijebu garri, palm oil, and fresh yams to smoked catfish, swallow flours,
              and heritage essentials — manage your catalogue in GBP (£), pack UK courier or
              Click &amp; Collect orders, and settle straight to your UK business bank account.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                to={isAuthenticated ? "/studio" : "/auth?mode=signup"}
                className="h-11 px-6 rounded-lg bg-[#09322C] hover:bg-[#10473f] text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors"
              >
                <span>{isAuthenticated ? "Enter Merchant Studio" : "Register Your UK Shop"}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/auth"
                className="h-11 px-5 rounded-lg bg-surface hover:bg-surface-subtle border border-line-strong text-sm font-semibold text-ink inline-flex items-center gap-2 transition-colors"
              >
                <span>Merchant Sign In</span>
              </Link>
              <a
                href={RAYVVIN_STOREFRONT_URL}
                target="_blank"
                rel="noreferrer"
                className="text-xs font-semibold text-muted-ink hover:text-brand underline underline-offset-4 ml-1"
              >
                Visit Rayvvin UK Storefront ↗
              </a>
            </div>

            {/* Live Stats Bar */}
            <div className="grid grid-cols-3 gap-4 pt-6 border-t border-line max-w-lg">
              <div>
                <p className="tabular-money text-2xl font-bold text-ink">
                  {stats.shops > 0 ? stats.shops : "12+"}
                </p>
                <p className="text-xs text-muted-ink mt-0.5">UK Partner Shops</p>
              </div>
              <div>
                <p className="tabular-money text-2xl font-bold text-ink">
                  {stats.products > 0 ? stats.products : "180+"}
                </p>
                <p className="text-xs text-muted-ink mt-0.5">Diaspora Products</p>
              </div>
              <div>
                <p className="tabular-money text-2xl font-bold text-brand">£ GBP</p>
                <p className="text-xs text-muted-ink mt-0.5">UK Bank Settlements</p>
              </div>
            </div>
          </div>

          {/* Right: Architectural Live Order & Pantry Preview Card */}
          <div className="lg:col-span-5">
            <div className="bg-[#09322C] text-white rounded-2xl p-6 sm:p-7 border border-[#144b43] shadow-sheet space-y-5">
              <div className="flex items-center justify-between border-b border-white/10 pb-4">
                <div>
                  <p className="text-[10px] uppercase tracking-[0.16em] text-[#9EE0C9] font-semibold">
                    Live UK Retail Snapshot
                  </p>
                  <p className="font-display text-lg font-bold mt-0.5">
                    Daily Trading Desk
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-400/15 text-emerald-300 text-[11px] font-semibold border border-emerald-400/25">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  Open · UK
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-white/[0.06] border border-white/10 p-4">
                  <p className="text-[11px] text-white/65">Today&apos;s Takings</p>
                  <p className="tabular-money text-2xl font-semibold mt-1">£1,284.50</p>
                  <p className="text-[11px] text-[#9EE0C9] mt-1">18 UK orders paid</p>
                </div>
                <div className="rounded-xl bg-white/[0.06] border border-white/10 p-4">
                  <p className="text-[11px] text-white/65">Available to Withdraw</p>
                  <p className="tabular-money text-2xl font-semibold mt-1">£3,940.00</p>
                  <p className="text-[11px] text-white/65 mt-1">Faster Payments GBP</p>
                </div>
              </div>

              <div className="rounded-xl bg-white/[0.05] border border-white/10 divide-y divide-white/10">
                {[
                  {
                    item: "Nigerian Ijebu Garri (2kg) + Palm Oil 4L",
                    dest: "Manchester M14 · DPD Next Day",
                    amt: "£23.19",
                    tag: "Pack Now",
                  },
                  {
                    item: "Smoked Catfish + Fresh Ugu Bundle",
                    dest: "London SE15 · Click & Collect",
                    amt: "£31.50",
                    tag: "Chilled",
                  },
                  {
                    item: "Jafro Chin Chin + Bournvita + Nido",
                    dest: "Birmingham B12 · Royal Mail 24",
                    amt: "£23.28",
                    tag: "Dispatched",
                  },
                ].map((row) => (
                  <div
                    key={row.item}
                    className="px-4 py-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-white truncate">{row.item}</p>
                      <p className="text-[11px] text-white/60 truncate mt-0.5">{row.dest}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="tabular-money text-xs font-semibold text-white">{row.amt}</p>
                      <span className="text-[10px] font-semibold text-[#9EE0C9]">{row.tag}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* UK Diaspora Cities Strip */}
      <section className="bg-surface border-b border-line py-5">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-wrap items-center gap-2.5">
          <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-ink mr-2">
            Serving diaspora shoppers across:
          </span>
          {UK_HUBS.map((cityLabel) => (
            <span
              key={cityLabel}
              className="px-2.5 py-1 rounded-md bg-surface-subtle border border-line text-xs font-medium text-ink"
            >
              {cityLabel}
            </span>
          ))}
        </div>
      </section>

      {/* Three Operational Pillars */}
      <section id="workbench" className="max-w-7xl mx-auto px-4 sm:px-6 py-16 space-y-10">
        <div className="max-w-2xl">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">
            Purpose-Built for UK Grocer Operations
          </p>
          <h2 className="font-display text-3xl font-bold text-ink mt-1.5">
            Everything your high-street shop needs to run online without friction.
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="bg-surface border border-line rounded-xl p-6 space-y-3">
            <div className="w-10 h-10 rounded-lg bg-surface-subtle border border-line flex items-center justify-center text-brand">
              <Snowflake className="w-5 h-5" />
            </div>
            <h3 className="font-display text-lg font-bold text-ink">
              Fresh, Frozen &amp; Pantry Catalogue
            </h3>
            <p className="text-sm text-muted-ink leading-relaxed">
              Tag every item as Ambient, Chilled (0–5°C), or Frozen (-18°C), add multi-pack
              weights (500g, 2kg, 5kg sacks), allergens, Halal/Vegan labels, and price directly
              in GBP (£).
            </p>
            <ul className="space-y-1.5 pt-2 text-xs text-ink font-medium">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-brand" />
                Live customer card preview while editing
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-brand" />
                Instant inline stock restock counter
              </li>
            </ul>
          </div>

          <div id="uk-dispatch" className="bg-surface border border-line rounded-xl p-6 space-y-3">
            <div className="w-10 h-10 rounded-lg bg-surface-subtle border border-line flex items-center justify-center text-brand">
              <Truck className="w-5 h-5" />
            </div>
            <h3 className="font-display text-lg font-bold text-ink">
              UK Courier &amp; Click-and-Collect Desk
            </h3>
            <p className="text-sm text-muted-ink leading-relaxed">
              Print crisp UK packing slips, dispatch via Royal Mail Tracked 24/48, DPD Chilled,
              Evri, Parcelforce, or your own local van — or let local regulars pick up in-store.
            </p>
            <ul className="space-y-1.5 pt-2 text-xs text-ink font-medium">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-brand" />
                Automatic tracking links emailed to shoppers
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-brand" />
                FSA Food Hygiene rating &amp; UK opening hours
              </li>
            </ul>
          </div>

          <div id="payouts" className="bg-surface border border-line rounded-xl p-6 space-y-3">
            <div className="w-10 h-10 rounded-lg bg-surface-subtle border border-line flex items-center justify-center text-brand">
              <PoundSterling className="w-5 h-5" />
            </div>
            <h3 className="font-display text-lg font-bold text-ink">
              Direct GBP Payouts to Your UK Bank
            </h3>
            <p className="text-sm text-muted-ink leading-relaxed">
              Every customer order settles transparently into your GBP shop wallet. Link your
              UK Sort Code &amp; 8-digit Account Number with email OTP verification and request
              payouts anytime.
            </p>
            <ul className="space-y-1.5 pt-2 text-xs text-ink font-medium">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-brand" />
                Barclays, HSBC, Lloyds, Monzo, Starling, Tide &amp; more
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-brand" />
                Downloadable CSV ledger &amp; remittance receipts
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* Partner Inquiry & Direct Onboarding CTA */}
      <section id="partner" className="border-t border-line bg-surface py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-5 space-y-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">
              UK Merchant Partnerships
            </p>
            <h2 className="font-display text-3xl font-bold text-ink">
              Run an African food store, butcher, or bakery in the UK?
            </h2>
            <p className="text-sm text-muted-ink leading-relaxed">
              You can create your shop immediately via self-registration, or drop your details
              here if you want our UK onboarding team to help import your spreadsheet catalogue.
            </p>
            <div className="space-y-2.5 pt-2 text-xs text-ink">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-4 h-4 text-brand shrink-0" />
                <span>Dedicated GBP merchant account &amp; zero monthly lock-in</span>
              </div>
              <div className="flex items-center gap-2.5">
                <Clock className="w-4 h-4 text-brand shrink-0" />
                <span>Go live in under 5 minutes with pre-verified onboarding</span>
              </div>
              <div className="flex items-center gap-2.5">
                <Store className="w-4 h-4 text-brand shrink-0" />
                <span>Support: admin@rayvvin.com</span>
              </div>
            </div>
          </div>

          <form
            onSubmit={handleInquiry}
            className="lg:col-span-7 bg-canvas border border-line rounded-xl p-6 space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-ink mb-1">Your Name *</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Tunde Adebayo"
                  className="w-full h-10 px-3 rounded-lg bg-surface border border-line text-sm focus:outline-none focus:border-brand"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-ink mb-1">UK Shop Name</label>
                <input
                  value={shopName}
                  onChange={(e) => setShopName(e.target.value)}
                  placeholder="e.g. Peckham Naija Foods"
                  className="w-full h-10 px-3 rounded-lg bg-surface border border-line text-sm focus:outline-none focus:border-brand"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-ink mb-1">Email Address *</label>
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="shop@example.co.uk"
                  className="w-full h-10 px-3 rounded-lg bg-surface border border-line text-sm focus:outline-none focus:border-brand"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-ink mb-1">UK City / Postcode</label>
                <input
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="e.g. London SE15 or Manchester M14"
                  className="w-full h-10 px-3 rounded-lg bg-surface border border-line text-sm focus:outline-none focus:border-brand"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink mb-1">Phone (Optional)</label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+44 7700 900123"
                className="w-full h-10 px-3 rounded-lg bg-surface border border-line text-sm focus:outline-none focus:border-brand"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink mb-1">
                Tell us about what you sell
              </label>
              <textarea
                rows={3}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Fresh Nigerian produce, halal meats, dried fish, spices, frozen foods…"
                className="w-full p-3 rounded-lg bg-surface border border-line text-sm focus:outline-none focus:border-brand"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="h-10 px-5 rounded-lg bg-[#09322C] hover:bg-[#10473f] text-white text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-60 transition-colors"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              <span>Send Partnership Inquiry</span>
            </button>
          </form>
        </div>
      </section>

      <footer className="bg-[#09322C] text-white/80 py-8 px-4 sm:px-6 text-xs">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <RayvvinLogo variant="light" className="h-5" />
            <span className="text-white/50">·</span>
            <span>United Kingdom Merchant Studio</span>
          </div>
          <p className="text-white/60">
            © {new Date().getFullYear()} Rayvvin Ltd · Connecting UK African Produce Stores &amp; Diaspora Shoppers
          </p>
        </div>
      </footer>
    </div>
  );
};
