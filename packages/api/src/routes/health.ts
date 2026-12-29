import { Hono } from 'hono';
import type { HealthResponse } from '@lms/shared';

export const healthRouter = new Hono();

healthRouter.get('/', (c) => {
  const payload: HealthResponse = {
    ok: true,
    service: 'lms-server',
    timestamp: new Date().toISOString(),
  };
  return c.json(payload);
});
