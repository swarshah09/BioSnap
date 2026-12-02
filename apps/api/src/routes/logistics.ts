import { Router } from 'express';
import { z } from 'zod';
import { VerifyWeightSchema } from '@biosnap/shared';
import { assertOwnerOrBroker, authenticate, isBroker, requireRole } from '../middleware/auth';
import { PickupRequest, ProcessingHub, Vehicle, WasteListing } from '../models';
import * as L from '../services/listingService';
import * as P from '../services/pickupService';
import { audit } from '../services/audit';
import { estimationDelta } from '../services/analyticsService';
import { conflict, notFound } from '../utils/errors';
import { DISTRICT_COORDS } from '../utils/geo';
import { objectId, ok, paging, parse, wrap } from '../utils/http';

export const pickupsRouter = Router();
pickupsRouter.use(authenticate);

async function load(req: any) {
  const p = await PickupRequest.findById(objectId(req.params.id, 'Pickup'));
  if (!p) throw notFound('Pickup');
  assertOwnerOrBroker(p.seller, req.user);
  return p;
}
const present = async (p: any) => {
  const full = await PickupRequest.findById(p._id)
    .populate('vehicle')
    .populate('hub', 'name district')
    .populate({
      path: 'listing',
      select:
        'code category estimatedKg estimatedValuePaise status verification lockedRatePaisePerKg address',
    })
    .populate('seller', 'name phone')
    .lean();
  return { ...full, estimationDelta: estimationDelta((full as any).listing) };
};

