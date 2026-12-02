import type { Types } from 'mongoose';
import { BATCH_MACHINE, type BatchStage } from '@biosnap/shared';
import { InventoryItem, ProcessingBatch, ProcessingHub } from '../models';
import { badRequest, conflict, notFound } from '../utils/errors';
import { createWithCode } from '../utils/codes';
import { getConfig } from './platformConfig';
import { move } from './transitions';
import { audit } from './audit';
import { consume, ensureItem, receive, restore } from './inventoryService';

type Actor = { _id: Types.ObjectId; role: string };

const METHODS: Record<'PELLET' | 'BRIQUETTE', string> = {
  PELLET: 'Drying, size reduction and ring-die pelletisation',
  BRIQUETTE: 'Drying, size reduction and screw-press briquetting',
};

/**
 * Start a batch: consumes raw stock atomically (so one kilogram of raw material can never be processed twice).
 * CBG is intentionally not a batch type: it needs anaerobic digestion + gas upgrading, a different plant and
 * process, and is handled as a procurement enquiry (Quotation type CBG_ENQUIRY).
 */
export async function createBatch(
  input: {
    hubId: string;
    category: string;
    outputType: 'PELLET' | 'BRIQUETTE';
    inputKg: number;
    grade?: string;
  },
  actor: Actor,
) {
  const hub = await ProcessingHub.findById(input.hubId);
  if (!hub) throw notFound('Hub');
  if (!hub.capabilities.includes(input.outputType))
    throw badRequest(`${hub.name} cannot produce ${input.outputType.toLowerCase()}s`, 'HUB_CAPABILITY');
  // Raw stock is segregated by grade: use the requested grade, else the grade with the most free stock.
  const raw = await InventoryItem.findOne({
    hub: hub._id,
    productType: 'RAW_BIOMASS',
    category: input.category,
    ...(input.grade ? { grade: input.grade } : {}),
  }).sort({ quantityKg: -1 });
  if (!raw) throw conflict('There is no raw material of this type at this hub', 'NO_RAW_STOCK');
  const cfg = await getConfig();
  const rawCost = Math.round(raw.avgCostPaisePerKg * input.inputKg);
  await consume(raw._id, input.inputKg, undefined, actor._id);
  const yieldRatio = cfg.conversionYields[input.outputType];
  try {
    const batch = await createWithCode<any>(ProcessingBatch as any, 'BAT', {
      hub: hub._id,
      category: input.category,
      outputType: input.outputType,
      method: METHODS[input.outputType],
      inputKg: input.inputKg,
      rawItem: raw._id,
      rawCostPaise: rawCost,
      expectedOutputKg: Math.round(input.inputKg * yieldRatio),
      processingCostPaise: Math.round(input.inputKg * cfg.processingCostPaisePerKgInput),
      history: [{ status: 'RAW_RECEIVED', at: new Date(), by: actor._id }],
    });
    await audit(actor, 'batch.create', 'ProcessingBatch', batch._id, { inputKg: input.inputKg });
    return batch;
  } catch (e) {
    await restore(raw._id, input.inputKg); // never leave stock consumed without a batch
    throw e;
  }
}

export async function advanceBatch(
  batch: any,
  to: BatchStage,
  actor: Actor,
  completion?: { actualOutputKg?: number; otherCostPaise?: number; processingCostPaise?: number },
) {
  if (to === 'COMPLETED') return completeBatch(batch, actor, completion);
  if (to === 'CANCELLED') return cancelBatch(batch, actor);
  move('Batch', BATCH_MACHINE, batch, to, actor._id);
  await batch.save();
  return batch;
}

/** Completion creates finished-goods stock; the output cost carries raw + processing + other costs. */
async function completeBatch(
  batch: any,
  actor: Actor,
  c?: { actualOutputKg?: number; otherCostPaise?: number; processingCostPaise?: number },
) {
  const out = c?.actualOutputKg;
  if (!out || out <= 0) throw badRequest('Enter the actual output weight', 'OUTPUT_REQUIRED');
  if (out > batch.inputKg) throw badRequest('Output cannot exceed the input weight', 'OUTPUT_TOO_HIGH');
  move('Batch', BATCH_MACHINE, batch, 'COMPLETED', actor._id);
  if (c?.otherCostPaise != null) batch.otherCostPaise = c.otherCostPaise;
  if (c?.processingCostPaise != null) batch.processingCostPaise = c.processingCostPaise;
  batch.actualOutputKg = out;
  batch.lossKg = Math.round((batch.inputKg - out) * 100) / 100; // moisture + dust + process loss
  const item = await ensureItem({ hub: batch.hub, productType: batch.outputType, category: batch.category });
  const totalCost = (batch.rawCostPaise ?? 0) + batch.processingCostPaise + batch.otherCostPaise;
  await receive(item._id, out, totalCost, 'PRODUCE', { model: 'ProcessingBatch', id: batch._id }, actor._id);
  batch.outputItem = item._id;
  batch.completedAt = new Date();
  await batch.save();
  await audit(actor, 'batch.complete', 'ProcessingBatch', batch._id, { out });
  return batch;
}

async function cancelBatch(batch: any, actor: Actor) {
  move('Batch', BATCH_MACHINE, batch, 'CANCELLED', actor._id);
  await restore(batch.rawItem, batch.inputKg, { model: 'ProcessingBatch', id: batch._id }, actor._id);
  await batch.save();
  await audit(actor, 'batch.cancel', 'ProcessingBatch', batch._id);
  return batch;
}
