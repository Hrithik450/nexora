import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { logger } from 'hono/logger';
import { AppError } from '@lms/shared';
import { authRouter } from './routes/auth.js';
import { coursesRouter } from './routes/courses.js';
import { healthRouter } from './routes/health.js';
import { materialsRouter } from './routes/materials.js';
import { settingsRouter } from './routes/settings.js';
import { usersRouter } from './routes/users.js';

export function createApiApp() {
  const app = new Hono();

  const allowedOrigins = (
    process.env.CORS_ORIGIN ??
    'http://localhost:5173,http://localhost:5174,capacitor://localhost,http://localhost,https://localhost'
  )
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  app.use('*', logger());
  app.use(
    '*',
    cors({
      origin: allowedOrigins,
      allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowHeaders: ['Content-Type', 'Authorization', 'Range'],
      exposeHeaders: [
        'X-Media-Key',
        'X-Media-Iv',
        'X-Media-Mime',
        'Content-Disposition',
        'Content-Range',
        'Accept-Ranges',
        'Content-Length',
      ],
      credentials: true,
    }),
  );

  // Prevent browser caching on all protected API responses
  app.use('/api/*', async (c, next) => {
    await next();
    if (!c.res.headers.has('Cache-Control')) {
      c.res.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
      c.res.headers.set('Pragma', 'no-cache');
    }
  });

  app.onError((err, c) => {
    if (err instanceof AppError) {
      return c.json(
        { error: { code: err.code, message: err.message, details: err.details } },
        err.status as 400 | 401 | 403 | 404 | 409 | 500,
      );
    }
    console.error('[api:error]', err);
    return c.json(
      { error: { code: 'INTERNAL_ERROR', message: 'Internal server error' } },
      500,
    );
  });

  app.route('/health', healthRouter);

  const api = new Hono();
  api.get('/', (c) => c.json({ name: 'lms-api', version: '0.1.0' }));
  api.route('/auth', authRouter);
  api.route('/users', usersRouter);
  api.route('/courses', coursesRouter);
  api.route('/', materialsRouter);
  api.route('/settings', settingsRouter);

  app.route('/api', api);

  return app;
}

export { requireAuth, requireRole, requireAdminOrUserManager } from './middleware/auth.js';
