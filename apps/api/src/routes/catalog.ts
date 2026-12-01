import { Router } from 'express';
import { z } from 'zod';
import { BIOMASS_SLUGS, COUNTRIES, LANGUAGES } from '@biosnap/shared';
import { authenticate, requireRole } from '../middleware/auth';
import { BiomassCategory, MarketPrice, Notification } from '../models';
import { activateScheduledPrices, estimateEarnings, findRate, setMarketPrice } from '../services/pricing';
import { getConfig } from '../services/platformConfig';
import { audit } from '../services/audit';
import { notFound } from '../utils/errors';
import { objectId, ok, paging, parse, wrap } from '../utils/http';

const biomass = Router();
biomass.get(
  '/',
  wrap(async (_req, res) => ok(res, await BiomassCategory.find({ active: true }).sort({ name: 1 }).lean())),
);
biomass.patch(
  '/:slug',
  authenticate,
  requireRole('broker'),
  wrap(async (req, res) => {
    const d = parse(
      z.object({
        densityKgM3: z
          .object({ min: z.number().positive(), max: z.number().positive() })
          .refine((v) => v.min <= v.max)
          .optional(),
        kgPerBag: z.object({ min: z.number().positive(), max: z.number().positive() }).optional(),
        defaultShapeFactor: z.number().min(0.2).max(1).optional(),
        moistureThresholdPct: z.number().min(0).max(40).optional(),
      }),
      req.body,
    );
    const c = await BiomassCategory.findOneAndUpdate({ slug: req.params.slug }, d, { new: true });
    if (!c) throw notFound('Category');
    await audit(req.user, 'biomass.assumptions', 'BiomassCategory', c._id, d);
    ok(res, c);
  }),
);

const prices = Router();
// Public: current procurement rates for a district (shown on the seller dashboard).
prices.get(
  '/current',
  wrap(async (req, res) => {
    await activateScheduledPrices();
    const state = String(req.query.state ?? 'Rajasthan');
    const district = String(req.query.district ?? '');
    const rows = [];
    for (const slug of BIOMASS_SLUGS) {
      const r = await findRate(slug, state, district);
      if (r)
        rows.push({
          category: slug,
          paisePerKg: r.paisePerKg,
          seasonalAdjustmentPct: r.seasonalAdjustmentPct,
          effectiveFrom: r.effectiveFrom,
          scope: r.district || r.state,
        });
    }
    ok(res, rows);
  }),
);
// Public earnings estimate for a quantity range - keeps all pricing maths on the server.
prices.get(
  '/estimate',
  wrap(async (req, res) => {
    const d = parse(
      z.object({
        category: z.enum(BIOMASS_SLUGS),
        minKg: z.coerce.number().positive(),
        maxKg: z.coerce.number().positive(),
        state: z.string().default('Rajasthan'),
        district: z.string().default(''),
        contamination: z.enum(['none', 'low', 'medium', 'high', 'unknown']).default('unknown'),
      }),
      req.query,
    );
    const rate = await findRate(d.category, d.state, d.district);
    if (!rate) return ok(res, { available: false });
    ok(res, {
      available: true,
      ...estimateEarnings(
        { min: Math.min(d.minKg, d.maxKg), max: Math.max(d.minKg, d.maxKg) },
        rate,
        d.contamination,
        await getConfig(),
      ),
    });
  }),
);
prices.get(
  '/',
  authenticate,
  requireRole('broker'),
  wrap(async (req, res) => {
    await activateScheduledPrices();
    const { page, limit, skip } = paging(req);
    const q: any = {};
    for (const k of ['category', 'state', 'district', 'status'] as const)
      if (req.query[k]) q[k] = req.query[k];
    const [rows, total] = await Promise.all([
      MarketPrice.find(q).sort({ effectiveFrom: -1, createdAt: -1 }).skip(skip).limit(limit).lean(),
      MarketPrice.countDocuments(q),
    ]);
    ok(res, rows, 200, { page, limit, total });
  }),
);
prices.post(
  '/',
  authenticate,
  requireRole('broker'),
  wrap(async (req, res) => {
    const d = parse(
      z.object({
        category: z.enum(BIOMASS_SLUGS),
        country: z.string().length(2).default('IN'),
        state: z.string().min(2).max(60),
        district: z.string().max(60).default(''),
        procurementPaisePerKg: z.number().int().min(0).max(10_000_00),
        sellingPaisePerKg: z.number().int().min(0).optional(),
        seasonalAdjustmentPct: z.number().min(-50).max(100).default(0),
        effectiveFrom: z.coerce.date().optional(),
        note: z.string().max(200).optional(),
      }),
      req.body,
    );
    const doc = await setMarketPrice({ ...d, by: req.user._id });
    await audit(req.user, 'price.set', 'MarketPrice', doc._id, {
      category: d.category,
      paise: d.procurementPaisePerKg,
      scope: d.district || d.state,
    });
    ok(res, doc, 201);
  }),
);

export const catalogRouter = { biomass, prices };

export const notificationsRouter = Router();
notificationsRouter.use(authenticate);
notificationsRouter.get(
  '/',
  wrap(async (req, res) => {
    const items = await Notification.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(30).lean();
    ok(res, items, 200, { unread: items.filter((i) => !i.read).length });
  }),
);
notificationsRouter.post(
  '/read-all',
  wrap(async (req, res) => {
    await Notification.updateMany({ user: req.user._id, read: false }, { read: true });
    ok(res, { done: true });
  }),
);
notificationsRouter.post(
  '/:id/read',
  wrap(async (req, res) => {
    await Notification.updateOne({ _id: objectId(req.params.id), user: req.user._id }, { read: true });
    ok(res, { done: true });
  }),
);

// ------------------------------------------------------------------ localization
// Optional dynamic-content translation: provider interface + cache + fallback. No provider is bundled (offline demo),
// so the endpoint reports `available:false` and the client keeps the original text.
export interface TranslationProvider {
  name: string;
  translate(text: string, to: string): Promise<string>;
}
const translationCache = new Map<string, string>();
let translationProvider: TranslationProvider | null = null;
export const setTranslationProvider = (p: TranslationProvider | null) => (translationProvider = p);

export const localizationRouter = Router();
localizationRouter.get('/registry', (_req, res) => ok(res, { languages: LANGUAGES, countries: COUNTRIES }));
localizationRouter.post(
  '/translate',
  wrap(async (req, res) => {
    const { text, to } = parse(
      z.object({ text: z.string().min(1).max(600), to: z.string().max(12) }),
      req.body,
    );
    if (!translationProvider) return ok(res, { available: false, text, provider: null });
    const key = `${to}:${text}`;
    const hit = translationCache.get(key);
    if (hit) return ok(res, { available: true, text: hit, provider: translationProvider.name, cached: true });
    try {
      const out = await translationProvider.translate(text, to);
      translationCache.set(key, out);
      ok(res, { available: true, text: out, provider: translationProvider.name, cached: false });
    } catch {
      ok(res, { available: false, text, provider: translationProvider.name }); // fall back to the original text
    }
  }),
);
