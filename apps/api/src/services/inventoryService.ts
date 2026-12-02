import type { Types } from 'mongoose';
import { InventoryItem, InventoryTransaction } from '../models';
import { AppError, conflict } from '../utils/errors';

// INVENTORY: every stock change is a single atomic conditional update (a "compare-and-set" in MongoDB).
// The filter contains the safety condition (e.g. available >= requested) so two concurrent requests can never
// both succeed - this prevents overselling, negative stock and double consumption without needing a
// replica-set transaction. Each change is mirrored in an InventoryTransaction ledger row.

type Key = { hub: unknown; productType: string; category: string; grade?: string };

export async function ensureItem(k: Key) {
  const grade = k.grade ?? 'A';
  return InventoryItem.findOneAndUpdate(
    { hub: k.hub, productType: k.productType, category: k.category, grade },
    { $setOnInsert: { ...k, grade } },
    { upsert: true, new: true },
  );
}

async function ledger(
  item: unknown,
  type: string,
  kg: number,
  ref?: { model: string; id: unknown },
  by?: unknown,
  note?: string,
) {
  await InventoryTransaction.create({ item, type, kg, refModel: ref?.model, refId: ref?.id, by, note });
}

/** Add stock and update the weighted-average landed cost. */
export async function receive(
  itemId: unknown,
  kg: number,
  totalCostPaise: number,
  type: 'RECEIVE_RAW' | 'PRODUCE' | 'ADJUST',
  ref?: { model: string; id: unknown },
  by?: unknown,
) {
  if (kg <= 0) throw new AppError(400, 'BAD_QUANTITY', 'Quantity must be positive');
  const item = await InventoryItem.findById(itemId);
  if (!item) throw new AppError(404, 'NOT_FOUND', 'Inventory item not found');
  const newQty = item.quantityKg + kg;
  const newAvg = newQty
    ? Math.round((item.avgCostPaisePerKg * item.quantityKg + totalCostPaise) / newQty)
    : 0;
  const updated = await InventoryItem.findOneAndUpdate(
    { _id: itemId },
    { $inc: { quantityKg: kg }, $set: { avgCostPaisePerKg: newAvg } },
    { new: true },
  );
  await ledger(itemId, type, kg, ref, by);
  return updated!;
}

/** Remove physical stock that is NOT reserved (processing consumption). Fails if free stock is insufficient. */
export async function consume(
  itemId: unknown,
  kg: number,
  ref?: { model: string; id: unknown },
  by?: unknown,
) {
  const updated = await InventoryItem.findOneAndUpdate(
    { _id: itemId, $expr: { $gte: [{ $subtract: ['$quantityKg', '$reservedKg'] }, kg] } },
    { $inc: { quantityKg: -kg } },
    { new: true },
  );
  if (!updated) throw conflict('Not enough free raw material in stock', 'INSUFFICIENT_STOCK');
  await ledger(itemId, 'CONSUME', -kg, ref, by);
  return updated;
}

/** Put raw material back (processing batch cancelled before completion). */
export async function restore(
  itemId: unknown,
  kg: number,
  ref?: { model: string; id: unknown },
  by?: unknown,
) {
  await InventoryItem.updateOne({ _id: itemId }, { $inc: { quantityKg: kg } });
  await ledger(itemId, 'ADJUST', kg, ref, by, 'batch cancelled - stock restored');
}

/** Reserve stock for an order. Atomic: only succeeds while (quantity - reserved) >= kg. */
export async function reserve(
  itemId: unknown,
  kg: number,
  ref?: { model: string; id: unknown },
  by?: unknown,
) {
  const updated = await InventoryItem.findOneAndUpdate(
    { _id: itemId, $expr: { $gte: [{ $subtract: ['$quantityKg', '$reservedKg'] }, kg] } },
    { $inc: { reservedKg: kg } },
    { new: true },
  );
  if (!updated) throw conflict('Not enough stock available to reserve', 'INSUFFICIENT_STOCK');
  await ledger(itemId, 'RESERVE', kg, ref, by);
  return updated;
}

/** Release a reservation (order cancelled). Guarded so reservedKg can never go negative. */
export async function release(
  itemId: unknown,
  kg: number,
  ref?: { model: string; id: unknown },
  by?: unknown,
) {
  const updated = await InventoryItem.findOneAndUpdate(
    { _id: itemId, reservedKg: { $gte: kg } },
    { $inc: { reservedKg: -kg } },
    { new: true },
  );
  if (!updated) throw conflict('Reservation could not be released', 'RESERVATION_MISMATCH');
  await ledger(itemId, 'RELEASE', -kg, ref, by);
  return updated;
}

/** Hand reserved stock to the buyer: reduces both physical and reserved quantity. */
export async function dispatch(
  itemId: unknown,
  kg: number,
  ref?: { model: string; id: unknown },
  by?: unknown,
) {
  const updated = await InventoryItem.findOneAndUpdate(
    { _id: itemId, reservedKg: { $gte: kg }, quantityKg: { $gte: kg } },
    { $inc: { reservedKg: -kg, quantityKg: -kg } },
    { new: true },
  );
  if (!updated) throw conflict('Reserved stock does not cover this dispatch', 'RESERVATION_MISMATCH');
  await ledger(itemId, 'DISPATCH', -kg, ref, by);
  return updated;
}

export const availableKg = (i: { quantityKg: number; reservedKg: number }) =>
  Math.max(0, i.quantityKg - i.reservedKg);
export type { Types };
