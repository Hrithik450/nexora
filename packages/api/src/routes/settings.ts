import { eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { db, platformSettings } from '@lms/db';
import { UpdatePlatformSettingsSchema } from '@lms/shared';
import { parseJsonBody, toPlatformSettings } from '../lib/serialize.js';
import { MemoryCache } from '../lib/cache.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const settingsCache = new MemoryCache<ReturnType<typeof toPlatformSettings>>({
  defaultTtlMs: 60_000,
  maxSize: 10,
});

export const settingsRouter = new Hono();

settingsRouter.use('*', requireAuth);

settingsRouter.get('/', async (c) => {
  const cached = settingsCache.get('platform');
  if (cached) {
    return c.json({ settings: cached });
  }
  const rows = await db.select().from(platformSettings).where(eq(platformSettings.id, 1)).limit(1);
  if (rows[0]) {
    const serialized = toPlatformSettings(rows[0]);
    settingsCache.set('platform', serialized);
    return c.json({ settings: serialized });
  }
  const [created] = await db.insert(platformSettings).values({ id: 1 }).returning();
  const serialized = toPlatformSettings(created);
  settingsCache.set('platform', serialized);
  return c.json({ settings: serialized });
});

settingsRouter.patch('/', requireRole('admin'), async (c) => {
  const input = await parseJsonBody(c, UpdatePlatformSettingsSchema);

  const existing = await db.select().from(platformSettings).where(eq(platformSettings.id, 1)).limit(1);
  if (!existing[0]) {
    await db.insert(platformSettings).values({ id: 1 });
  }

  const [updated] = await db
    .update(platformSettings)
    .set({
      ...(input.siteName !== undefined ? { siteName: input.siteName } : {}),
      ...(input.allowTeacherDownloadToggle !== undefined
        ? { allowTeacherDownloadToggle: input.allowTeacherDownloadToggle }
        : {}),
      ...(input.sessionTtlMinutes !== undefined
        ? { sessionTtlMinutes: input.sessionTtlMinutes }
        : {}),
      updatedAt: new Date(),
    })
    .where(eq(platformSettings.id, 1))
    .returning();

  const serialized = toPlatformSettings(updated);
  settingsCache.set('platform', serialized);
  return c.json({ settings: serialized });
});
