import type { Types } from 'mongoose';
import { LISTING_MACHINE, PICKUP_MACHINE } from '@biosnap/shared';
import { WasteListing, Vehicle, ProcessingHub } from '../models';
import { conflict, notFound, badRequest } from '../utils/errors';
import { computeFinalPayout } from './pricing';
import { getConfig } from './platformConfig';
import { move } from './transitions';
import { audit, notify } from './audit';
import { ensureItem, receive } from './inventoryService';

type Actor = { _id: Types.ObjectId; role: string };
const loadListing = async (id: unknown) => {
  const l = await WasteListing.findById(id);
  if (!l) throw notFound('Listing');
  return l;
};

/** Suggested transport cost: distance x tonnes x configured rate, never below Rs 300 (minimum trip charge). */
export async function suggestTransportCost(distanceKm: number, estimatedKg: number) {
  const cfg = await getConfig();
  return Math.max(30_000, Math.round(distanceKm * (estimatedKg / 1000) * cfg.transportPaisePerTonneKm));
}

export async function assignVehicle(
  pickup: any,
  input: {
    vehicleId: string;
    scheduledDate: Date;
    collector?: { name: string; phone?: string };
    estimatedDistanceKm?: number;
    transportCostPaise?: number;
  },
  actor: Actor,
) {
  const listing = await loadListing(pickup.listing);
  // Atomic claim: the vehicle is taken only if it is still AVAILABLE, so two pickups cannot share one truck.
  const vehicle = await Vehicle.findOneAndUpdate(
    { _id: input.vehicleId, status: 'AVAILABLE' },
    { status: 'ASSIGNED' },
    { new: true },
  );
  if (!vehicle) throw conflict('This vehicle is not available', 'VEHICLE_UNAVAILABLE');
  try {
    move('Pickup', PICKUP_MACHINE, pickup, 'VEHICLE_ASSIGNED', actor._id);
    move('Listing', LISTING_MACHINE, listing, 'PICKUP_SCHEDULED', actor._id);
  } catch (e) {
    await Vehicle.updateOne({ _id: vehicle._id }, { status: 'AVAILABLE' });
    throw e;
  }
  pickup.vehicle = vehicle._id;
  pickup.scheduledDate = input.scheduledDate;
  pickup.collector = input.collector ?? { name: vehicle.driver?.name, phone: vehicle.driver?.phone };
  pickup.estimatedDistanceKm = input.estimatedDistanceKm;
  const estKg = listing.estimatedKg?.max ?? 0;
  pickup.transportCostPaise =
    input.transportCostPaise ??
    (input.estimatedDistanceKm ? await suggestTransportCost(input.estimatedDistanceKm, estKg) : 0);
  await pickup.save();
  await listing.save();
  await audit(actor, 'pickup.assignVehicle', 'PickupRequest', pickup._id, { vehicle: vehicle.regNo });
  await notify(
    pickup.seller,
    'notify.vehicleAssigned',
    { code: listing.code },
    `/seller/pickups/${pickup._id}`,
  );
  return pickup;
}

export async function dispatchPickup(pickup: any, actor: Actor) {
  move('Pickup', PICKUP_MACHINE, pickup, 'ON_THE_WAY', actor._id);
  await pickup.save();
  await audit(actor, 'pickup.dispatch', 'PickupRequest', pickup._id);
  await notify(pickup.seller, 'notify.vehicleOnWay', {}, `/seller/pickups/${pickup._id}`);
  return pickup;
}

export async function markCollected(pickup: any, actor: Actor) {
  const listing = await loadListing(pickup.listing);
  move('Pickup', PICKUP_MACHINE, pickup, 'COLLECTED', actor._id);
  move('Listing', LISTING_MACHINE, listing, 'COLLECTED', actor._id); // fails for cancelled listings
  await pickup.save();
  await listing.save();
  await Vehicle.updateOne({ _id: pickup.vehicle, status: 'ASSIGNED' }, { status: 'AVAILABLE' });
  await audit(actor, 'pickup.collected', 'PickupRequest', pickup._id);
  return pickup;
}

