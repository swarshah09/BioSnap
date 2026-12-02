import { Router } from 'express';
import { z } from 'zod';
import { BATCH_STAGES, BIOMASS_SLUGS } from '@biosnap/shared';
import { authenticate, requireRole } from '../middleware/auth';
import { InventoryItem, InventoryTransaction, ProcessingBatch } from '../models';
import { advanceBatch, createBatch } from '../services/processingService';
import { availableKg } from '../services/inventoryService';
import { getConfig, clearConfigCache } from '../services/platformConfig';
import { audit } from '../services/audit';
import { ImpactConfiguration } from '../models';
import { notFound } from '../utils/errors';
import { isEnabled, requireFeature } from '../config/features';
import { objectId, ok, paging, parse, wrap } from '../utils/http';

export const processingRouter = Router();
processingRouter.use(authenticate, requireRole('broker'));
// Manufacturing is switched off in the current business model (FEATURE_MANUFACTURING); the code below is kept intact.
processingRouter.use('/batches', requireFeature('manufacturing'));

processingRouter.get(
  '/batches',
  wrap(async (req, res) => {
    const { page, limit, skip } = paging(req);
    const q: any = {};
    if (req.query.stage) q.stage = req.query.stage;
    const [rows, total] = await Promise.all([
      ProcessingBatch.find(q)
        .populate('hub', 'name district')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      ProcessingBatch.countDocuments(q),
    ]);
    ok(res, rows, 200, { page, limit, total });
  }),
);
processingRouter.post(
  '/batches',
  wrap(async (req, res) => {
    const d = parse(
      z.object({
        hubId: z.string(),
        category: z.enum(BIOMASS_SLUGS),
        outputType: z.enum(['PELLET', 'BRIQUETTE']),
        inputKg: z.number().positive().max(1_000_000),
        grade: z.enum(['A', 'B', 'C']).optional(),
      }),
      req.body,
    );
    ok(res, await createBatch(d, req.user), 201);
  }),
);
processingRouter.post(
  '/batches/:id/advance',
  wrap(async (req, res) => {
    const d = parse(
      z.object({
        to: z.enum(BATCH_STAGES),
        actualOutputKg: z.number().positive().optional(),
        otherCostPaise: z.number().int().min(0).optional(),
        processingCostPaise: z.number().int().min(0).optional(),
      }),
      req.body,
    );
    const b = await ProcessingBatch.findById(objectId(req.params.id, 'Batch'));
    if (!b) throw notFound('Batch');
    ok(res, await advanceBatch(b, d.to, req.user, d));
  }),
);
processingRouter.get(
  '/config',
  wrap(async (_req, res) => ok(res, await getConfig())),
);
processingRouter.patch(
  '/config',
  wrap(async (req, res) => {
    const d = parse(
      z.object({
        conversionYields: z
          .object({ PELLET: z.number().min(0.3).max(1), BRIQUETTE: z.number().min(0.3).max(1) })
          .partial()
          .optional(),
        processingCostPaisePerKgInput: z.number().int().min(0).optional(),
        transportPaisePerTonneKm: z.number().int().min(0).optional(),
        taxRatePct: z.number().min(0).max(40).optional(),
        pickupDeductionPaise: z.number().int().min(0).optional(),
        deliveryCostRatio: z.number().min(0).max(2).optional(),
      }),
      req.body,
    );
    const set: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(d)) {
      if (k === 'conversionYields')
        for (const [t, y] of Object.entries(v as object)) set[`conversionYields.${t}`] = y;
      else set[k] = v;
    }
    await ImpactConfiguration.updateOne({ key: 'default' }, { $set: set });
    clearConfigCache();
    await audit(req.user, 'config.update', 'ImpactConfiguration', undefined, d);
    ok(res, await getConfig());
  }),
);

export const inventoryRouter = Router();
inventoryRouter.use(authenticate, requireRole('broker'));
inventoryRouter.get(
  '/',
  wrap(async (_req, res) => {
    // Finished-fuel stock rows only appear when a fuel feature is on; raw, segregated stock is always listed.
    const showProcessed = isEnabled('manufacturing') || isEnabled('processedFuelSales');
    const items = await InventoryItem.find(showProcessed ? {} : { productType: 'RAW_BIOMASS' })
      .populate('hub', 'name district')
      .sort({ productType: 1, category: 1, grade: 1 })
      .lean();
    ok(
      res,
      items.map((i) => ({
        ...i,
        availableKg: availableKg(i),
        valuePaise: Math.round(i.quantityKg * i.avgCostPaisePerKg),
      })),
    );
  }),
);
inventoryRouter.get(
  '/transactions',
  wrap(async (req, res) => {
    const { page, limit, skip } = paging(req);
    const [rows, total] = await Promise.all([
      InventoryTransaction.find()
        .populate({
          path: 'item',
          select: 'productType category grade hub',
          populate: { path: 'hub', select: 'name' },
        })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      InventoryTransaction.countDocuments(),
    ]);
    ok(res, rows, 200, { page, limit, total });
  }),
);
