import { eq, or } from 'drizzle-orm';
import { Hono } from 'hono';
import {
  exchangeGoogleCodeForUser,
  getGoogleClientId,
  getGoogleOAuthLoginUrl,
  getPublicOrigin,
  getWebAppOrigin,
  hashPassword,
  isGoogleAuthConfigured,
  signAccessToken,
  signOAuthState,
  verifyGoogleIdToken,
  verifyOAuthState,
  verifyPassword,
} from '@lms/auth';
import { db, platformSettings, sessions, users } from '@lms/db';
import { AppError, LoginSchema, RegisterSchema, UpdateProfileSchema } from '@lms/shared';
import { invalidateSessionCache, invalidateUserSessionsCache } from '../lib/access.js';
import { parseJsonBody, toUserSummary } from '../lib/serialize.js';
import { requireAuth } from '../middleware/auth.js';

export const authRouter = new Hono();

async function issueAuthSession(user: typeof users.$inferSelect) {
  if (!user.isActive) {
    throw new AppError('FORBIDDEN', 'Account is deactivated. Contact administrator.', 403);
  }

  const settingsRows = await db
    .select()
    .from(platformSettings)
    .where(eq(platformSettings.id, 1))
    .limit(1);
  const ttlMinutes = settingsRows[0]?.sessionTtlMinutes ?? 480;
  const expiresAt = new Date(Date.now() + ttlMinutes * 60_000);

  const [session] = await db
    .insert(sessions)
    .values({
      userId: user.id,
      expiresAt,
    })
    .returning();

  const { token } = await signAccessToken(
    {
      sub: user.id,
      sessionId: session.id,
      email: user.email,
      role: user.role,
    },
    ttlMinutes,
  );

  return {
    token,
    expiresAt: expiresAt.toISOString(),
    user: toUserSummary(user),
  };
}

async function resolveOrCreateGoogleUser(identity: {
  googleId: string;
  email: string;
  name: string;
  picture: string;
}): Promise<typeof users.$inferSelect> {
  const email = identity.email.toLowerCase();
  const existing = await db
    .select()
    .from(users)
    .where(or(eq(users.googleId, identity.googleId), eq(users.email, email)))
    .limit(1);

  if (existing[0]) {
    const user = existing[0];
    if (!user.isActive) {
      throw new AppError('FORBIDDEN', 'Account is deactivated. Contact administrator.', 403);
    }
    const [updated] = await db
      .update(users)
      .set({
        googleId: user.googleId ?? identity.googleId,
        avatarUrl: identity.picture || user.avatarUrl,
        updatedAt: new Date(),
      })
      .where(eq(users.id, user.id))
      .returning();
    return updated;
  }

  const [created] = await db
    .insert(users)
    .values({
      email,
      name: identity.name,
      passwordHash: null,
      googleId: identity.googleId,
      avatarUrl: identity.picture || null,
      role: 'student',
      canManageUsers: false,
      isActive: true,
    })
    .returning();

  return created;
}

function safeReturnTo(raw: string | undefined, fallbackOrigin: string): string {
  if (!raw) return fallbackOrigin;
  try {
    const parsed = new URL(raw, fallbackOrigin);
    if (parsed.protocol === 'com.lms.mobile:' && parsed.host === 'auth') {
      return parsed.toString();
    }
    if (parsed.protocol === 'capacitor:' && parsed.host === 'localhost') {
      return parsed.toString();
    }
    const allowedWebOrigins = new Set<string>([new URL(fallbackOrigin).origin]);
    for (const origin of (process.env.CORS_ORIGIN ?? '').split(',')) {
      const trimmed = origin.trim();
      if (trimmed) {
        try {
          allowedWebOrigins.add(new URL(trimmed).origin);
        } catch {
          // ignore malformed CORS_ORIGIN entry
        }
      }
    }
    if (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      allowedWebOrigins.has(parsed.origin)
    ) {
      return parsed.toString();
    }
  } catch {
    // ignore malformed URL
  }
  return fallbackOrigin;
}

authRouter.post('/login', async (c) => {
  const input = await parseJsonBody(c, LoginSchema);
  const email = input.email.toLowerCase();

  const rows = await db.select().from(users).where(eq(users.email, email)).limit(1);
  const user = rows[0];
  if (!user) {
    throw new AppError('UNAUTHORIZED', 'Invalid email or password', 401);
  }
  if (!user.passwordHash) {
    throw new AppError(
      'UNAUTHORIZED',
      user.googleId
        ? 'This account uses Google sign-in. Continue with Google.'
        : 'Invalid email or password',
      401,
    );
  }
  if (!(await verifyPassword(input.password, user.passwordHash))) {
    throw new AppError('UNAUTHORIZED', 'Invalid email or password', 401);
  }

  return c.json(await issueAuthSession(user));
});

authRouter.post('/register', async (c) => {
  const input = await parseJsonBody(c, RegisterSchema);
  const email = input.email.toLowerCase();

  const existing = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);
  if (existing.length > 0) {
    throw new AppError('CONFLICT', 'An account with this email already exists', 409);
  }

  const passwordHash = await hashPassword(input.password);
  let user: typeof users.$inferSelect;
  try {
    [user] = await db
      .insert(users)
      .values({
        email,
        name: input.name,
        passwordHash,
        role: 'student',
        canManageUsers: false,
        isActive: true,
      })
      .returning();
  } catch (err) {
    if ((err as { code?: string }).code === '23505') {
      throw new AppError('CONFLICT', 'An account with this email already exists', 409);
    }
    throw err;
  }

  return c.json(await issueAuthSession(user), 201);
});

