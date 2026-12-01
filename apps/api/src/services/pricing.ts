import { roundPaise } from '@biosnap/shared';
import { MarketPrice } from '../models';
import type { PlatformConfigLean } from './platformConfig';

// PRICING ENGINE
// The AI only names the material. Money comes from database-configured MarketPrice rows, so a broker can
// change prices without touching any model, and every transaction keeps the rate it was agreed at.

export interface Rate {
  priceId: string;
  category: string;
  state: string;
  district: string;
  paisePerKg: number;
  sellingPaisePerKg?: number | null;
  seasonalAdjustmentPct: number;
  effectiveFrom: Date;
}

const cache = new Map<string, { at: number; rate: Rate | null }>();
const TTL_MS = 30_000;
export const clearPriceCache = () => cache.clear();

/** Most specific active price wins: district > state-wide. Cached briefly because every scan asks for it. */
export async function findRate(
  category: string,
  state = 'Rajasthan',
  district = '',
  country = 'IN',
  atDate?: Date,
): Promise<Rate | null> {
  const at = atDate ?? new Date();
  const key = [category, country, state, district].join('|');
  const hit = cache.get(key);
  if (!atDate && hit && Date.now() - hit.at < TTL_MS) return hit.rate;
  const rows = await MarketPrice.find({
    category,
    country,
    state,
    district: { $in: [district, ''] },
    status: 'ACTIVE',
    effectiveFrom: { $lte: at },
  })
    .sort({ effectiveFrom: -1 })
    .lean();
  const best =
    rows.find((r) => r.district === district && district !== '') ??
    rows.find((r) => r.district === '') ??
    null;
  const rate: Rate | null = best && {
    priceId: String(best._id),
    category,
    state,
    district: best.district ?? '',
    paisePerKg: best.procurementPaisePerKg,
    sellingPaisePerKg: best.sellingPaisePerKg,
    seasonalAdjustmentPct: best.seasonalAdjustmentPct ?? 0,
    effectiveFrom: best.effectiveFrom,
  };
  if (!atDate) cache.set(key, { at: Date.now(), rate });
  return rate;
}

export interface EarningsEstimate {
  perKgPaise: number;
  perQuintalPaise: number;
  perTonnePaise: number;
  seasonalAdjustmentPct: number;
  grossPaise: { min: number; max: number };
  contaminationAdjustmentPct: number;
  contaminationDeductionPaise: { min: number; max: number };
  pickupDeductionPaise: number;
  netPaise: { min: number; max: number };
  priceUpdatedAt: Date;
}

/** Estimate only: final payment always comes from `computeFinalPayout` after physical weighing. */
export function estimateEarnings(
  kg: { min: number; max: number },
  rate: Rate,
  contamination: string,
  cfg: Pick<PlatformConfigLean, 'contaminationAdjustmentPct' | 'pickupDeductionPaise'>,
): EarningsEstimate {
  const effective = rate.paisePerKg * (1 + rate.seasonalAdjustmentPct / 100);
  const contamPct =
    (cfg.contaminationAdjustmentPct as Record<string, number>)[contamination] ??
    cfg.contaminationAdjustmentPct.unknown;
  const gross = { min: roundPaise(kg.min * effective), max: roundPaise(kg.max * effective) };
  const cd = {
    min: roundPaise((gross.min * contamPct) / 100),
    max: roundPaise((gross.max * contamPct) / 100),
  };
  const pick = cfg.pickupDeductionPaise ?? 0;
  return {
    perKgPaise: roundPaise(effective),
    perQuintalPaise: roundPaise(effective * 100),
    perTonnePaise: roundPaise(effective * 1000),
    seasonalAdjustmentPct: rate.seasonalAdjustmentPct,
    grossPaise: gross,
    contaminationAdjustmentPct: contamPct,
    contaminationDeductionPaise: cd,
    pickupDeductionPaise: pick,
    netPaise: { min: Math.max(0, gross.min - cd.min - pick), max: Math.max(0, gross.max - cd.max - pick) },
    priceUpdatedAt: rate.effectiveFrom,
  };
}

