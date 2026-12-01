import type { Types } from 'mongoose';
import {
  LISTING_MACHINE,
  PICKUP_MACHINE,
  PICKUP_SELLER_CANCELLABLE,
  type ListingStatus,
} from '@biosnap/shared';
import { PickupRequest, WasteListing, WasteScan, Vehicle } from '../models';
import { AppError, badRequest, conflict, forbidden, notFound } from '../utils/errors';
import { createWithCode } from '../utils/codes';
import { findRate } from './pricing';
import { move } from './transitions';
import { audit, notify } from './audit';

type Actor = { _id: Types.ObjectId; role: string };
type Address = { district?: string; state?: string; [k: string]: unknown };

export async function createDraft(seller: Types.ObjectId, input: any) {
  const scan = input.scanId ? await WasteScan.findOne({ _id: input.scanId, seller }) : null;
  if (input.scanId && !scan) throw notFound('Scan');
  if (input.estimatedKgMin > input.estimatedKgMax)
    throw badRequest('Minimum weight cannot exceed maximum', 'BAD_RANGE');
  const addr: Address | undefined = input.address;
  const rate = await findRate(input.category, addr?.state ?? 'Rajasthan', addr?.district ?? '');
  const price = (scan?.price ?? null) as any;
  const listing = await createWithCode<any>(WasteListing as any, 'LST', {
    seller,
    scan: scan?._id,
    category: input.category,
    estimatedKg: { min: input.estimatedKgMin, max: input.estimatedKgMax },
    contamination: input.contamination ?? 'unknown',
    address: addr,
    district: addr?.district,
    preferredPickupDate: input.preferredPickupDate,
    notes: input.notes,
    estimatedRatePaisePerKg: price?.perKgPaise ?? rate?.paisePerKg,
    estimatedValuePaise: price?.netPaise,
    history: [{ status: 'DRAFT', at: new Date(), by: seller }],
  });
  return listing;
}

export async function updateDraft(listing: any, input: any) {
  if (listing.status !== 'DRAFT') throw conflict('Only drafts can be edited', 'NOT_DRAFT');
  for (const k of ['category', 'contamination', 'preferredPickupDate', 'notes'] as const)
    if (input[k] !== undefined) listing[k] = input[k];
  if (input.estimatedKgMin !== undefined)
    listing.estimatedKg = { min: input.estimatedKgMin, max: input.estimatedKgMax };
  if (input.address) {
    listing.address = input.address;
    listing.district = input.address.district;
  }
  await listing.save();
  return listing;
}

/** Seller submits: DRAFT -> SUBMITTED, and optionally creates the pickup request in the same step. */
export async function submit(listing: any, requestPickup: boolean) {
  if (!listing.address?.district) throw badRequest('Please confirm the farm location first', 'NO_LOCATION');
  if (!listing.estimatedKg?.max) throw badRequest('Please confirm the quantity first', 'NO_QUANTITY');
  // Re-price at submission so the estimate shown to brokers uses the current rate.
  const rate = await findRate(
    listing.category,
    listing.address.state ?? 'Rajasthan',
    listing.address.district,
  );
  if (!rate)
    throw conflict('No procurement price is configured for this material in your area yet', 'NO_PRICE');
  listing.estimatedRatePaisePerKg = rate.paisePerKg * (1 + rate.seasonalAdjustmentPct / 100);
  move('Listing', LISTING_MACHINE, listing, 'SUBMITTED', listing.seller);
  await listing.save();
  if (requestPickup)
    await requestPickupFor(listing, listing.preferredPickupDate ?? new Date(Date.now() + 2 * 86400_000));
  return listing;
}

export async function requestPickupFor(listing: any, date: Date) {
  if (!['SUBMITTED', 'UNDER_REVIEW', 'APPROVED'].includes(listing.status))
    throw conflict('A pickup cannot be requested for this listing', 'BAD_LISTING_STATE');
  const existing = await PickupRequest.findOne({
    listing: listing._id,
    status: { $nin: ['CANCELLED', 'REJECTED'] },
  });
  if (existing) throw conflict('A pickup is already requested for this listing', 'PICKUP_EXISTS');
  const approved = listing.status === 'APPROVED';
  const pickup = await PickupRequest.create({
    listing: listing._id,
    seller: listing.seller,
    status: approved ? 'CONFIRMED' : 'REQUESTED',
    history: [
      { status: 'REQUESTED', at: new Date(), by: listing.seller },
      ...(approved ? [{ status: 'CONFIRMED', at: new Date() }] : []),
    ],
    requestedDate: date,
    scheduledDate: approved ? date : undefined,
    district: listing.district,
    address: listing.address,
  });
  listing.pickup = pickup._id;
  listing.preferredPickupDate = date;
  await listing.save();
  return pickup;
}

export async function brokerReview(listing: any, actor: Actor) {
  move('Listing', LISTING_MACHINE, listing, 'UNDER_REVIEW', actor._id);
  await listing.save();
  const p = listing.pickup && (await PickupRequest.findById(listing.pickup));
  if (p && p.status === 'REQUESTED') {
    move('Pickup', PICKUP_MACHINE, p, 'UNDER_REVIEW', actor._id);
    await p.save();
  }
  await audit(actor, 'listing.review', 'WasteListing', listing._id);
  return listing;
}