authRouter.get('/google/status', (c) => {
  const clientId = getGoogleClientId() ?? null;
  const hasSecret = Boolean(
    process.env.GOOGLE_CLIENT_SECRET?.trim() &&
      process.env.GOOGLE_CLIENT_SECRET.trim() !== 'your-google-client-secret',
  );
  return c.json({
    configured: isGoogleAuthConfigured(),
    redirectFlowReady: Boolean(clientId && hasSecret),
    clientId,
  });
});

authRouter.post('/google', async (c) => {
  if (!isGoogleAuthConfigured()) {
    throw new AppError(
      'BAD_REQUEST',
      'Google authentication is not configured yet. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env.',
      400,
    );
  }

  const raw = await c.req.text();
  const params = new URLSearchParams(raw);
  let credential = params.get('credential') ?? undefined;
  if (!credential) {
    try {
      const json = JSON.parse(raw) as Record<string, unknown>;
      if (typeof json.credential === 'string') credential = json.credential;
    } catch {
      // ignore non-JSON body
    }
  }

  if (!credential) {
    throw new AppError('BAD_REQUEST', 'Missing Google ID token credential', 400);
  }

  let identity;
  try {
    identity = await verifyGoogleIdToken(credential);
  } catch {
    throw new AppError('UNAUTHORIZED', 'Invalid or expired Google credential', 401);
  }
  if (!identity.emailVerified) {
    throw new AppError('FORBIDDEN', 'Google email is not verified', 403);
  }

  const user = await resolveOrCreateGoogleUser(identity);
  return c.json(await issueAuthSession(user));
});

authRouter.get('/google/login', async (c) => {
  const apiOrigin = getPublicOrigin(c.req.raw);
  const webOrigin = getWebAppOrigin(c.req.raw);
  const returnTo = safeReturnTo(c.req.query('returnTo'), webOrigin);

  try {
    const state = await signOAuthState({ returnTo });
    const url = getGoogleOAuthLoginUrl(apiOrigin, state);
    return c.redirect(url, 302);
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : 'Google OAuth credentials are not configured yet.';
    const target = new URL(returnTo);
    target.searchParams.set('auth_error', message);
    return c.redirect(target.toString(), 302);
  }
});

authRouter.get('/google/callback', async (c) => {
  const apiOrigin = getPublicOrigin(c.req.raw);
  const webOrigin = getWebAppOrigin(c.req.raw);
  let returnTo = webOrigin;

  try {
    const stateParam = c.req.query('state');
    if (stateParam) {
      const verified = await verifyOAuthState(stateParam);
      returnTo = safeReturnTo(verified.returnTo, webOrigin);
    }
  } catch {
    returnTo = webOrigin;
  }

  const oauthError = c.req.query('error');
  if (oauthError) {
    const msg =
      oauthError === 'access_denied'
        ? 'Google sign-in was cancelled.'
        : 'Google sign-in failed. Please try again.';
    const target = new URL(returnTo);
    target.searchParams.set('auth_error', msg);
    return c.redirect(target.toString(), 302);
  }

  const code = c.req.query('code');
  if (!code) {
    const target = new URL(returnTo);
    target.searchParams.set('auth_error', 'Authorization code was not received from Google.');
    return c.redirect(target.toString(), 302);
  }

  try {
    const identity = await exchangeGoogleCodeForUser(code, apiOrigin);
    if (!identity.emailVerified) {
      throw new AppError('FORBIDDEN', 'Google email is not verified', 403);
    }
    const user = await resolveOrCreateGoogleUser(identity);
    const auth = await issueAuthSession(user);

    const target = new URL(returnTo);
    target.hash = `auth_token=${encodeURIComponent(auth.token)}`;
    return c.redirect(target.toString(), 302);
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : 'Failed to complete Google sign-in.';
    const target = new URL(returnTo);
    target.searchParams.set('auth_error', msg);
    return c.redirect(target.toString(), 302);
  }
});

authRouter.post('/logout', requireAuth, async (c) => {
  const user = c.get('user');
  await db
    .update(sessions)
    .set({ revokedAt: new Date() })
    .where(eq(sessions.id, user.sessionId));
  invalidateSessionCache(user.sessionId);
  return c.json({ ok: true });
});

authRouter.get('/me', requireAuth, async (c) => {
  const authUser = c.get('user');
  const rows = await db.select().from(users).where(eq(users.id, authUser.id)).limit(1);
  const user = rows[0];
  if (!user) {
    throw new AppError('UNAUTHORIZED', 'User not found', 401);
  }
  return c.json({ user: toUserSummary(user) });
});

authRouter.patch('/me', requireAuth, async (c) => {
  const authUser = c.get('user');
  const input = await parseJsonBody(c, UpdateProfileSchema);
  const [updated] = await db
    .update(users)
    .set({ name: input.name, updatedAt: new Date() })
    .where(eq(users.id, authUser.id))
    .returning();
  if (!updated) {
    throw new AppError('UNAUTHORIZED', 'User not found', 401);
  }
  invalidateUserSessionsCache(authUser.id);
  return c.json({ user: toUserSummary(updated) });
});
