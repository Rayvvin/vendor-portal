import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Bell,
  ChevronDown,
  Command,
  ExternalLink,
  LayoutGrid,
  LogOut,
  Menu,
  Moon,
  Package,
  Plus,
  PoundSterling,
  Search,
  ShoppingBag,
  Store,
  Sun,
  Tag,
  Truck,
  Users,
  X,
} from "lucide-react";
import clsx from "clsx";
import { toast } from "sonner";
import { useMerchant } from "../context/MerchantContext";
import { formatShopLocation, RAYVVIN_STOREFRONT_URL } from "../constants";
import { TradingStatus } from "../types";
import { RayvvinLogo } from "./primitives";

interface NavTab {
  id: string;
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
  exact?: boolean;
}

const TRADING_STATUS_META: Record<
  TradingStatus,
  { label: string; dot: string; note: string }
> = {
  open: {
    label: "Shop Open",
    dot: "bg-emerald-400",
    note: "Accepting UK online orders & collection",
  },
  busy: {
    label: "Busy Prep",
    dot: "bg-amber-400",
    note: "Slightly extended dispatch window",
  },
  paused: {
    label: "Orders Paused",
    dot: "bg-rose-400",
    note: "Temporarily paused (holiday / restock)",
  },
};

export const StudioShell: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const {
    identity,
    theme,
    toggleTheme,
    tradingStatus,
    updateTradingStatus,
    counts,
    alerts,
    commandOpen,
    setCommandOpen,
    signOut,
  } = useMerchant();

  const location = useLocation();
  const navigate = useNavigate();

  const [statusMenuOpen, setStatusMenuOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState("");

  const headerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setStatusMenuOpen(false);
    setAlertsOpen(false);
    setAccountOpen(false);
    setMobileMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) {
        setStatusMenuOpen(false);
        setAlertsOpen(false);
        setAccountOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const navTabs: NavTab[] = useMemo(
    () => [
      { id: "overview", label: "Overview", to: "/studio", icon: LayoutGrid, exact: true },
      {
        id: "catalogue",
        label: "Catalogue",
        to: "/studio/catalogue",
        icon: Package,
        badge: counts.lowStockItems > 0 ? counts.lowStockItems : undefined,
      },
      {
        id: "orders",
        label: "Orders",
        to: "/studio/orders",
        icon: ShoppingBag,
        badge: counts.ordersToPack > 0 ? counts.ordersToPack : undefined,
      },
      { id: "dispatch", label: "UK Dispatch", to: "/studio/dispatch", icon: Truck },
      { id: "shoppers", label: "Shoppers", to: "/studio/shoppers", icon: Users },
      {
        id: "promotions",
        label: "Promotions",
        to: "/studio/promotions",
        icon: Tag,
        badge: counts.activePromos > 0 ? counts.activePromos : undefined,
      },
      {
        id: "payouts",
        label: "Payouts (£)",
        to: "/studio/payouts",
        icon: PoundSterling,
      },
      { id: "shop", label: "Shop Profile", to: "/studio/shop", icon: Store },
    ],
    [counts]
  );

  const isTabActive = (tab: NavTab) => {
    if (tab.exact) return location.pathname === tab.to;
    return (
      location.pathname === tab.to || location.pathname.startsWith(tab.to + "/")
    );
  };

  const commandActions = useMemo(() => {
    const list = [
      {
        label: "Add New Produce / Grocery Listing",
        group: "Quick Action",
        run: () => navigate("/studio/catalogue/new"),
      },
      {
        label: "Open Orders Needing Packing",
        group: "Quick Action",
        run: () => navigate("/studio/orders"),
      },
      {
        label: "Request GBP Payout to UK Bank",
        group: "Finance",
        run: () => navigate("/studio/payouts"),
      },
      {
        label: "Configure UK Couriers & Click & Collect",
        group: "Dispatch",
        run: () => navigate("/studio/dispatch"),
      },
      ...navTabs.map((t) => ({
        label: `Go to ${t.label}`,
        group: "Navigate",
        run: () => navigate(t.to),
      })),
      {
        label: `Switch to ${theme === "dark" ? "Light" : "Dark"} Theme`,
        group: "Appearance",
        run: () => toggleTheme(),
      },
    ];
    if (!cmdQuery.trim()) return list;
    const q = cmdQuery.toLowerCase();
    return list.filter(
      (i) =>
        i.label.toLowerCase().includes(q) || i.group.toLowerCase().includes(q)
    );
  }, [navTabs, theme, cmdQuery, navigate, toggleTheme]);

  const shopName = identity?.shop?.name || "Your UK Shop";
  const shopLoc = formatShopLocation(identity?.shop?.metadata);
  const statusInfo = TRADING_STATUS_META[tradingStatus];

  const handleStatusChange = async (next: TradingStatus) => {
    setStatusMenuOpen(false);
    await updateTradingStatus(next);
    toast.success(`Shop status updated to ${TRADING_STATUS_META[next].label}`);
  };

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col">
      {/* ── TIER 1: Deep Obsidian Pine Top Masthead ──────────────────────── */}
      <header
        ref={headerRef}
        className="sticky top-0 z-40 no-print bg-[#09322C] text-white border-b border-white/10"
      >
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          {/* Left: Brand Wordmark + Shop Pill + Trading Status */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 rounded-md text-white/80 hover:text-white hover:bg-white/10"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            <Link to="/studio" className="flex items-center gap-2.5 shrink-0">
              <RayvvinLogo variant="light" className="h-[22px]" />
              <span className="hidden sm:inline-block text-[10px] font-semibold uppercase tracking-[0.16em] text-[#9EE0C9] border-l border-white/20 pl-2.5">
                Merchant UK
              </span>
            </Link>

            {/* Active UK Shop & Trading Status Switcher */}
            <div className="relative hidden md:block ml-2">
              <button
                type="button"
                onClick={() => {
                  setStatusMenuOpen((o) => !o);
                  setAlertsOpen(false);
                  setAccountOpen(false);
                }}
                className="h-8 px-3 rounded-lg bg-white/[0.08] hover:bg-white/[0.13] border border-white/15 flex items-center gap-2 text-xs transition-colors max-w-[280px]"
              >
                <span className={clsx("w-2 h-2 rounded-full shrink-0", statusInfo.dot)} />
                <span className="font-semibold text-white truncate">{shopName}</span>
                <span className="text-[10px] text-white/60 font-mono truncate hidden xl:inline">
                  {shopLoc}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-white/65 shrink-0" />
              </button>

              {statusMenuOpen && (
                <div className="absolute left-0 mt-2 w-72 rounded-xl bg-surface text-ink border border-line shadow-sheet p-2 z-50">
                  <div className="px-2.5 py-2 border-b border-line mb-1.5">
                    <p className="text-xs font-bold text-ink truncate">{shopName}</p>
                    <p className="text-[11px] text-muted-ink truncate">{shopLoc} · GBP (£)</p>
                  </div>
                  <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-ink">
                    Live Trading Status
                  </p>
                  {(["open", "busy", "paused"] as TradingStatus[]).map((st) => {
                    const info = TRADING_STATUS_META[st];
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() => handleStatusChange(st)}
                        className={clsx(
                          "w-full px-2.5 py-2 rounded-lg text-left flex items-start gap-2.5 transition-colors",
                          tradingStatus === st
                            ? "bg-surface-subtle text-ink"
                            : "hover:bg-muted/60 text-muted-ink hover:text-ink"
                        )}
                      >
                        <span className={clsx("w-2 h-2 rounded-full mt-1.5 shrink-0", info.dot)} />
                        <div>
                          <p className="text-xs font-semibold text-ink">{info.label}</p>
                          <p className="text-[11px] text-muted-ink">{info.note}</p>
                        </div>
                      </button>
                    );
                  })}
                  <div className="border-t border-line mt-1.5 pt-1.5">
                    <Link
                      to="/studio/shop"
                      className="flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-semibold text-brand hover:bg-surface-subtle"
                    >
                      <span>Edit UK Shop Profile & Hours</span>
                      <Store className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Center: Command Search Trigger */}
          <button
            type="button"
            onClick={() => setCommandOpen(true)}
            className="hidden sm:flex items-center justify-between gap-3 h-8 px-3 rounded-lg bg-white/[0.08] hover:bg-white/[0.13] border border-white/15 text-xs text-white/70 w-60 lg:w-80 transition-colors"
          >
            <span className="flex items-center gap-2 truncate">
              <Search className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Jump to orders, produce, payouts…</span>
            </span>
            <kbd className="hidden md:inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-white/10 text-[10px] font-mono text-white/80">
              <Command className="w-2.5 h-2.5" />K
            </kbd>
          </button>

          {/* Right: Quick Add, Alerts Bell, Theme, Account */}
          <div className="flex items-center gap-2">
            <Link
              to="/studio/catalogue/new"
              className="h-8 px-3 rounded-lg bg-[#2C7865] hover:bg-[#358e78] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors border border-white/15"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Add Produce</span>
            </Link>

            {/* Alerts Popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setAlertsOpen((o) => !o);
                  setStatusMenuOpen(false);
                  setAccountOpen(false);
                }}
                className="relative w-8 h-8 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] border border-white/15 flex items-center justify-center text-white/85 transition-colors"
                aria-label="Shop alerts"
              >
                <Bell className="w-4 h-4" />
                {alerts.length > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#D96B27] text-white text-[9px] font-bold flex items-center justify-center">
                    {alerts.length > 9 ? "9+" : alerts.length}
                  </span>
                )}
              </button>

              {alertsOpen && (
                <div className="absolute right-0 mt-2 w-[calc(100vw-2rem)] sm:w-80 max-w-sm rounded-xl bg-surface text-ink border border-line shadow-sheet overflow-hidden z-50">
                  <div className="px-4 py-3 border-b border-line flex items-center justify-between">
                    <span className="font-display text-xs font-bold">
                      Shop Alerts ({alerts.length})
                    </span>
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-ink">
                      Live Queue
                    </span>
                  </div>
                  {alerts.length === 0 ? (
                    <div className="p-6 text-center text-xs text-muted-ink">
                      All caught up — no unfulfilled orders or low-stock alerts right now.
                    </div>
                  ) : (
                    <div className="divide-y divide-line max-h-72 overflow-y-auto studio-scroll">
                      {alerts.map((a) => (
                        <Link
                          key={a.id}
                          to={a.to}
                          className="block px-4 py-3 hover:bg-surface-subtle transition-colors"
                        >
                          <div className="flex items-center gap-2">
                            <span
                              className={clsx(
                                "w-1.5 h-1.5 rounded-full shrink-0",
                                a.kind === "order" ? "bg-[#D96B27]" : "bg-amber-500"
                              )}
                            />
                            <p className="text-xs font-semibold text-ink truncate">
                              {a.title}
                            </p>
                          </div>
                          <p className="text-[11px] text-muted-ink mt-0.5 pl-3.5 truncate">
                            {a.subtitle}
                          </p>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              className="w-8 h-8 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] border border-white/15 flex items-center justify-center text-white/85 transition-colors"
              aria-label="Toggle theme"
            >
              {theme === "dark" ? (
                <Sun className="w-4 h-4 text-amber-300" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>

            {/* Account Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setAccountOpen((o) => !o);
                  setAlertsOpen(false);
                  setStatusMenuOpen(false);
                }}
                className="h-8 pl-1.5 pr-2 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] border border-white/15 flex items-center gap-2 transition-colors"
              >
                <span className="w-6 h-6 rounded-md bg-[#E7F4EF] text-[#09322C] text-[11px] font-bold flex items-center justify-center uppercase">
                  {(identity?.firstName || identity?.email || "R").slice(0, 2)}
                </span>
                <ChevronDown className="w-3 h-3 text-white/70 hidden sm:block" />
              </button>

              {accountOpen && (
                <div className="absolute right-0 mt-2 w-60 rounded-xl bg-surface text-ink border border-line shadow-sheet p-1.5 z-50">
                  <div className="px-3 py-2 border-b border-line mb-1">
                    <p className="text-xs font-bold text-ink truncate">
                      {identity?.fullName}
                    </p>
                    <p className="text-[11px] text-muted-ink truncate">
                      {identity?.email}
                    </p>
                  </div>
                  <Link
                    to="/studio/shop"
                    className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-ink hover:bg-surface-subtle"
                  >
                    <Store className="w-3.5 h-3.5 text-muted-ink" />
                    <span>Shop Profile & Hours</span>
                  </Link>
                  <a
                    href={RAYVVIN_STOREFRONT_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium text-ink hover:bg-surface-subtle"
                  >
                    <span className="flex items-center gap-2">
                      <ExternalLink className="w-3.5 h-3.5 text-muted-ink" />
                      <span>Rayvvin UK Storefront</span>
                    </span>
                  </a>
                  <button
                    type="button"
                    onClick={async () => {
                      await signOut();
                      navigate("/auth", { replace: true });
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 mt-1 border-t border-line pt-2"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* ── TIER 2: Desktop Horizontal Navigation Rail ─────────────────── */}
        <nav className="hidden lg:block bg-surface text-ink border-b border-line">
          <div className="max-w-[1400px] mx-auto px-6 flex items-center gap-1 overflow-x-auto studio-scroll">
            {navTabs.map((tab) => {
              const active = isTabActive(tab);
              const Icon = tab.icon;
              return (
                <Link
                  key={tab.id}
                  to={tab.to}
                  className={clsx(
                    "relative h-12 px-3.5 inline-flex items-center gap-2 text-[13px] font-semibold whitespace-nowrap transition-colors",
                    active
                      ? "text-ink"
                      : "text-muted-ink hover:text-ink"
                  )}
                >
                  <Icon
                    className={clsx(
                      "w-4 h-4 shrink-0",
                      active ? "text-brand" : "text-muted-ink"
                    )}
                  />
                  <span>{tab.label}</span>
                  {tab.badge !== undefined && (
                    <span
                      className={clsx(
                        "tabular-money text-[10px] font-semibold px-1.5 py-0.5 rounded",
                        tab.id === "orders"
                          ? "bg-[#D96B27]/15 text-[#B85214] dark:text-orange-300"
                          : "bg-brand/12 text-brand"
                      )}
                    >
                      {tab.badge}
                    </span>
                  )}
                  {active && (
                    <motion.span
                      layoutId="rayvvinTopNavLine"
                      className="absolute bottom-0 left-2 right-2 h-[2.5px] bg-brand rounded-t-full"
                    />
                  )}
                </Link>
              );
            })}
          </div>
        </nav>
      </header>

      {/* ── Main Workspace Canvas ────────────────────────────────────────── */}
      <main className="flex-1 w-full max-w-[1400px] mx-auto px-4 sm:px-6 py-6 sm:py-8 pb-24 lg:pb-12">
        {children}
      </main>

      {/* ── Mobile Bottom Quick Bar ──────────────────────────────────────── */}
      <nav
        aria-label="Mobile quick navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 no-print bg-surface/95 backdrop-blur-md border-t border-line px-1.5 pt-1.5 safe-pb grid grid-cols-5 gap-1 shadow-[0_-4px_20px_-6px_rgba(9,50,44,0.12)]"
      >
        {navTabs.slice(0, 4).concat([navTabs[6]]).map((tab) => {
          const active = isTabActive(tab);
          const Icon = tab.icon;
          return (
            <Link
              key={tab.id}
              to={tab.to}
              className={clsx(
                "relative flex flex-col items-center justify-center min-h-[46px] py-1 rounded-lg text-[10px] font-semibold transition-colors",
                active ? "text-brand bg-surface-subtle" : "text-muted-ink"
              )}
            >
              <Icon className="w-4 h-4 mb-0.5" />
              <span className="truncate max-w-full">{tab.label.replace(" (£)", "")}</span>
              {tab.badge !== undefined && (
                <span className="absolute top-0.5 right-2 min-w-[16px] h-4 px-1 rounded-full bg-[#D96B27] text-white text-[9px] font-bold flex items-center justify-center">
                  {tab.badge > 9 ? "9+" : tab.badge}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      {/* ── Mobile Slide Drawer Menu ─────────────────────────────────────── */}
      {mobileMenuOpen &&
        createPortal(
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div
              className="fixed inset-0 bg-[#09322C]/55 backdrop-blur-[2px]"
              onClick={() => setMobileMenuOpen(false)}
            />
            <div className="relative z-10 w-80 max-w-[86vw] bg-surface h-[100dvh] border-r border-line flex flex-col">
              <div className="h-14 px-4 bg-[#09322C] text-white flex items-center justify-between shrink-0">
                <RayvvinLogo variant="light" className="h-5" />
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-2 rounded-md text-white/80 hover:bg-white/10"
                  aria-label="Close menu"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-4 border-b border-line bg-surface-subtle/60 space-y-2.5 shrink-0">
                <div>
                  <p className="text-xs font-bold text-ink truncate">{shopName}</p>
                  <p className="text-[11px] text-muted-ink truncate">{shopLoc} · GBP (£)</p>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(["open", "busy", "paused"] as TradingStatus[]).map((st) => {
                    const info = TRADING_STATUS_META[st];
                    const active = tradingStatus === st;
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() => handleStatusChange(st)}
                        className={clsx(
                          "h-8 px-2 rounded-lg text-[10px] font-bold flex items-center justify-center gap-1.5 border transition-colors",
                          active
                            ? "bg-[#09322C] text-white border-[#09322C]"
                            : "bg-surface text-muted-ink border-line hover:text-ink"
                        )}
                      >
                        <span className={clsx("w-1.5 h-1.5 rounded-full shrink-0", info.dot)} />
                        <span className="capitalize">{st}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="flex-1 overflow-y-auto p-2 space-y-0.5 studio-scroll">
                {navTabs.map((tab) => {
                  const active = isTabActive(tab);
                  const Icon = tab.icon;
                  return (
                    <Link
                      key={tab.id}
                      to={tab.to}
                      className={clsx(
                        "flex items-center justify-between px-3 py-3 rounded-lg text-xs font-semibold",
                        active
                          ? "bg-surface-subtle text-brand"
                          : "text-ink hover:bg-muted/60"
                      )}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className="w-4 h-4" />
                        {tab.label}
                      </span>
                      {tab.badge !== undefined && (
                        <span className="tabular-money text-[10px] px-1.5 py-0.5 rounded bg-[#D96B27]/15 text-[#B85214]">
                          {tab.badge}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
              <div className="p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-line shrink-0">
                <button
                  type="button"
                  onClick={async () => {
                    await signOut();
                    navigate("/auth", { replace: true });
                  }}
                  className="w-full h-10 rounded-lg border border-line text-xs font-semibold text-rose-600 hover:bg-rose-500/10 flex items-center justify-center gap-2"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign Out
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* ── Global Cmd+K Command Bar ─────────────────────────────────────── */}
      {commandOpen &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-start justify-center pt-[14vh] px-4">
            <div
              className="fixed inset-0 bg-[#09322C]/50 backdrop-blur-[2px]"
              onClick={() => {
                setCommandOpen(false);
                setCmdQuery("");
              }}
            />
            <div className="relative z-10 w-full max-w-lg bg-surface border border-line rounded-xl shadow-sheet overflow-hidden">
              <div className="flex items-center gap-2.5 px-4 h-12 border-b border-line">
                <Search className="w-4 h-4 text-muted-ink shrink-0" />
                <input
                  autoFocus
                  value={cmdQuery}
                  onChange={(e) => setCmdQuery(e.target.value)}
                  placeholder="Type a command or destination…"
                  className="flex-1 bg-transparent text-sm text-ink placeholder:text-muted-ink focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    setCommandOpen(false);
                    setCmdQuery("");
                  }}
                  className="text-[10px] font-mono px-1.5 py-0.5 rounded border border-line text-muted-ink"
                >
                  ESC
                </button>
              </div>
              <div className="max-h-72 overflow-y-auto p-1.5 studio-scroll">
                {commandActions.length === 0 ? (
                  <p className="py-8 text-center text-xs text-muted-ink">
                    No matching commands
                  </p>
                ) : (
                  commandActions.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => {
                        setCommandOpen(false);
                        setCmdQuery("");
                        item.run();
                      }}
                      className="w-full px-3 py-2.5 rounded-lg text-left hover:bg-surface-subtle flex items-center justify-between gap-2 transition-colors"
                    >
                      <span className="text-xs font-semibold text-ink">
                        {item.label}
                      </span>
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-ink">
                        {item.group}
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
