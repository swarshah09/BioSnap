import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { LoginSchema, RegisterSchema, ROLES } from '@biosnap/shared';
import {
  ConsumerProfile,
  PickupRequest,
  Payment,
  SellerProfile,
  User,
  WasteListing,
  B2BOrder,
} from '../models';
import {
  COOKIE,
  authEnabled,
  authenticate,
  demoUserFor,
  issueToken,
  requestedRole,
  requireRole,
} from '../middleware/auth';
import { authLimiter } from '../middleware/security';
import jwt from 'jsonwebtoken';
import { demoMode, env, isAuthDisabled } from '../config/env';
import { badRequest, conflict, notFound, unauthorized } from '../utils/errors';
import { objectId, ok, paging, parse, wrap } from '../utils/http';
import { audit } from '../services/audit';

export const authRouter = Router();
export const usersRouter = Router();

const publicUser = (u: any, extra: Record<string, unknown> = {}) => ({
  id: u._id,
  name: u.name,
  email: u.email,
  phone: u.phone,
  role: u.role,
  language: u.language,
  isDemo: u.isDemo,
  ...extra,
});

authRouter.get('/config', (_req, res) => ok(res, { demoMode, authDisabled: isAuthDisabled() }));

authRouter.post(
  '/register',
  authEnabled,
  authLimiter,
  wrap(async (req, res) => {
    const d = parse(RegisterSchema, req.body);
    if (await User.exists({ email: d.email }))
      throw conflict('An account with this email already exists', 'EMAIL_TAKEN');
    const user = await User.create({
      name: d.name,
      email: d.email,
      phone: d.phone,
      role: d.role,
      language: d.language ?? 'en',
      passwordHash: await bcrypt.hash(d.password, 10),
    });
    if (d.role === 'seller') await SellerProfile.create({ user: user._id });
    else await ConsumerProfile.create({ user: user._id, companyName: d.company || d.name });
    issueToken(res, user);
    ok(res, publicUser(user), 201);
  }),
);

authRouter.post(
  '/login',
  authEnabled,
  authLimiter,
  wrap(async (req, res) => {
    const d = parse(LoginSchema, req.body);
    const user = await User.findOne({ email: d.email }).select('+passwordHash');
    // Same message for unknown email and wrong password so the form cannot be used to discover accounts.
    if (!user || !(await bcrypt.compare(d.password, user.passwordHash)))
      throw unauthorized('Email or password is incorrect');
    if (user.status !== 'ACTIVE') throw unauthorized('This account is suspended');
    issueToken(res, user);
    ok(res, publicUser(user));
  }),
);

// One-click role entry for pitch environments. Disabled unless DEMO_MODE=true.
authRouter.post(
  '/demo-login',
  authEnabled,
  authLimiter,
  wrap(async (req, res) => {
    if (!demoMode) throw notFound('Route');
    const { role } = parse(z.object({ role: z.enum(ROLES) }), req.body);
    const user = await User.findOne({ role, isDemo: true }).sort({ createdAt: 1 });
    if (!user) throw badRequest('Demo data is not seeded. Run "npm run seed".', 'NOT_SEEDED');
    issueToken(res, user);
    ok(res, publicUser(user));
  }),
);

authRouter.post('/logout', authEnabled, (_req, res) => {
  res.clearCookie(COOKIE, { path: '/' });
  ok(res, { loggedOut: true });
});

// Anonymous-friendly session probe: 200 with { user: null } when signed out (avoids a 401 on every public page load).
authRouter.get(
  '/session',
  wrap(async (req, res) => {
    if (isAuthDisabled()) {
      const role = requestedRole(req);
      return ok(res, { user: role ? publicUser(await demoUserFor(role)) : null });
    }
    const token = req.cookies?.[COOKIE];
    if (!token) return ok(res, { user: null });
    try {
      const payload: any = jwt.verify(token, env.JWT_SECRET);
      const user = await User.findById(payload.sub);
      return ok(res, { user: user && user.status === 'ACTIVE' ? publicUser(user) : null });
    } catch {
      return ok(res, { user: null });
    }
  }),
);

authRouter.get(
  '/me',
  authenticate,
  wrap(async (req, res) => ok(res, publicUser(req.user))),
);

// ------------------------------------------------------------------ users
usersRouter.use(authenticate);
usersRouter.get(
  '/me',
  wrap(async (req, res) => {
    const u = req.user;
    const profile =
      u.role === 'seller'
        ? await SellerProfile.findOne({ user: u._id }).lean()
        : u.role === 'consumer'
          ? await ConsumerProfile.findOne({ user: u._id }).lean()
          : null;
    ok(res, publicUser(u, { profile }));
  }),
);

