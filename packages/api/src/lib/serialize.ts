import type { Context } from 'hono';
import { z } from 'zod';
import type {
  courseQuestions,
  courseReviews,
  courses,
  courseSections,
  lessonNotes,
  lessonProgress,
  materials,
  platformSettings,
  users,
} from '@lms/db';
import {
  AppError,
  type Course,
  type CourseQuestion,
  type CourseReview,
  type CourseSection,
  type LessonNote,
  type LessonProgress,
  type Material,
  type PlatformSettings,
  type UserSummary,
} from '@lms/shared';

const UuidSchema = z.string().uuid();

export function requireUuidParam(c: Context, name: string): string {
  const parsed = UuidSchema.safeParse(c.req.param(name));
  if (!parsed.success) {
    throw new AppError('BAD_REQUEST', `Invalid ${name} parameter`, 400);
  }
  return parsed.data;
}

type UserRow = typeof users.$inferSelect;
type CourseRow = typeof courses.$inferSelect;
type SectionRow = typeof courseSections.$inferSelect;
type MaterialRow = typeof materials.$inferSelect;
type ProgressRow = typeof lessonProgress.$inferSelect;
type NoteRow = typeof lessonNotes.$inferSelect;
type QuestionRow = typeof courseQuestions.$inferSelect;
type ReviewRow = typeof courseReviews.$inferSelect;
type SettingsRow = typeof platformSettings.$inferSelect;

export function toUserSummary(row: UserRow): UserSummary {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    canManageUsers: row.canManageUsers,
    isActive: row.isActive,
    googleLinked: Boolean(row.googleId),
    avatarUrl: row.avatarUrl ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

export function toCourse(
  row: CourseRow,
  counts?: {
    teacherCount?: number;
    studentCount?: number;
    materialCount?: number;
    totalDurationSeconds?: number;
    averageRating?: number;
    reviewCount?: number;
  },
): Course {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    category: row.category,
    level: row.level,
    language: row.language,
    learningOutcomes: row.learningOutcomes ?? [],
    requirements: row.requirements ?? [],
    instructorBio: row.instructorBio,
    thumbnailUrl: row.thumbnailKey
      ? `/api/courses/${row.id}/thumbnail?v=${row.updatedAt.getTime()}`
      : null,
    isPublished: row.isPublished,
    createdBy: row.createdBy,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    ...counts,
  };
}

/**
 * Combines seeded baseline ratings with live student reviews into a weighted average.
 */
export function computeCourseRating(
  baseRating: number,
  baseReviewCount: number,
  realAvgRating: number,
  realReviewCount: number,
): { averageRating: number; reviewCount: number } {
  const totalCount = baseReviewCount + realReviewCount;
  if (totalCount <= 0) {
    return { averageRating: 0, reviewCount: 0 };
  }
  const weightedSum = baseRating * baseReviewCount + realAvgRating * realReviewCount;
  return {
    averageRating: Number((weightedSum / totalCount).toFixed(1)),
    reviewCount: totalCount,
  };
}

export function toSection(row: SectionRow): CourseSection {
  return {
    id: row.id,
    courseId: row.courseId,
    title: row.title,
    sortOrder: row.sortOrder,
    createdAt: row.createdAt.toISOString(),
  };
}

export function toMaterial(row: MaterialRow): Material {
  return {
    id: row.id,
    courseId: row.courseId,
    sectionId: row.sectionId ?? null,
    parentMaterialId: row.parentMaterialId ?? null,
    title: row.title,
    description: row.description,
    kind: row.kind,
    fileName: row.fileName,
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes,
    durationSeconds: row.durationSeconds,
    sortOrder: row.sortOrder,
    viewEnabled: row.kind === 'video' ? true : row.viewEnabled,
    downloadEnabled: row.kind === 'video' ? false : row.downloadEnabled,
    isAccessible: row.isAccessible,
    noteContent: row.noteContent,
    uploadedBy: row.uploadedBy,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toLessonProgress(row: ProgressRow): LessonProgress {
  return {
    materialId: row.materialId,
    completed: row.completed,
    lastPositionSeconds: row.lastPositionSeconds,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toLessonNote(row: NoteRow): LessonNote {
  return {
    id: row.id,
    materialId: row.materialId,
    timestampSeconds: row.timestampSeconds,
    content: row.content,
    createdAt: row.createdAt.toISOString(),
  };
}

export function toCourseQuestion(
  row: QuestionRow,
  author: { name: string; role: UserSummary['role'] },
): CourseQuestion {
  return {
    id: row.id,
    courseId: row.courseId,
    materialId: row.materialId ?? null,
    userId: row.userId,
    authorName: author.name,
    authorRole: author.role,
    parentId: row.parentId ?? null,
    content: row.content,
    createdAt: row.createdAt.toISOString(),
  };
}

export function toCourseReview(
  row: ReviewRow,
  authorName: string,
  authorAvatarUrl?: string | null,
): CourseReview {
  return {
    id: row.id,
    courseId: row.courseId,
    userId: row.userId,
    authorName,
    authorAvatarUrl: authorAvatarUrl ?? null,
    rating: row.rating,
    comment: row.comment,
    createdAt: row.createdAt.toISOString(),
  };
}

export function toPlatformSettings(row: SettingsRow): PlatformSettings {
  return {
    siteName: row.siteName,
    allowTeacherDownloadToggle: row.allowTeacherDownloadToggle,
    sessionTtlMinutes: row.sessionTtlMinutes,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function parseJsonBody<T extends z.ZodTypeAny>(
  c: Context,
  schema: T,
): Promise<z.infer<T>> {
  let raw: unknown;
  try {
    raw = await c.req.json();
  } catch {
    throw new AppError('BAD_REQUEST', 'Invalid JSON body', 400);
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    throw new AppError('BAD_REQUEST', 'Validation failed', 400, parsed.error.flatten());
  }
  return parsed.data;
}
