import type { Types } from 'mongoose';
import { ORDER_HOLDS_STOCK, ORDER_MACHINE, isProcessedProductType, type OrderStatus } from '@biosnap/shared';
import { B2BOrder, ProcessingHub, Product } from '../models';
import { AppError, badRequest, conflict, forbidden, notFound } from '../utils/errors';
import { createWithCode } from '../utils/codes';
import { DISTRICT_COORDS, roadKm } from '../utils/geo';
import { featureDisabled, isEnabled } from '../config/features';
import { getConfig } from './platformConfig';
import { move } from './transitions';
import { audit, notify } from './audit';
import { availableKg, dispatch, release, reserve } from './inventoryService';

type Actor = { _id: Types.ObjectId; role: string };

export interface QuoteInput {
  items: { productId: string; quantityKg: number }[];
  fulfilment: 'SELF_PICKUP' | 'DELIVERY';
  location?: { district?: string; lat?: number; lng?: number };
}

const LOADING_PAISE_PER_TONNE = 5_000; // illustrative loading & handling charge
const MIN_DELIVERY_PAISE = 150_000;

/** Server-side order pricing: subtotal + transport + handling + demonstration tax. The client's totals are never trusted. */
export async function priceOrder(input: QuoteInput) {
  const lines = [];
  let hubId: string | undefined;
  for (const it of input.items) {
    const product: any = await Product.findById(it.productId).populate('inventoryItem');
    if (!product || !product.active) throw notFound('Product');
    // Processed fuels cannot be bought while FEATURE_PROCESSED_FUEL_SALES is off (BioSnap sells raw segregated waste).
    if (isProcessedProductType(product.productType) && !isEnabled('processedFuelSales'))
      throw featureDisabled('processedFuelSales');
    if (product.productType === 'CBG_ENQUIRY' || !product.inventoryItem) {
      throw badRequest(
        'Compressed Bio-Gas is sold by enquiry. Please request a quotation.',
        'CBG_ENQUIRY_ONLY',
      );
    }
    if (it.quantityKg < product.minOrderKg)
      throw badRequest(`Minimum order for ${product.name} is ${product.minOrderKg} kg`, 'BELOW_MOQ');
    const avail = availableKg(product.inventoryItem);
    if (it.quantityKg > avail) {
      throw new AppError(
        409,
        'INSUFFICIENT_STOCK',
        `Only ${Math.floor(avail)} kg of ${product.name} is available. Please request a bulk quotation.`,
        { availableKg: Math.floor(avail), suggestQuotation: true },
      );
    }
    const hub = String(product.inventoryItem.hub);
    if (hubId && hub !== hubId) throw badRequest('Please order items from one hub at a time', 'MIXED_HUBS');
    hubId = hub;
    lines.push({
      product: product._id,
      name: product.name,
      productType: product.productType,
      category: product.category,
      inventoryItem: product.inventoryItem._id,
      quantityKg: it.quantityKg,
      pricePerTonnePaise: product.pricePerTonnePaise,
      subtotalPaise: Math.round((it.quantityKg / 1000) * product.pricePerTonnePaise),
      costPaisePerKg: 0,
    });
  }
  const tonnes = lines.reduce((s, l) => s + l.quantityKg, 0) / 1000;
  const subtotalPaise = lines.reduce((s, l) => s + l.subtotalPaise, 0);
  const hub = hubId ? await ProcessingHub.findById(hubId).lean() : null;
  const b = await priceBreakdown({
    subtotalPaise,
    tonnes,
    fulfilment: input.fulfilment,
    hub,
    location: input.location,
  });
  return { lines, hubId, ...b };
}

