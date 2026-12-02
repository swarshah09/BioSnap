import { lazy, Suspense, useMemo } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { PublicLayout } from './layouts/PublicLayout';
import { SellerLayout } from './layouts/SellerLayout';
import { ConsumerLayout } from './layouts/ConsumerLayout';
import { BrokerLayout } from './layouts/BrokerLayout';
import { RequireRole } from './layouts/RequireRole';
import { FeatureGate } from './lib/features';
import { SkeletonCards } from './components/feedback';

// Route-based code splitting: each page is its own chunk.
const P = (f: () => Promise<{ default: React.ComponentType }>) => {
  const C = lazy(f);
  return <C />;
};

export default function App() {
  // Memoised so the lazy page components are created once (not re-created on every render).
  const routes = useMemo(
    () => (
      <Routes>
        <Route element={<PublicLayout />}>
          <Route index element={P(() => import('./features/public/Landing'))} />
          <Route path="about" element={P(() => import('./features/public/About'))} />
          <Route path="how-it-works" element={P(() => import('./features/public/HowItWorks'))} />
          <Route path="impact" element={P(() => import('./features/public/Impact'))} />
          {/* The listing-based marketplace is switched off (FEATURE_LISTING_MARKETPLACE): the routes redirect away. */}
          <Route element={<FeatureGate flag="listingMarketplace" fallback="/consumer/orders/new" />}>
            <Route path="marketplace" element={P(() => import('./features/public/PublicMarketplace'))} />
          </Route>
          {/* Sign-in is switched off for now; old links land on the app chooser. */}
          <Route path="login" element={<Navigate to="/select-role" replace />} />
          <Route path="register" element={<Navigate to="/select-role" replace />} />
          <Route path="select-role" element={P(() => import('./features/public/SelectRole'))} />
          <Route path="help" element={P(() => import('./features/public/Help'))} />
          <Route path="demo" element={P(() => import('./features/public/Demo'))} />
        </Route>

        <Route path="seller" element={<RequireRole role="seller" />}>
          <Route element={<SellerLayout />}>
            <Route index element={<Navigate to="dashboard" replace />} />
            <Route path="dashboard" element={P(() => import('./features/seller/Dashboard'))} />
            <Route path="scan" element={P(() => import('./features/seller/Scan'))} />
            <Route path="scan/results" element={P(() => import('./features/seller/ScanResults'))} />
            <Route path="listings" element={P(() => import('./features/seller/Listings'))} />
            <Route path="listings/new" element={P(() => import('./features/seller/ListingWizard'))} />
            <Route path="listings/:id" element={P(() => import('./features/seller/ListingDetail'))} />
            <Route path="pickups" element={P(() => import('./features/seller/Pickups'))} />
            <Route path="pickups/:id" element={P(() => import('./features/seller/PickupDetail'))} />
            <Route path="earnings" element={P(() => import('./features/seller/Earnings'))} />
            <Route path="payments" element={P(() => import('./features/seller/Payments'))} />
            <Route path="profile" element={P(() => import('./features/seller/Profile'))} />
            <Route path="help" element={P(() => import('./features/seller/SellerHelp'))} />
          </Route>
        </Route>

        <Route path="consumer" element={<RequireRole role="consumer" />}>
          <Route element={<ConsumerLayout />}>
            <Route index element={<Navigate to="dashboard" replace />} />
            <Route path="dashboard" element={P(() => import('./features/consumer/Dashboard'))} />
            <Route element={<FeatureGate flag="listingMarketplace" fallback="/consumer/orders/new" />}>
              <Route path="marketplace" element={P(() => import('./features/consumer/Marketplace'))} />
              <Route path="products/:id" element={P(() => import('./features/consumer/ProductDetail'))} />
              <Route path="cart" element={P(() => import('./features/consumer/Cart'))} />
              <Route path="checkout" element={P(() => import('./features/consumer/Checkout'))} />
            </Route>
            <Route path="orders/new" element={P(() => import('./features/consumer/BulkOrderForm'))} />
            <Route path="orders" element={P(() => import('./features/consumer/Orders'))} />
            <Route path="orders/:id" element={P(() => import('./features/consumer/OrderDetail'))} />
            <Route path="pickup" element={P(() => import('./features/consumer/Pickup'))} />
            <Route path="quotations" element={P(() => import('./features/consumer/Quotations'))} />
            <Route path="requirements" element={P(() => import('./features/consumer/Requirements'))} />
            <Route path="invoices" element={P(() => import('./features/consumer/Invoices'))} />
            <Route path="profile" element={P(() => import('./features/consumer/Profile'))} />
          </Route>
        </Route>

        <Route path="broker" element={<RequireRole role="broker" />}>
          <Route element={<BrokerLayout />}>
            <Route index element={<Navigate to="dashboard" replace />} />
            <Route path="dashboard" element={P(() => import('./features/broker/Dashboard'))} />
            <Route path="sellers" element={P(() => import('./features/broker/Sellers'))} />
            <Route path="consumers" element={P(() => import('./features/broker/Consumers'))} />
            <Route path="listings" element={P(() => import('./features/broker/Listings'))} />
            <Route path="procurement" element={P(() => import('./features/broker/Procurement'))} />
            <Route path="market-prices" element={P(() => import('./features/broker/MarketPrices'))} />
            <Route path="pickups" element={P(() => import('./features/broker/Pickups'))} />
            <Route path="logistics" element={P(() => import('./features/broker/Logistics'))} />
            <Route path="vehicles" element={P(() => import('./features/broker/Vehicles'))} />
            <Route path="processing-hubs" element={P(() => import('./features/broker/Hubs'))} />
            {/* Manufacturing is switched off (FEATURE_MANUFACTURING): the route exists but redirects away. */}
            <Route element={<FeatureGate flag="manufacturing" fallback="/broker/dashboard" />}>
              <Route path="processing-batches" element={P(() => import('./features/broker/Batches'))} />
            </Route>
            <Route path="inventory" element={P(() => import('./features/broker/Inventory'))} />
            <Route path="bulk-orders" element={P(() => import('./features/broker/BulkOrders'))} />
            <Route path="bulk-orders/:id" element={P(() => import('./features/broker/BulkOrderDetail'))} />
            <Route element={<FeatureGate flag="listingMarketplace" fallback="/broker/bulk-orders" />}>
              <Route path="orders" element={P(() => import('./features/broker/Orders'))} />
            </Route>
            <Route path="payments" element={P(() => import('./features/broker/Payments'))} />
            <Route path="finance" element={P(() => import('./features/broker/Finance'))} />
            <Route path="analytics" element={P(() => import('./features/broker/Analytics'))} />
            <Route path="impact" element={P(() => import('./features/broker/Impact'))} />
            <Route path="settings" element={P(() => import('./features/broker/Settings'))} />
            <Route path="audit-logs" element={P(() => import('./features/broker/AuditLogs'))} />
          </Route>
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    ),
    [],
  );
  return (
    <Suspense
      fallback={
        <div style={{ padding: 24 }}>
          <SkeletonCards />
        </div>
      }
    >
      {routes}
    </Suspense>
  );
}
