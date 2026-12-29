import { serve } from '@hono/node-server';
import { createApiApp } from '@lms/api';

const port = Number(process.env.SERVER_PORT ?? process.env.PORT ?? 3001);
const app = createApiApp();

const server = serve(
  {
    fetch: app.fetch,
    port,
  },
  (info) => {
    console.log(`[lms-server] listening on http://localhost:${info.port}`);
  },
);

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
  });
}
