import { Router } from 'express';
import multer from 'multer';
import fs from 'node:fs';
import { EstimateInputSchema } from '@biosnap/shared';
import { authenticate, assertOwnerOrBroker, requireRole } from '../middleware/auth';
import { aiLimiter } from '../middleware/security';
import { WasteScan } from '../models';
import { applyEstimate, aiStatus, getScan, runScan } from '../services/scanService';
import { MAX_UPLOAD_BYTES, readImagePath } from '../services/files';
import { badRequest, notFound } from '../utils/errors';
import { objectId, ok, parse, wrap } from '../utils/http';
import { z } from 'zod';

export const aiRouter = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_UPLOAD_BYTES, files: 4 } });

aiRouter.get('/status', (_req, res) => ok(res, aiStatus()));
aiRouter.use(authenticate);

aiRouter.post(
  '/scan',
  requireRole('seller'),
  aiLimiter,
  upload.array('images', 4),
  wrap(async (req, res) => {
    const f = parse(
      z.object({
        mode: z.enum(['live', 'demo']).default('demo'),
        sampleId: z.string().max(40).optional(),
        state: z.string().max(60).optional(),
        district: z.string().max(60).optional(),
      }),
      req.body,
    );
    const files = ((req.files as Express.Multer.File[]) ?? []).map((x) => x.buffer);
    const scan = await runScan({
      seller: req.user._id,
      files,
      sampleId: f.sampleId || undefined,
      mode: f.mode,
      state: f.state,
      district: f.district,
    });
    ok(res, scan, 201);
  }),
);

aiRouter.get(
  '/scans/:id',
  wrap(async (req, res) => {
    const scan = await getScan(objectId(req.params.id, 'Scan'));
    assertOwnerOrBroker(scan.seller, req.user);
    ok(res, scan);
  }),
);

aiRouter.post(
  '/scans/:id/estimate',
  requireRole('seller'),
  wrap(async (req, res) => {
    const id = objectId(req.params.id, 'Scan');
    const scan = await WasteScan.findById(id);
    if (!scan) throw notFound('Scan');
    assertOwnerOrBroker(scan.seller, req.user);
    const { state, district, contamination, ...rest } = req.body ?? {};
    const input = parse(EstimateInputSchema, rest);
    ok(res, await applyEstimate(id, input, state, district, contamination));
  }),
);

// Private image access: only the owning seller or a broker can fetch an uploaded photo.
aiRouter.get(
  '/files/:name',
  wrap(async (req, res) => {
    const p = await readImagePath(req.params.name);
    const scan = await WasteScan.findOne({ images: req.params.name }).lean();
    if (!scan) throw notFound('Image');
    assertOwnerOrBroker(scan.seller, req.user);
    if (!fs.existsSync(p)) throw badRequest('Image not found');
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.type('image/jpeg').sendFile(p);
  }),
);
