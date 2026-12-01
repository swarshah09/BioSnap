import type { NextFunction, Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import { clientOrigins, isTest } from '../config/env';
import { forbidden } from '../utils/errors';

/**
 * CSRF defence for cookie auth: state-changing requests must carry a custom header that a cross-site form
 * cannot set, and (when present) the Origin must be one of our allowed origins. Combined with SameSite=Lax cookies.
 */
export function csrfGuard(req: Request, _res: Response, next: NextFunction) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if (req.get('x-biosnap-csrf') !== '1') return next(forbidden('Missing CSRF header'));
  const origin = req.get('origin');
  if (origin && !clientOrigins.includes(origin) && !isTest) return next(forbidden('Origin not allowed'));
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