/** Transport (delivery only), handling and demonstration tax on top of a goods subtotal. Shared by cart orders and bulk-order quotations. */
export async function priceBreakdown(o: {
  subtotalPaise: number;
  tonnes: number;
  fulfilment: 'SELF_PICKUP' | 'DELIVERY';
  hub?: { lat?: number | null; lng?: number | null } | null;
  location?: { district?: string; lat?: number; lng?: number };
}) {
  const cfg = await getConfig();
  const { subtotalPaise, tonnes, hub } = o;
  let distanceKm = 0;
  let transportPaise = 0;
  if (o.fulfilment === 'DELIVERY') {
    const loc = o.location;
    const to: [number, number] | undefined =
      loc?.lat != null && loc?.lng != null
        ? [loc.lat, loc.lng]
        : loc?.district
          ? DISTRICT_COORDS[loc.district]
          : undefined;
    distanceKm = roadKm(hub && hub.lat != null ? [hub.lat, hub.lng!] : undefined, to) ?? 120;
    transportPaise = Math.max(
      MIN_DELIVERY_PAISE,
      Math.round(tonnes * distanceKm * cfg.transportPaisePerTonneKm),
    );
  }
  const additionalPaise = Math.round(tonnes * LOADING_PAISE_PER_TONNE);
  const taxPaise = Math.round(((subtotalPaise + transportPaise + additionalPaise) * cfg.taxRatePct) / 100);
  return {
    distanceKm,
    pricing: {
      subtotalPaise,
      transportPaise,
      additionalPaise,
      taxPaise,
      totalPaise: subtotalPaise + transportPaise + additionalPaise + taxPaise,
    },
    taxRatePct: cfg.taxRatePct,
  };
}

export async function placeOrder(buyer: Types.ObjectId, input: any) {
  const q = await priceOrder(input);
  return createWithCode<any>(B2BOrder as any, 'ORD', {
    buyer,
    items: q.lines,
    fulfilment: input.fulfilment,
    company: input.company,
    location: input.location,
    preferredDate: input.preferredDate,
    timeSlot: input.timeSlot,
    vehicleInfo: input.vehicleInfo,
    contact: input.contact,
    instructions: input.instructions,
    distanceKm: q.distanceKm,
    pricing: q.pricing,
    history: [{ status: 'PLACED', at: new Date(), by: buyer }],
  });
}

async function releaseAll(order: any, by: Types.ObjectId) {
  if (!order.stockReserved) return;
  for (const it of order.items)
    await release(it.inventoryItem, it.quantityKg, { model: 'B2BOrder', id: order._id }, by);
  order.stockReserved = false;
}

/** Reserve every line atomically; if any line fails, undo the ones already reserved (all-or-nothing). */
async function reserveAll(order: any, by: Types.ObjectId) {
  if (order.stockReserved) throw conflict('Stock is already reserved for this order', 'ALREADY_RESERVED');
  const done: any[] = [];
  try {
    for (const it of order.items) {
      const item = await reserve(it.inventoryItem, it.quantityKg, { model: 'B2BOrder', id: order._id }, by);
      it.costPaisePerKg = item.avgCostPaisePerKg;
      done.push(it);
    }
  } catch (e) {
    for (const it of done)
      await release(it.inventoryItem, it.quantityKg, { model: 'B2BOrder', id: order._id }, by);
    throw e;
  }
  order.stockReserved = true;
}

export async function advanceOrder(order: any, to: OrderStatus, actor: Actor) {
  if (order.flow === 'BULK_REQUEST')
    throw badRequest('Use the bulk order workflow for this order', 'USE_BULK_WORKFLOW');
  if (to === 'CONFIRMED') {
    // Confirming an order reserves stock straight away so the same tonne cannot be promised twice.
    move('Order', ORDER_MACHINE, order, 'CONFIRMED', actor._id);
    await reserveAll(order, actor._id);
    move('Order', ORDER_MACHINE, order, 'INVENTORY_RESERVED', actor._id);
    order.invoiceNo = `INV-${order.code.slice(4)}`;
  } else if (to === 'PICKUP_SCHEDULED' || to === 'DISPATCHED') {
    if ((to === 'PICKUP_SCHEDULED') !== (order.fulfilment === 'SELF_PICKUP'))
      throw conflict('This status does not match the chosen fulfilment option', 'FULFILMENT_MISMATCH');
    move('Order', ORDER_MACHINE, order, to, actor._id);
  } else if (to === 'COMPLETED') {
    move('Order', ORDER_MACHINE, order, 'COMPLETED', actor._id);
    let cogs = 0;
    for (const it of order.items) {
      await dispatch(it.inventoryItem, it.quantityKg, { model: 'B2BOrder', id: order._id }, actor._id);
      cogs += Math.round(it.costPaisePerKg * it.quantityKg);
    }
    order.stockReserved = false;
    order.cogsPaise = cogs;
    const cfg = await getConfig();
    order.logisticsCostPaise =
      order.fulfilment === 'DELIVERY' ? Math.round(order.pricing.transportPaise * cfg.deliveryCostRatio) : 0;
    order.paymentStatus = 'PAID'; // simulated settlement
    order.completedAt = new Date();
  } else if (to === 'CANCELLED') {
    const prev = order.status as OrderStatus;
    move('Order', ORDER_MACHINE, order, 'CANCELLED', actor._id);
    if (ORDER_HOLDS_STOCK.includes(prev)) await releaseAll(order, actor._id);
  } else {
    move('Order', ORDER_MACHINE, order, to, actor._id);
  }
  await order.save();
  if (actor.role === 'broker') await audit(actor, `order.${to.toLowerCase()}`, 'B2BOrder', order._id);
  await notify(
    order.buyer,
    'notify.orderStatus',
    { code: order.code, status: to },
    `/consumer/orders/${order._id}`,
  );
  return order;
}

