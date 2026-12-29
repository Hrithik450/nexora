import { and, asc, eq, ilike, or, sql, type SQL } from 'drizzle-orm';
import { Hono } from 'hono';
import { hashPassword } from '@lms/auth';
import { db, sessions, users } from '@lms/db';
import { AppError, CreateUserSchema, UpdateUserSchema, UserRoleSchema } from '@lms/shared';
import { invalidateUserSessionsCache } from '../lib/access.js';
import { MemoryCache } from '../lib/cache.js';
import { parseJsonBody, requireUuidParam, toUserSummary } from '../lib/serialize.js';
import { requireAdminOrUserManager, requireAuth } from '../middleware/auth.js';

type RoleCounts = { all: number; admin: number; teacher: number; student: number };
const roleCountsCache = new MemoryCache<RoleCounts>({ defaultTtlMs: 15_000, maxSize: 10 });

export const usersRouter = new Hono();

usersRouter.use('*', requireAuth);

usersRouter.get('/', async (c) => {
  const actor = c.get('user');
  const roleParam = c.req.query('role');
  const qParam = c.req.query('q')?.trim() ?? '';
  const isFullDirectory = actor.role === 'admin' || actor.canManageUsers;
  if (!isFullDirectory) {
    if (actor.role !== 'teacher' || !qParam) {
      throw new AppError('FORBIDDEN', 'Only admins can view the global user directory', 403);
    }
  }
  const activeOnlyParam = isFullDirectory ? c.req.query('activeOnly') : 'true';
  const pageParam = Number.parseInt(c.req.query('page') ?? '1', 10);
  const pageSizeParam = Number.parseInt(c.req.query('pageSize') ?? '25', 10);

  const page = Number.isFinite(pageParam) && pageParam > 0 ? pageParam : 1;
  const maxPageSize = isFullDirectory ? 100 : 10;
  const pageSize =
    Number.isFinite(pageSizeParam) && pageSizeParam > 0
      ? Math.min(pageSizeParam, maxPageSize)
      : 25;

  const conditions: SQL[] = [];
  if (!isFullDirectory) {
    // Unprivileged instructors searching for course learners/instructors cannot list admins
    conditions.push(or(eq(users.role, 'student'), eq(users.role, 'teacher'))!);
  }
  if (roleParam) {
    const roleParsed = UserRoleSchema.safeParse(roleParam);
    if (!roleParsed.success) {
      throw new AppError('BAD_REQUEST', 'Invalid role filter', 400);
    }
    if (!isFullDirectory && roleParsed.data === 'admin') {
      throw new AppError('FORBIDDEN', 'Only admins can list admin accounts', 403);
    }
    conditions.push(eq(users.role, roleParsed.data));
  }
  if (activeOnlyParam === 'true') {
    conditions.push(eq(users.isActive, true));
  }
  if (qParam) {
    const pattern = `%${qParam}%`;
    const searchCond = or(ilike(users.name, pattern), ilike(users.email, pattern));
    if (searchCond) conditions.push(searchCond);
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const cachedCounts = roleCountsCache.get('counts');
  const [rows, totalRows, roleCountRows] = await Promise.all([
    db
      .select()
      .from(users)
      .where(whereClause)
      .orderBy(asc(users.role), asc(users.name))
      .limit(pageSize)
      .offset((page - 1) * pageSize),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(users)
      .where(whereClause),
    isFullDirectory
      ? cachedCounts
        ? Promise.resolve(null)
        : db
            .select({ role: users.role, count: sql<number>`count(*)::int` })
            .from(users)
            .groupBy(users.role)
      : Promise.resolve(null),
  ]);

  const total = totalRows[0]?.count ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  let counts: RoleCounts;
  if (!isFullDirectory) {
    counts = { all: 0, admin: 0, teacher: 0, student: 0 };
  } else if (cachedCounts) {
    counts = cachedCounts;
  } else {
    counts = { all: 0, admin: 0, teacher: 0, student: 0 };
    for (const r of roleCountRows ?? []) {
      counts[r.role] = r.count;
      counts.all += r.count;
    }
    roleCountsCache.set('counts', counts);
  }

  return c.json({
    users: rows.map(toUserSummary),
    total,
    page,
    pageSize,
    totalPages,
    counts,
  });
});

usersRouter.post('/', requireAdminOrUserManager, async (c) => {
  const actor = c.get('user');
  const input = await parseJsonBody(c, CreateUserSchema);

  if (actor.role !== 'admin' && input.role === 'admin') {
    throw new AppError('FORBIDDEN', 'Only admins can create admin accounts', 403);
  }

  const email = input.email.toLowerCase();
  const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  if (existing.length > 0) {
    throw new AppError('CONFLICT', 'A user with this email already exists', 409);
  }

  const passwordHash = await hashPassword(input.password);
  const [created] = await db
    .insert(users)
    .values({
      email,
      name: input.name,
      passwordHash,
      role: input.role,
      canManageUsers: actor.role === 'admin' ? input.canManageUsers : false,
      isActive: input.isActive,
    })
    .returning();

  roleCountsCache.clear();
  return c.json({ user: toUserSummary(created) }, 201);
});

usersRouter.patch('/:id', requireAdminOrUserManager, async (c) => {
  const actor = c.get('user');
  const targetId = requireUuidParam(c, 'id');
  const input = await parseJsonBody(c, UpdateUserSchema);

  const rows = await db.select().from(users).where(eq(users.id, targetId)).limit(1);
  const target = rows[0];
  if (!target) {
    throw new AppError('NOT_FOUND', 'User not found', 404);
  }

  if (actor.role !== 'admin' && (target.role === 'admin' || input.role === 'admin')) {
    throw new AppError('FORBIDDEN', 'Only admins can modify admin accounts', 403);
  }

  const updates: Partial<typeof users.$inferInsert> = {
    updatedAt: new Date(),
  };

  if (input.name !== undefined) updates.name = input.name;
  if (input.email !== undefined) {
    const email = input.email.toLowerCase();
    if (email !== target.email) {
      const clash = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
      if (clash.length > 0) {
        throw new AppError('CONFLICT', 'Email already in use', 409);
      }
      updates.email = email;
    }
  }
  if (input.password !== undefined) {
    updates.passwordHash = await hashPassword(input.password);
  }
  if (input.role !== undefined) {
    if (target.id === actor.id && input.role !== target.role) {
      throw new AppError('BAD_REQUEST', 'You cannot change your own role', 400);
    }
    updates.role = input.role;
  }
  if (input.canManageUsers !== undefined && actor.role === 'admin') {
    updates.canManageUsers = input.canManageUsers;
  }
  if (input.isActive !== undefined) {
    if (target.id === actor.id && !input.isActive) {
      throw new AppError('BAD_REQUEST', 'You cannot deactivate your own account', 400);
    }
    updates.isActive = input.isActive;
  }

  const [updated] = await db
    .update(users)
    .set(updates)
    .where(eq(users.id, targetId))
    .returning();

  // Revoke active sessions if deactivated or password/role changed
  if (input.isActive === false || input.password !== undefined || input.role !== undefined) {
    await db.update(sessions).set({ revokedAt: new Date() }).where(eq(sessions.userId, targetId));
    invalidateUserSessionsCache(targetId);
  }

  roleCountsCache.clear();
  return c.json({ user: toUserSummary(updated) });
});

usersRouter.delete('/:id', requireAdminOrUserManager, async (c) => {
  const actor = c.get('user');
  const targetId = requireUuidParam(c, 'id');

  if (actor.id === targetId) {
    throw new AppError('BAD_REQUEST', 'You cannot delete your own account', 400);
  }

  const rows = await db.select().from(users).where(eq(users.id, targetId)).limit(1);
  const target = rows[0];
  if (!target) {
    throw new AppError('NOT_FOUND', 'User not found', 404);
  }
  if (actor.role !== 'admin' && target.role === 'admin') {
    throw new AppError('FORBIDDEN', 'Only admins can delete admin accounts', 403);
  }

  await db.delete(users).where(eq(users.id, targetId));
  roleCountsCache.clear();
  invalidateUserSessionsCache(targetId);
  return c.json({ ok: true });
});
