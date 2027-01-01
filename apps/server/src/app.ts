import express, { type Express } from 'express';
import { errorHandler, notFoundHandler, requireJsonBody } from './http/errors';
import { benchmarkRoutes } from './routes/benchmarks';
import { driverRoutes } from './routes/drivers';
import { searchRoutes } from './routes/search';
import { DriverStore } from './services/driverStore';

/** Builds the app without listening, so each test can have its own isolated instance. */
export function createApp(store = new DriverStore()): Express {
  const app = express();
  app.disable('x-powered-by');
  app.use(requireJsonBody);
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });
  app.use('/api', driverRoutes(store), searchRoutes(store), benchmarkRoutes());

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
