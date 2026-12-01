import { describe, expect, it } from 'vitest';
import {
  AiAnalysisSchema,
  InvalidTransitionError,
  LISTING_MACHINE,
  ORDER_MACHINE,
  PICKUP_MACHINE,
  assertTransition,
  canTransition,
  EstimateInputSchema,
  resolveRenderLanguage,
  safePct,
} from '@biosnap/shared';
import { estimateQuantity, roundRange } from '../src/services/estimation';
import { computeFinalPayout, estimateEarnings } from '../src/services/pricing';
import { computeFinance } from '../src/services/finance';
import { DEMO_SAMPLES } from '../src/ai/samples';
import { PROVIDERS } from '../src/ai/providers';

const wheat = { densityKgM3: { min: 58, max: 70 }, kgPerBag: { min: 15, max: 25 }, defaultShapeFactor: 0.5 };

describe('quantity estimation', () => {
  it('reproduces the pitch example: wheat straw heap ~450-550 kg', () => {
    const r = estimateQuantity(
      {
        category: 'wheat_straw',
        method: 'DIMENSIONS',
        lengthM: 4,
        widthM: 3,
        heightM: 1.3,
        shapeFactor: 0.5,
      },
      wheat,
    );
    expect(r.volumeM3).toBeCloseTo(7.8);
    expect(r.kg).toEqual({ min: 450, max: 550 });
  });
  it('uses bag counts and category kg-per-bag range', () => {
    const r = estimateQuantity({ category: 'wheat_straw', method: 'BAGS', bagCount: 20 }, wheat);
    expect(r.kg).toEqual({ min: 300, max: 500 });
  });
  it('lets the farmer declare a known weight directly (exact)', () => {
    const r = estimateQuantity(
      { category: 'wheat_straw', method: 'KNOWN_WEIGHT', knownWeightKg: 480 },
      wheat,
    );
    expect(r.exact).toBe(true);
    expect(r.kg).toEqual({ min: 480, max: 480 });
  });
  it('refuses to invent a weight when information is missing', () => {
    expect(
      EstimateInputSchema.safeParse({ category: 'wheat_straw', method: 'DIMENSIONS', lengthM: 4 }).success,
    ).toBe(false);
    expect(EstimateInputSchema.safeParse({ category: 'wheat_straw', method: 'BAGS' }).success).toBe(false);
  });
  it('rounds ranges outwards, never inwards', () => {
    expect(roundRange(446.6, 539)).toEqual({ min: 440, max: 540 });
  });
});

describe('pricing engine', () => {
  const cfg = {
    contaminationAdjustmentPct: { none: 0, low: 2, medium: 6, high: 12, unknown: 3 },
    pickupDeductionPaise: 0,
  };
  const rate = {
    priceId: 'x',
    category: 'wheat_straw',
    state: 'Rajasthan',
    district: '',
    paisePerKg: 400,
    seasonalAdjustmentPct: 0,
    effectiveFrom: new Date('2026-01-01'),
  };
  it('450-550 kg at Rs 4/kg => Rs 1,800-2,200', () => {
    const e = estimateEarnings({ min: 450, max: 550 }, rate, 'none', cfg);
    expect(e.grossPaise).toEqual({ min: 180000, max: 220000 });
    expect(e.perKgPaise).toBe(400);
    expect(e.perQuintalPaise).toBe(40000);
    expect(e.perTonnePaise).toBe(400000);
  });
  it('applies contamination and seasonal adjustments', () => {
    const e = estimateEarnings({ min: 100, max: 100 }, { ...rate, seasonalAdjustmentPct: 10 }, 'medium', cfg);
    expect(e.grossPaise.min).toBe(44000);
    expect(e.netPaise.min).toBe(44000 - 2640);
  });
  const p = {
    grossKg: 540,
    tareKg: 40,
    grade: 'A' as const,
    lockedRatePaisePerKg: 400,
    moistureThresholdPct: 15,
    moistureDeductionPctPerPoint: 1.5,
    gradeMultiplier: { A: 1, B: 0.95, C: 0.88 },
  };
  it('final payout comes from net weight x LOCKED rate', () => {
    expect(computeFinalPayout(p)).toMatchObject({ netKg: 500, finalPayoutPaise: 200000 });
  });
  it('moisture only deducts when measured and above threshold', () => {
    expect(computeFinalPayout({ ...p, moisturePct: undefined }).moistureDeductionPaise).toBe(0);
    expect(computeFinalPayout({ ...p, moisturePct: 12 }).moistureDeductionPaise).toBe(0);
    expect(computeFinalPayout({ ...p, moisturePct: 25 }).moistureDeductionPaise).toBe(30000); // 10 points x 1.5% of 2000
  });
  it('grade and manual deductions reduce the payout, never below zero', () => {
    expect(computeFinalPayout({ ...p, grade: 'C' }).finalPayoutPaise).toBe(176000);
    expect(computeFinalPayout({ ...p, deductionsPaise: 9_999_999 }).finalPayoutPaise).toBe(0);
  });
});

