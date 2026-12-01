import { Router } from 'express';
import { authenticate, requireRole } from '../middleware/auth';
import { AuditLog } from '../models';
import { charts, dashboard, financeSummary, impactSummary } from '../services/analyticsService';
import { ok, paging, wrap } from '../utils/http';

export const analyticsRouter = Router();

// Public, clearly labelled demonstration figures for the landing/impact pages.
analyticsRouter.get(
  '/public-impact',
  wrap(async (_req, res) => {
    const i = await impactSummary();
    ok(res, { ...i, isDemoData: true });
  }),
);

analyticsRouter.use(authenticate, requireRole('broker'));
analyticsRouter.get(
  '/dashboard',
  wrap(async (_req, res) => ok(res, await dashboard())),
);
analyticsRouter.get(
  '/finance',
  wrap(async (_req, res) => ok(res, await financeSummary())),
);
analyticsRouter.get(
  '/charts',
  wrap(async (_req, res) => ok(res, await charts())),
);
analyticsRouter.get(
  '/impact',
  wrap(async (_req, res) => ok(res, await impactSummary())),
);
analyticsRouter.get(
  '/audit-logs',
  wrap(async (req, res) => {
    const { page, limit, skip } = paging(req);
    const [rows, total] = await Promise.all([
      AuditLog.find().populate('actor', 'name').sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      AuditLog.countDocuments(),
    ]);
    ok(res, rows, 200, { page, limit, total });
  }),
);
