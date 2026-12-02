import type { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { MAX_UPLOAD_BYTES } from '../services/files';
import { InvalidTransitionError } from '@biosnap/shared';
import { AppError } from '../utils/errors';
import { logger } from '../config/logger';

export function notFoundHandler(_req: Request, res: Response) {
  res.status(404).json({ ok: false, error: { code: 'NOT_FOUND', message: 'Route not found' } });
}

/** One place that turns every failure into { ok:false, error:{code,message,details?} }. */
export function errorHandler(err: any, req: Request, res: Response, _next: NextFunction) {
  if (err instanceof AppError)
    return res
      .status(err.status)
      .json({ ok: false, error: { code: err.code, message: err.message, details: err.details } });
  if (err instanceof InvalidTransitionError)
    return res.status(409).json({ ok: false, error: { code: 'INVALID_TRANSITION', message: err.message } });
  if (err instanceof multer.MulterError)
    return res.status(400).json({
      ok: false,
      error: {
        code: 'UPLOAD_ERROR',
        message:
          err.code === 'LIMIT_FILE_SIZE'
            ? `Photo is too large (max ${MAX_UPLOAD_BYTES / 1024 / 1024} MB)`
            : 'Upload failed',
      },
    });
  if (err?.code === 11000)
    return res
      .status(409)
      .json({ ok: false, error: { code: 'DUPLICATE', message: 'This record already exists' } });
  if (err?.name === 'CastError' || err?.name === 'ValidationError')
    return res.status(400).json({ ok: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid data' } });
  logger.error({ err: { message: err?.message, stack: err?.stack }, path: req.path }, 'unhandled error');
  res.status(500).json({
    ok: false,
    error: { code: 'INTERNAL', message: 'Something went wrong on our side. Please try again.' },
  });
}
