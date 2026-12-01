import { Router } from 'express';
import { RecordPaymentSchema } from '@biosnap/shared';
import { authenticate, isBroker, requireRole } from '../middleware/auth';
import { Payment, WasteListing } from '../models';
import { recordFarmerPayment } from '../services/paymentService';
import { objectId, ok, paging, parse, wrap } from '../utils/http';

export const paymentsRouter = Router();
paymentsRouter.use(authenticate);

// Sellers see their own payments; brokers see all. All payments are SIMULATED in this MVP.
paymentsRouter.get(
  '/',
  wrap(async (req, res) => {
    const { page, limit, skip } = paging(req);
    const q: any = isBroker(req.user) ? {} : { seller: req.user._id };
    const [rows, total] = await Promise.all([
      Payment.find(q)
        .populate('seller', 'name')
        .populate('listing', 'code category verification lockedRatePaisePerKg')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Payment.countDocuments(q),
    ]);
    ok(res, rows, 200, { page, limit, total });
  }),
);

// Broker: verified-but-unpaid listings waiting for a payout.
paymentsRouter.get(
  '/due',
  requireRole('broker'),
  wrap(async (_req, res) =>
    ok(
      res,
      await WasteListing.find({ status: 'WEIGHT_VERIFIED' })
        .populate('seller', 'name phone')
        .sort({ 'verification.verifiedAt': 1 })
        .lean(),
    ),
  ),
);

paymentsRouter.post(
  '/listings/:id',
  requireRole('broker'),
  wrap(async (req, res) => {
    const p = await recordFarmerPayment(
      objectId(req.params.id, 'Listing'),
      parse(RecordPaymentSchema, req.body),
      req.user,
    );
    ok(res, p, 201);
  }),
);