usersRouter.patch(
  '/me',
  wrap(async (req, res) => {
    const d = parse(
      z.object({
        name: z.string().trim().min(2).max(80).optional(),
        phone: z.string().trim().max(20).optional(),
        language: z.string().max(12).optional(),
        district: z.string().max(60).optional(),
        village: z.string().max(80).optional(),
        preferredPayment: z.enum(['UPI', 'BANK_TRANSFER', 'CASH']).optional(),
        companyName: z.string().max(120).optional(),
      }),
      req.body,
    );
    const u = req.user;
    if (d.name) u.name = d.name;
    if (d.phone !== undefined) u.phone = d.phone;
    if (d.language) u.language = d.language;
    await u.save();
    if (u.role === 'seller')
      await SellerProfile.updateOne(
        { user: u._id },
        {
          $set: {
            ...(d.district && { district: d.district }),
            ...(d.village && { village: d.village }),
            ...(d.preferredPayment && { preferredPayment: d.preferredPayment }),
          },
        },
      );
    if (u.role === 'consumer' && d.companyName)
      await ConsumerProfile.updateOne({ user: u._id }, { companyName: d.companyName });
    ok(res, publicUser(u));
  }),
);

// ---- broker: seller & buyer management
const sellerRouter = Router();
sellerRouter.use(requireRole('broker'));
sellerRouter.get(
  '/sellers',
  wrap(async (req, res) => {
    const { page, limit, skip } = paging(req);
    const search = String(req.query.search ?? '').trim();
    const q: any = { role: 'seller' };
    if (search)
      q.$or = [
        { name: new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') },
        { email: new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') },
      ];
    if (req.query.status) q.status = req.query.status;
    const [users, total] = await Promise.all([
      User.find(q).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      User.countDocuments(q),
    ]);
    const ids = users.map((u) => u._id);
    const [profiles, stats] = await Promise.all([
      SellerProfile.find({ user: { $in: ids } }).lean(),
      WasteListing.aggregate([
        { $match: { seller: { $in: ids } } },
        {
          $group: {
            _id: '$seller',
            listings: { $sum: 1 },
            earnedPaise: {
              $sum: { $cond: [{ $in: ['$status', ['SETTLED']] }, '$verification.finalPayoutPaise', 0] },
            },
          },
        },
      ]),
    ]);
    const data = users.map((u) => ({
      ...publicUser(u),
      status: u.status,
      createdAt: u.createdAt,
      profile: profiles.find((p) => String(p.user) === String(u._id)),
      stats: stats.find((s) => String(s._id) === String(u._id)) ?? { listings: 0, earnedPaise: 0 },
    }));
    ok(res, data, 200, { page, limit, total });
  }),
);
sellerRouter.get(
  '/sellers/:id',
  wrap(async (req, res) => {
    const id = objectId(req.params.id, 'Seller');
    const user = await User.findOne({ _id: id, role: 'seller' }).lean();
    if (!user) throw notFound('Seller');
    const [profile, listings, payments] = await Promise.all([
      SellerProfile.findOne({ user: id }).lean(),
      WasteListing.find({ seller: id }).sort({ createdAt: -1 }).limit(20).lean(),
      Payment.find({ seller: id }).sort({ createdAt: -1 }).limit(20).lean(),
    ]);
    ok(res, { user: publicUser(user, { status: user.status }), profile, listings, payments });
  }),
);
sellerRouter.get(
  '/consumers',
  wrap(async (req, res) => {
    const users = await User.find({ role: 'consumer' }).sort({ createdAt: -1 }).limit(100).lean();
    const ids = users.map((u) => u._id);
    const [profiles, stats] = await Promise.all([
      ConsumerProfile.find({ user: { $in: ids } }).lean(),
      B2BOrder.aggregate([
        { $match: { buyer: { $in: ids } } },
        {
          $group: {
            _id: '$buyer',
            orders: { $sum: 1 },
            valuePaise: { $sum: { $cond: [{ $eq: ['$status', 'COMPLETED'] }, '$pricing.totalPaise', 0] } },
          },
        },
      ]),
    ]);
    ok(
      res,
      users.map((u) => ({
        ...publicUser(u),
        status: u.status,
        createdAt: u.createdAt,
        profile: profiles.find((p) => String(p.user) === String(u._id)),
        stats: stats.find((s) => String(s._id) === String(u._id)) ?? { orders: 0, valuePaise: 0 },
      })),
    );
  }),
);
sellerRouter.patch(
  '/accounts/:id',
  wrap(async (req, res) => {
    const d = parse(
      z.object({
        status: z.enum(['ACTIVE', 'SUSPENDED']).optional(),
        verification: z.enum(['PENDING', 'VERIFIED', 'REJECTED']).optional(),
      }),
      req.body,
    );
    const user = await User.findById(objectId(req.params.id, 'Account'));
    if (!user || user.role === 'broker') throw notFound('Account');
    if (d.status) user.status = d.status;
    await user.save();
    if (d.verification) {
      if (user.role === 'seller')
        await SellerProfile.updateOne({ user: user._id }, { verification: d.verification });
      else await ConsumerProfile.updateOne({ user: user._id }, { verification: d.verification });
    }
    await audit(req.user, 'account.update', 'User', user._id, d);
    ok(res, publicUser(user, { status: user.status }));
  }),
);
usersRouter.use('/', sellerRouter);
void PickupRequest;
