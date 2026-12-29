import { z } from 'zod';

export const UserRoleSchema = z.enum(['admin', 'teacher', 'student']);
export type UserRole = z.infer<typeof UserRoleSchema>;

export const MaterialKindSchema = z.enum(['video', 'pdf', 'note', 'research', 'other']);
export type MaterialKind = z.infer<typeof MaterialKindSchema>;

export const UserSummarySchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  name: z.string().min(1),
  role: UserRoleSchema,
  canManageUsers: z.boolean(),
  isActive: z.boolean(),
  googleLinked: z.boolean().optional(),
  avatarUrl: z.string().nullable().optional(),
  createdAt: z.string(),
});
export type UserSummary = z.infer<typeof UserSummarySchema>;

export const CreateUserSchema = z.object({
  email: z.string().trim().email(),
  name: z.string().trim().min(2).max(120),
  password: z.string().min(6).max(128),
  role: UserRoleSchema,
  canManageUsers: z.boolean().optional().default(false),
  isActive: z.boolean().optional().default(true),
});
export type CreateUserInput = z.input<typeof CreateUserSchema>;

export const UpdateUserSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  email: z.string().trim().email().optional(),
  password: z.string().min(6).max(128).optional(),
  role: UserRoleSchema.optional(),
  canManageUsers: z.boolean().optional(),
  isActive: z.boolean().optional(),
});
export type UpdateUserInput = z.infer<typeof UpdateUserSchema>;

export const UpdateProfileSchema = z.object({
  name: z.string().trim().min(2).max(120),
});
export type UpdateProfileInput = z.input<typeof UpdateProfileSchema>;

export const LoginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});
export type LoginInput = z.infer<typeof LoginSchema>;

export const RegisterSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email(),
  password: z.string().min(6).max(128),
});
export type RegisterInput = z.infer<typeof RegisterSchema>;

export const AuthResponseSchema = z.object({
  token: z.string(),
  expiresAt: z.string(),
  user: UserSummarySchema,
});
export type AuthResponse = z.infer<typeof AuthResponseSchema>;

export const CourseSchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  description: z.string(),
  category: z.string().default('Engineering'),
  level: z.string().default('Intermediate'),
  language: z.string().default('English'),
  learningOutcomes: z.array(z.string()).default([]),
  requirements: z.array(z.string()).default([]),
  instructorBio: z.string().default(''),
  thumbnailUrl: z.string().nullable().optional(),
  isPublished: z.boolean(),
  createdBy: z.string().uuid().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
  teacherCount: z.number().int().optional(),
  studentCount: z.number().int().optional(),
  materialCount: z.number().int().optional(),
  totalDurationSeconds: z.number().int().optional(),
  averageRating: z.number().optional(),
  reviewCount: z.number().int().optional(),
});
export type Course = z.infer<typeof CourseSchema>;

export const CreateCourseSchema = z.object({
  title: z.string().trim().min(2).max(200),
  description: z.string().trim().max(2000).optional().default(''),
  category: z.string().trim().max(100).optional().default('Engineering'),
  level: z.string().trim().max(60).optional().default('Intermediate'),
  language: z.string().trim().max(60).optional().default('English'),
  learningOutcomes: z.array(z.string().trim().min(1)).max(20).optional().default([]),
  requirements: z.array(z.string().trim().min(1)).max(20).optional().default([]),
  instructorBio: z.string().trim().max(1000).optional().default(''),
  isPublished: z.boolean().optional().default(true),
});
export type CreateCourseInput = z.input<typeof CreateCourseSchema>;

export const UpdateCourseSchema = z.object({
  title: z.string().trim().min(2).max(200).optional(),
  description: z.string().trim().max(2000).optional(),
  category: z.string().trim().max(100).optional(),
  level: z.string().trim().max(60).optional(),
  language: z.string().trim().max(60).optional(),
  learningOutcomes: z.array(z.string().trim().min(1)).max(20).optional(),
  requirements: z.array(z.string().trim().min(1)).max(20).optional(),
  instructorBio: z.string().trim().max(1000).optional(),
  isPublished: z.boolean().optional(),
});
export type UpdateCourseInput = z.infer<typeof UpdateCourseSchema>;

export const AssignUsersSchema = z.object({
  teacherIds: z.array(z.string().uuid()).optional(),
  studentIds: z.array(z.string().uuid()).optional(),
});
export type AssignUsersInput = z.infer<typeof AssignUsersSchema>;

export const MaterialSchema = z.object({
  id: z.string().uuid(),
  courseId: z.string().uuid(),
  sectionId: z.string().uuid().nullable().optional(),
  parentMaterialId: z.string().uuid().nullable().optional(),
  title: z.string(),
  description: z.string(),
  kind: MaterialKindSchema,
  fileName: z.string().nullable(),
  mimeType: z.string().nullable(),
  sizeBytes: z.number().int(),
  durationSeconds: z.number().int().default(0),
  sortOrder: z.number().int().default(0),
  viewEnabled: z.boolean(),
  downloadEnabled: z.boolean(),
  isAccessible: z.boolean(),
  noteContent: z.string().nullable(),
  uploadedBy: z.string().uuid().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Material = z.infer<typeof MaterialSchema>;

export const UpdateMaterialSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  description: z.string().trim().max(2000).optional(),
  sectionId: z.string().uuid().nullable().optional(),
  parentMaterialId: z.string().uuid().nullable().optional(),
  durationSeconds: z.number().int().min(0).optional(),
  sortOrder: z.number().int().min(0).optional(),
  viewEnabled: z.boolean().optional(),
  downloadEnabled: z.boolean().optional(),
  isAccessible: z.boolean().optional(),
  noteContent: z.string().optional(),
});
export type UpdateMaterialInput = z.infer<typeof UpdateMaterialSchema>;

