import React, { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Moon,
  Phone,
  ShieldCheck,
  Store,
  Sun,
  User,
} from "lucide-react";
import { toast } from "sonner";
import clsx from "clsx";
import { supabase } from "../../supabase/SupabaseConfig";
import { useMerchant } from "../context/MerchantContext";
import {
  DEFAULT_OPENING_HOURS,
  DEFAULT_SALES_CHANNEL_ID,
  DELIVERY_MODE_META,
  formatUkPostcode,
  UK_DIASPORA_CITIES,
  UK_SHOP_SPECIALTIES,
} from "../constants";
import { generateMedusaId, medusaRequest, tryMedusaLogin } from "../services/api";
import { UkDeliveryMode } from "../types";
import { RayvvinLogo } from "../components/primitives";

type AuthMode = "signin" | "signup" | "forgot";

export const AuthGatewayPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { isAuthenticated, scopeBlocked, refreshIdentity, theme, toggleTheme } = useMerchant();

  const initialMode = (searchParams.get("mode") as AuthMode) || "signin";
  const [mode, setMode] = useState<AuthMode>(
    ["signin", "signup", "forgot"].includes(initialMode) ? initialMode : "signin"
  );

  // Shared credentials
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [busy, setBusy] = useState(false);

  // Signup 2-step UK Shop Wizard
  const [step, setStep] = useState<1 | 2>(1);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState("+44 ");
  const [shopName, setShopName] = useState("");
  const [specialty, setSpecialty] = useState("african_groceries");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("London (Peckham / Southwark)");
  const [postcode, setPostcode] = useState("");
  const [hygieneRating, setHygieneRating] = useState("5");
  const [deliveryModes, setDeliveryModes] = useState<UkDeliveryMode[]>([
    "uk_courier",
    "click_collect",
  ]);

  // Forgot Password OTP flow
  const [resetStage, setResetStage] = useState<"request" | "confirm">("request");
  const [resetOtp, setResetOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");

  useEffect(() => {
    if (isAuthenticated || scopeBlocked) {
      navigate("/studio", { replace: true });
    }
  }, [isAuthenticated, scopeBlocked, navigate]);

  const toggleDeliveryMode = (m: UkDeliveryMode) => {
    setDeliveryModes((prev) =>
      prev.includes(m) ? prev.filter((x) => x !== m) : [...prev, m]
    );
  };

  /* ── Sign In ───────────────────────────────────────────────────────────── */
  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      toast.error("Please enter your email and password.");
      return;
    }

    setBusy(true);
    try {
      let { error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });

      // If Supabase rejected due to unconfirmed email, attempt backend auto-confirmation rescue
      if (error && /confirm|not confirmed/i.test(error.message)) {
        const rescue = await medusaRequest("/admin/vendor/onboarding/provision-auth", {
          method: "POST",
          body: { email: cleanEmail, password },
        });
        if (rescue.ok) {
          const retry = await supabase.auth.signInWithPassword({
            email: cleanEmail,
            password,
          });
          error = retry.error;
        }
      }

      if (error) throw error;

      // Sync Medusa JWT best-effort in parallel
      tryMedusaLogin(cleanEmail, password).catch(() => {});
      await refreshIdentity();
      toast.success("Welcome back to Rayvvin Merchant Studio.");
      navigate("/studio", { replace: true });
    } catch (err: any) {
      toast.error(err?.message || "Invalid email or password.");
    } finally {
      setBusy(false);
    }
  };

  /* ── Step 1 -> Step 2 validation ───────────────────────────────────────── */
  const handleNextStep = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    if (!firstName.trim() || !cleanEmail || password.length < 6) {
      toast.error("Enter your name, email, and a password of at least 6 characters.");
      return;
    }
    setBusy(true);
    try {
      const check = await medusaRequest("/admin/vendor/onboarding/check", {
        method: "POST",
        body: { email: cleanEmail },
        timeoutMs: 4500,
      });
      if (check.ok && check.data && check.data.available === false) {
        toast.error(check.data.message || "Email is already registered. Please sign in.");
        setBusy(false);
        return;
      }
      // Also check directly against Supabase public.user if backend unreachable
      if (!check.ok) {
        const { data: existing } = await supabase
          .from("user")
          .select("id")
          .ilike("email", cleanEmail)
          .is("deleted_at", null)
          .maybeSingle();
        if (existing?.id) {
          toast.error("This email is already registered. Please sign in instead.");
          setBusy(false);
          return;
        }
      }
      setStep(2);
    } finally {
      setBusy(false);
    }
  };

  /* ── Complete UK Shop Registration ─────────────────────────────────────── */
  const handleCompleteSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    const cleanShop = shopName.trim();
    const cleanPostcode = formatUkPostcode(postcode);

    if (!cleanShop) {
      toast.error("Please enter your UK shop name.");
      return;
    }

    setBusy(true);
    try {
      // 1. Try full atomic backend provisioning first (creates Store, Medusa User, GBP Wallet, & Pre-Confirmed Supabase Auth)
      const backendRes = await medusaRequest("/admin/vendor/onboarding/register", {
        method: "POST",
        body: {
          email: cleanEmail,
          password,
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          phone: phone.trim(),
          shopName: cleanShop,
          specialty,
          address: address.trim(),
          city: city.trim(),
          postcode: cleanPostcode,
          foodHygieneRating: hygieneRating,
          deliveryModes: deliveryModes.length > 0 ? deliveryModes : ["uk_courier", "click_collect"],
        },
        timeoutMs: 12000,
      });

      if (backendRes.ok) {
        const { error: loginErr } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (loginErr) throw loginErr;
        tryMedusaLogin(cleanEmail, password).catch(() => {});
        await refreshIdentity();
        toast.success(`${cleanShop} is live! Welcome to Rayvvin Merchant Studio.`);
        navigate("/studio", { replace: true });
        return;
      }

      // If backend explicitly rejected with 4xx (e.g. duplicate email), show that error
      if (backendRes.status >= 400 && backendRes.status < 500) {
        throw new Error(backendRes.error || "Registration failed.");
      }

      // 2. Fallback when Medusa API isn't running locally: provision directly in Supabase
      const { data: sbSignUp, error: sbErr } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: {
            first_name: firstName.trim(),
            last_name: lastName.trim(),
            phone: phone.trim(),
            store_name: cleanShop,
            country: "gb",
            account_type: "vendor",
          },
        },
      });
      if (sbErr) throw sbErr;

      const storeId = generateMedusaId("store");
      const userId = generateMedusaId("usr");
      const walletId = crypto.randomUUID();
      const nowIso = new Date().toISOString();

      const storeMetadata = {
        country_code: "gb",
        country: "United Kingdom",
        address: address.trim(),
        city: city.trim(),
        postcode: cleanPostcode,
        phone: phone.trim(),
        specialty,
        food_hygiene_rating: hygieneRating,
        delivery_modes: deliveryModes.length > 0 ? deliveryModes : ["uk_courier", "click_collect"],
        trading_status: "open",
        vendor_user_id: userId,
        opening_hours: DEFAULT_OPENING_HOURS,
      };

      await supabase.from("store").insert({
        id: storeId,
        name: cleanShop,
        default_currency_code: "gbp",
        default_sales_channel_id: DEFAULT_SALES_CHANNEL_ID,
        metadata: storeMetadata,
        created_at: nowIso,
        updated_at: nowIso,
      });

      await supabase
        .from("store_currencies")
        .upsert({ store_id: storeId, currency_code: "gbp" }, { onConflict: "store_id,currency_code" });

      await supabase.from("user").insert({
        id: userId,
        email: cleanEmail,
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        role: "member",
        store_id: storeId,
        wallet_id: walletId,
        metadata: {
          phone: phone.trim(),
          businessName: cleanShop,
          city: city.trim(),
          postcode: cleanPostcode,
          country: "gb",
        },
        created_at: nowIso,
        updated_at: nowIso,
      });

      await supabase.from("wallet").insert({
        id: walletId,
        user_id: userId,
        total_balance: { gbp: 0 },
      });
      await supabase.from("wallet_account").insert({
        wallet_id: walletId,
        currency: "gbp",
        balance: 0,
      });

      if (sbSignUp.session) {
        await refreshIdentity();
        toast.success(`${cleanShop} created! Welcome to Rayvvin.`);
        navigate("/studio", { replace: true });
      } else {
        toast.success(
          "Shop created! Please check your email inbox to confirm your address, then sign in."
        );
        setMode("signin");
      }
    } catch (err: any) {
      toast.error(err?.message || "Could not complete shop registration.");
    } finally {
      setBusy(false);
    }
  };

  /* ── Password Reset via Email OTP ──────────────────────────────────────── */
  const handleRequestResetOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      toast.error("Enter your registered email address.");
      return;
    }
    setBusy(true);
    try {
      const res = await medusaRequest("/admin/users/password-reset-otp/request", {
        method: "POST",
        body: { email: cleanEmail },
      });
      if (res.ok) {
        toast.success(res.data?.message || `6-digit code sent to ${cleanEmail}`);
        setResetStage("confirm");
      } else if (res.status === 0) {
        // Fallback to Supabase magic reset email
        const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail);
        if (error) throw error;
        toast.success(`Password reset link sent to ${cleanEmail}`);
      } else {
        throw new Error(res.error || "Could not send reset code.");
      }
    } catch (err: any) {
      toast.error(err?.message || "Reset request failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmResetOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetOtp.trim() || newPassword.length < 6) {
      toast.error("Enter the 6-digit code and a new password (min 6 chars).");
      return;
    }
    setBusy(true);
    try {
      const res = await medusaRequest("/admin/users/password-reset-otp/confirm", {
        method: "POST",
        body: {
          email: email.trim().toLowerCase(),
          code: resetOtp.trim(),
          password: newPassword,
        },
      });
      if (!res.ok) throw new Error(res.error || "Invalid code.");
      toast.success("Password updated! You can sign in now.");
      setPassword("");
      setResetOtp("");
      setNewPassword("");
      setResetStage("request");
      setMode("signin");
    } catch (err: any) {
      toast.error(err?.message || "Could not reset password.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas text-ink grid grid-cols-1 lg:grid-cols-12">
      {/* Left Architectural Deep Pine Column */}
      <aside className="hidden lg:flex lg:col-span-5 bg-[#09322C] text-white p-10 xl:p-12 flex-col justify-between border-r border-white/10">
        <div className="space-y-8">
          <div className="flex items-center justify-between">
            <Link to="/" className="flex items-center gap-2.5">
              <RayvvinLogo variant="light" className="h-6" />
              <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#9EE0C9] border-l border-white/20 pl-2.5">
                Merchant UK
              </span>
            </Link>
            <Link
              to="/"
              className="text-xs text-white/70 hover:text-white inline-flex items-center gap-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Overview
            </Link>
          </div>

          <div className="space-y-4 pt-6">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#9EE0C9]">
              UK Diaspora Grocer Platform
            </p>
            <h1 className="font-display text-3xl xl:text-4xl font-bold leading-tight">
              Sell authentic African &amp; Nigerian produce to households across Britain.
            </h1>
            <p className="text-sm text-white/70 leading-relaxed">
              Manage your fresh produce stock, pack Royal Mail / DPD / Click &amp; Collect
              orders, and receive fast GBP (£) settlements directly to your UK business account.
            </p>
          </div>

          <div className="space-y-3 pt-4">
            {[
              {
                title: "GBP (£) First-Class Pricing & Payouts",
                desc: "Every order, promo code, and Faster Payments payout runs natively in British Pounds.",
              },
              {
                title: "Built for Ambient, Chilled & Frozen Produce",
                desc: "Tag yams, plantain, fresh ugu, smoked fish, swallow flours & halal meats cleanly.",
              },
              {
                title: "UK Couriers + In-Store Click & Collect",
                desc: "Print packing slips and send instant Royal Mail, DPD, Evri, or collection alerts.",
              },
            ].map((item) => (
              <div
                key={item.title}
                className="p-4 rounded-xl bg-white/[0.05] border border-white/10 flex items-start gap-3"
              >
                <CheckCircle2 className="w-4 h-4 text-[#9EE0C9] shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-semibold text-white">{item.title}</p>
                  <p className="text-xs text-white/65 mt-0.5 leading-relaxed">{item.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="pt-8 border-t border-white/10 flex items-center justify-between text-xs text-white/55">
          <span>Rayvvin UK Merchant Studio</span>
          <span>admin@rayvvin.com</span>
        </div>
      </aside>

      {/* Right Auth / Onboarding Form Panel */}
      <main className="lg:col-span-7 flex flex-col justify-between p-5 sm:p-10">
        <div className="flex items-center justify-between max-w-xl w-full mx-auto">
          <Link to="/" className="lg:hidden flex items-center gap-2">
            <RayvvinLogo variant={theme === "dark" ? "light" : "dark"} className="h-5" />
          </Link>
          <div className="hidden lg:block" />
          <button
            type="button"
            onClick={toggleTheme}
            className="w-9 h-9 rounded-lg border border-line bg-surface hover:bg-surface-subtle flex items-center justify-center text-muted-ink"
            aria-label="Toggle theme"
          >
            {theme === "dark" ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>

        <div className="max-w-xl w-full mx-auto my-8">
          {/* Mode Switcher */}
          <div className="inline-flex p-1 rounded-lg bg-surface border border-line mb-6">
            <button
              type="button"
              onClick={() => {
                setMode("signin");
                setStep(1);
              }}
              className={clsx(
                "px-4 py-1.5 rounded-md text-xs font-semibold transition-colors",
                mode === "signin"
                  ? "bg-[#09322C] text-white"
                  : "text-muted-ink hover:text-ink"
              )}
            >
              Merchant Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("signup");
                setStep(1);
              }}
              className={clsx(
                "px-4 py-1.5 rounded-md text-xs font-semibold transition-colors",
                mode === "signup"
                  ? "bg-[#09322C] text-white"
                  : "text-muted-ink hover:text-ink"
              )}
            >
              Open a UK Shop
            </button>
          </div>

          <div className="bg-surface border border-line rounded-2xl p-6 sm:p-8 shadow-hairline">
            {/* ── SIGN IN ──────────────────────────────────────────────── */}
            {mode === "signin" && (
              <form onSubmit={handleSignIn} className="space-y-5">
                <div>
                  <h2 className="font-display text-2xl font-bold text-ink">
                    Sign in to your shop
                  </h2>
                  <p className="text-xs sm:text-sm text-muted-ink mt-1">
                    Access your UK catalogue, packing queue, and GBP payout ledger.
                  </p>
                </div>

                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-ink mb-1.5">
                      Merchant Email
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-muted-ink absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        required
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@yourukshop.co.uk"
                        className="w-full h-10 pl-9 pr-3 rounded-lg bg-canvas border border-line text-sm focus:outline-none focus:border-brand"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-semibold text-ink">Password</label>
                      <button
                        type="button"
                        onClick={() => {
                          setMode("forgot");
                          setResetStage("request");
                        }}
                        className="text-xs font-semibold text-brand hover:underline"
                      >
                        Forgot password?
                      </button>
                    </div>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-muted-ink absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type={showPass ? "text" : "password"}
                        required
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter your password"
                        className="w-full h-10 pl-9 pr-10 rounded-lg bg-canvas border border-line text-sm focus:outline-none focus:border-brand"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPass((v) => !v)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-ink hover:text-ink"
                      >
                        {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full h-11 rounded-lg bg-[#09322C] hover:bg-[#10473f] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60 transition-colors"
                >
                  {busy ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <>
                      <span>Enter Merchant Studio</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>
            )}

            {/* ── SIGN UP STEP 1: ACCOUNT ──────────────────────────────── */}
            {mode === "signup" && step === 1 && (
              <form onSubmit={handleNextStep} className="space-y-5">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">
                      Step 1 of 2 · Owner Account
                    </p>
                    <h2 className="font-display text-2xl font-bold text-ink mt-0.5">
                      Create your merchant login
                    </h2>
                  </div>
                  <span className="tabular-money text-xs font-semibold px-2.5 py-1 rounded-md bg-surface-subtle text-brand border border-line">
                    GBP (£)
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-ink mb-1">
                      First Name *
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-muted-ink absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        required
                        value={firstName}
                        onChange={(e) => setFirstName(e.target.value)}
                        placeholder="e.g. Chidinma"
                        className="w-full h-10 pl-9 pr-3 rounded-lg bg-canvas border border-line text-sm focus:outline-none focus:border-brand"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-ink mb-1">
                      Last Name
                    </label>
                    <input
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      placeholder="e.g. Okafor"
                      className="w-full h-10 px-3 rounded-lg bg-canvas border border-line text-sm focus:outline-none focus:border-brand"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">
                    Business Email *
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-muted-ink absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="orders@yourshop.co.uk"
                      className="w-full h-10 pl-9 pr-3 rounded-lg bg-canvas border border-line text-sm focus:outline-none focus:border-brand"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">
                    UK Contact Phone
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-muted-ink absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+44 7700 900123"
                      className="w-full h-10 pl-9 pr-3 rounded-lg bg-canvas border border-line text-sm focus:outline-none focus:border-brand"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">
                    Password (min 6 characters) *
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-muted-ink absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPass ? "text" : "password"}
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Create a secure password"
                      className="w-full h-10 pl-9 pr-10 rounded-lg bg-canvas border border-line text-sm focus:outline-none focus:border-brand"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-ink"
                    >
                      {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full h-11 rounded-lg bg-[#09322C] hover:bg-[#10473f] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {busy ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <>
                      <span>Continue to UK Shop Details</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>
            )}

            {/* ── SIGN UP STEP 2: UK SHOP PROFILE ──────────────────────── */}
            {mode === "signup" && step === 2 && (
              <form onSubmit={handleCompleteSignup} className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">
                      Step 2 of 2 · UK Shop &amp; Dispatch Setup
                    </p>
                    <h2 className="font-display text-2xl font-bold text-ink mt-0.5">
                      Set up your storefront
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="text-xs font-semibold text-muted-ink hover:text-ink inline-flex items-center gap-1"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" /> Back
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-ink mb-1">
                      Shop / Business Name *
                    </label>
                    <div className="relative">
                      <Store className="w-4 h-4 text-muted-ink absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        required
                        value={shopName}
                        onChange={(e) => setShopName(e.target.value)}
                        placeholder="e.g. Eko Groceries London"
                        className="w-full h-10 pl-9 pr-3 rounded-lg bg-canvas border border-line text-sm focus:outline-none focus:border-brand"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-ink mb-1">
                      Primary Specialty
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
                    UK Street Address
                  </label>
                  <div className="relative">
                    <MapPin className="w-4 h-4 text-muted-ink absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="e.g. 42 Rye Lane, Peckham"
                      className="w-full h-10 pl-9 pr-3 rounded-lg bg-canvas border border-line text-sm focus:outline-none focus:border-brand"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div className="sm:col-span-1">
                    <label className="block text-xs font-semibold text-ink mb-1">
                      UK Postcode
                    </label>
                    <input
                      value={postcode}
                      onChange={(e) => setPostcode(e.target.value.toUpperCase())}
                      placeholder="SE15 5BS"
                      className="w-full h-10 px-3 rounded-lg bg-canvas border border-line text-sm font-mono uppercase focus:outline-none focus:border-brand"
                    />
                  </div>
                  <div className="sm:col-span-1">
                    <label className="block text-xs font-semibold text-ink mb-1">
                      UK City / Borough
                    </label>
                    <select
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="w-full h-10 px-2.5 rounded-lg bg-canvas border border-line text-sm focus:outline-none focus:border-brand"
                    >
                      {UK_DIASPORA_CITIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-1">
                    <label className="block text-xs font-semibold text-ink mb-1">
                      FSA Hygiene Rating
                    </label>
                    <select
                      value={hygieneRating}
                      onChange={(e) => setHygieneRating(e.target.value)}
                      className="w-full h-10 px-2.5 rounded-lg bg-canvas border border-line text-sm focus:outline-none focus:border-brand"
                    >
                      <option value="5">5 — Very Good</option>
                      <option value="4">4 — Good</option>
                      <option value="3">3 — Satisfactory</option>
                      <option value="awaiting">Awaiting Inspection</option>
                      <option value="na">Not Applicable (Non-Food)</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-ink mb-1.5">
                    How will you fulfil UK orders?
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {(Object.keys(DELIVERY_MODE_META) as UkDeliveryMode[]).map((m) => {
                      const active = deliveryModes.includes(m);
                      return (
                        <button
                          key={m}
                          type="button"
                          onClick={() => toggleDeliveryMode(m)}
                          className={clsx(
                            "p-2.5 rounded-lg border text-left transition-colors",
                            active
                              ? "border-brand bg-surface-subtle text-ink"
                              : "border-line bg-canvas text-muted-ink hover:text-ink"
                          )}
                        >
                          <p className="text-xs font-semibold">{DELIVERY_MODE_META[m].label}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full h-11 rounded-lg bg-[#09322C] hover:bg-[#10473f] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60 mt-2"
                >
                  {busy ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <>
                      <ShieldCheck className="w-4 h-4" />
                      <span>Launch My UK Shop &amp; GBP Wallet</span>
                    </>
                  )}
                </button>
              </form>
            )}

            {/* ── FORGOT PASSWORD ──────────────────────────────────────── */}
            {mode === "forgot" && (
              <div className="space-y-5">
                <button
                  type="button"
                  onClick={() => setMode("signin")}
                  className="text-xs font-semibold text-muted-ink hover:text-ink inline-flex items-center gap-1"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Back to Sign In
                </button>

                <div>
                  <h2 className="font-display text-2xl font-bold text-ink">
                    Reset merchant password
                  </h2>
                  <p className="text-xs text-muted-ink mt-1">
                    We&apos;ll send a 6-digit verification code to your registered email address.
                  </p>
                </div>

                {resetStage === "request" ? (
                  <form onSubmit={handleRequestResetOtp} className="space-y-4">
                    <div>
                      <label className="block text-xs font-semibold text-ink mb-1">
                        Registered Email
                      </label>
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@yourukshop.co.uk"
                        className="w-full h-10 px-3 rounded-lg bg-canvas border border-line text-sm focus:outline-none focus:border-brand"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full h-10 rounded-lg bg-[#09322C] text-white text-xs font-semibold inline-flex items-center justify-center gap-2"
                    >
                      {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
                      <span>Send 6-Digit Reset Code</span>
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleConfirmResetOtp} className="space-y-4">
                    <div>
                      <label className="block text-xs font-semibold text-ink mb-1">
                        6-Digit Verification Code
                      </label>
                      <input
                        required
                        maxLength={6}
                        value={resetOtp}
                        onChange={(e) => setResetOtp(e.target.value.replace(/\D/g, ""))}
                        placeholder="123456"
                        className="w-full h-10 px-3 rounded-lg bg-canvas border border-line text-sm font-mono tracking-widest focus:outline-none focus:border-brand"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-ink mb-1">
                        New Password
                      </label>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="At least 6 characters"
                        className="w-full h-10 px-3 rounded-lg bg-canvas border border-line text-sm focus:outline-none focus:border-brand"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full h-10 rounded-lg bg-[#09322C] text-white text-xs font-semibold inline-flex items-center justify-center gap-2"
                    >
                      {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                      <span>Update Password</span>
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>
        </div>

        <p className="text-center text-[11px] text-muted-ink">
          Rayvvin UK Ltd · GBP (£) Settlement Infrastructure · Protected by Supabase Auth
        </p>
      </main>
    </div>
  );
};
