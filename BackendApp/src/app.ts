import express, { type Express, type Request, type Response } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { env } from './config/env';
import { globalLimiter } from './middleware/rateLimiter';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { authenticate } from './middleware/authenticate';
import { authRouter } from './modules/auth/auth.routes';

/**
 * Builds the Express application. Exported as a factory (no side effects like
 * listening) so integration tests can mount it with supertest.
 */
export function createApp(): Express {
  const app = express();

  // `trust proxy` so `req.ip` and Secure cookies work behind the ALB/ingress.
  app.set('trust proxy', 1);

  app.use(helmet());
  app.use(
    cors({
      origin: env.corsOrigins,
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  app.use(globalLimiter);

  app.get('/healthz', (_req: Request, res: Response) => {
    res.json({ status: 'ok' });
  });

  const v1 = express.Router();
  v1.use('/auth', authRouter);

  // Example permission-aware endpoint demonstrating the authenticated principal.
  v1.get('/account/permissions', authenticate, (req: Request, res: Response) => {
    res.json({ data: { permissions: req.user?.permissions ?? [] } });
  });

  app.use('/api/v1', v1);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
