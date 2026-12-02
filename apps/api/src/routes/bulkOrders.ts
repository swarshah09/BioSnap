import { Router } from 'express';
import { z } from 'zod';
import {
  BULK_ORDER_STATUSES,
  BulkAllocateSchema,
  BulkOrderRequestSchema,
  BulkQuoteSchema,
} from '@biosnap/shared';
import { assertOwnerOrBroker, authenticate, isBroker, requireRole } from '../middleware/auth';
import { B2BOrder } from '../models';
import * as B from '../services/bulkOrderService';
import { notFound } from '../utils/errors';
import { objectId, ok, paging, parse, wrap } from '../utils/http';

// Demand-driven bulk orders. Buyers (role consumer) see only presentForBuyer(); brokers see the full record.
export const bulkOrdersRouter = Router();
bulkOrdersRouter.use(authenticate);

async function load(req: any) {
  const o = await B2BOrder.findById(objectId(req.params.id, 'Order'));
  if (!o || o.flow !== 'BULK_REQUEST') throw notFound('Order');
  assertOwnerOrBroker(o.buyer, req.user);
  return o;
}
const view = (req: any, o: any) => (isBroker(req.user) ? o.toObject() : B.presentForBuyer(o));

bulkOrdersRouter.post(
  '/',
  requireRole('consumer'),
  wrap(async (req, res) => {
    const order = await B.requestBulkOrder(req.user._id, parse(BulkOrderRequestSchema, req.body));
    ok(res, B.presentForBuyer(order), 201);
  }),
);

bulkOrdersRouter.get(
  '/',
  wrap(async (req, res) => {
    const { page, limit, skip } = paging(req);
    const q: any = { flow: 'BULK_REQUEST' };
    if (!isBroker(req.user)) q.buyer = req.user._id;
    if (req.query.status) q.status = { $in: String(req.query.status).split(',') };
    const [rows, total] = await Promise.all([
      B2BOrder.find(q).populate('buyer', 'name').sort({ createdAt: -1 }).skip(skip).limit(limit),
      B2BOrder.countDocuments(q),
    ]);
    ok(
      res,
      rows.map((o) => (isBroker(req.user) ? o.toObject() : B.presentForBuyer(o))),
      200,
      { page, limit, total },
    );
  }),
);

bulkOrdersRouter.get(
  '/supply-gaps',
  requireRole('broker'),
  wrap(async (_req, res) => ok(res, await B.supplyGaps())),
);

bulkOrdersRouter.get(
  '/:id',
  wrap(async (req, res) => {
    const o = await load(req);
    if (isBroker(req.user)) await o.populate('buyer', 'name email phone');
    ok(res, view(req, o));
  }),
);

// ---------------------------------------------------------------- buyer actions
bulkOrdersRouter.post(
  '/:id/respond',
  requireRole('consumer'),
  wrap(async (req, res) => {
    const d = parse(
      z.object({ action: z.enum(['ACCEPT', 'DECLINE', 'REVISE']), note: z.string().max(400).optional() }),
      req.body,
    );
    ok(res, B.presentForBuyer(await B.respond(await load(req), d.action, d.note, req.user)));
  }),
);

bulkOrdersRouter.post(
  '/:id/cancel',
  wrap(async (req, res) => {
    const d = parse(z.object({ reason: z.string().max(300).optional() }), req.body ?? {});
    const o = await B.cancel(await load(req), d.reason, req.user);
    ok(res, view(req, o));
  }),
);

// ---------------------------------------------------------------- broker actions
const broker = requireRole('broker');
bulkOrdersRouter.get(
  '/:id/availability',
  broker,
  wrap(async (req, res) => ok(res, await B.availability(await load(req)))),
);
bulkOrdersRouter.post(
  '/:id/review',
  broker,
  wrap(async (req, res) => ok(res, (await B.beginReview(await load(req), req.user)).toObject())),
);
bulkOrdersRouter.post(
  '/:id/quote',
  broker,
  wrap(async (req, res) =>
    ok(res, (await B.quote(await load(req), parse(BulkQuoteSchema, req.body), req.user)).toObject()),
  ),
);
bulkOrdersRouter.post(
  '/:id/reject',
  broker,
  wrap(async (req, res) => {
    const d = parse(z.object({ reason: z.string().min(3).max(300) }), req.body);
    ok(res, (await B.reject(await load(req), d.reason, req.user)).toObject());
  }),
);
bulkOrdersRouter.post(
  '/:id/allocate',
  broker,
  wrap(async (req, res) =>
    ok(
      res,
      (await B.allocate(await load(req), parse(BulkAllocateSchema, req.body ?? {}), req.user)).toObject(),
    ),
  ),
);
bulkOrdersRouter.post(
  '/:id/unallocate',
  broker,
  wrap(async (req, res) => ok(res, (await B.unallocate(await load(req), req.user)).toObject())),
);
bulkOrdersRouter.post(
  '/:id/sourcing',
  broker,
  wrap(async (req, res) => {
    const d = parse(
      z.object({ plan: z.string().min(3).max(500), expectedBy: z.coerce.date().optional() }),
      req.body,
    );
    ok(res, (await B.startSourcing(await load(req), d, req.user)).toObject());
  }),
);
bulkOrdersRouter.post(
  '/:id/ready',
  broker,
  wrap(async (req, res) => {
    const d = parse(z.object({ pickupHubId: z.string().optional() }), req.body ?? {});
    ok(res, (await B.markReady(await load(req), d, req.user)).toObject());
  }),
);
bulkOrdersRouter.post(
  '/:id/complete',
  broker,
  wrap(async (req, res) => ok(res, (await B.complete(await load(req), req.user)).toObject())),
);

export const BULK_STATUS_LIST = BULK_ORDER_STATUSES;
