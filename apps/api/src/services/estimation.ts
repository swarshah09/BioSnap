import type { EstimateInput } from '@biosnap/shared';

// QUANTITY ESTIMATION ENGINE
// A photograph alone cannot give a weight. This engine only turns *user-supplied or reference-derived*
// measurements into a weight RANGE, and says so when information is missing:
//   volume (m3) = length x width x height x shape factor      (shape factor ~0.5 for a heap, ~1 for a box)
//   weight (kg) = volume x bulk density range (kg/m3) of the identified material
//   weight (kg) = bags x kg-per-bag                            (bag method)
//   weight (kg) = farmer-declared weight                       (known weight method)
// Densities are loose-pile assumptions stored on BiomassCategory (editable by the broker).

export interface CategoryAssumptions {
  densityKgM3: { min: number; max: number };
  kgPerBag?: { min?: number | null; max?: number | null } | null;
  defaultShapeFactor?: number | null;
}

export interface EstimateResult {
  method: EstimateInput['method'];
  kg: { min: number; max: number };
  volumeM3?: number;
  assumptions: Record<string, unknown>;
  /** true when the farmer gave an exact weight (range collapses to a single value). */
  exact: boolean;
}

/** Round the range outwards so we never present false precision: 5 kg steps below 200 kg, else 10 kg. */
export function roundRange(min: number, max: number) {
  const step = max < 50 ? 1 : max < 200 ? 5 : 10;
  return { min: Math.max(0, Math.floor(min / step) * step), max: Math.ceil(max / step) * step };
}

export function estimateQuantity(input: EstimateInput, cat: CategoryAssumptions): EstimateResult {
  if (input.method === 'KNOWN_WEIGHT') {
    const w = input.knownWeightKg!;
    return {
      method: input.method,
      kg: { min: w, max: w },
      assumptions: { source: 'declared by seller' },
      exact: true,
    };
  }

  if (input.method === 'BAGS') {
    const count = input.bagCount!;
    const perBag = input.kgPerBag
      ? { min: input.kgPerBag, max: input.kgPerBag }
      : { min: cat.kgPerBag?.min ?? 0, max: cat.kgPerBag?.max ?? 0 };
    if (!perBag.min || !perBag.max) {
      throw new Error('kgPerBag is required for this material');
    }
    const r = roundRange(count * perBag.min, count * perBag.max);
    return { method: input.method, kg: r, assumptions: { bagCount: count, kgPerBag: perBag }, exact: false };
  }

  const shape = input.shapeFactor ?? cat.defaultShapeFactor ?? 0.5;
  const volumeM3 = input.lengthM! * input.widthM! * input.heightM! * shape;
  const r = roundRange(volumeM3 * cat.densityKgM3.min, volumeM3 * cat.densityKgM3.max);
  return {
    method: input.method,
    kg: r,
    volumeM3: Math.round(volumeM3 * 100) / 100,
    assumptions: {
      shapeFactor: shape,
      densityKgM3: cat.densityKgM3,
      note: 'Loose-pile bulk density range; compacted or baled material weighs more per m3.',
    },
    exact: false,
  };
}