export async function buyerCancel(order: any, actor: Actor) {
  if (order.flow === 'BULK_REQUEST')
    throw badRequest('Use the bulk order workflow for this order', 'USE_BULK_WORKFLOW');
  if (String(order.buyer) !== String(actor._id)) throw forbidden();
  if (!['PLACED', 'INVENTORY_RESERVED', 'READY'].includes(order.status))
    throw conflict('This order can no longer be cancelled online. Please contact BioSnap.', 'ORDER_LOCKED');
  return advanceOrder(order, 'CANCELLED', actor);
}

const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
export function renderInvoice(order: any, buyer: { name: string; email: string }) {
  const rs = (p: number) => `INR ${(p / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
  const rows = order.items
    .map(
      (i: any) =>
        `<tr><td>${esc(i.name)}</td><td>${i.quantityKg.toLocaleString('en-IN')} kg</td><td>${rs(i.pricePerTonnePaise)}/t</td><td>${rs(i.subtotalPaise)}</td></tr>`,
    )
    .join('');
  const p = order.pricing;
  return `<!doctype html><html><head><meta charset="utf-8"><title>Invoice ${esc(order.invoiceNo ?? order.code)}</title>
<style>body{font-family:Arial,sans-serif;max-width:720px;margin:32px auto;color:#172820}h1{color:#174A36}table{width:100%;border-collapse:collapse;margin:16px 0}td,th{border-bottom:1px solid #ddd;padding:8px;text-align:left}.demo{background:#fff4d6;border:1px solid #D5A548;padding:8px 12px;border-radius:6px}.r{text-align:right}</style></head><body>
<h1>BioSnap Markets</h1><p class="demo"><b>DEMONSTRATION INVOICE.</b> Fictional transaction. Not a tax invoice and not valid for accounting or GST purposes.</p>
<p>Invoice: <b>${esc(order.invoiceNo ?? 'pending confirmation')}</b> &middot; Order: ${esc(order.code)}<br>Billed to: ${esc(order.company?.name ?? buyer.name)} (${esc(buyer.email)})<br>Fulfilment: ${order.fulfilment === 'DELIVERY' ? 'BioSnap delivery' : 'Self-pickup'}</p>
<table><tr><th>Item</th><th>Quantity</th><th>Rate</th><th>Amount</th></tr>${rows}</table>
<table><tr><td>Subtotal</td><td class="r">${rs(p.subtotalPaise)}</td></tr><tr><td>Transportation</td><td class="r">${rs(p.transportPaise)}</td></tr><tr><td>Loading &amp; handling</td><td class="r">${rs(p.additionalPaise)}</td></tr><tr><td>Demonstration tax</td><td class="r">${rs(p.taxPaise)}</td></tr><tr><th>Total</th><th class="r">${rs(p.totalPaise)}</th></tr></table>
<p>Status: ${esc(order.status)} &middot; Payment: ${esc(order.paymentStatus)} (simulated)</p></body></html>`;
}
