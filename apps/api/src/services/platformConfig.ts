import { ImpactConfiguration } from '../models';

/** Typed view of the singleton platform configuration (all values are editable demonstration assumptions). */
export interface PlatformConfigLean {
  conversionYields: { PELLET: number; BRIQUETTE: number };
  processingCostPaisePerKgInput: number;
  deliveryCostRatio: number;
  transportPaisePerTonneKm: number;
  taxRatePct: number;
  pickupDeductionPaise: number;
  qualityGradeMultiplier: { A: number; B: number; C: number };
  contaminationAdjustmentPct: { none: number; low: number; medium: number; high: number; unknown: number };
  impact: {
    burnAvoidedShare: number;
    co2ePerTonneResidueBurnedKg: number;
    coalDisplacementRatio: number;
    co2ePerTonneCoalKg: number;
  };
}

async function loadConfig(): Promise<PlatformConfigLean> {
  let doc = await ImpactConfiguration.findOne({ key: 'default' }).lean();
  if (!doc) {
    await ImpactConfiguration.create({ key: 'default' }).catch(() => undefined); // tolerate a concurrent create
    doc = await ImpactConfiguration.findOne({ key: 'default' }).lean();
  }
  return doc as unknown as PlatformConfigLean;
}

/** Configuration is tiny and changes rarely, so cache briefly. */
let cached: { at: number; value: PlatformConfigLean } | null = null;
export async function getConfig(): Promise<PlatformConfigLean> {
  if (cached && Date.now() - cached.at < 10_000) return cached.value;
  const value = await loadConfig();
  cached = { at: Date.now(), value };
  return value;
}
export const clearConfigCache = () => (cached = null);
