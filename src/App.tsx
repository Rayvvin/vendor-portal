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

const ProtectedStudioLayout: React.FC = () => {
  const { loading, isAuthenticated } = useMerchant();
  const location = useLocation();
  const navigate = useNavigate();

  if (loading) return <StudioSplash />;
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
  const { loading, isAuthenticated } = useMerchant();
  if (loading) return <StudioSplash />;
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
