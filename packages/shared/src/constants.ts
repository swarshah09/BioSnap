// Shared constants and explicit state machines.
// Every status transition is validated on the backend with `canTransition`; the web app uses the same
// tables only to decide which buttons to show.

export const ROLES = ['seller', 'consumer', 'broker'] as const;
export type Role = (typeof ROLES)[number];

export const BIOMASS_SLUGS = [
  'wheat_straw',
  'rice_straw',
  'mustard_stalks',
  'cotton_stalks',
  'sugarcane_bagasse',
  'maize_residue',
  'groundnut_shells',
  'rice_husk',
  'sawdust',
  'mixed_biomass',
] as const;
export type BiomassSlug = (typeof BIOMASS_SLUGS)[number];

export const PRODUCT_TYPES = ['RAW_BIOMASS', 'PELLET', 'BRIQUETTE', 'CBG_ENQUIRY'] as const;
export type ProductType = (typeof PRODUCT_TYPES)[number];

export const QUALITY_GRADES = ['A', 'B', 'C'] as const;
export type QualityGrade = (typeof QUALITY_GRADES)[number];

export const PAYMENT_METHODS = ['UPI', 'BANK_TRANSFER', 'CASH'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

// ---------------------------------------------------------------- state machines
export type Machine<S extends string> = Record<S, readonly S[]>;

export const LISTING_STATUSES = [
  'DRAFT',
  'SUBMITTED',
  'UNDER_REVIEW',
  'APPROVED',
  'PICKUP_SCHEDULED',
  'COLLECTED',
  'WEIGHT_VERIFIED',
  'SETTLED',
  'REJECTED',
  'CANCELLED',
] as const;
export type ListingStatus = (typeof LISTING_STATUSES)[number];
export const LISTING_MACHINE: Machine<ListingStatus> = {
  DRAFT: ['SUBMITTED', 'CANCELLED'],
  SUBMITTED: ['UNDER_REVIEW', 'APPROVED', 'REJECTED', 'CANCELLED'],
  UNDER_REVIEW: ['APPROVED', 'REJECTED', 'CANCELLED'],
  APPROVED: ['PICKUP_SCHEDULED', 'CANCELLED'],
  PICKUP_SCHEDULED: ['COLLECTED', 'APPROVED', 'CANCELLED'],
  COLLECTED: ['WEIGHT_VERIFIED'],
  WEIGHT_VERIFIED: ['SETTLED'],
  SETTLED: [],
  REJECTED: [],
  CANCELLED: [],
};

export const PICKUP_STATUSES = [
  'REQUESTED',
  'UNDER_REVIEW',
  'CONFIRMED',
  'VEHICLE_ASSIGNED',
  'ON_THE_WAY',
  'COLLECTED',
  'WEIGHT_VERIFIED',
  'COMPLETED',
  'REJECTED',
  'CANCELLED',
] as const;
export type PickupStatus = (typeof PICKUP_STATUSES)[number];
export const PICKUP_MACHINE: Machine<PickupStatus> = {
  REQUESTED: ['UNDER_REVIEW', 'CONFIRMED', 'REJECTED', 'CANCELLED'],
  UNDER_REVIEW: ['CONFIRMED', 'REJECTED', 'CANCELLED'],
  CONFIRMED: ['VEHICLE_ASSIGNED', 'CANCELLED'],
  VEHICLE_ASSIGNED: ['ON_THE_WAY', 'CONFIRMED', 'CANCELLED'],
  ON_THE_WAY: ['COLLECTED', 'CANCELLED'],
  COLLECTED: ['WEIGHT_VERIFIED'],
  WEIGHT_VERIFIED: ['COMPLETED'],
  COMPLETED: [],
  REJECTED: [],
  CANCELLED: [],
};
/** Seller may reschedule/cancel only before the vehicle is on the way. */
export const PICKUP_SELLER_CANCELLABLE: readonly PickupStatus[] = [
  'REQUESTED',
  'UNDER_REVIEW',
  'CONFIRMED',
  'VEHICLE_ASSIGNED',
];

export const BATCH_STAGES = [
  'RAW_RECEIVED',
  'SORTING',
  'DRYING',
  'SIZE_REDUCTION',
  'PROCESSING',
  'QUALITY_CHECK',
  'COMPLETED',
  'CANCELLED',
] as const;
export type BatchStage = (typeof BATCH_STAGES)[number];
export const BATCH_MACHINE: Machine<BatchStage> = {
  RAW_RECEIVED: ['SORTING', 'CANCELLED'],
  SORTING: ['DRYING', 'CANCELLED'],
  DRYING: ['SIZE_REDUCTION', 'CANCELLED'],
  SIZE_REDUCTION: ['PROCESSING', 'CANCELLED'],
  PROCESSING: ['QUALITY_CHECK', 'CANCELLED'],
  QUALITY_CHECK: ['COMPLETED', 'CANCELLED'],
  COMPLETED: [],
  CANCELLED: [],
};

export const PAYMENT_STATUSES = ['PENDING', 'PAID', 'FAILED'] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];
export const PAYMENT_MACHINE: Machine<PaymentStatus> = {
  PENDING: ['PAID', 'FAILED'],
  FAILED: ['PENDING'],
  PAID: [],
};