export const CourseSectionSchema = z.object({
  id: z.string().uuid(),
  courseId: z.string().uuid(),
  title: z.string(),
  sortOrder: z.number().int(),
  createdAt: z.string(),
});
export type CourseSection = z.infer<typeof CourseSectionSchema>;

export const CreateSectionSchema = z.object({
  title: z.string().trim().min(1).max(160),
  sortOrder: z.number().int().min(0).optional().default(0),
});
export type CreateSectionInput = z.input<typeof CreateSectionSchema>;

export const LessonProgressSchema = z.object({
  materialId: z.string().uuid(),
  completed: z.boolean(),
  lastPositionSeconds: z.number().int().min(0),
  updatedAt: z.string(),
});
export type LessonProgress = z.infer<typeof LessonProgressSchema>;

export const UpsertProgressSchema = z.object({
  completed: z.boolean().optional(),
  lastPositionSeconds: z.number().int().min(0).optional(),
});
export type UpsertProgressInput = z.infer<typeof UpsertProgressSchema>;

export const LessonNoteSchema = z.object({
  id: z.string().uuid(),
  materialId: z.string().uuid(),
  timestampSeconds: z.number().int().min(0),
  content: z.string(),
  createdAt: z.string(),
});
export type LessonNote = z.infer<typeof LessonNoteSchema>;

export const CreateNoteSchema = z.object({
  timestampSeconds: z.number().int().min(0).default(0),
  content: z.string().trim().min(1).max(2000),
});
export type CreateNoteInput = z.input<typeof CreateNoteSchema>;

export const CourseQuestionSchema = z.object({
  id: z.string().uuid(),
  courseId: z.string().uuid(),
  materialId: z.string().uuid().nullable(),
  userId: z.string().uuid(),
  authorName: z.string(),
  authorRole: UserRoleSchema,
  parentId: z.string().uuid().nullable(),
  content: z.string(),
  createdAt: z.string(),
});
export type CourseQuestion = z.infer<typeof CourseQuestionSchema>;

export const CreateQuestionSchema = z.object({
  materialId: z.string().uuid().nullable().optional(),
  parentId: z.string().uuid().nullable().optional(),
  content: z.string().trim().min(2).max(2000),
});
export type CreateQuestionInput = z.input<typeof CreateQuestionSchema>;

export const CourseReviewSchema = z.object({
  id: z.string().uuid(),
  courseId: z.string().uuid(),
  userId: z.string().uuid(),
  authorName: z.string(),
  authorAvatarUrl: z.string().nullable().optional(),
  rating: z.number().int().min(1).max(5),
  comment: z.string(),
  createdAt: z.string(),
});
export type CourseReview = z.infer<typeof CourseReviewSchema>;

export const UpsertReviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(2000).optional().default(''),
});
export type UpsertReviewInput = z.input<typeof UpsertReviewSchema>;

export const CourseDetailSchema = CourseSchema.extend({
  isEnrolled: z.boolean().optional(),
  teachers: z.array(UserSummarySchema),
  students: z.array(UserSummarySchema),
  sections: z.array(CourseSectionSchema).default([]),
  materials: z.array(MaterialSchema),
  progress: z.array(LessonProgressSchema).default([]),
  reviews: z.array(CourseReviewSchema).default([]),
});
export type CourseDetail = z.infer<typeof CourseDetailSchema>;

export const MediaTokenResponseSchema = z.object({
  streamUrl: z.string(),
  expiresAt: z.string(),
});
export type MediaTokenResponse = z.infer<typeof MediaTokenResponseSchema>;

export const PlatformSettingsSchema = z.object({
  siteName: z.string(),
  allowTeacherDownloadToggle: z.boolean(),
  sessionTtlMinutes: z.number().int().min(5).max(43200),
  updatedAt: z.string(),
});
export type PlatformSettings = z.infer<typeof PlatformSettingsSchema>;

export const UpdatePlatformSettingsSchema = z.object({
  siteName: z.string().trim().min(2).max(120).optional(),
  allowTeacherDownloadToggle: z.boolean().optional(),
  sessionTtlMinutes: z.number().int().min(5).max(43200).optional(),
});
export type UpdatePlatformSettingsInput = z.infer<typeof UpdatePlatformSettingsSchema>;

export const HealthResponseSchema = z.object({
  ok: z.boolean(),
  service: z.string(),
  timestamp: z.string(),
});
export type HealthResponse = z.infer<typeof HealthResponseSchema>;

export const PaginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
export type PaginationQuery = z.infer<typeof PaginationQuerySchema>;
