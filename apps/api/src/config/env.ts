import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const here = path.dirname(fileURLToPath(import.meta.url));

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
  DEMO_MODE: z.enum(['true', 'false']).default('true'),
  ALLOW_DEMO_RESET: z.enum(['true', 'false']).default('false'),
  UPLOAD_DIR: z.string().default(path.resolve(here, '../../storage/uploads')),
  COOKIE_SECURE: z.enum(['true', 'false']).optional(),
});

export const env = Env.parse(process.env);
export const isProd = env.NODE_ENV === 'production';
export const isTest = env.NODE_ENV === 'test';
export const demoMode = env.DEMO_MODE === 'true';
export const clientOrigins = env.CLIENT_ORIGINS.split(',').map((s) => s.trim());
