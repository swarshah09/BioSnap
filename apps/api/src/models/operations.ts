import { Schema, model, Types } from 'mongoose';
import {
  BIOMASS_SLUGS,
  LISTING_STATUSES,
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
  PICKUP_STATUSES,
  QUALITY_GRADES,
} from '@biosnap/shared';
import { addressSub } from './user';

const base = { timestamps: true } as const;
const historySub = new Schema(
  {
    status: String,
    at: { type: Date, default: Date.now },
    by: { type: Types.ObjectId, ref: 'User' },
    note: String,
  },
  { _id: false },
);

// ------------------------------------------------------------------ listing
const listingSchema = new Schema(
  {
    code: { type: String, unique: true, index: true }, // human readable, e.g. LST-000123
    seller: { type: Types.ObjectId, ref: 'User', required: true, index: true },
    scan: { type: Types.ObjectId, ref: 'WasteScan' },
    category: { type: String, enum: BIOMASS_SLUGS, required: true, index: true },
    estimatedKg: { min: Number, max: Number },
    contamination: { type: String, default: 'unknown' },
    address: addressSub,
    district: { type: String, index: true },
    preferredPickupDate: Date,
    notes: String,
    status: { type: String, enum: LISTING_STATUSES, default: 'DRAFT', index: true },
    history: [historySub],
    // Price snapshot at submission (for the estimate) and the rate LOCKED at broker approval (for payout).
    estimatedRatePaisePerKg: Number,
    estimatedValuePaise: { min: Number, max: Number },
    lockedRatePaisePerKg: Number,
    lockedSeasonalAdjustmentPct: Number,
    lockedAt: Date,
    rejectionReason: String,
    pickup: { type: Types.ObjectId, ref: 'PickupRequest' },
    verification: {
      grossKg: Number,
      tareKg: Number,
      netKg: Number,
      grade: { type: String, enum: QUALITY_GRADES },
      moisturePct: Number,
      deductionsPaise: Number,
      moistureDeductionPaise: Number,
      grossValuePaise: Number,
      finalPayoutPaise: Number,
      notes: String,
      verifiedAt: Date,
      sellerConfirmedAt: Date, // farmer acknowledged the verified weight
      verifiedBy: { type: Types.ObjectId, ref: 'User' },
    },
    payment: { type: Types.ObjectId, ref: 'Payment' },
    // Raw material is moved into hub inventory exactly once.
    hubDelivery: {
      hub: { type: Types.ObjectId, ref: 'ProcessingHub' },
      at: Date,
      inventoryItem: { type: Types.ObjectId, ref: 'InventoryItem' },
    },
  },
  base,
);
listingSchema.index({ createdAt: -1 });
export const WasteListing = model('WasteListing', listingSchema);

// ------------------------------------------------------------------ pickup
const pickupSchema = new Schema(
  {
    listing: { type: Types.ObjectId, ref: 'WasteListing', required: true },
    seller: { type: Types.ObjectId, ref: 'User', required: true, index: true },
    status: { type: String, enum: PICKUP_STATUSES, default: 'REQUESTED', index: true },
    history: [historySub],
    requestedDate: Date,
    scheduledDate: { type: Date, index: true },
    district: { type: String, index: true },
    address: addressSub,
    vehicle: { type: Types.ObjectId, ref: 'Vehicle' },
    collector: { name: String, phone: String }, // fictional demo personnel
    estimatedDistanceKm: Number,
    transportCostPaise: { type: Number, default: 0 },
    actualCollectedKg: Number,
    hub: { type: Types.ObjectId, ref: 'ProcessingHub' },
  },
  base,
);
// One ACTIVE pickup per listing (a cancelled one may be replaced by a new request).
pickupSchema.index(
  { listing: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: {
        $in: [
          'REQUESTED',
          'UNDER_REVIEW',
          'CONFIRMED',
          'VEHICLE_ASSIGNED',
          'ON_THE_WAY',
          'COLLECTED',
          'WEIGHT_VERIFIED',
          'COMPLETED',
        ],
      },
    },
  },
);
export const PickupRequest = model('PickupRequest', pickupSchema);

// ------------------------------------------------------------------ vehicle & hub
const vehicleSchema = new Schema(
  {
    regNo: { type: String, required: true, unique: true },
    type: { type: String, default: 'Mini truck' },
    capacityKg: Number,
    driver: { name: String, phone: String }, // fictional
    status: {
      type: String,
      enum: ['AVAILABLE', 'ASSIGNED', 'MAINTENANCE'],
      default: 'AVAILABLE',
      index: true,
    },
    baseDistrict: String,
  },
  base,
);
export const Vehicle = model('Vehicle', vehicleSchema);

const hubSchema = new Schema(
  {
    name: { type: String, required: true },
    kind: { type: String, enum: ['HUB', 'COLLECTION_CENTRE'], default: 'HUB' },
    district: { type: String, index: true },
    state: { type: String, default: 'Rajasthan' },
    lat: Number,
    lng: Number,
    capabilities: [{ type: String, enum: ['PELLET', 'BRIQUETTE'] }],
    capacityKgPerDay: Number,
    active: { type: Boolean, default: true },
  },
  base,
);
export const ProcessingHub = model('ProcessingHub', hubSchema);

// ------------------------------------------------------------------ payment (farmer payouts - simulated)
const paymentSchema = new Schema(
  {
    // unique => a listing can be paid once; duplicate attempts hit the index even under a race.
    listing: { type: Types.ObjectId, ref: 'WasteListing', required: true, unique: true },
    seller: { type: Types.ObjectId, ref: 'User', required: true, index: true },
    amountPaise: { type: Number, required: true, min: 0 },
    method: { type: String, enum: PAYMENT_METHODS, required: true },
    status: { type: String, enum: PAYMENT_STATUSES, default: 'PENDING', index: true },
    reference: String,
    simulated: { type: Boolean, default: true },
    paidAt: Date,
    recordedBy: { type: Types.ObjectId, ref: 'User' },
  },
  base,
);
export const Payment = model('Payment', paymentSchema);