/** Approval LOCKS the procurement rate: later market-price edits will not change what this farmer is paid. */
export async function approve(listing: any, actor: Actor, note?: string) {
  const rate = await findRate(
    listing.category,
    listing.address?.state ?? 'Rajasthan',
    listing.district ?? '',
  );
  if (!rate) throw conflict('Set a market price for this material before approving', 'NO_PRICE');
  move('Listing', LISTING_MACHINE, listing, 'APPROVED', actor._id, note);
  listing.lockedRatePaisePerKg = rate.paisePerKg;
  listing.lockedSeasonalAdjustmentPct = rate.seasonalAdjustmentPct;
  listing.lockedAt = new Date();
  await listing.save();
  const p = listing.pickup && (await PickupRequest.findById(listing.pickup));
  if (p && ['REQUESTED', 'UNDER_REVIEW'].includes(p.status)) {
    move('Pickup', PICKUP_MACHINE, p, 'CONFIRMED', actor._id);
    p.scheduledDate = p.requestedDate ?? new Date(Date.now() + 2 * 86400_000);
    await p.save();
  }
  await audit(actor, 'listing.approve', 'WasteListing', listing._id, {
    lockedRatePaisePerKg: rate.paisePerKg,
  });
  await notify(
    listing.seller,
    'notify.listingApproved',
    { code: listing.code },
    `/seller/listings/${listing._id}`,
  );
  return listing;
}

export async function reject(listing: any, actor: Actor, reason: string) {
  if (!reason?.trim()) throw badRequest('Please give a reason', 'REASON_REQUIRED');
  move('Listing', LISTING_MACHINE, listing, 'REJECTED', actor._id, reason);
  listing.rejectionReason = reason;
  await listing.save();
  const p = listing.pickup && (await PickupRequest.findById(listing.pickup));
  if (p && ['REQUESTED', 'UNDER_REVIEW'].includes(p.status)) {
    move('Pickup', PICKUP_MACHINE, p, 'REJECTED', actor._id, reason);
    await p.save();
  }
  await audit(actor, 'listing.reject', 'WasteListing', listing._id, { reason });
  await notify(
    listing.seller,
    'notify.listingRejected',
    { code: listing.code },
    `/seller/listings/${listing._id}`,
  );
  return listing;
}

async function freeVehicle(vehicleId: unknown) {
  if (vehicleId) await Vehicle.updateOne({ _id: vehicleId, status: 'ASSIGNED' }, { status: 'AVAILABLE' });
}

/** Seller or broker cancels. Allowed only before collection; cancelled listings can never be collected or paid. */
export async function cancel(listing: any, actor: Actor) {
  if (actor.role === 'seller' && String(listing.seller) !== String(actor._id)) throw forbidden();
  move('Listing', LISTING_MACHINE, listing, 'CANCELLED', actor._id);
  await listing.save();
  const p = listing.pickup && (await PickupRequest.findById(listing.pickup));
  if (p && !['CANCELLED', 'REJECTED', 'COMPLETED'].includes(p.status)) {
    move('Pickup', PICKUP_MACHINE, p, 'CANCELLED', actor._id);
    await p.save();
    await freeVehicle(p.vehicle);
  }
  if (actor.role === 'broker') await audit(actor, 'listing.cancel', 'WasteListing', listing._id);
  return listing;
}

/** Seller cancels only the pickup (listing returns to APPROVED/SUBMITTED so a new pickup can be requested). */
export async function cancelPickupBySeller(pickup: any, actor: Actor) {
  if (!PICKUP_SELLER_CANCELLABLE.includes(pickup.status))
    throw conflict(
      'This pickup can no longer be cancelled because the vehicle is already on the way',
      'PICKUP_LOCKED',
    );
  const listing = await WasteListing.findById(pickup.listing);
  move('Pickup', PICKUP_MACHINE, pickup, 'CANCELLED', actor._id);
  await pickup.save();
  await freeVehicle(pickup.vehicle);
  if (listing && listing.status === 'PICKUP_SCHEDULED') {
    move('Listing', LISTING_MACHINE, listing, 'APPROVED' as ListingStatus, actor._id, 'pickup cancelled');
    await listing.save();
  }
  return pickup;
}

export async function reschedulePickupBySeller(pickup: any, date: Date, actor: Actor) {
  if (!PICKUP_SELLER_CANCELLABLE.includes(pickup.status))
    throw conflict('This pickup can no longer be rescheduled', 'PICKUP_LOCKED');
  if (date.getTime() < Date.now() - 86400_000) throw badRequest('Choose a date in the future', 'PAST_DATE');
  if (pickup.status === 'VEHICLE_ASSIGNED') {
    // A new date invalidates the vehicle assignment; broker must assign again.
    move('Pickup', PICKUP_MACHINE, pickup, 'CONFIRMED', actor._id, 'rescheduled by seller');
    await freeVehicle(pickup.vehicle);
    pickup.vehicle = undefined;
    const listing = await WasteListing.findById(pickup.listing);
    if (listing?.status === 'PICKUP_SCHEDULED') {
      move('Listing', LISTING_MACHINE, listing, 'APPROVED' as ListingStatus, actor._id, 'rescheduled');
      await listing.save();
    }
  }
  pickup.requestedDate = date;
  if (pickup.status === 'CONFIRMED') pickup.scheduledDate = date;
  await pickup.save();
  await WasteListing.updateOne({ _id: pickup.listing }, { preferredPickupDate: date });
  return pickup;
}

export { AppError };
