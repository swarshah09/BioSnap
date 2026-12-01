import { Schema, model, type InferSchemaType, Types } from 'mongoose';
import { ROLES } from '@biosnap/shared';

const base = { timestamps: true } as const;

export const addressSub = new Schema(
  {
    label: String,
    line1: String,
    village: String,
    district: String,
    state: String,
    country: { type: String, default: 'IN' },
    pincode: String,
    lat: Number,
    lng: Number,
  },
  { _id: false },
);

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: String,
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ROLES, required: true, index: true },
    language: { type: String, default: 'en' },
    status: { type: String, enum: ['ACTIVE', 'SUSPENDED'], default: 'ACTIVE', index: true },
    isDemo: { type: Boolean, default: false },
  },
  base,
);
export const User = model('User', userSchema);

// Seller-specific data lives in its own collection so broker verification does not touch the login record.
const sellerProfileSchema = new Schema(
  {
    user: { type: Types.ObjectId, ref: 'User', required: true, unique: true },
    farmerType: { type: String, enum: ['FARMER', 'SUPPLIER', 'HOUSEHOLD', 'FPO'], default: 'FARMER' },
    district: { type: String, index: true },
    state: { type: String, default: 'Rajasthan' },
    village: String,
    landAcres: Number,
    verification: {
      type: String,
      enum: ['PENDING', 'VERIFIED', 'REJECTED'],
      default: 'PENDING',
      index: true,
    },
    preferredPayment: { type: String, enum: ['UPI', 'BANK_TRANSFER', 'CASH'], default: 'UPI' },
    // Simulated payout handle only. We never collect real bank credentials in the MVP.
    upiHandleMasked: String,
  },
  base,
);
export const SellerProfile = model('SellerProfile', sellerProfileSchema);

const consumerProfileSchema = new Schema(
  {
    user: { type: Types.ObjectId, ref: 'User', required: true, unique: true },
    companyName: { type: String, required: true },
    industry: String,
    gstinDemo: String,
    district: String,
    state: String,
    verification: { type: String, enum: ['PENDING', 'VERIFIED', 'REJECTED'], default: 'VERIFIED' },
  },
  base,
);
export const ConsumerProfile = model('ConsumerProfile', consumerProfileSchema);

// Saved addresses (farm locations, delivery sites).
const addressSchema = new Schema(
  {
    user: { type: Types.ObjectId, ref: 'User', required: true, index: true },
    label: String,
    line1: String,
    village: String,
    district: { type: String, index: true },
    state: String,
    country: { type: String, default: 'IN' },
    pincode: String,
    lat: Number,
    lng: Number,
  },
  base,
);
export const Address = model('Address', addressSchema);

export type UserDoc = InferSchemaType<typeof userSchema> & { _id: Types.ObjectId };
