import type { IncomingMessage, ServerResponse } from 'node:http';
import { createApp } from './app';
import { ensureDb } from './config/db';
import { logger } from './config/logger';
import { InventoryItem } from './models';
import { getConfig } from './services/platformConfig';

// Vercel entry point (bundled by scripts/build-vercel.mjs). The Express app is created once per warm instance;
// the MongoDB connection and the singleton platform configuration are initialised lazily on the first request.
const app = createApp();
let ready: Promise<void> | null = null;
const init = () =>
  (ready ??= (async () => {
    await ensureDb();
    await InventoryItem.syncIndexes(); // drops the pre-grade unique index on databases created by an older version
    await getConfig();
  })().catch((e) => {
    ready = null;
    throw e;
  }));

/**
 * The routing table sends /api/* to this function as `/api?__path=<rest>` so the function name never has to match
 * the URL. Restore the original path (and any real query string) before Express routes the request.
 * A request that already carries its original URL passes through untouched.
 */
export function restoreUrl(url: string): string {
  const u = new URL(url, 'http://localhost');
  const rest = u.searchParams.get('__path');
  if (rest === null) return url;
  u.searchParams.delete('__path');
  return `/api/${rest.replace(/^\/+/, '')}${u.search}`;
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  req.url = restoreUrl(req.url ?? '/');
  try {
    await init();
  } catch (e) {
    logger.error(e, 'database unavailable');
    res.statusCode = 503;
    res.setHeader('content-type', 'application/json');
    res.end(
      JSON.stringify({
        ok: false,
        error: { code: 'DB_UNAVAILABLE', message: 'The service is temporarily unavailable. Please retry.' },
      }),
    );
    return;
  }
  app(req as any, res as any);
}
