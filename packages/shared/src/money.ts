// Money is always stored as integer minor units (paise for INR). Weights are always kilograms.

export const paiseToRupees = (paise: number) => paise / 100;
export const rupeesToPaise = (rupees: number) => Math.round(rupees * 100);
export const kgToTonnes = (kg: number) => kg / 1000;
export const KG_PER_QUINTAL = 100;

/** Round a paise amount to a whole number (paise cannot be fractional). */
export const roundPaise = (n: number) => Math.round(n);

/** Percentage helper that survives a zero denominator (returns 0 instead of NaN/Infinity). */
export function safePct(numerator: number, denominator: number): number {
  if (!denominator) return 0;
  return (numerator / denominator) * 100;
}
