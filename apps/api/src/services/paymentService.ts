import type { Types } from 'mongoose';
import { LISTING_MACHINE, PAYMENT_MACHINE, PICKUP_MACHINE, assertTransition } from '@biosnap/shared';
import { Payment, PickupRequest, WasteListing } from '../models';
import { conflict, notFound } from '../utils/errors';
import { move } from './transitions';
import { audit, notify } from './audit';

type Actor = { _id: Types.ObjectId; role: string };

/**
 * Record a SIMULATED farmer payout. No money moves anywhere in this MVP.
 * Guards: payment only after weight verification, and only once per listing (unique index on Payment.listing).
 */
export async function recordFarmerPayment(
  listingId: unknown,
  input: { method: any; reference?: string },
  actor: Actor,
) {
  const listing = await WasteListing.findById(listingId);
  if (!listing) throw notFound('Listing');
  if (listing.status !== 'WEIGHT_VERIFIED' || listing.verification?.finalPayoutPaise == null) {
    throw conflict(
      'Payment can only be recorded after the weight has been verified',
      'PAYMENT_BEFORE_VERIFICATION',
    );
  }
  if (listing.payment) throw conflict('This listing has already been paid', 'DUPLICATE_PAYMENT');
  let payment;
  try {
    payment = await Payment.create({
      listing: listing._id,
      seller: listing.seller,
      amountPaise: listing.verification.finalPayoutPaise,
      method: input.method,
      status: 'PENDING',
      reference: input.reference || `SIM-${Date.now().toString(36).toUpperCase()}`,
      recordedBy: actor._id,
    });
  } catch (e: any) {
    if (e?.code === 11000) throw conflict('This listing has already been paid', 'DUPLICATE_PAYMENT');
    throw e;
  }
  assertTransition('Payment', PAYMENT_MACHINE, payment.status as any, 'PAID');
  payment.status = 'PAID';
  payment.paidAt = new Date();
  await payment.save();

  move('Listing', LISTING_MACHINE, listing, 'SETTLED', actor._id);
  (listing as any).payment = payment._id;
  await listing.save();
  const pickup = await PickupRequest.findById(listing.pickup);
  if (pickup) {
    move('Pickup', PICKUP_MACHINE, pickup, 'COMPLETED', actor._id);
    await pickup.save();
  }
  await audit(actor, 'payment.record', 'Payment', payment._id, {
    amountPaise: payment.amountPaise,
    method: input.method,
  });
  await notify(listing.seller, 'notify.paymentReceived', { amount: payment.amountPaise }, '/seller/payments');
  return payment;
}