export const ORDER_STATUSES = [
  'PLACED',
  'CONFIRMED',
  'INVENTORY_RESERVED',
  'READY',
  'PICKUP_SCHEDULED',
  'DISPATCHED',
  'COMPLETED',
  'CANCELLED',
  'REJECTED',
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export const ORDER_MACHINE: Machine<OrderStatus> = {
  PLACED: ['CONFIRMED', 'REJECTED', 'CANCELLED'],
  CONFIRMED: ['INVENTORY_RESERVED', 'CANCELLED'],
  INVENTORY_RESERVED: ['READY', 'CANCELLED'],
  READY: ['PICKUP_SCHEDULED', 'DISPATCHED', 'CANCELLED'],
  PICKUP_SCHEDULED: ['COMPLETED', 'CANCELLED'],
  DISPATCHED: ['COMPLETED'],
  COMPLETED: [],
  CANCELLED: [],
  REJECTED: [],
};
/** Statuses in which reserved stock is held for an order. */
export const ORDER_HOLDS_STOCK: readonly OrderStatus[] = [
  'INVENTORY_RESERVED',
  'READY',
  'PICKUP_SCHEDULED',
  'DISPATCHED',
];

// ---------------------------------------------------------------- demand-driven bulk orders
// Buyers do not browse listings: they request material (type, grade, quantity) and BioSnap sources, aggregates,
// segregates and fulfils it. Lifecycle: Order Requested -> Under Review -> Quotation Provided -> Confirmed ->
// Sourcing -> Ready for Pickup/Delivery -> Completed. These orders live in the B2BOrder collection (flow BULK_REQUEST).
export const BULK_ORDER_STATUSES = [
  'REQUESTED',
  'UNDER_REVIEW',
  'QUOTED',
  'CONFIRMED',
  'SOURCING',
  'READY',
  'COMPLETED',
  'CANCELLED',
  'REJECTED',
] as const;
export type BulkOrderStatus = (typeof BULK_ORDER_STATUSES)[number];
/** The visible stages, in order (Cancelled / Rejected are off-path outcomes). */
export const BULK_ORDER_STAGES = [
  'REQUESTED',
  'UNDER_REVIEW',
  'QUOTED',
  'CONFIRMED',
  'SOURCING',
  'READY',
  'COMPLETED',
] as const satisfies readonly BulkOrderStatus[];
export const BULK_ORDER_MACHINE: Machine<BulkOrderStatus> = {
  REQUESTED: ['UNDER_REVIEW', 'REJECTED', 'CANCELLED'],
  UNDER_REVIEW: ['QUOTED', 'REJECTED', 'CANCELLED'],
  QUOTED: ['CONFIRMED', 'UNDER_REVIEW', 'CANCELLED'], // UNDER_REVIEW = buyer asked for a revised quotation
  CONFIRMED: ['SOURCING', 'READY', 'CANCELLED'],
  SOURCING: ['READY', 'CANCELLED'],
  READY: ['COMPLETED', 'CANCELLED'],
  COMPLETED: [],
  CANCELLED: [],
  REJECTED: [],
};
/** Statuses in which a buyer may still cancel online (later, they must contact BioSnap). */
export const BULK_BUYER_CANCELLABLE: readonly BulkOrderStatus[] = [
  'REQUESTED',
  'UNDER_REVIEW',
  'QUOTED',
  'CONFIRMED',
];
/** Statuses that hold allocated stock. */
export const BULK_HOLDS_STOCK: readonly BulkOrderStatus[] = ['CONFIRMED', 'SOURCING', 'READY'];
/** Every status a B2BOrder document can have (marketplace orders + bulk orders). */
export const ALL_ORDER_STATUSES = [
  ...new Set([...ORDER_STATUSES, ...BULK_ORDER_STATUSES]),
] as readonly string[];
export const MIN_BULK_ORDER_KG = 500;

export const QUOTATION_STATUSES = ['REQUESTED', 'QUOTED', 'ACCEPTED', 'REJECTED', 'EXPIRED'] as const;
export type QuotationStatus = (typeof QUOTATION_STATUSES)[number];
export const QUOTATION_MACHINE: Machine<QuotationStatus> = {
  REQUESTED: ['QUOTED', 'REJECTED'],
  QUOTED: ['ACCEPTED', 'REJECTED', 'EXPIRED'],
  ACCEPTED: [],
  REJECTED: [],
  EXPIRED: [],
};

export function canTransition<S extends string>(machine: Machine<S>, from: S, to: S): boolean {
  return machine[from]?.includes(to) ?? false;
}

export class InvalidTransitionError extends Error {
  constructor(
    public entity: string,
    public from: string,
    public to: string,
  ) {
    super(`${entity}: cannot move from ${from} to ${to}`);
  }
}

export function assertTransition<S extends string>(entity: string, machine: Machine<S>, from: S, to: S) {
  if (!canTransition(machine, from, to)) throw new InvalidTransitionError(entity, from, to);
}
