import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { clientOrigins } from './config/env';
import { features } from './config/features';
import { apiLimiter, csrfGuard } from './middleware/security';
import { errorHandler, notFoundHandler } from './middleware/errors';
import { authRouter, usersRouter } from './routes/auth';
import { aiRouter } from './routes/ai';
import { catalogRouter, notificationsRouter, localizationRouter } from './routes/catalog';
import { listingsRouter } from './routes/listings';
import { pickupsRouter, vehiclesRouter, hubsRouter } from './routes/logistics';
import { processingRouter, inventoryRouter } from './routes/processing';
import { productsRouter, ordersRouter, quotationsRouter } from './routes/commerce';
import { paymentsRouter } from './routes/payments';
import { bulkOrdersRouter } from './routes/bulkOrders';
import { analyticsRouter } from './routes/analytics';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'same-site' } }));
  app.use(cors({ origin: clientOrigins, credentials: true })); // restricted origins, never "*"
  app.use(express.json({ limit: '200kb' }));
  app.use(cookieParser());
  app.use('/api', apiLimiter, csrfGuard);

  const v1 = express.Router();
  v1.get('/health', (_req, res) => res.json({ ok: true, data: { status: 'up' } }));
  v1.get('/features', (_req, res) => res.json({ ok: true, data: features() }));
  v1.use('/auth', authRouter);
  v1.use('/users', usersRouter);
  v1.use('/ai', aiRouter);
  v1.use('/biomass', catalogRouter.biomass);
  v1.use('/prices', catalogRouter.prices);
  v1.use('/listings', listingsRouter);
  v1.use('/pickups', pickupsRouter);
  v1.use('/vehicles', vehiclesRouter);
  v1.use('/hubs', hubsRouter);
  v1.use('/processing', processingRouter);
  v1.use('/inventory', inventoryRouter);
  v1.use('/products', productsRouter);
  v1.use('/orders', ordersRouter);
  v1.use('/bulk-orders', bulkOrdersRouter);
  v1.use('/quotations', quotationsRouter);
  v1.use('/payments', paymentsRouter);
  v1.use('/analytics', analyticsRouter);
  v1.use('/notifications', notificationsRouter);
  v1.use('/localization', localizationRouter);
  app.use('/api/v1', v1);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
