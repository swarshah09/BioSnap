import { Schema, model, Types } from 'mongoose';
import {
  BATCH_STAGES,
  BIOMASS_SLUGS,
  ORDER_STATUSES,
  PRODUCT_TYPES,
  QUOTATION_STATUSES,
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

// One row per (hub, product type, category). Stock changes ONLY via atomic conditional updates in inventoryService.
const inventoryItemSchema = new Schema(
  {
    hub: { type: Types.ObjectId, ref: 'ProcessingHub', required: true },
    productType: { type: String, enum: PRODUCT_TYPES, required: true },
    category: { type: String, enum: BIOMASS_SLUGS, required: true },
    quantityKg: { type: Number, default: 0, min: 0 }, // physical stock
    reservedKg: { type: Number, default: 0, min: 0 }, // promised to confirmed orders
    avgCostPaisePerKg: { type: Number, default: 0 }, // weighted average landed cost (procurement + logistics [+ processing])
  },
  base,
);
inventoryItemSchema.index({ hub: 1, productType: 1, category: 1 }, { unique: true });
export const InventoryItem = model('InventoryItem', inventoryItemSchema);

const inventoryTxSchema = new Schema(
  {
    item: { type: Types.ObjectId, ref: 'InventoryItem', required: true, index: true },
    type: {
      type: String,
      enum: ['RECEIVE_RAW', 'CONSUME', 'PRODUCE', 'RESERVE', 'RELEASE', 'DISPATCH', 'ADJUST'],
      required: true,
    },
    kg: { type: Number, required: true },
    refModel: String,
    refId: Types.ObjectId,
    by: { type: Types.ObjectId, ref: 'User' },
    note: String,
  },
  base,
);
inventoryTxSchema.index({ createdAt: -1 });
export const InventoryTransaction = model('InventoryTransaction', inventoryTxSchema);

// ------------------------------------------------------------------ processing batch
const batchSchema = new Schema(
  {
    code: { type: String, unique: true },
    hub: { type: Types.ObjectId, ref: 'ProcessingHub', required: true, index: true },
    category: { type: String, enum: BIOMASS_SLUGS, required: true },
    outputType: { type: String, enum: ['PELLET', 'BRIQUETTE'], required: true },
    method: { type: String, required: true }, // e.g. "Drying + ring-die pelletisation"
    inputKg: { type: Number, required: true, min: 1 },
    rawItem: { type: Types.ObjectId, ref: 'InventoryItem', required: true },
    rawCostPaise: Number, // cost of the raw material consumed (avg cost x kg)
    expectedOutputKg: Number, // from configured conversion yield
    actualOutputKg: Number,
    lossKg: Number,
    processingCostPaise: { type: Number, default: 0 },
    otherCostPaise: { type: Number, default: 0 },
    outputItem: { type: Types.ObjectId, ref: 'InventoryItem' },
    stage: { type: String, enum: BATCH_STAGES, default: 'RAW_RECEIVED', index: true },
    history: [historySub],
    completedAt: Date,
  },
  base,
);
export const ProcessingBatch = model('ProcessingBatch', batchSchema);

// ------------------------------------------------------------------ product (marketplace)
const productSchema = new Schema(
  {
    name: { type: String, required: true },
    productType: { type: String, enum: PRODUCT_TYPES, required: true, index: true },
    category: { type: String, enum: BIOMASS_SLUGS, required: true, index: true },
    description: String,
    imageUrl: String,
    pricePerTonnePaise: { type: Number, default: 0 },
    minOrderKg: { type: Number, default: 1000 },
    hub: { type: Types.ObjectId, ref: 'ProcessingHub' },
    region: String,
    qualityGrade: { type: String, default: 'A' },
    // Illustrative specification values - always labelled "demonstration data" in the UI.
    specs: { moisturePct: Number, calorificKcalPerKg: Number, ashPct: Number, sizeMm: String },
    deliveryOptions: [{ type: String, enum: ['SELF_PICKUP', 'DELIVERY'] }],
    inventoryItem: { type: Types.ObjectId, ref: 'InventoryItem' }, // CBG enquiries have no stock
    active: { type: Boolean, default: true },
  },
  base,
);
productSchema.index({ pricePerTonnePaise: 1 });
export const Product = model('Product', productSchema);

// ------------------------------------------------------------------ B2B order
const orderItemSub = new Schema(
  {
    product: { type: Types.ObjectId, ref: 'Product', required: true },
    name: String,
    productType: String,
    category: String,
    inventoryItem: { type: Types.ObjectId, ref: 'InventoryItem' },
    quantityKg: Number,
    pricePerTonnePaise: Number, // price snapshot: later price edits never change this order
    subtotalPaise: Number,
    costPaisePerKg: Number, // landed cost snapshot at reservation (for contribution margin)
  },
  { _id: false },
);

const orderSchema = new Schema(
  {
    code: { type: String, unique: true },
    buyer: { type: Types.ObjectId, ref: 'User', required: true, index: true },
    items: [orderItemSub],
    fulfilment: { type: String, enum: ['SELF_PICKUP', 'DELIVERY'], required: true },
    company: { name: String, gstin: String },
    location: addressSub,
    preferredDate: Date,
    timeSlot: String,
    vehicleInfo: String,
    contact: { name: String, phone: String },
    instructions: String,
    distanceKm: Number,
    pricing: {
      subtotalPaise: Number,
      transportPaise: Number,
      additionalPaise: { type: Number, default: 0 },
      taxPaise: Number,
      totalPaise: Number,
    },
    status: { type: String, enum: ORDER_STATUSES, default: 'PLACED', index: true },
    history: [historySub],
    stockReserved: { type: Boolean, default: false }, // guards against duplicate reservation / double release
    paymentStatus: { type: String, enum: ['PENDING', 'PAID'], default: 'PENDING' },
    logisticsCostPaise: { type: Number, default: 0 },
    cogsPaise: { type: Number, default: 0 },
    invoiceNo: String,
    completedAt: Date,
  },
  base,
);
orderSchema.index({ createdAt: -1 });
export const B2BOrder = model('B2BOrder', orderSchema);

// ------------------------------------------------------------------ quotation / requirement
const quotationSchema = new Schema(
  {
    code: { type: String, unique: true },
    buyer: { type: Types.ObjectId, ref: 'User', required: true, index: true },
    type: { type: String, enum: ['BULK', 'RECURRING', 'CBG_ENQUIRY', 'REQUIREMENT'], required: true },
    product: { type: Types.ObjectId, ref: 'Product' },
    category: String,
    productType: String,
    quantityKg: Number,
    frequency: { type: String, default: 'ONE_TIME' },
    targetPricePerTonnePaise: Number,
    deliveryLocation: String,
    notes: String,
    status: { type: String, enum: QUOTATION_STATUSES, default: 'REQUESTED', index: true },
    quotedPricePerTonnePaise: Number,
    brokerNote: String,
    history: [historySub],
  },
  base,
);
export const Quotation = model('Quotation', quotationSchema);