describe('financial calculations', () => {
  const base = {
    revenuePaise: 0,
    receivablesPaise: 0,
    procurementPaise: 0,
    pickupLogisticsPaise: 0,
    deliveryLogisticsPaise: 0,
    processingPaise: 0,
    otherDirectPaise: 0,
    cogsPaise: 0,
    inventoryValuePaise: 0,
    farmerPaidPaise: 0,
  };
  it('handles zero revenue safely', () => {
    const f = computeFinance(base);
    expect(f.grossContributionMarginPct).toBe(0);
    expect(Number.isFinite(f.grossContributionMarginPct)).toBe(true);
  });
  it('gross contribution = revenue - COGS - delivery; direct cost is the cash view', () => {
    const f = computeFinance({
      ...base,
      revenuePaise: 100_000,
      cogsPaise: 60_000,
      deliveryLogisticsPaise: 5_000,
      procurementPaise: 80_000,
      pickupLogisticsPaise: 10_000,
      processingPaise: 12_000,
    });
    expect(f.grossContributionPaise).toBe(35_000);
    expect(f.grossContributionMarginPct).toBe(35);
    expect(f.directOperatingCostPaise).toBe(80_000 + 10_000 + 5_000 + 12_000);
  });
  it('safePct never returns NaN', () => expect(safePct(5, 0)).toBe(0));
});

describe('state machines', () => {
  it('allows the documented listing lifecycle and blocks shortcuts', () => {
    expect(canTransition(LISTING_MACHINE, 'DRAFT', 'SUBMITTED')).toBe(true);
    expect(canTransition(LISTING_MACHINE, 'APPROVED', 'SETTLED')).toBe(false);
    expect(canTransition(LISTING_MACHINE, 'CANCELLED', 'COLLECTED')).toBe(false);
    expect(canTransition(LISTING_MACHINE, 'COLLECTED', 'SETTLED')).toBe(false); // payment needs weight verification first
  });
  it('blocks collecting a cancelled pickup and completing an unconfirmed order', () => {
    expect(() => assertTransition('Pickup', PICKUP_MACHINE, 'CANCELLED', 'COLLECTED')).toThrow(
      InvalidTransitionError,
    );
    expect(canTransition(ORDER_MACHINE, 'PLACED', 'COMPLETED')).toBe(false);
  });
});

describe('AI response schema', () => {
  it('accepts every bundled demo sample', () => {
    for (const s of DEMO_SAMPLES) expect(AiAnalysisSchema.safeParse(s.analysis).success, s.id).toBe(true);
  });
  it('rejects malformed provider output instead of guessing', () => {
    expect(AiAnalysisSchema.safeParse({ category: 'plastic' }).success).toBe(false);
    expect(AiAnalysisSchema.safeParse({ ...DEMO_SAMPLES[0].analysis, confidence: 0.93 }).success).toBe(false);
  });
  it('demo provider is deterministic and flags uploaded photos as not analysed', async () => {
    const img = { data: Buffer.from('same-bytes'), mime: 'image/jpeg' };
    const a: any = await PROVIDERS.demo.analyze({ images: [img] });
    const b: any = await PROVIDERS.demo.analyze({ images: [img] });
    expect(a).toEqual(b);
    expect(a.warnings[0]).toMatch(/does not analyse/);
    expect(a.pileDimensions).toBeNull();
  });
  it('unclear and unsupported samples ask for a retake', () => {
    expect(DEMO_SAMPLES.find((s) => s.id === 'unclear')!.analysis.needsRetake).toBe(true);
    expect(DEMO_SAMPLES.find((s) => s.id === 'unsupported')!.analysis.category).toBe('unsupported');
  });
});

describe('locale registry', () => {
  it('regional dialects without translations fall back explicitly (never silently)', () => {
    expect(resolveRenderLanguage('mwr')).toEqual({ render: 'hi', fellBack: true });
    expect(resolveRenderLanguage('gu')).toEqual({ render: 'gu', fellBack: false });
  });
});
