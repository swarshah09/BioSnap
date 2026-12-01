import type { Types } from 'mongoose';
import { QUOTATION_MACHINE, type QuotationStatus } from '@biosnap/shared';
import { Quotation } from '../models';
import { createWithCode } from '../utils/codes';
import { badRequest, forbidden } from '../utils/errors';
import { move } from './transitions';
import { audit, notify } from './audit';

type Actor = { _id: Types.ObjectId; role: string };

export const createQuotation = (buyer: Types.ObjectId, input: any) =>
  createWithCode<any>(Quotation as any, 'QUO', {
    ...input,
    buyer,
    history: [{ status: 'REQUESTED', at: new Date(), by: buyer }],
  });

export async function brokerQuote(
  q: any,
  pricePerTonnePaise: number,
  note: string | undefined,
  actor: Actor,
) {
  if (!pricePerTonnePaise || pricePerTonnePaise <= 0)
    throw badRequest('Enter a price per tonne', 'PRICE_REQUIRED');
  move('Quotation', QUOTATION_MACHINE, q, 'QUOTED', actor._id);
  q.quotedPricePerTonnePaise = pricePerTonnePaise;
  q.brokerNote = note;
  await q.save();
  await audit(actor, 'quotation.quote', 'Quotation', q._id, { pricePerTonnePaise });
  await notify(q.buyer, 'notify.quotationReady', { code: q.code }, '/consumer/quotations');
  return q;
}

export async function respond(q: any, to: QuotationStatus, actor: Actor) {
  if (actor.role === 'consumer') {
    if (String(q.buyer) !== String(actor._id)) throw forbidden();
    if (!['ACCEPTED', 'REJECTED'].includes(to)) throw forbidden();
  }
  move('Quotation', QUOTATION_MACHINE, q, to, actor._id);
  await q.save();
  if (actor.role === 'broker') await audit(actor, `quotation.${to.toLowerCase()}`, 'Quotation', q._id);
  return q;
}