/** Physical weighing decides the payout. Moves listing + pickup to WEIGHT_VERIFIED and stores the full breakdown. */
export async function verifyWeight(
  pickup: any,
  input: {
    grossKg: number;
    tareKg: number;
    grade: 'A' | 'B' | 'C';
    moisturePct?: number;
    deductionsPaise?: number;
    notes?: string;
  },
  actor: Actor,
) {
  const listing = await loadListing(pickup.listing);
  if (listing.lockedRatePaisePerKg == null)
    throw conflict('Listing has no locked procurement rate', 'NO_LOCKED_RATE');
  const cfg = await getConfig();
  const cat = (await import('../models')).BiomassCategory;
  const c = await cat.findOne({ slug: listing.category }).lean();
  const r = computeFinalPayout({
    grossKg: input.grossKg,
    tareKg: input.tareKg,
    grade: input.grade,
    moisturePct: input.moisturePct,
    deductionsPaise: input.deductionsPaise,
    lockedRatePaisePerKg: listing.lockedRatePaisePerKg,
    seasonalAdjustmentPct: listing.lockedSeasonalAdjustmentPct ?? 0,
    moistureThresholdPct: c?.moistureThresholdPct ?? 15,
    moistureDeductionPctPerPoint: c?.moistureDeductionPctPerPoint ?? 1.5,
    gradeMultiplier: cfg.qualityGradeMultiplier as any,
  });
  move('Pickup', PICKUP_MACHINE, pickup, 'WEIGHT_VERIFIED', actor._id);
  move('Listing', LISTING_MACHINE, listing, 'WEIGHT_VERIFIED', actor._id);
  listing.verification = {
    grossKg: input.grossKg,
    tareKg: input.tareKg,
    netKg: r.netKg,
    grade: input.grade,
    moisturePct: input.moisturePct,
    deductionsPaise: r.deductionsPaise,
    moistureDeductionPaise: r.moistureDeductionPaise,
    grossValuePaise: r.grossValuePaise,
    finalPayoutPaise: r.finalPayoutPaise,
    notes: input.notes,
    verifiedAt: new Date(),
    verifiedBy: actor._id,
  } as any;
  pickup.actualCollectedKg = r.netKg;
  await pickup.save();
  await listing.save();
  await audit(actor, 'pickup.verifyWeight', 'PickupRequest', pickup._id, {
    netKg: r.netKg,
    payout: r.finalPayoutPaise,
  });
  await notify(pickup.seller, 'notify.weightVerified', { kg: r.netKg }, `/seller/listings/${listing._id}`);
  return { pickup, listing, breakdown: r };
}

/** Move verified raw material into hub stock - exactly once per listing (atomic claim on hubDelivery). */
export async function deliverToHub(pickup: any, hubId: string, actor: Actor) {
  const hub = await ProcessingHub.findById(hubId);
  if (!hub) throw notFound('Hub');
  const listing = await loadListing(pickup.listing);
  if (!['WEIGHT_VERIFIED', 'SETTLED'].includes(listing.status) || !listing.verification?.netKg) {
    throw conflict('Weigh the material before delivering it to a hub', 'NOT_WEIGHED');
  }
  const claimed = await WasteListing.findOneAndUpdate(
    { _id: listing._id, 'hubDelivery.at': { $exists: false } },
    { $set: { 'hubDelivery.hub': hub._id, 'hubDelivery.at': new Date() } },
    { new: true },
  );
  if (!claimed) throw conflict('This material was already delivered to a hub', 'ALREADY_DELIVERED');
  // Segregation: stock is kept per material AND the quality grade given at weight verification.
  const item = await ensureItem({
    hub: hub._id,
    productType: 'RAW_BIOMASS',
    category: listing.category,
    grade: listing.verification.grade ?? 'A',
  });
  const netKg = listing.verification.netKg!;
  const cost = (listing.verification.finalPayoutPaise ?? 0) + (pickup.transportCostPaise ?? 0); // landed cost
  await receive(item._id, netKg, cost, 'RECEIVE_RAW', { model: 'WasteListing', id: listing._id }, actor._id);
  (claimed as any).hubDelivery.inventoryItem = item._id;
  await claimed.save();
  pickup.hub = hub._id;
  await pickup.save();
  await audit(actor, 'pickup.deliverToHub', 'PickupRequest', pickup._id, { hub: hub.name, kg: netKg });
  return claimed;
}

export async function updateLogistics(
  pickup: any,
  input: { estimatedDistanceKm?: number; transportCostPaise?: number; scheduledDate?: Date },
  actor: Actor,
) {
  if (['CANCELLED', 'REJECTED', 'COMPLETED'].includes(pickup.status))
    throw badRequest('This pickup is closed', 'PICKUP_CLOSED');
  Object.assign(pickup, Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined)));
  await pickup.save();
  await audit(actor, 'pickup.updateLogistics', 'PickupRequest', pickup._id, input);
  return pickup;
}
