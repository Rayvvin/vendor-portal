import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
} from "react";
import { supabase } from "../../supabase/SupabaseConfig";
import { MerchantIdentity, TradingStatus } from "../types";
import { clearMedusaAuth, resolveMerchantIdentity } from "../services/api";

export interface StudioCounts {
  ordersToPack: number;
  lowStockItems: number;
  activePromos: number;
  pendingPayouts: number;
}

export interface StudioAlertItem {
  id: string;
  kind: "order" | "stock";
  title: string;
  subtitle: string;
  to: string;
  createdAt?: string;
}

interface MerchantContextValue {
  loading: boolean;
  isAuthenticated: boolean;
  scopeBlocked: boolean;
  identity: MerchantIdentity | null;
  theme: "light" | "dark";
  toggleTheme: () => void;
  tradingStatus: TradingStatus;
  updateTradingStatus: (status: TradingStatus) => Promise<void>;
  counts: StudioCounts;
  alerts: StudioAlertItem[];
  commandOpen: boolean;
  setCommandOpen: (open: boolean) => void;
  refreshIdentity: () => Promise<void>;
  refreshMetrics: () => Promise<void>;
  signOut: () => Promise<void>;
}

const MerchantContext = createContext<MerchantContextValue | undefined>(undefined);
const THEME_STORAGE_KEY = "rayvvin_studio_theme";

