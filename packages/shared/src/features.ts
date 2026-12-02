// Feature flags for capabilities that are built but switched off in the current business model.
//
// BioSnap currently collects agricultural waste, segregates it by material and quality grade, aggregates it and
// sells it in bulk to biogas and biomass-pellet manufacturers. BioSnap does NOT manufacture or sell processed fuels
// for now. The code for those flows is kept intact behind these flags so they can be re-enabled later:
//   FEATURE_PROCESSED_FUEL_SALES=true   pellets / briquettes / CBG in the marketplace, orders and quotations
//   FEATURE_MANUFACTURING=true          processing batches (raw -> finished fuel) and their stock/cost reporting
//   FEATURE_LISTING_MARKETPLACE=true    the old browse-products / cart / checkout marketplace (buyers now place demand-driven
//                                       bulk orders and BioSnap sources the material; listings stay private)
// The API enforces the flags (the real boundary); the web app reads them from GET /api/v1/features to hide
// navigation and block direct routes.

export const FEATURE_KEYS = ['processedFuelSales', 'manufacturing', 'listingMarketplace'] as const;
export type FeatureKey = (typeof FEATURE_KEYS)[number];
export type FeatureFlags = Record<FeatureKey, boolean>;

export const DEFAULT_FEATURES: FeatureFlags = {
  processedFuelSales: false,
  manufacturing: false,
  listingMarketplace: false,
};

/** Product types that are NOT processed fuels: the only ones sold while `processedFuelSales` is off. */
export const RAW_PRODUCT_TYPES = ['RAW_BIOMASS'] as const;
export const isProcessedProductType = (t?: string | null) => !!t && t !== 'RAW_BIOMASS';
