import type { Types } from 'mongoose';
import {
  BULK_BUYER_CANCELLABLE,
  BULK_HOLDS_STOCK,
  BULK_ORDER_MACHINE,
  type BulkOrderStatus,
} from '@biosnap/shared';
import { B2BOrder, BiomassCategory, InventoryItem, ProcessingHub, User, WasteListing } from '../models';
import { badRequest, conflict, forbidden } from '../utils/errors';
import { createWithCode } from '../utils/codes';
import { getConfig } from './platformConfig';
import { move } from './transitions';
import { audit, notify } from './audit';
import { availableKg, dispatch, release, reserve } from './inventoryService';
import { priceBreakdown } from './orderService';

// DEMAND-DRIVEN BULK ORDERS. The buyer states what they need (material, grade, quantity, date, place, pickup or
// delivery). BioSnap alone decides how to supply it: it checks stock, allocates lots, sources any shortage from farmers
// and fulfils the order. Farmer listings, suppliers, procurement cost and the allocation never reach the buyer
// (see presentForBuyer: an explicit allow-list, not a deny-list).

type Actor = { _id: Types.ObjectId; role: string };
const TERMINAL: BulkOrderStatus[] = ['COMPLETED', 'CANCELLED', 'REJECTED'];
const FREE_LISTING_STATUSES = ['SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'PICKUP_SCHEDULED', 'COLLECTED'];

const qtyOf = (o: any) => Number(o.items?.[0]?.quantityKg ?? 0);
const allocatedOf = (o: any) => (o.allocations ?? []).reduce((s: number, a: any) => s + a.kg, 0);
const isBulk = (o: any) => o.flow === 'BULK_REQUEST';
function assertBulk(o: any) {
  if (!isBulk(o)) throw badRequest('This is not a bulk order request', 'NOT_BULK_ORDER');
}

async function notifyBrokers(key: string, params: Record<string, unknown>, link: string) {
  const brokers = await User.find({ role: 'broker', status: 'ACTIVE' }).select('_id').lean();
  await Promise.all(brokers.map((b) => notify(b._id, key, params, link)));
}
const buyerNotify = (o: any, key: string, extra: Record<string, unknown> = {}) =>
  notify(o.buyer, key, { code: o.code, ...extra }, `/consumer/orders/${o._id}`);

// ------------------------------------------------------------------ what the buyer is allowed to see
/** Allow-list presenter. Anything not named here (allocations, lots, hubs, sourcing plan, costs, notes) stays server-side. */
export function presentForBuyer(order: any) {
  const o = order.toObject ? order.toObject() : order;
  const q = o.quotation ?? {};
  const quoted = !!q.pricePerTonnePaise;
  return {
    _id: o._id,
    code: o.code,
    flow: o.flow ?? 'MARKETPLACE',
    status: o.status,
    createdAt: o.createdAt,
    updatedAt: o.updatedAt,
    fulfilment: o.fulfilment,
    company: o.company,
    location: o.location,
    preferredDate: o.preferredDate,
    timeSlot: o.timeSlot,
    vehicleInfo: o.vehicleInfo,
    contact: o.contact,
    instructions: o.instructions,
    items: (o.items ?? []).map((i: any) => ({
      name: i.name,
      category: i.category,
      grade: i.grade,
      productType: i.productType,
      quantityKg: i.quantityKg,
      pricePerTonnePaise: i.pricePerTonnePaise,
      subtotalPaise: i.subtotalPaise,
    })),
    // A bulk order has no price until BioSnap has quoted it.
    pricing: isBulk(o) && !quoted ? undefined : o.pricing,
    distanceKm: isBulk(o) && !quoted ? undefined : o.distanceKm,
    quotation: quoted
      ? {
          pricePerTonnePaise: q.pricePerTonnePaise,
          validUntil: q.validUntil,
          note: q.note,
          promisedDate: q.promisedDate,
          quotedAt: q.quotedAt,
          expired: o.status === 'QUOTED' && !!q.validUntil && new Date(q.validUntil) < new Date(),
        }
      : undefined,
    // The buyer only learns WHEN, never from whom or from where.
    expectedReadyDate: o.sourcing?.expectedBy ?? q.promisedDate,
    pickupPoint: ['READY', 'COMPLETED'].includes(o.status) ? o.pickupPoint : undefined,
    decisionNote: o.decisionNote,
    invoiceNo: o.invoiceNo,
    paymentStatus: o.paymentStatus,
    completedAt: o.completedAt,
    history: (o.history ?? []).map((h: any) => ({ status: h.status, at: h.at })),
  };
}

// ------------------------------------------------------------------ request
export async function requestBulkOrder(buyer: Types.ObjectId, input: any) {
  const cat = await BiomassCategory.findOne({ slug: input.category }).lean();
  const name = `${cat?.name ?? input.category} - Grade ${input.grade}`;
  const order = await createWithCode<any>(B2BOrder as any, 'ORD', {
    buyer,
    flow: 'BULK_REQUEST',
    status: 'REQUESTED',
    items: [
      {
        name,
        productType: 'RAW_BIOMASS',
        category: input.category,
        grade: input.grade,
        quantityKg: input.quantityKg,
        pricePerTonnePaise: 0,
        subtotalPaise: 0,
        costPaisePerKg: 0,
      },
    ],
    fulfilment: input.fulfilment,
    company: input.company,
    location: input.location,
    preferredDate: input.preferredDate,
    contact: input.contact,
    instructions: input.instructions,
    pricing: { subtotalPaise: 0, transportPaise: 0, additionalPaise: 0, taxPaise: 0, totalPaise: 0 },
    history: [{ status: 'REQUESTED', at: new Date(), by: buyer }],
  });
  await notifyBrokers(
    'bulkNotify.newRequest',
    { code: order.code, kg: input.quantityKg, material: name },
    `/broker/bulk-orders/${order._id}`,
  );
  return order;
}

// ------------------------------------------------------------------ broker: review & availability
export async function beginReview(order: any, actor: Actor) {
  assertBulk(order);
  move('Order', BULK_ORDER_MACHINE, order, 'UNDER_REVIEW', actor._id);
  await order.save();
  await audit(actor, 'bulk.review', 'B2BOrder', order._id);
  await buyerNotify(order, 'bulkNotify.review');
  return order;
}

/** INTERNAL broker view: stock lots that can serve the order, where they came from, and what is coming in. */
export async function availability(order: any) {
  assertBulk(order);
  const { category, grade } = order.items[0];
  const required = qtyOf(order);
  const allocated = allocatedOf(order);
  const [lots, others, incoming, competing] = await Promise.all([
    InventoryItem.find({ productType: 'RAW_BIOMASS', category, grade })
      .populate('hub', 'name district')
      .lean(),
    InventoryItem.find({
      productType: 'RAW_BIOMASS',
      category,
      grade: { $ne: grade },
      quantityKg: { $gt: 0 },
    })
      .select('grade quantityKg reservedKg')
      .lean(),
    WasteListing.find({ category, status: { $in: FREE_LISTING_STATUSES } })
      .populate('seller', 'name')
      .select('code seller status estimatedKg district')
      .sort({ createdAt: -1 })
      .limit(20)
      .lean(),
    // Other open bulk orders for the same material and grade compete for the same stock.
    B2BOrder.find({
      flow: 'BULK_REQUEST',
      _id: { $ne: order._id },
      status: { $in: ['UNDER_REVIEW', 'QUOTED', 'CONFIRMED', 'SOURCING'] },
      'items.0.category': category,
      'items.0.grade': grade,
    })
      .select('items allocations')
      .lean(),
  ]);
  const sources = await WasteListing.find({
    'hubDelivery.inventoryItem': { $in: lots.map((l) => l._id) },
  })
    .populate('seller', 'name')
    .select('code seller verification.netKg hubDelivery')
    .lean();
  const mine = new Map<string, number>();
  for (const a of order.allocations ?? [])
    mine.set(String(a.inventoryItem), (mine.get(String(a.inventoryItem)) ?? 0) + a.kg);
  const lotRows = lots
    .map((l: any) => ({
      _id: l._id,
      hub: l.hub,
      grade: l.grade,
      quantityKg: l.quantityKg,
      reservedKg: l.reservedKg,
      availableKg: Math.floor(availableKg(l)),
      avgCostPaisePerKg: l.avgCostPaisePerKg,
      allocatedToThisOrderKg: mine.get(String(l._id)) ?? 0,
      // Provenance: the farmer deliveries this lot is made of (internal, never shown to buyers).
      sources: sources
        .filter((s: any) => String(s.hubDelivery?.inventoryItem) === String(l._id))
        .map((s: any) => ({
          listingId: s._id,
          listingCode: s.code,
          seller: s.seller?.name,
          netKg: s.verification?.netKg,
          deliveredAt: s.hubDelivery?.at,
        })),
    }))
    .filter((l) => l.quantityKg > 0)
    .sort((a, b) => b.availableKg - a.availableKg);
  const freeKg = lotRows.reduce((s, l) => s + l.availableKg, 0);
  const remaining = Math.max(0, required - allocated);
  const competingKg = competing.reduce((s: number, c: any) => s + Math.max(0, qtyOf(c) - allocatedOf(c)), 0);
  return {
    category,
    grade,
    requestedKg: required,
    allocatedKg: Math.round(allocated),
    remainingKg: Math.round(remaining),
    freeKg,
    shortfallKg: Math.max(0, Math.round(remaining - freeKg)),
    competingDemandKg: Math.round(competingKg),
    lots: lotRows,
    otherGrades: others.map((o: any) => ({ grade: o.grade, availableKg: Math.floor(availableKg(o)) })),
    incoming: incoming.map((l: any) => ({
      listingId: l._id,
      code: l.code,
      seller: l.seller?.name,
      status: l.status,
      estimatedKg: l.estimatedKg,
      district: l.district,
    })),
  };
}

// ------------------------------------------------------------------ broker: quotation
export async function quote(
  order: any,
  input: { pricePerTonnePaise: number; validDays: number; note?: string; promisedDate?: Date },
  actor: Actor,
) {
  assertBulk(order);
  const kg = qtyOf(order);
  const lots: any[] = await InventoryItem.find({
    productType: 'RAW_BIOMASS',
    category: order.items[0].category,
    grade: order.items[0].grade,
    quantityKg: { $gt: 0 },
  })
    .sort({ quantityKg: -1 })
    .limit(1)
    .lean();
  const hubId = lots[0]?.hub ?? (await ProcessingHub.findOne({ active: true }).sort({ createdAt: 1 }))?._id;
  const hub = hubId ? await ProcessingHub.findById(hubId).lean() : null;
  const subtotalPaise = Math.round((kg / 1000) * input.pricePerTonnePaise);
  const b = await priceBreakdown({
    subtotalPaise,
    tonnes: kg / 1000,
    fulfilment: order.fulfilment,
    hub,
    location: order.location,
  });
  move('Order', BULK_ORDER_MACHINE, order, 'QUOTED', actor._id);
  order.quotation = {
    pricePerTonnePaise: input.pricePerTonnePaise,
    validUntil: new Date(Date.now() + input.validDays * 86400_000),
    note: input.note,
    promisedDate: input.promisedDate,
    quotedAt: new Date(),
    buyerNote: undefined,
  };
  order.pricing = b.pricing;
  order.distanceKm = b.distanceKm;
  order.items[0].pricePerTonnePaise = input.pricePerTonnePaise;
  order.items[0].subtotalPaise = subtotalPaise;
  await order.save();
  await audit(actor, 'bulk.quote', 'B2BOrder', order._id, { pricePerTonnePaise: input.pricePerTonnePaise });
  await buyerNotify(order, 'bulkNotify.quoted');
  return order;
}

export async function reject(order: any, reason: string, actor: Actor) {
  assertBulk(order);
  if (!reason?.trim()) throw badRequest('Give the buyer a reason', 'REASON_REQUIRED');
  move('Order', BULK_ORDER_MACHINE, order, 'REJECTED', actor._id);
  order.decisionNote = reason.trim();
  await order.save();
  await audit(actor, 'bulk.reject', 'B2BOrder', order._id, { reason });
  await buyerNotify(order, 'bulkNotify.rejected');
  return order;
}

// ------------------------------------------------------------------ buyer: respond to the quotation
export async function respond(
  order: any,
  action: 'ACCEPT' | 'DECLINE' | 'REVISE',
  note: string | undefined,
  actor: Actor,
) {
  assertBulk(order);
  if (String(order.buyer) !== String(actor._id)) throw forbidden();
  if (order.status !== 'QUOTED') throw conflict('There is no quotation to respond to', 'NOT_QUOTED');
  if (action === 'ACCEPT') {
    const until = order.quotation?.validUntil;
    if (until && new Date(until) < new Date())
      throw conflict(
        'This quotation has expired. Please ask BioSnap for a revised quotation.',
        'QUOTE_EXPIRED',
      );
    move('Order', BULK_ORDER_MACHINE, order, 'CONFIRMED', actor._id);
    order.invoiceNo = `INV-${order.code.slice(4)}`;
    await order.save();
    await notifyBrokers('bulkNotify.confirmed', { code: order.code }, `/broker/bulk-orders/${order._id}`);
  } else if (action === 'REVISE') {
    move('Order', BULK_ORDER_MACHINE, order, 'UNDER_REVIEW', actor._id);
    order.quotation.buyerNote = note?.slice(0, 400);
    await order.save();
    await notifyBrokers('bulkNotify.revision', { code: order.code }, `/broker/bulk-orders/${order._id}`);
  } else {
    move('Order', BULK_ORDER_MACHINE, order, 'CANCELLED', actor._id);
    order.decisionNote = 'Quotation declined by the buyer';
    await order.save();
    await notifyBrokers('bulkNotify.declined', { code: order.code }, `/broker/bulk-orders/${order._id}`);
  }
  return order;
}

// ------------------------------------------------------------------ broker: allocation, sourcing, fulfilment
/**
 * Allocate stock to a confirmed order, from one or several lots (hubs). Each reservation is an atomic conditional
 * update; if any lot cannot cover its share, everything reserved in this call is undone (all-or-nothing).
 */
export async function allocate(
  order: any,
  input: { auto?: boolean; allocations?: { inventoryItemId: string; kg: number }[] },
  actor: Actor,
) {
  assertBulk(order);
  if (!['CONFIRMED', 'SOURCING'].includes(order.status))
    throw conflict('Stock can be allocated only after the buyer has confirmed the order', 'NOT_CONFIRMED');
  const { category, grade } = order.items[0];
  let remaining = qtyOf(order) - allocatedOf(order);
  if (remaining <= 0) throw conflict('This order is already fully allocated', 'FULLY_ALLOCATED');

  const plan: { itemId: unknown; kg: number }[] = [];
  if (input.auto || !input.allocations?.length) {
    const lots = await InventoryItem.find({
      productType: 'RAW_BIOMASS',
      category,
      grade,
      quantityKg: { $gt: 0 },
    }).lean();
    lots.sort((a, b) => availableKg(b) - availableKg(a));
    for (const l of lots) {
      const kg = Math.min(Math.floor(availableKg(l)), remaining);
      if (kg > 0) {
        plan.push({ itemId: l._id, kg });
        remaining -= kg;
      }
      if (remaining <= 0) break;
    }
    if (!plan.length)
      throw conflict('There is no free stock of this material and grade to allocate', 'NO_STOCK');
  } else {
    let asked = 0;
    for (const a of input.allocations) {
      const item: any = await InventoryItem.findById(a.inventoryItemId).lean();
      if (!item || item.productType !== 'RAW_BIOMASS' || item.category !== category || item.grade !== grade)
        throw badRequest('That lot does not match the ordered material and grade', 'LOT_MISMATCH');
      asked += a.kg;
      plan.push({ itemId: item._id, kg: a.kg });
    }
    if (asked > remaining + 0.001)
      throw badRequest('That is more than the order still needs', 'OVER_ALLOCATION');
  }

  const done: { itemId: unknown; kg: number; cost: number; hub: unknown }[] = [];
  try {
    for (const p of plan) {
      const item = await reserve(p.itemId, p.kg, { model: 'B2BOrder', id: order._id }, actor._id);
      done.push({ itemId: p.itemId, kg: p.kg, cost: item.avgCostPaisePerKg, hub: item.hub });
    }
  } catch (e) {
    for (const d of done) await release(d.itemId, d.kg, { model: 'B2BOrder', id: order._id }, actor._id);
    throw e;
  }
  for (const d of done) {
    const existing = order.allocations.find((a: any) => String(a.inventoryItem) === String(d.itemId));
    if (existing) {
      existing.costPaisePerKg = Math.round(
        (existing.costPaisePerKg * existing.kg + d.cost * d.kg) / (existing.kg + d.kg),
      );
      existing.kg += d.kg;
    } else order.allocations.push({ inventoryItem: d.itemId, hub: d.hub, kg: d.kg, costPaisePerKg: d.cost });
  }
  await order.save();
  await audit(actor, 'bulk.allocate', 'B2BOrder', order._id, { kg: done.reduce((s, d) => s + d.kg, 0) });
  return order;
}

async function releaseAllocations(order: any, actor: Actor) {
  for (const a of order.allocations ?? [])
    await release(a.inventoryItem, a.kg, { model: 'B2BOrder', id: order._id }, actor._id);
  order.allocations = [];
}

/** Undo the allocation (e.g. to re-plan from different lots). Only while the order is not yet ready. */
export async function unallocate(order: any, actor: Actor) {
  assertBulk(order);
  if (!['CONFIRMED', 'SOURCING'].includes(order.status))
    throw conflict('Allocation can only be changed before the order is ready', 'ORDER_LOCKED');
  await releaseAllocations(order, actor);
  await order.save();
  await audit(actor, 'bulk.unallocate', 'B2BOrder', order._id);
  return order;
}

export async function startSourcing(order: any, input: { plan: string; expectedBy?: Date }, actor: Actor) {
  assertBulk(order);
  const shortfall = Math.round(qtyOf(order) - allocatedOf(order));
  if (order.status === 'CONFIRMED' && shortfall <= 0)
    throw conflict('The order is fully allocated: there is nothing to source', 'NO_SHORTFALL');
  if (order.status === 'CONFIRMED') move('Order', BULK_ORDER_MACHINE, order, 'SOURCING', actor._id);
  else if (order.status !== 'SOURCING')
    throw conflict('Sourcing starts after the buyer confirms', 'NOT_CONFIRMED');
  order.sourcing = {
    shortfallKg: Math.max(0, shortfall),
    plan: input.plan,
    expectedBy: input.expectedBy,
    startedAt: order.sourcing?.startedAt ?? new Date(),
  };
  await order.save();
  await audit(actor, 'bulk.sourcing', 'B2BOrder', order._id, { shortfallKg: shortfall });
  await buyerNotify(order, 'bulkNotify.sourcing');
  return order;
}

export async function markReady(order: any, input: { pickupHubId?: string }, actor: Actor) {
  assertBulk(order);
  if (allocatedOf(order) + 0.001 < qtyOf(order))
    throw conflict('Allocate the full quantity before marking the order ready', 'NOT_FULLY_ALLOCATED');
  move('Order', BULK_ORDER_MACHINE, order, 'READY', actor._id);
  if (order.fulfilment === 'SELF_PICKUP') {
    const biggest = [...order.allocations].sort((a: any, b: any) => b.kg - a.kg)[0];
    const hub = await ProcessingHub.findById(input.pickupHubId ?? biggest?.hub).lean();
    order.pickupPoint = hub ? `${hub.name}, ${hub.district}` : undefined;
  }
  await order.save();
  await audit(actor, 'bulk.ready', 'B2BOrder', order._id);
  await buyerNotify(order, 'bulkNotify.ready');
  return order;
}

export async function complete(order: any, actor: Actor) {
  assertBulk(order);
  move('Order', BULK_ORDER_MACHINE, order, 'COMPLETED', actor._id);
  let cogs = 0;
  for (const a of order.allocations) {
    await dispatch(a.inventoryItem, a.kg, { model: 'B2BOrder', id: order._id }, actor._id);
    cogs += Math.round(a.costPaisePerKg * a.kg);
  }
  const cfg = await getConfig();
  order.cogsPaise = cogs;
  order.items[0].costPaisePerKg = qtyOf(order) ? cogs / qtyOf(order) : 0;
  order.logisticsCostPaise =
    order.fulfilment === 'DELIVERY' ? Math.round(order.pricing.transportPaise * cfg.deliveryCostRatio) : 0;
  order.paymentStatus = 'PAID'; // simulated settlement
  order.completedAt = new Date();
  await order.save();
  await audit(actor, 'bulk.complete', 'B2BOrder', order._id);
  await buyerNotify(order, 'bulkNotify.completed');
  return order;
}

export async function cancel(order: any, reason: string | undefined, actor: Actor) {
  assertBulk(order);
  if (actor.role === 'consumer') {
    if (String(order.buyer) !== String(actor._id)) throw forbidden();
    if (!BULK_BUYER_CANCELLABLE.includes(order.status))
      throw conflict('This order can no longer be cancelled online. Please contact BioSnap.', 'ORDER_LOCKED');
  } else if (TERMINAL.includes(order.status)) {
    throw conflict('This order is already closed', 'ORDER_CLOSED');
  }
  const heldStock = BULK_HOLDS_STOCK.includes(order.status);
  move('Order', BULK_ORDER_MACHINE, order, 'CANCELLED', actor._id);
  if (heldStock) await releaseAllocations(order, actor);
  order.decisionNote = reason?.trim() || (actor.role === 'consumer' ? 'Cancelled by the buyer' : undefined);
  await order.save();
  if (actor.role === 'broker') {
    await audit(actor, 'bulk.cancel', 'B2BOrder', order._id, { reason });
    await buyerNotify(order, 'bulkNotify.cancelled');
  }
  return order;
}

/** Unallocated open demand vs free stock per material and grade: where BioSnap must procure more. */
export async function supplyGaps() {
  const open: any[] = await B2BOrder.find({
    flow: 'BULK_REQUEST',
    status: { $in: ['UNDER_REVIEW', 'QUOTED', 'CONFIRMED', 'SOURCING'] },
  })
    .select('items allocations')
    .lean();
  const demand = new Map<string, { category: string; grade: string; demandKg: number }>();
  for (const o of open) {
    const k = `${o.items[0].category}|${o.items[0].grade}`;
    const row = demand.get(k) ?? { category: o.items[0].category, grade: o.items[0].grade, demandKg: 0 };
    row.demandKg += Math.max(0, qtyOf(o) - allocatedOf(o));
    demand.set(k, row);
  }
  const stock: any[] = await InventoryItem.find({ productType: 'RAW_BIOMASS' }).lean();
  return [...demand.values()]
    .map((d) => {
      const freeKg = stock
        .filter((s) => s.category === d.category && s.grade === d.grade)
        .reduce((x, s) => x + Math.floor(availableKg(s)), 0);
      return {
        ...d,
        demandKg: Math.round(d.demandKg),
        freeKg,
        shortfallKg: Math.max(0, Math.round(d.demandKg - freeKg)),
      };
    })
    .filter((g) => g.demandKg > 0)
    .sort((a, b) => b.shortfallKg - a.shortfallKg);
}
