import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { ROLES, type Role } from '@biosnap/shared';
import { env, isAuthDisabled, isProd } from '../config/env';
import { User } from '../models';
import { AppError, badRequest, forbidden, unauthorized } from '../utils/errors';

export const COOKIE = 'biosnap_token';

export function issueToken(res: Response, user: { _id: unknown; role: string }) {
  const token = jwt.sign({ sub: String(user._id), role: user.role }, env.JWT_SECRET, { expiresIn: '7d' });
  res.cookie(COOKIE, token, {
    httpOnly: true, // not readable by page scripts, which limits XSS token theft
    sameSite: 'lax',
    secure: env.COOKIE_SECURE ? env.COOKIE_SECURE === 'true' : isProd,
    maxAge: 7 * 86400_000,
    path: '/',
  });
}

declare module 'express-serve-static-core' {
  interface Request {
    user?: any;
  }
}

export const ROLE_HEADER = 'x-biosnap-role';

/** The role named by the request header, or undefined when absent. An unknown role is a client error. */
export function requestedRole(req: Request): Role | undefined {
  const raw = req.get(ROLE_HEADER);
  if (!raw) return undefined;
  if (!(ROLES as readonly string[]).includes(raw)) throw badRequest(`Unknown role "${raw}"`, 'BAD_ROLE');
  return raw as Role;
}

/** No-auth mode: the seeded demo user for a role. */
export async function demoUserFor(role: Role) {
  const user = await User.findOne({ role, isDemo: true, status: 'ACTIVE' }).sort({ createdAt: 1 });
  if (!user) throw badRequest('Demo data is not seeded. Run "npm run seed".', 'NOT_SEEDED');
  return user;
}

/** Guards the sign-in endpoints: they are switched off while AUTH_DISABLED=true. */
export function authEnabled(_req: Request, _res: Response, next: NextFunction) {
  if (isAuthDisabled())
    return next(new AppError(404, 'AUTH_DISABLED', 'Sign-in is switched off in this build'));
  next();
}

/** Loads the user from the JWT cookie (or, in no-auth mode, from the role header). The role is re-read from the database on every request, never trusted from the token. */
export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  try {
    if (isAuthDisabled()) {
      req.user = await demoUserFor(requestedRole(req) ?? 'seller');
      return next();
    }
    const token = req.cookies?.[COOKIE];
    if (!token) throw unauthorized();
    let payload: any;
    try {
      payload = jwt.verify(token, env.JWT_SECRET);
    } catch {
      throw unauthorized('Your session has expired. Please sign in again.');
    }
    const user = await User.findById(payload.sub);
    if (!user || user.status !== 'ACTIVE') throw unauthorized('Account not available');
    req.user = user;
    next();
  } catch (e) {
    next(e);
  }
}

/** Authorization is enforced here on the server; hiding links in the UI is only a convenience. */
export const requireRole =
  (...roles: Role[]) =>
  (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) return next(unauthorized());
    if (!roles.includes(req.user.role)) return next(forbidden());
    next();
  };

export const isBroker = (u: any) => u?.role === 'broker';
/** Sellers/buyers may only touch their own records; brokers may touch any. */
export function assertOwnerOrBroker(ownerId: unknown, user: any) {
  if (isBroker(user)) return;
  if (String(ownerId) !== String(user._id)) throw forbidden('This record belongs to another account');
}
