import { Schema, model, Types } from 'mongoose';
import { BIOMASS_SLUGS } from '@biosnap/shared';

const base = { timestamps: true } as const;

// Biomass category with the estimation + pricing assumptions that are configurable by the broker.
const biomassCategorySchema = new Schema(
  {
    slug: { type: String, enum: BIOMASS_SLUGS, required: true, unique: true },
    name: { type: String, required: true },
    // Loose-pile bulk density range (kg per m3). Illustrative assumptions - see docs/AI_ESTIMATION_ENGINE.md.
    densityKgM3: { min: { type: Number, required: true }, max: { type: Number, required: true } },
    // Typical weight of one standard 50 kg-class jute/polypropylene bag filled with this material.
    kgPerBag: { min: Number, max: Number },
    defaultShapeFactor: { type: Number, default: 0.5 },
    moistureThresholdPct: { type: Number, default: 15 },
    moistureDeductionPctPerPoint: { type: Number, default: 1.5 },
    applications: [String],
    imageUrl: String,
    active: { type: Boolean, default: true },
  },
  base,
);
export const BiomassCategory = model('BiomassCategory', biomassCategorySchema);

// Procurement / selling price by category and region. Prices are never edited in place:
// a new record supersedes the old one so history is preserved.
const marketPriceSchema = new Schema(
  {
    category: { type: String, enum: BIOMASS_SLUGS, required: true },
    country: { type: String, default: 'IN' },
    state: { type: String, default: 'Rajasthan' },
    district: { type: String, default: '' }, // '' = state-wide
    procurementPaisePerKg: { type: Number, required: true, min: 0 },
    sellingPaisePerKg: { type: Number, min: 0 },
    seasonalAdjustmentPct: { type: Number, default: 0 },
    effectiveFrom: { type: Date, required: true },
    status: { type: String, enum: ['ACTIVE', 'SUPERSEDED', 'SCHEDULED'], default: 'ACTIVE' },
    note: String,
    updatedBy: { type: Types.ObjectId, ref: 'User' },
  },
  base,
);
marketPriceSchema.index({ category: 1, country: 1, state: 1, district: 1, effectiveFrom: -1 });
marketPriceSchema.index({ status: 1 });
export const MarketPrice = model('MarketPrice', marketPriceSchema);

// Singleton platform configuration: conversion yields, cost assumptions and impact factors.
// Every number here is a documented, editable demonstration assumption (not a measured value).
const impactConfigurationSchema = new Schema(
  {
    key: { type: String, default: 'default', unique: true },
    conversionYields: {
      PELLET: { type: Number, default: 0.85 }, // kg finished per kg raw (after drying/process loss)
      BRIQUETTE: { type: Number, default: 0.88 },
    },
    processingCostPaisePerKgInput: { type: Number, default: 90 }, // Rs 0.90 / kg
    deliveryCostRatio: { type: Number, default: 0.85 }, // BioSnap's actual delivery cost as a share of the transport charge billed
    transportPaisePerTonneKm: { type: Number, default: 1100 },
    taxRatePct: { type: Number, default: 5 }, // demonstration tax only
    pickupDeductionPaise: { type: Number, default: 0 },
    qualityGradeMultiplier: {
      A: { type: Number, default: 1 },
      B: { type: Number, default: 0.95 },
      C: { type: Number, default: 0.88 },
    },
    contaminationAdjustmentPct: {
      none: { type: Number, default: 0 },
      low: { type: Number, default: 2 },
      medium: { type: Number, default: 6 },
      high: { type: Number, default: 12 },
      unknown: { type: Number, default: 3 },
    },
    impact: {
      burnAvoidedShare: { type: Number, default: 0.6 }, // modelled share of collected residue that would otherwise be burned
      co2ePerTonneResidueBurnedKg: { type: Number, default: 1460 }, // illustrative modelled value
      coalDisplacementRatio: { type: Number, default: 0.7 }, // t coal displaced per t pellets (calorific equivalence, illustrative)
      co2ePerTonneCoalKg: { type: Number, default: 2400 }, // illustrative
    },
  },
  base,
);
export const ImpactConfiguration = model('ImpactConfiguration', impactConfigurationSchema);
