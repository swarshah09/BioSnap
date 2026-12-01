// Approximate district-centre coordinates (Rajasthan focus) for map pins and distance estimates.
// Illustrative only - real routing would use a maps API (see docs/PRODUCTION_ROADMAP.md).
export const DISTRICT_COORDS: Record<string, [number, number]> = {
  Banswara: [23.5461, 74.4503],
  Udaipur: [24.5854, 73.7125],
  Jodhpur: [26.2389, 73.0243],
  Kota: [25.2138, 75.8648],
  Jaipur: [26.9124, 75.7873],
  Chittorgarh: [24.8887, 74.6269],
  Bhilwara: [25.3407, 74.6313],
  Ajmer: [26.4499, 74.6399],
};

export function haversineKm(a: [number, number], b: [number, number]) {
  const R = 6371;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b[0] - a[0]);
  const dLng = rad(b[1] - a[1]);
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

/** Straight-line distance x 1.3 as a rough road-distance factor. Returns null if either point is unknown. */
export function roadKm(from: [number, number] | undefined, to: [number, number] | undefined) {
  if (!from || !to) return null;
  return Math.max(5, Math.round(haversineKm(from, to) * 1.3));
}
