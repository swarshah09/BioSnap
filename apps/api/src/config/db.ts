import mongoose from 'mongoose';
import { env } from './env';
import { logger } from './logger';

export async function connectDb(uri = env.MONGODB_URI) {
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 8000,
    // Small pool: on serverless every warm instance holds its own pool, and Atlas free tiers cap total connections.
    maxPoolSize: env.NODE_ENV === 'production' ? 5 : 10,
  });
  logger.info({ db: mongoose.connection.name }, 'MongoDB connected');
}
export const disconnectDb = () => mongoose.disconnect();

let pending: Promise<void> | null = null;
/**
 * Connect once per process and reuse the connection across invocations (serverless warm starts).
 * A failed attempt is not cached, so the next request retries instead of failing forever.
 */
export function ensureDb(): Promise<void> {
  if (mongoose.connection.readyState === 1) return Promise.resolve();
  pending ??= connectDb().catch((e) => {
    pending = null;
    throw e;
  });
  return pending;
}
