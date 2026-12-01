import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { StoredImage } from '../models';
import { badRequest } from '../utils/errors';

// Uploads are validated by content (not the claimed MIME type), re-encoded as JPEG, resized and stripped of
// EXIF metadata (GPS position, device info) by sharp. Images are stored in MongoDB (see StoredImage) and served only
// through an authenticated route.

const ALLOWED = new Set(['jpeg', 'png', 'webp']);
// Kept below Vercel's 4.5 MB request-body limit so users get a clear error instead of a platform 413.
// The web app downsizes photos to <= 1600px JPEG before upload, so real photos are far smaller.
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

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
  await StoredImage.create({ name, mime: 'image/jpeg', data });
  return { name, data, mime: 'image/jpeg' };
}

export async function readStoredImage(name: string) {
  if (!/^[0-9a-f-]{36}\.jpg$/.test(name)) throw badRequest('Bad file name');
  return StoredImage.findOne({ name }); // hydrated doc: `data` is a Node Buffer (lean() would return a BSON Binary)
}
