import type { Context, Next } from 'hono';
import { verifyAccessToken } from '@lms/auth';
import { AppError, type UserRole } from '@lms/shared';
import { loadActiveUserSession, type AuthenticatedUser } from '../lib/access.js';

declare module 'hono' {
  interface ContextVariableMap {
    user: AuthenticatedUser;
  }
}

export async function requireAuth(c: Context, next: Next) {
  const header = c.req.header('Authorization');
  const token = header?.startsWith('Bearer ') ? header.slice(7).trim() : null;
  if (!token) {
    throw new AppError('UNAUTHORIZED', 'Authentication required', 401);
  }

  let claims;
  try {
    claims = await verifyAccessToken(token);
  } catch {
    throw new AppError('UNAUTHORIZED', 'Invalid or expired session', 401);
  }

  const activeUser = await loadActiveUserSession(claims.sub, claims.sessionId);
  if (!activeUser) {
    throw new AppError('UNAUTHORIZED', 'Session expired or logged out', 401);
  }

  c.set('user', activeUser);
  await next();
}

export function requireRole(...roles: UserRole[]) {
  return async (c: Context, next: Next) => {
    const user = c.get('user');
    if (!user || !roles.includes(user.role)) {
      throw new AppError('FORBIDDEN', 'Insufficient permissions', 403);
    }
    await next();
  };
}

export async function requireAdminOrUserManager(c: Context, next: Next) {
  const user = c.get('user');
  if (!user || (user.role !== 'admin' && !(user.role === 'teacher' && user.canManageUsers))) {
    throw new AppError('FORBIDDEN', 'Administrative access required', 403);
  }
  await next();
}
