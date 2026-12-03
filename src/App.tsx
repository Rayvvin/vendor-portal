import React from "react";
import {
  BrowserRouter,
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { Toaster } from "sonner";
import { MerchantProvider, useMerchant } from "./studio/context/MerchantContext";
import { StudioShell } from "./studio/components/StudioShell";
import { RayvvinLogo, StudioErrorBoundary } from "./studio/components/primitives";
import { LandingGatewayPage } from "./studio/pages/LandingGatewayPage";
import { AuthGatewayPage } from "./studio/pages/AuthGatewayPage";
import { OverviewDashboardPage } from "./studio/pages/OverviewDashboardPage";
import { CataloguePage } from "./studio/pages/CataloguePage";
import { ProductStudioPage } from "./studio/pages/ProductStudioPage";
import { OrdersQueuePage } from "./studio/pages/OrdersQueuePage";
import { OrderWorkbenchPage } from "./studio/pages/OrderWorkbenchPage";
import { DispatchHubPage } from "./studio/pages/DispatchHubPage";
import { ShoppersPage } from "./studio/pages/ShoppersPage";
import { PromotionsPage } from "./studio/pages/PromotionsPage";
import { TreasuryPage } from "./studio/pages/TreasuryPage";
import { ShopProfilePage } from "./studio/pages/ShopProfilePage";

const StudioSplash: React.FC = () => (
  <div className="min-h-screen bg-canvas text-ink flex flex-col items-center justify-center gap-4">
    <RayvvinLogo variant="dark" className="h-7 dark:invert" />
    <div className="w-8 h-8 rounded-full border-2 border-line border-t-brand animate-spin" />
    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-ink">
      Loading Merchant Studio UK
    </p>
  </div>
);

const ScopeSeparatedScreen: React.FC = () => {
  const { identity, signOut } = useMerchant();
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-canvas text-ink flex items-center justify-center p-6">
      <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-8 text-center shadow-sheet space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#09322C] text-[#9EE0C9] font-mono text-xs font-bold">
          HQ
        </div>
        <h1 className="font-display text-xl font-bold text-ink">
          Rayvvin HQ Superadmin Account
        </h1>
        <p className="text-sm text-muted-ink leading-relaxed">
          You&apos;re signed in as <strong className="text-ink">{identity?.email}</strong>{" "}
          (Superadmin HQ scope). Merchant Studio is strictly isolated to UK shop owner accounts.
        </p>
        <div className="pt-2 flex flex-col gap-2.5">
          <a
            href="https://admin.rayvvin.com"
            className="w-full h-10 rounded-xl bg-[#09322C] hover:bg-[#10473f] text-white text-xs font-bold inline-flex items-center justify-center"
          >
            Open Rayvvin HQ Control Plane
          </a>
          <button
            type="button"
            onClick={async () => {
              await signOut();
              navigate("/auth", { replace: true });
            }}
            className="w-full h-10 rounded-xl border border-line hover:bg-surface-subtle text-xs font-bold text-ink"
          >
            Sign Out &amp; Switch to Merchant Account
          </button>
        </div>
      </div>
    </div>
  );
};

const ProtectedStudioLayout: React.FC = () => {
  const { loading, isAuthenticated, scopeBlocked } = useMerchant();
  const location = useLocation();
  const navigate = useNavigate();

  if (loading) return <StudioSplash />;
  if (scopeBlocked) return <ScopeSeparatedScreen />;
  if (!isAuthenticated) return <Navigate to="/auth" replace />;

  return (
    <StudioShell>
      <StudioErrorBoundary
        resetKey={location.pathname}
        onGoHome={() => navigate("/studio")}
      >
        <Outlet />
      </StudioErrorBoundary>
    </StudioShell>
  );
};

const RootEntry: React.FC = () => {
  const { loading, isAuthenticated, scopeBlocked } = useMerchant();
  if (loading) return <StudioSplash />;
  if (scopeBlocked) return <ScopeSeparatedScreen />;
  if (isAuthenticated) return <Navigate to="/studio" replace />;
  return <LandingGatewayPage />;
};

export const App: React.FC = () => {
  return (
    <BrowserRouter>
      <MerchantProvider>
        <Toaster richColors closeButton position="top-right" />
        <Routes>
          {/* Public UK Merchant Gateway */}
          <Route path="/" element={<RootEntry />} />
          <Route path="/welcome" element={<LandingGatewayPage />} />
          <Route path="/auth" element={<AuthGatewayPage />} />

          {/* Rayvvin UK Merchant Studio */}
          <Route path="/studio" element={<ProtectedStudioLayout />}>
            <Route index element={<OverviewDashboardPage />} />
            <Route path="catalogue" element={<CataloguePage />} />
            <Route path="catalogue/new" element={<ProductStudioPage />} />
            <Route path="catalogue/:id" element={<ProductStudioPage />} />
            <Route path="orders" element={<OrdersQueuePage />} />
            <Route path="orders/:id" element={<OrderWorkbenchPage />} />
            <Route path="dispatch" element={<DispatchHubPage />} />
            <Route path="shoppers" element={<ShoppersPage />} />
            <Route path="promotions" element={<PromotionsPage />} />
            <Route path="payouts" element={<TreasuryPage />} />
            <Route path="shop" element={<ShopProfilePage />} />
          </Route>

          {/* Legacy Route Redirects */}
          <Route path="/login" element={<Navigate to="/auth" replace />} />
          <Route path="/signup" element={<Navigate to="/auth?mode=signup" replace />} />
          <Route path="/portal/*" element={<Navigate to="/studio" replace />} />
          <Route path="/product/*" element={<Navigate to="/studio/catalogue" replace />} />
          <Route path="/order/*" element={<Navigate to="/studio/orders" replace />} />
          <Route path="/wallet_account_transaction/*" element={<Navigate to="/studio/payouts" replace />} />
          <Route path="/customer/*" element={<Navigate to="/studio/shoppers" replace />} />
          <Route path="/discount/*" element={<Navigate to="/studio/promotions" replace />} />
          <Route path="/settings/*" element={<Navigate to="/studio/shop" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </MerchantProvider>
    </BrowserRouter>
  );
};

export default App;
