import { createHash } from 'node:crypto';
import { env } from '../config/env';
import { AppError } from '../utils/errors';
import { BIOMASS_SLUGS } from '@biosnap/shared';
import { DEMO_SAMPLES, DEMO_SAMPLE_MAP } from './samples';

// Provider-independent vision interface. Each provider returns *untrusted* JSON; aiService validates it
// with the shared zod schema. A failing live provider surfaces an error - we never silently swap in demo data.

export interface VisionImage {
  data: Buffer;
  mime: string;
}
export interface VisionRequest {
  images: VisionImage[];
  sampleId?: string;
}
export interface VisionProvider {
  name: 'demo' | 'gemini' | 'anthropic' | 'openai';
  isDemo: boolean;
  analyze(req: VisionRequest): Promise<unknown>;
}

export const SYSTEM_PROMPT = `You are an agricultural biomass identification assistant for a biomass procurement company in India.
Look at the photograph(s) of an agricultural residue pile and respond with ONE JSON object only (no prose, no markdown) with these keys:
category: one of ${BIOMASS_SLUGS.join(' | ')} | unsupported | unclear
  - use "unclear" if the image is too blurry/dark/partial, "unsupported" if it is not agricultural biomass. Do NOT force a category.
alternatives: up to 3 of {category, likelihood: "low"|"medium"}
confidence: "low"|"medium"|"high"   (qualitative; do not give a percentage)
condition: short plain-language description of what is visible
dryness: "dry"|"slightly_moist"|"wet"|"unknown"   (visual impression only)
contamination: "none"|"low"|"medium"|"high"|"unknown"
foreignMaterials: array of visible non-biomass items
referenceObjectDetected: boolean (an object of known size such as a ruler, rod or standard bag)
pileDimensions: {lengthM,widthM,heightM,basis} ONLY if a reference object makes the estimate defensible, else null
suggestedInfo: array of extra information the user should provide
recommendedApplications: array (e.g. "Feedstock for biomass-pellet manufacturers" or "Feedstock for biogas plants")
warnings: array of limitations
needsRetake: boolean
retakeReason: string when needsRetake is true
Never estimate weight. Never claim moisture percentages.`;

const demo: VisionProvider = {
  name: 'demo',
  isDemo: true,
  async analyze({ images, sampleId }) {
    if (sampleId) {
      const s = DEMO_SAMPLE_MAP[sampleId];
      if (!s) throw new AppError(400, 'UNKNOWN_SAMPLE', 'Unknown demonstration sample');
      return s.analysis;
    }
    // Uploaded photo in demo mode: deterministic pick from the content hash. The result does NOT reflect the
    // photograph and is flagged as such so nobody mistakes it for real analysis.
    const h = createHash('sha256')
      .update(images[0]?.data ?? Buffer.alloc(0))
      .digest()[0];
    const pool = DEMO_SAMPLES.filter((s) => !['unclear', 'unsupported'].includes(s.id));
    const pick = pool[h % pool.length];
    return {
      ...pick.analysis,
      warnings: [
        'Demonstration mode does not analyse your photograph; this is a sample result. Check the material below and change it if needed.',
        ...pick.analysis.warnings.slice(1),
      ],
      referenceObjectDetected: false,
      pileDimensions: null,
    };
  },
};

async function post(url: string, headers: Record<string, string>, body: unknown) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 40_000);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    if (!res.ok) throw new AppError(502, 'AI_PROVIDER_ERROR', `AI provider returned HTTP ${res.status}`);
    return (await res.json()) as any;
  } catch (e) {
    if (e instanceof AppError) throw e;
    throw new AppError(
      502,
      'AI_PROVIDER_UNREACHABLE',
      'The AI service could not be reached. Try again, or use demonstration analysis.',
    );
  } finally {
    clearTimeout(timer);
  }
}

function parseJson(text: string): unknown {
  const cleaned = text
    .trim()
    .replace(/^```(?:json)?/i, '')
    .replace(/```$/, '')
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    throw new AppError(502, 'AI_BAD_RESPONSE', 'The AI service returned an unreadable answer.');
  }
}

const gemini: VisionProvider = {
  name: 'gemini',
  isDemo: false,
  async analyze({ images }) {
    const json = await post(
      `https://generativelanguage.googleapis.com/v1beta/models/${env.GEMINI_MODEL}:generateContent`,
      { 'x-goog-api-key': env.GEMINI_API_KEY! },
      {
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents: [
          {
            parts: [
              { text: 'Analyse these photographs.' },
              ...images.map((i) => ({ inline_data: { mime_type: i.mime, data: i.data.toString('base64') } })),
            ],
          },
        ],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.1 },
      },
    );
    return parseJson(json?.candidates?.[0]?.content?.parts?.[0]?.text ?? '');
  },
};

const anthropic: VisionProvider = {
  name: 'anthropic',
  isDemo: false,
  async analyze({ images }) {
    const json = await post(
      'https://api.anthropic.com/v1/messages',
      { 'x-api-key': env.ANTHROPIC_API_KEY!, 'anthropic-version': '2023-06-01' },
      {
        model: env.ANTHROPIC_MODEL,
        max_tokens: 1200,
        system: SYSTEM_PROMPT,
        messages: [
          {
            role: 'user',
            content: [
              ...images.map((i) => ({
                type: 'image',
                source: { type: 'base64', media_type: i.mime, data: i.data.toString('base64') },
              })),
              { type: 'text', text: 'Analyse these photographs. Reply with the JSON object only.' },
            ],
          },
        ],
      },
    );
    return parseJson(json?.content?.find((b: any) => b.type === 'text')?.text ?? '');
  },
};

const openai: VisionProvider = {
  name: 'openai',
  isDemo: false,
  async analyze({ images }) {
    const json = await post(
      'https://api.openai.com/v1/chat/completions',
      { authorization: `Bearer ${env.OPENAI_API_KEY}` },
      {
        model: env.OPENAI_MODEL,
        response_format: { type: 'json_object' },
        temperature: 0.1,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          {
            role: 'user',
            content: [
              { type: 'text', text: 'Analyse these photographs.' },
              ...images.map((i) => ({
                type: 'image_url',
                image_url: { url: `data:${i.mime};base64,${i.data.toString('base64')}` },
              })),
            ],
          },
        ],
      },
    );
    return parseJson(json?.choices?.[0]?.message?.content ?? '');
  },
};

export const PROVIDERS = { demo, gemini, anthropic, openai };

/** The configured *live* provider, or null when AI_PROVIDER=demo or its key is missing. */
export function liveProvider(): VisionProvider | null {
  const keyed = {
    gemini: env.GEMINI_API_KEY,
    anthropic: env.ANTHROPIC_API_KEY,
    openai: env.OPENAI_API_KEY,
  } as const;
  if (env.AI_PROVIDER === 'demo') return null;
  return keyed[env.AI_PROVIDER] ? PROVIDERS[env.AI_PROVIDER] : null;
}
