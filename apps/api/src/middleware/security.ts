import type { NextFunction, Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import { clientOrigins, isTest } from '../config/env';
import { forbidden } from '../utils/errors';

/** True when the Origin is the host this request was addressed to (the web app and API share one domain on Vercel). */
function isSameHost(origin: string, req: Request) {
  try {
    const host = req.get('x-forwarded-host')?.split(',')[0]?.trim() || req.get('host');
    return !!host && new URL(origin).host === host;
  } catch {
    return false;
  }
}

/**
 * CSRF defence for cookie auth: state-changing requests must carry a custom header that a cross-site form
 * cannot set, and (when present) the Origin must be an allowed origin or the same host that served the request. Combined with SameSite=Lax cookies.
 */
export function csrfGuard(req: Request, _res: Response, next: NextFunction) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if (req.get('x-biosnap-csrf') !== '1') return next(forbidden('Missing CSRF header'));
  const origin = req.get('origin');
  if (origin && !isTest && !clientOrigins.includes(origin) && !isSameHost(origin, req))
    return next(forbidden('Origin not allowed'));
  next();
}

const limiter = (windowMs: number, max: number, code: string) =>
  rateLimit({
    windowMs,
    max: isTest ? 10_000 : max,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) =>
      res.status(429).json({
        ok: false,
        error: { code, message: 'Too many attempts. Please wait a moment and try again.' },
      }),
  });

export const authLimiter = limiter(15 * 60_000, 30, 'AUTH_RATE_LIMIT');
export const aiLimiter = limiter(60_000, 12, 'AI_RATE_LIMIT');
export const apiLimiter = limiter(60_000, 600, 'RATE_LIMIT');