export const MerchantProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [loading, setLoading] = useState(true);
  const [identity, setIdentity] = useState<MerchantIdentity | null>(null);
  const [tradingStatus, setTradingStatus] = useState<TradingStatus>("open");
  const [theme, setTheme] = useState<"light" | "dark">(() => {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    return saved === "dark" ? "dark" : "light";
  });
  const [commandOpen, setCommandOpen] = useState(false);
  const [counts, setCounts] = useState<StudioCounts>({
    ordersToPack: 0,
    lowStockItems: 0,
    activePromos: 0,
    pendingPayouts: 0,
  });
  const [alerts, setAlerts] = useState<StudioAlertItem[]>([]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  }, []);

  const hydrateSession = useCallback(async () => {
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.user) {
        setIdentity(null);
        setLoading(false);
        return;
      }
      const resolved = await resolveMerchantIdentity(session.user);
      setIdentity(resolved);
      const savedStatus = resolved.shop?.metadata?.trading_status;
      if (savedStatus === "open" || savedStatus === "busy" || savedStatus === "paused") {
        setTradingStatus(savedStatus);
      } else {
        setTradingStatus("open");
      }
    } catch (err) {
      console.error("Merchant session hydration error:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshMetrics = useCallback(async () => {
    if (!identity?.storeId) {
      setCounts({ ordersToPack: 0, lowStockItems: 0, activePromos: 0, pendingPayouts: 0 });
      setAlerts([]);
      return;
    }

    try {
      const storeId = identity.storeId;
      const userId = identity.medusaUserId || identity.authUserId;

      const [ordRes, prodRes, promoRes, payoutRes] = await Promise.all([
        supabase
          .from("order")
          .select("id, display_id, email, created_at, fulfillment_status", { count: "exact" })
          .eq("store_id", storeId)
          .eq("fulfillment_status", "not_fulfilled")
          .neq("status", "canceled")
          .order("created_at", { ascending: false })
          .limit(6),
        supabase
          .from("product")
          .select("id, title, status")
          .eq("store_id", storeId)
          .is("deleted_at", null)
          .limit(180),
        supabase
          .from("discount")
          .select("id, metadata, is_disabled")
          .is("deleted_at", null)
          .eq("is_disabled", false)
          .limit(120),
        supabase
          .from("vendor_payout")
          .select("id", { count: "exact", head: true })
          .or(`store_id.eq.${storeId},user_id.eq.${userId}`)
          .in("status", ["pending", "processing"]),
      ]);

      const prodIds = (prodRes.data || []).map((p: any) => p.id);
      const prodTitleMap: Record<string, string> = {};
      (prodRes.data || []).forEach((p: any) => {
        prodTitleMap[p.id] = p.title;
      });

      let lowStockCount = 0;
      const lowStockAlerts: StudioAlertItem[] = [];
      if (prodIds.length > 0) {
        const { data: lowVars } = await supabase
          .from("product_variant")
          .select("id, product_id, title, inventory_quantity")
          .in("product_id", prodIds)
          .is("deleted_at", null)
          .lte("inventory_quantity", 5)
          .order("inventory_quantity", { ascending: true })
          .limit(20);

        lowStockCount = (lowVars || []).length;
        (lowVars || []).slice(0, 4).forEach((v: any) => {
          lowStockAlerts.push({
            id: `stock-${v.id}`,
            kind: "stock",
            title: prodTitleMap[v.product_id] || "Product",
            subtitle:
              Number(v.inventory_quantity || 0) <= 0
                ? `${v.title || "Standard"} · Out of stock`
                : `${v.title || "Standard"} · Only ${v.inventory_quantity} left`,
            to: `/studio/catalogue/${v.product_id}`,
          });
        });
      }

      const activePromos = (promoRes.data || []).filter(
        (d: any) => d?.metadata?.store_id === storeId
      ).length;

      const orderAlerts: StudioAlertItem[] = (ordRes.data || []).slice(0, 4).map((o: any) => ({
        id: `order-${o.id}`,
        kind: "order",
        title: `Order #${o.display_id} awaiting packing`,
        subtitle: o.email || "UK Shopper",
        to: `/studio/orders/${o.id}`,
        createdAt: o.created_at,
      }));

      setCounts({
        ordersToPack: ordRes.count ?? (ordRes.data || []).length,
        lowStockItems: lowStockCount,
        activePromos,
        pendingPayouts: payoutRes.count ?? 0,
      });
      setAlerts([...orderAlerts, ...lowStockAlerts]);
    } catch (_) {}
  }, [identity]);

  const updateTradingStatus = useCallback(
    async (next: TradingStatus) => {
      setTradingStatus(next);
      if (!identity?.storeId) return;
      const nextMeta = {
        ...(identity.shop?.metadata || {}),
        trading_status: next,
      };
      await supabase
        .from("store")
        .update({ metadata: nextMeta, updated_at: new Date().toISOString() })
        .eq("id", identity.storeId);
      setIdentity((prev) =>
        prev && prev.shop
          ? { ...prev, shop: { ...prev.shop, metadata: nextMeta } }
          : prev
      );
    },
    [identity]
  );

  useEffect(() => {
    hydrateSession();
    const { data: sub } = supabase.auth.onAuthStateChange((_ev, session) => {
      if (!session?.user) {
        setIdentity(null);
        setLoading(false);
      } else {
        hydrateSession();
      }
    });
    return () => sub.subscription.unsubscribe();
  }, [hydrateSession]);

  useEffect(() => {
    if (identity) {
      refreshMetrics();
    }
  }, [identity, refreshMetrics]);

  // Global Cmd+K / Ctrl+K shortcut
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const signOut = useCallback(async () => {
    clearMedusaAuth();
    await supabase.auth.signOut();
    setIdentity(null);
  }, []);

  const scopeBlocked = Boolean(
    identity &&
      (identity.isPlatformAdmin ||
        identity.role === "admin" ||
        identity.metadata?.account_scope === "superadmin")
  );

  return (
    <MerchantContext.Provider
      value={{
        loading,
        isAuthenticated: Boolean(identity && !scopeBlocked),
        scopeBlocked,
        identity,
        theme,
        toggleTheme,
        tradingStatus,
        updateTradingStatus,
        counts,
        alerts,
        commandOpen,
        setCommandOpen,
        refreshIdentity: hydrateSession,
        refreshMetrics,
        signOut,
      }}
    >
      {children}
    </MerchantContext.Provider>
  );
};

export function useMerchant(): MerchantContextValue {
  const ctx = useContext(MerchantContext);
  if (!ctx) throw new Error("useMerchant must be used inside MerchantProvider");
  return ctx;
}