pickupsRouter.get(
  '/',
  wrap(async (req, res) => {
    const { page, limit, skip } = paging(req);
    const q: any = isBroker(req.user) ? {} : { seller: req.user._id };
    if (req.query.status) q.status = { $in: String(req.query.status).split(',') };
    if (req.query.district) q.district = req.query.district;
    const [rows, total] = await Promise.all([
      PickupRequest.find(q)
        .populate('vehicle', 'regNo type driver')
        .populate('seller', 'name phone')
        .populate('listing', 'code category estimatedKg status verification hubDelivery lockedRatePaisePerKg')
        .sort({ scheduledDate: 1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      PickupRequest.countDocuments(q),
    ]);
    ok(res, rows, 200, { page, limit, total });
  }),
);
pickupsRouter.get(
  '/:id',
  wrap(async (req, res) => ok(res, await present(await load(req)))),
);

// seller self-service while the pickup can still change
pickupsRouter.post(
  '/:id/reschedule',
  requireRole('seller'),
  wrap(async (req, res) => {
    const { date } = parse(z.object({ date: z.coerce.date() }), req.body);
    ok(res, await present(await L.reschedulePickupBySeller(await load(req), date, req.user)));
  }),
);
pickupsRouter.post(
  '/:id/cancel',
  requireRole('seller'),
  wrap(async (req, res) => ok(res, await present(await L.cancelPickupBySeller(await load(req), req.user)))),
);

// broker operations
pickupsRouter.get(
  '/:id/suggest-cost',
  requireRole('broker'),
  wrap(async (req, res) => {
    const p = await load(req);
    const l = await WasteListing.findById(p.listing).lean();
    ok(res, {
      transportCostPaise: await P.suggestTransportCost(
        Number(req.query.distanceKm) || 0,
        l?.estimatedKg?.max ?? 0,
      ),
    });
  }),
);
pickupsRouter.post(
  '/:id/assign',
  requireRole('broker'),
  wrap(async (req, res) => {
    const d = parse(
      z.object({
        vehicleId: z.string(),
        scheduledDate: z.coerce.date(),
        collector: z.object({ name: z.string().max(80), phone: z.string().max(20).optional() }).optional(),
        estimatedDistanceKm: z.number().min(0).max(2000).optional(),
        transportCostPaise: z.number().int().min(0).optional(),
      }),
      req.body,
    );
    ok(res, await present(await P.assignVehicle(await load(req), d, req.user)));
  }),
);
pickupsRouter.post(
  '/:id/dispatch',
  requireRole('broker'),
  wrap(async (req, res) => ok(res, await present(await P.dispatchPickup(await load(req), req.user)))),
);
pickupsRouter.post(
  '/:id/collect',
  requireRole('broker'),
  wrap(async (req, res) => ok(res, await present(await P.markCollected(await load(req), req.user)))),
);
pickupsRouter.post(
  '/:id/verify',
  requireRole('broker'),
  wrap(async (req, res) => {
    const d = parse(VerifyWeightSchema, req.body);
    const r = await P.verifyWeight(await load(req), d, req.user);
    ok(res, { ...(await present(r.pickup)), breakdown: r.breakdown });
  }),
);
pickupsRouter.post(
  '/:id/deliver-to-hub',
  requireRole('broker'),
  wrap(async (req, res) => {
    const { hubId } = parse(z.object({ hubId: z.string() }), req.body);
    await P.deliverToHub(await load(req), hubId, req.user);
    ok(res, await present(await load(req)));
  }),
);
pickupsRouter.patch(
  '/:id',
  requireRole('broker'),
  wrap(async (req, res) => {
    const d = parse(
      z.object({
        estimatedDistanceKm: z.number().min(0).optional(),
        transportCostPaise: z.number().int().min(0).optional(),
        scheduledDate: z.coerce.date().optional(),
      }),
      req.body,
    );
    ok(res, await present(await P.updateLogistics(await load(req), d, req.user)));
  }),
);

// ------------------------------------------------------------------ vehicles
export const vehiclesRouter = Router();
vehiclesRouter.use(authenticate, requireRole('broker'));
vehiclesRouter.get(
  '/',
  wrap(async (_req, res) => ok(res, await Vehicle.find().sort({ regNo: 1 }).lean())),
);
vehiclesRouter.post(
  '/',
  wrap(async (req, res) => {
    const d = parse(
      z.object({
        regNo: z.string().trim().min(4).max(20),
        type: z.string().max(40).default('Mini truck'),
        capacityKg: z.number().positive(),
        driver: z.object({ name: z.string().max(80), phone: z.string().max(20) }),
        baseDistrict: z.string().max(60).optional(),
      }),
      req.body,
    );
    const v = await Vehicle.create(d);
    await audit(req.user, 'vehicle.create', 'Vehicle', v._id);
    ok(res, v, 201);
  }),
);
vehiclesRouter.patch(
  '/:id',
  wrap(async (req, res) => {
    const d = parse(
      z.object({
        status: z.enum(['AVAILABLE', 'MAINTENANCE']).optional(),
        driver: z.object({ name: z.string().max(80), phone: z.string().max(20) }).optional(),
        capacityKg: z.number().positive().optional(),
      }),
      req.body,
    );
    const v = await Vehicle.findById(objectId(req.params.id, 'Vehicle'));
    if (!v) throw notFound('Vehicle');
    if (d.status && v.status === 'ASSIGNED')
      throw conflict('This vehicle is on an active pickup', 'VEHICLE_BUSY'); // cannot be changed mid-trip
    Object.assign(v, d);
    await v.save();
    ok(res, v);
  }),
);

// ------------------------------------------------------------------ hubs (any signed-in user may read: used for pickup points and maps)
export const hubsRouter = Router();
hubsRouter.use(authenticate);
// Hubs reveal where stock is held: staff only (buyers are told their pickup point per order).
hubsRouter.get(
  '/',
  requireRole('broker', 'seller'),
  wrap(async (_req, res) => ok(res, await ProcessingHub.find({ active: true }).sort({ name: 1 }).lean())),
);
hubsRouter.get(
  '/map',
  requireRole('broker'),
  wrap(async (_req, res) => {
    const [hubs, pickups] = await Promise.all([
      ProcessingHub.find().lean(),
      PickupRequest.find({ status: { $nin: ['CANCELLED', 'REJECTED'] } })
        .populate('listing', 'code category address')
        .lean(),
    ]);
    const farms = pickups
      .map((p: any) => {
        const a = p.address ?? p.listing?.address;
        const c: [number, number] | undefined =
          a?.lat != null ? [a.lat, a.lng] : DISTRICT_COORDS[a?.district];
        return c
          ? {
              id: p._id,
              code: p.listing?.code,
              status: p.status,
              district: a?.district,
              lat: c[0],
              lng: c[1],
            }
          : null;
      })
      .filter(Boolean);
    ok(res, { hubs, farms });
  }),
);
hubsRouter.post(
  '/',
  requireRole('broker'),
  wrap(async (req, res) => {
    const d = parse(
      z.object({
        name: z.string().min(3).max(80),
        kind: z.enum(['HUB', 'COLLECTION_CENTRE']),
        district: z.string().min(2).max(60),
        lat: z.number().optional(),
        lng: z.number().optional(),
        capabilities: z.array(z.enum(['PELLET', 'BRIQUETTE'])).default([]),
        capacityKgPerDay: z.number().positive().optional(),
      }),
      req.body,
    );
    const c = DISTRICT_COORDS[d.district];
    const h = await ProcessingHub.create({ ...d, lat: d.lat ?? c?.[0], lng: d.lng ?? c?.[1] });
    await audit(req.user, 'hub.create', 'ProcessingHub', h._id);
    ok(res, h, 201);
  }),
);
