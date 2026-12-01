import { Router } from 'express';
import { z } from 'zod';
import { ListingDraftSchema, ListingSubmitSchema } from '@biosnap/shared';
import { assertOwnerOrBroker, authenticate, isBroker, requireRole } from '../middleware/auth';
import { WasteListing, Payment, PickupRequest } from '../models';
import * as L from '../services/listingService';
import { estimationDelta } from '../services/analyticsService';
import { findRate } from '../services/pricing';
import { conflict, notFound } from '../utils/errors';
import { objectId, ok, paging, parse, wrap } from '../utils/http';
import { BIOMASS_SLUGS } from '@biosnap/shared';

export const listingsRouter = Router();
listingsRouter.use(authenticate);

async function load(req: any) {
  const l = await WasteListing.findById(objectId(req.params.id, 'Listing'));
  if (!l) throw notFound('Listing');
  assertOwnerOrBroker(l.seller, req.user);
  return l;
}
const present = async (l: any) => {
  const o = l.toObject ? l.toObject() : l;
  const [pickup, payment] = await Promise.all([
    o.pickup ? PickupRequest.findById(o.pickup).populate('vehicle').lean() : null,
    o.payment ? Payment.findById(o.payment).lean() : null,
  ]);
  return { ...o, pickup, payment, estimationDelta: estimationDelta(o) };
};

// Seller dashboard numbers in one call.
listingsRouter.get(
  '/mine/summary',
  requireRole('seller'),
  wrap(async (req, res) => {
    const mine = await WasteListing.find({ seller: req.user._id }).lean();
    const active = mine.filter((l) =>
      ['SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'PICKUP_SCHEDULED', 'COLLECTED'].includes(l.status),
    );
    const settled = mine.filter((l) => l.status === 'SETTLED');
    const toBePaid = mine.filter((l) => l.status === 'WEIGHT_VERIFIED');
    const [pendingPickups] = await Promise.all([
      PickupRequest.countDocuments({
        seller: req.user._id,
        status: {
          $in: ['REQUESTED', 'UNDER_REVIEW', 'CONFIRMED', 'VEHICLE_ASSIGNED', 'ON_THE_WAY', 'COLLECTED'],
        },
      }),
    ]);
    ok(res, {
      estimatedEarningsPaise: {
        min: active.reduce((s, l) => s + (l.estimatedValuePaise?.min ?? 0), 0),
        max: active.reduce((s, l) => s + (l.estimatedValuePaise?.max ?? 0), 0),
      },
      pendingPickups,
      completedSales: settled.length,
      drafts: mine.filter((l) => l.status === 'DRAFT').length,
      paymentPendingPaise: toBePaid.reduce((s, l) => s + (l.verification?.finalPayoutPaise ?? 0), 0),
      paidPaise: settled.reduce((s, l) => s + (l.verification?.finalPayoutPaise ?? 0), 0),
    });
  }),
);

listingsRouter.get(
  '/',
  wrap(async (req, res) => {
    const { page, limit, skip } = paging(req);
    const q: any = isBroker(req.user) ? {} : { seller: req.user._id };
    if (req.query.status) q.status = { $in: String(req.query.status).split(',') };
    if (isBroker(req.user)) {
      if (req.query.district) q.district = req.query.district;
      if (req.query.category && BIOMASS_SLUGS.includes(req.query.category as any))
        q.category = req.query.category;
    }
    const [rows, total] = await Promise.all([
      WasteListing.find(q)
        .populate('seller', 'name phone')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      WasteListing.countDocuments(q),
    ]);
    ok(
      res,
      rows.map((r: any) => ({ ...r, estimationDelta: estimationDelta(r) })),
      200,
      { page, limit, total },
    );
  }),
);

listingsRouter.post(
  '/',
  requireRole('seller'),
  wrap(async (req, res) =>
    ok(res, await L.createDraft(req.user._id, parse(ListingDraftSchema, req.body)), 201),
  ),
);
listingsRouter.get(
  '/:id',
  wrap(async (req, res) => ok(res, await present(await load(req)))),
);
listingsRouter.patch(
  '/:id',
  requireRole('seller'),
  wrap(async (req, res) =>
    ok(res, await L.updateDraft(await load(req), parse(ListingDraftSchema.partial(), req.body))),
  ),
);
listingsRouter.post(
  '/:id/submit',
  requireRole('seller'),
  wrap(async (req, res) => {
    const { requestPickup } = parse(ListingSubmitSchema, req.body ?? {});
    const l = await L.submit(await load(req), requestPickup);
    ok(res, await present(l));
  }),
);
listingsRouter.post(
  '/:id/request-pickup',
  requireRole('seller'),
  wrap(async (req, res) => {
    const { date } = parse(z.object({ date: z.coerce.date() }), req.body);
    const l = await load(req);
    await L.requestPickupFor(l, date);
    ok(res, await present(l), 201);
  }),
);
listingsRouter.post(
  '/:id/confirm-weight',
  requireRole('seller'),
  wrap(async (req, res) => {
    const l = await load(req);
    if (!['WEIGHT_VERIFIED', 'SETTLED'].includes(l.status))
      throw conflict('The weight has not been verified yet', 'NOT_VERIFIED');
    if (l.verification) l.verification.sellerConfirmedAt = l.verification.sellerConfirmedAt ?? new Date();
    await l.save();
    ok(res, await present(l));
  }),
);
listingsRouter.post(
  '/:id/cancel',
  wrap(async (req, res) => ok(res, await present(await L.cancel(await load(req), req.user)))),
);

// ---- broker decisions
const broker = Router({ mergeParams: true });
broker.use(requireRole('broker'));
broker.post(
  '/review',
  wrap(async (req, res) => ok(res, await present(await L.brokerReview(await load(req), req.user)))),
);
broker.post(
  '/approve',
  wrap(async (req, res) =>
    ok(res, await present(await L.approve(await load(req), req.user, req.body?.note))),
  ),
);
broker.post(
  '/reject',
  wrap(async (req, res) =>
    ok(res, await present(await L.reject(await load(req), req.user, String(req.body?.reason ?? '')))),
  ),
);
listingsRouter.use('/:id', broker);
void findRate;