export interface PayoutInput {
  grossKg: number;
  tareKg: number;
  grade: 'A' | 'B' | 'C';
  moisturePct?: number | null;
  deductionsPaise?: number;
  lockedRatePaisePerKg: number;
  seasonalAdjustmentPct?: number;
  moistureThresholdPct: number;
  moistureDeductionPctPerPoint: number;
  gradeMultiplier: Record<'A' | 'B' | 'C', number>;
}

export interface PayoutResult {
  netKg: number;
  grossValuePaise: number;
  gradeDeductionPaise: number;
  moistureDeductionPaise: number;
  deductionsPaise: number;
  finalPayoutPaise: number;
}

/**
 * Final farmer payout from PHYSICALLY VERIFIED data, at the rate locked when the broker approved the listing.
 * Moisture only reduces the price when it was actually measured (never guessed from a photo).
 */
export function computeFinalPayout(p: PayoutInput): PayoutResult {
  const netKg = Math.round((p.grossKg - p.tareKg) * 100) / 100;
  const rate = p.lockedRatePaisePerKg * (1 + (p.seasonalAdjustmentPct ?? 0) / 100);
  const grossValuePaise = roundPaise(netKg * rate);
  const afterGrade = roundPaise(grossValuePaise * p.gradeMultiplier[p.grade]);
  const gradeDeductionPaise = grossValuePaise - afterGrade;
  let moistureDeductionPaise = 0;
  if (p.moisturePct != null && p.moisturePct > p.moistureThresholdPct) {
    const pct = Math.min(50, (p.moisturePct - p.moistureThresholdPct) * p.moistureDeductionPctPerPoint);
    moistureDeductionPaise = roundPaise((afterGrade * pct) / 100);
  }
  const deductionsPaise = p.deductionsPaise ?? 0;
  const finalPayoutPaise = Math.max(0, afterGrade - moistureDeductionPaise - deductionsPaise);
  return {
    netKg,
    grossValuePaise,
    gradeDeductionPaise,
    moistureDeductionPaise,
    deductionsPaise,
    finalPayoutPaise,
  };
}

/** Add a new price version. The old active row is marked SUPERSEDED, never edited, so history stays intact. */
export async function setMarketPrice(input: {
  category: string;
  state: string;
  district?: string;
  country?: string;
  procurementPaisePerKg: number;
  sellingPaisePerKg?: number;
  seasonalAdjustmentPct?: number;
  effectiveFrom?: Date;
  note?: string;
  by?: unknown;
}) {
  const { category, state, district = '', country = 'IN' } = input;
  const effectiveFrom = input.effectiveFrom ?? new Date();
  const future = effectiveFrom.getTime() > Date.now();
  if (!future) {
    await MarketPrice.updateMany(
      { category, state, district, country, status: 'ACTIVE' },
      { status: 'SUPERSEDED' },
    );
  }
  const doc = await MarketPrice.create({
    category,
    state,
    district,
    country,
    procurementPaisePerKg: input.procurementPaisePerKg,
    sellingPaisePerKg: input.sellingPaisePerKg,
    seasonalAdjustmentPct: input.seasonalAdjustmentPct ?? 0,
    effectiveFrom,
    status: future ? 'SCHEDULED' : 'ACTIVE',
    note: input.note,
    updatedBy: input.by,
  });
  clearPriceCache();
  return doc;
}

/** Promote scheduled prices whose effective date has arrived (called lazily on price reads). */
export async function activateScheduledPrices() {
  const due = await MarketPrice.find({ status: 'SCHEDULED', effectiveFrom: { $lte: new Date() } }).sort({
    effectiveFrom: 1,
  });
  for (const p of due) {
    await MarketPrice.updateMany(
      { category: p.category, state: p.state, district: p.district, country: p.country, status: 'ACTIVE' },
      { status: 'SUPERSEDED' },
    );
    p.status = 'ACTIVE';
    await p.save();
  }
  if (due.length) clearPriceCache();
}
