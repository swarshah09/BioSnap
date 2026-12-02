import { createApp } from './app';
import { connectDb } from './config/db';
import { env } from './config/env';
import { logger } from './config/logger';
import { InventoryItem } from './models';
import { getConfig } from './services/platformConfig';

async function main() {
  await connectDb();
  await InventoryItem.syncIndexes(); // drops the pre-grade unique index on databases created by an older version
  await getConfig(); // make sure the singleton configuration exists
  createApp().listen(env.PORT, () =>
    logger.info(`BioSnap API listening on :${env.PORT} (AI provider: ${env.AI_PROVIDER})`),
  );
}
main().catch((e) => {
  logger.error(e, 'failed to start');
  process.exit(1);
});
