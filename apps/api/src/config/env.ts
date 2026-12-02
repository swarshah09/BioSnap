import 'dotenv/config';
import { z } from 'zod';

const Env = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(4000),
  MONGODB_URI: z.string().default('mongodb://127.0.0.1:27017/biosnap_dev'),
  JWT_SECRET: z.string().min(16).default('dev-only-secret-change-me-please'),
  CLIENT_ORIGINS: z.string().default('http://localhost:5173,http://127.0.0.1:5173'),
  // AI: demo | gemini | anthropic | openai. Keys stay server-side only.
  AI_PROVIDER: z.enum(['demo', 'gemini', 'anthropic', 'openai']).default('demo'),
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().default('gemini-2.0-flash'),
  ANTHROPIC_API_KEY: z.string().optional(),
  ANTHROPIC_MODEL: z.string().default('claude-sonnet-5-5'),
  OPENAI_API_KEY: z.string().optional(),
  OPENAI_MODEL: z.string().default('gpt-4o-mini'),
  // Demo switches. DEMO_MODE exposes one-click role entry; never enable on a real deployment.
  // TEMPORARY: while true there is no sign-in. Each request acts as the seeded demo user of the role named in the
  // `x-biosnap-role` header (seller | consumer | broker). Set AUTH_DISABLED=false to restore JWT-cookie sign-in.
  AUTH_DISABLED: z.enum(['true', 'false']).default('true'),
  // Business-model feature flags (see packages/shared/src/features.ts). Both off: BioSnap sells segregated raw waste only.
  FEATURE_PROCESSED_FUEL_SALES: z.enum(['true', 'false']).default('false'),
  FEATURE_MANUFACTURING: z.enum(['true', 'false']).default('false'),
  // Old listing-based marketplace (browse products, cart, checkout). Off: buyers place demand-driven bulk orders.
  FEATURE_LISTING_MARKETPLACE: z.enum(['true', 'false']).default('false'),
  DEMO_MODE: z.enum(['true', 'false']).default('true'),
  ALLOW_DEMO_RESET: z.enum(['true', 'false']).default('false'),
  COOKIE_SECURE: z.enum(['true', 'false']).optional(),
});

export const env = Env.parse(process.env);

// A real deployment must never run on the development defaults.
if (env.NODE_ENV === 'production') {
  const problems: string[] = [];
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32)
    problems.push('JWT_SECRET must be set to a random string of at least 32 characters');
  if (!process.env.MONGODB_URI)
    problems.push('MONGODB_URI must be set (e.g. a MongoDB Atlas connection string)');
  if (problems.length) throw new Error(`Invalid production configuration: ${problems.join('; ')}`);
}
export const isProd = env.NODE_ENV === 'production';
export const isTest = env.NODE_ENV === 'test';
/** Read at request time (not import time) so tests can switch modes. */
export const isAuthDisabled = () => env.AUTH_DISABLED === 'true';
export const demoMode = env.DEMO_MODE === 'true';
export const clientOrigins = env.CLIENT_ORIGINS.split(',').map((s) => s.trim());
