import { and, eq, gt, isNull } from 'drizzle-orm';
import {
  courses,
  courseStudents,
  courseTeachers,
  db,
  materials,
  sessions,
  users,
} from '@lms/db';
import type { UserRole } from '@lms/shared';
import { MemoryCache } from './cache.js';

const courseAccessCache = new MemoryCache<boolean>({ defaultTtlMs: 10_000, maxSize: 10_000 });

export function invalidateCourseAccessCache(courseId?: string): void {
  if (!courseId) {
    courseAccessCache.clear();
    return;
  }
  courseAccessCache.deleteBySubstring(`:${courseId}`);
}

export interface AuthenticatedUser {
  id: string;
  sessionId: string;
  email: string;
  name: string;
  role: UserRole;
  canManageUsers: boolean;
}

const SESSION_CACHE_TTL_MS = 5_000;
const sessionCache = new Map<string, { user: AuthenticatedUser; expiresAt: number }>();

export function invalidateSessionCache(sessionId: string): void {
  sessionCache.delete(sessionId);
}

export function invalidateUserSessionsCache(userId: string): void {
  for (const [key, entry] of sessionCache.entries()) {
    if (entry.user.id === userId) {
      sessionCache.delete(key);
    }
  }
}

export async function loadActiveUserSession(
  userId: string,
  sessionId: string,
): Promise<AuthenticatedUser | null> {
  const cached = sessionCache.get(sessionId);
  if (cached && cached.user.id === userId && cached.expiresAt > Date.now()) {
    return cached.user;
  }

  const now = new Date();
  const rows = await db
    .select({
      userId: users.id,
      email: users.email,
      name: users.name,
      role: users.role,
      canManageUsers: users.canManageUsers,
      isActive: users.isActive,
      sessionId: sessions.id,
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(
      and(
        eq(sessions.id, sessionId),
        eq(sessions.userId, userId),
        isNull(sessions.revokedAt),
        gt(sessions.expiresAt, now),
        eq(users.isActive, true),
      ),
    )
    .limit(1);

  const row = rows[0];
  if (!row) {
    sessionCache.delete(sessionId);
    return null;
  }

  const user: AuthenticatedUser = {
    id: row.userId,
    sessionId: row.sessionId,
    email: row.email,
    name: row.name,
    role: row.role,
    canManageUsers: row.canManageUsers,
  };

  // Bound cache size cleanly under high concurrency
  if (sessionCache.size > 5000) {
    sessionCache.clear();
  }
  sessionCache.set(sessionId, { user, expiresAt: Date.now() + SESSION_CACHE_TTL_MS });
  return user;
}

export async function isTeacherAssigned(courseId: string, teacherId: string): Promise<boolean> {
  const rows = await db
    .select({ courseId: courseTeachers.courseId })
    .from(courseTeachers)
    .where(and(eq(courseTeachers.courseId, courseId), eq(courseTeachers.teacherId, teacherId)))
    .limit(1);
  return rows.length > 0;
}

export async function isStudentAssigned(courseId: string, studentId: string): Promise<boolean> {
  const rows = await db
    .select({ courseId: courseStudents.courseId })
    .from(courseStudents)
    .where(and(eq(courseStudents.courseId, courseId), eq(courseStudents.studentId, studentId)))
    .limit(1);
  return rows.length > 0;
}

export async function canManageCourse(
  user: AuthenticatedUser,
  courseId: string,
): Promise<boolean> {
  if (user.role === 'admin') return true;
  if (user.role === 'teacher') {
    const key = `manage:${user.id}:${courseId}`;
    const cached = courseAccessCache.get(key);
    if (cached !== undefined) return cached;
    const allowed = await isTeacherAssigned(courseId, user.id);
    courseAccessCache.set(key, allowed);
    return allowed;
  }
  return false;
}

export async function canAccessCourse(
  user: AuthenticatedUser,
  courseId: string,
): Promise<boolean> {
  if (user.role === 'admin') return true;
  const key = `access:${user.role}:${user.id}:${courseId}`;
  const cached = courseAccessCache.get(key);
  if (cached !== undefined) return cached;

  if (user.role === 'teacher') {
    const allowed = await isTeacherAssigned(courseId, user.id);
    courseAccessCache.set(key, allowed);
    return allowed;
  }

  const courseRows = await db
    .select({ isPublished: courses.isPublished })
    .from(courses)
    .where(eq(courses.id, courseId))
    .limit(1);
  if (!courseRows[0]?.isPublished) {
    courseAccessCache.set(key, false);
    return false;
  }
  const allowed = await isStudentAssigned(courseId, user.id);
  courseAccessCache.set(key, allowed);
  return allowed;
}

export async function canAccessMaterial(
  user: AuthenticatedUser,
  material: typeof materials.$inferSelect,
): Promise<boolean> {
  if (user.role === 'student' && !material.isAccessible) {
    return false;
  }
  return canAccessCourse(user, material.courseId);
}
