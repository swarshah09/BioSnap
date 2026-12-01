import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { ZodTypeAny, z } from 'zod';
import mongoose from 'mongoose';
import { badRequest, notFound } from './errors';

/** Wrap async handlers so rejected promises reach the central error handler. */
export const wrap =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler =>
  (req, res, next) =>
    fn(req, res, next).catch(next);

/** Consistent success envelope: { ok: true, data, meta? } */
export const ok = (res: Response, data: unknown, status = 200, meta?: unknown) =>
  res.status(status).json({ ok: true, data, ...(meta ? { meta } : {}) });

export function parse<T extends ZodTypeAny>(schema: T, input: unknown): z.infer<T> {
  const r = schema.safeParse(input);
  if (!r.success) {
    throw badRequest(
      'Please check the highlighted fields',
      'VALIDATION_ERROR',
      r.error.flatten().fieldErrors,
    );
  }
  return r.data;
}

export function objectId(id: unknown, what = 'Record') {
  if (typeof id !== 'string' || !mongoose.isValidObjectId(id)) throw notFound(what);
  return new mongoose.Types.ObjectId(id);
}

export function paging(req: Request) {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
  return { page, limit, skip: (page - 1) * limit };
}
