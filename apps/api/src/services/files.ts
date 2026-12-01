import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { env } from '../config/env';
import { badRequest } from '../utils/errors';

// Uploads are validated by content (not the claimed MIME type), re-encoded as JPEG, resized and stripped of
// EXIF metadata (GPS position, device info) by sharp. Files live outside the web root and are served only
// through an authenticated route.

const ALLOWED = new Set(['jpeg', 'png', 'webp']);
export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;

export async function saveImage(buf: Buffer): Promise<{ name: string; data: Buffer; mime: string }> {
  let meta;
  try {
    meta = await sharp(buf).metadata();
  } catch {
    throw badRequest('This file is not a readable image', 'BAD_IMAGE');
  }
  if (!meta.format || !ALLOWED.has(meta.format))
    throw badRequest('Only JPEG, PNG or WebP photos are allowed', 'BAD_IMAGE_TYPE');
  const data = await sharp(buf)
    .rotate()
    .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 80 })
    .toBuffer(); // metadata dropped by default
  const name = `${randomUUID()}.jpg`;
  await fs.mkdir(env.UPLOAD_DIR, { recursive: true });
  await fs.writeFile(path.join(env.UPLOAD_DIR, name), data);
  return { name, data, mime: 'image/jpeg' };
}

export async function readImagePath(name: string) {
  if (!/^[0-9a-f-]{36}\.jpg$/.test(name)) throw badRequest('Bad file name');
  return path.join(env.UPLOAD_DIR, name);
}
