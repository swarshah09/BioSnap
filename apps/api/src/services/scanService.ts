import type { Types } from 'mongoose';
import { AiAnalysisSchema, type EstimateInput } from '@biosnap/shared';
import { PROVIDERS, liveProvider } from '../ai/providers';
import { AppError, badRequest, notFound } from '../utils/errors';
import { BiomassCategory, WasteScan } from '../models';
import { estimateQuantity } from './estimation';
import { estimateEarnings, findRate } from './pricing';
import { getConfig } from './platformConfig';
import { saveImage } from './files';

export type ScanMode = 'live' | 'demo';

export function aiStatus() {
  const live = liveProvider();
  return { demo: true, live: live ? live.name : null };
}

async function priceFor(
  scan: { category?: string | null; estimate?: any; analysis?: any },
  state: string,
  district: string,
  contamination?: string,
) {
  if (!scan.estimate?.kg || !scan.category || ['unsupported', 'unclear'].includes(scan.category)) return null;
  const rate = await findRate(scan.category, state, district);
  if (!rate) return { error: 'NO_PRICE_CONFIGURED' };
  const cfg = await getConfig();
  const est = estimateEarnings(
    scan.estimate.kg,
    rate,
    contamination ?? scan.analysis?.contamination ?? 'unknown',
    cfg,
  );
  return { ...est, ratePriceId: rate.priceId, priceScope: rate.district || rate.state };
}

/** Run an AI (or demo) analysis. Failures from a live provider are returned as errors - never replaced by demo data. */
export async function runScan(opts: {
  seller: Types.ObjectId;
  files: Buffer[];
  sampleId?: string;
  mode: ScanMode;
  state?: string;
  district?: string;
}) {
  const provider = opts.mode === 'demo' ? PROVIDERS.demo : liveProvider();
  if (!provider) {
    throw new AppError(
      409,
      'LIVE_AI_NOT_CONFIGURED',
      'Live AI is not configured on this server. Switch to demonstration analysis.',
    );
  }
  if (!opts.sampleId && opts.files.length === 0)
    throw badRequest('Add a photograph or choose a sample', 'NO_IMAGE');
  if (opts.sampleId && opts.mode !== 'demo')
    throw badRequest('Sample photographs are for demonstration analysis only', 'SAMPLE_NEEDS_DEMO');

  const saved = [];
  for (const f of opts.files.slice(0, 4)) saved.push(await saveImage(f));
  const raw = await provider.analyze({
    images: saved.map((s) => ({ data: s.data, mime: s.mime })),
    sampleId: opts.sampleId,
  });
  const parsed = AiAnalysisSchema.safeParse(raw);
  if (!parsed.success)
    throw new AppError(
      502,
      'AI_BAD_RESPONSE',
      'The AI answer did not match the expected format. Please retry.',
    );
  const analysis = parsed.data;

  const scan = await WasteScan.create({
    seller: opts.seller,
    images: opts.sampleId ? [`sample:${opts.sampleId}`] : saved.map((s) => s.name),
    provider: provider.name,
    isDemo: provider.isDemo,
    analysis,
    category: analysis.category,
  });

  // If the AI produced defensible pile dimensions (reference object seen), pre-fill an estimate for the user to confirm.
  const supported = !['unsupported', 'unclear'].includes(analysis.category);
  if (supported && analysis.pileDimensions) {
    const d = analysis.pileDimensions;
    await applyEstimate(
      scan._id,
      {
        category: analysis.category as any,
        method: 'DIMENSIONS',
        lengthM: d.lengthM,
        widthM: d.widthM,
        heightM: d.heightM,
      },
      opts.state,
      opts.district,
    );
  } else if (supported) {
    scan.estimate = { needsMoreInfo: true } as any;
    await scan.save();
  }
  return getScan(scan._id);
}

/** Compute/replace the quantity estimate and the price snapshot for a scan. */
export async function applyEstimate(
  scanId: unknown,
  input: EstimateInput,
  state = 'Rajasthan',
  district = '',
  contamination?: string,
) {
  const scan = await WasteScan.findById(scanId);
  if (!scan) throw notFound('Scan');
  const cat = await BiomassCategory.findOne({ slug: input.category, active: true }).lean();
  if (!cat) throw badRequest('Unknown material', 'UNKNOWN_CATEGORY');
  let result;
  try {
    result = estimateQuantity(input, cat as any);
  } catch {
    throw badRequest('We need the weight of one bag for this material', 'NEEDS_MORE_INFO');
  }
  const changed = scan.category !== input.category;
  scan.category = input.category;
  if (changed) scan.categoryConfirmedBySeller = true;
  scan.estimate = {
    method: result.method,
    kg: result.kg,
    volumeM3: result.volumeM3,
    inputs: input,
    assumptions: result.assumptions,
    needsMoreInfo: false,
  } as any;
  const analysisContam = contamination ?? (scan.analysis as any)?.contamination;
  scan.price = (await priceFor(scan, state, district, analysisContam)) as any;
  scan.markModified('estimate');
  scan.markModified('price');
  await scan.save();
  return getScan(scan._id);
}

export async function getScan(id: unknown) {
  const scan = await WasteScan.findById(id).lean();
  if (!scan) throw notFound('Scan');
  return scan;
}

export async function repriceScan(scanId: unknown, state: string, district: string) {
  const scan = await WasteScan.findById(scanId);
  if (!scan) throw notFound('Scan');
  scan.price = (await priceFor(scan as any, state, district)) as any;
  scan.markModified('price');
  await scan.save();
  return scan.toObject();
}
