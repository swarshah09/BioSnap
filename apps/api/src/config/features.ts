import type { NextFunction, Request, Response } from 'express';
import type { FeatureFlags, FeatureKey } from '@biosnap/shared';
import { env } from './env';
import { AppError } from '../utils/errors';

/** Read at request time so tests (and a redeploy with new env vars) can change the flags. */
export const features = (): FeatureFlags => ({
  processedFuelSales: env.FEATURE_PROCESSED_FUEL_SALES === 'true',
  manufacturing: env.FEATURE_MANUFACTURING === 'true',
  listingMarketplace: env.FEATURE_LISTING_MARKETPLACE === 'true',
});
export const isEnabled = (k: FeatureKey) => features()[k];

export const featureDisabled = (k: FeatureKey) =>
  new AppError(404, 'FEATURE_DISABLED', 'This feature is not available at the moment', { feature: k });

/** Route guard: the endpoint exists but answers 404 FEATURE_DISABLED while its flag is off. */
export const requireFeature = (k: FeatureKey) => (_req: Request, _res: Response, next: NextFunction) =>
  isEnabled(k) ? next() : next(featureDisabled(k));
