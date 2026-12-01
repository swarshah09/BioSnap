import type { Types } from 'mongoose';
import { assertTransition, type Machine } from '@biosnap/shared';

/** Validate + apply a status change and append it to the document's history. Throws InvalidTransitionError. */
export function move<S extends string>(
  entity: string,
  machine: Machine<S>,
  doc: any,
  to: S,
  by?: Types.ObjectId | string,
  note?: string,
  field: 'status' | 'stage' = entity === 'Batch' ? 'stage' : 'status',
) {
  assertTransition(entity, machine, doc[field] as S, to);
  doc[field] = to;
  doc.history.push({ status: to, at: new Date(), by, note });
}
