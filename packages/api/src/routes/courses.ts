import { and, asc, desc, eq, ilike, inArray, or, sql, type SQL } from 'drizzle-orm';
import { Hono } from 'hono';
import {
  courseQuestions,
  courseReviews,
  courses,
  courseSections,
  courseStudents,
  courseTeachers,
  db,
  lessonNotes,
  lessonProgress,
  materials,
  users,
} from '@lms/db';
import {
  AppError,
  AssignUsersSchema,
  CreateCourseSchema,
  CreateQuestionSchema,
  CreateSectionSchema,
  UpdateCourseSchema,
  UpsertReviewSchema,
} from '@lms/shared';
import { canAccessCourse, canManageCourse, invalidateCourseAccessCache } from '../lib/access.js';
import { MemoryCache } from '../lib/cache.js';
import {
  computeCourseRating,
  parseJsonBody,
  requireUuidParam,
  toCourse,
  toCourseQuestion,
  toCourseReview,
  toLessonNote,
  toLessonProgress,
  toMaterial,
  toSection,
  toUserSummary,
} from '../lib/serialize.js';
import { openStoredFileStream, removeStoredFile, saveUploadedFile } from '../lib/storage.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const coursesListCache = new MemoryCache<{
  courses: ReturnType<typeof toCourse>[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}>({ defaultTtlMs: 10_000, maxSize: 1000 });

const publicCoursesCache = new MemoryCache<{
  courses: ReturnType<typeof toCourse>[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  categories: string[];
}>({
  defaultTtlMs: 15_000,
  maxSize: 100,
});

export const coursesRouter = new Hono();

coursesRouter.get('/public', async (c) => {
  const qParam = c.req.query('q')?.trim() ?? '';
  const categoryParam = c.req.query('category')?.trim() ?? '';
  const levelParam = c.req.query('level')?.trim() ?? '';
  const languageParam = c.req.query('language')?.trim() ?? '';
  const sortParam = c.req.query('sort')?.trim() ?? 'relevant';
  const rawPage = c.req.query('page');
  const rawPageSize = c.req.query('pageSize');
  const hasPagination = rawPage !== undefined || rawPageSize !== undefined;
  const page = Math.max(1, Number.parseInt(rawPage ?? '1', 10) || 1);
  const pageSize = hasPagination
    ? Math.min(48, Math.max(1, Number.parseInt(rawPageSize ?? '12', 10) || 12))
    : 100;

  const cacheKey = `public:${qParam.toLowerCase()}:${categoryParam.toLowerCase()}:${levelParam.toLowerCase()}:${languageParam.toLowerCase()}:${sortParam}:${page}:${pageSize}`;
  const cached = publicCoursesCache.get(cacheKey);
  if (cached) {
    return c.json(cached);
  }

  const conditions: SQL[] = [eq(courses.isPublished, true)];
  if (categoryParam && categoryParam.toLowerCase() !== 'all') {
    conditions.push(eq(courses.category, categoryParam));
  }
  if (levelParam && levelParam.toLowerCase() !== 'all') {
    conditions.push(eq(courses.level, levelParam));
  }
  if (languageParam && languageParam.toLowerCase() !== 'all') {
    conditions.push(eq(courses.language, languageParam));
  }
  if (qParam) {
    const pattern = `%${qParam}%`;
    const searchCond = or(
      ilike(courses.title, pattern),
      ilike(courses.description, pattern),
      ilike(courses.category, pattern),
    );
    if (searchCond) conditions.push(searchCond);
  }

  const [{ total }] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(courses)
    .where(and(...conditions));

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, totalPages);

  const orderByClauses: SQL[] = (() => {
    if (sortParam === 'newest') {
      return [desc(courses.createdAt), asc(courses.title)];
    }
    if (sortParam === 'popular') {
      return [
        sql`(coalesce((select count(*) from course_students where course_id = ${courses.id}), 0) + coalesce(${courses.baseReviewCount}, 0) + coalesce((select count(*) from course_reviews where course_id = ${courses.id}), 0)) desc`,
        desc(courses.baseRating),
        desc(courses.createdAt),
      ];
    }
    // 'relevant'
    if (qParam) {
      const prefixPattern = `${qParam}%`;
      const containsPattern = `%${qParam}%`;
      return [
        sql`case when ${ilike(courses.title, prefixPattern)} then 3 when ${ilike(courses.title, containsPattern)} then 2 when ${ilike(courses.category, containsPattern)} then 1 else 0 end desc`,
        desc(courses.baseRating),
        desc(courses.baseReviewCount),
        desc(courses.createdAt),
      ];
    }
    return [desc(courses.baseRating), desc(courses.baseReviewCount), desc(courses.createdAt)];
  })();

  const [rows, catRows, langRows] = await Promise.all([
    db
      .select()
      .from(courses)
      .where(and(...conditions))
      .orderBy(...orderByClauses)
      .limit(pageSize)
      .offset((safePage - 1) * pageSize),
    db
      .selectDistinct({ category: courses.category })
      .from(courses)
      .where(eq(courses.isPublished, true)),
    db
      .selectDistinct({ language: courses.language })
      .from(courses)
      .where(eq(courses.isPublished, true)),
  ]);
  const categories = catRows.map((r) => r.category).filter(Boolean).sort();
  const languages = langRows.map((r) => r.language).filter(Boolean).sort();

  const courseIds = rows.map((r) => r.id);
  const [teacherCounts, studentCounts, materialCounts, videoDurations, reviewStats] =
    courseIds.length > 0
      ? await Promise.all([
          db
            .select({ courseId: courseTeachers.courseId, count: sql<number>`count(*)::int` })
            .from(courseTeachers)
            .where(inArray(courseTeachers.courseId, courseIds))
            .groupBy(courseTeachers.courseId),
          db
            .select({ courseId: courseStudents.courseId, count: sql<number>`count(*)::int` })
            .from(courseStudents)
            .where(inArray(courseStudents.courseId, courseIds))
            .groupBy(courseStudents.courseId),
          db
            .select({ courseId: materials.courseId, count: sql<number>`count(*)::int` })
            .from(materials)
            .where(inArray(materials.courseId, courseIds))
            .groupBy(materials.courseId),
          db
            .select({
              courseId: materials.courseId,
              totalSeconds: sql<number>`coalesce(sum(${materials.durationSeconds}), 0)::int`,
            })
            .from(materials)
            .where(and(inArray(materials.courseId, courseIds), eq(materials.kind, 'video')))
            .groupBy(materials.courseId),
          db
            .select({
              courseId: courseReviews.courseId,
              avgRating: sql<number>`coalesce(avg(${courseReviews.rating}), 0)::float`,
              reviewCount: sql<number>`count(*)::int`,
            })
            .from(courseReviews)
            .where(inArray(courseReviews.courseId, courseIds))
            .groupBy(courseReviews.courseId),
        ])
      : [[], [], [], [], []];

  const tMap = new Map(teacherCounts.map((r) => [r.courseId, r.count]));
  const sMap = new Map(studentCounts.map((r) => [r.courseId, r.count]));
  const mMap = new Map(materialCounts.map((r) => [r.courseId, r.count]));
  const dMap = new Map(videoDurations.map((r) => [r.courseId, r.totalSeconds]));
  const rMap = new Map(reviewStats.map((r) => [r.courseId, r]));

  const payload = {
    courses: rows.map((r) => {
      const rev = rMap.get(r.id);
      return toCourse(r, {
        teacherCount: tMap.get(r.id) ?? 0,
        studentCount: sMap.get(r.id) ?? 0,
        materialCount: mMap.get(r.id) ?? 0,
        totalDurationSeconds: dMap.get(r.id) ?? 0,
        ...computeCourseRating(
          r.baseRating,
          r.baseReviewCount,
          rev?.avgRating ?? 0,
          rev?.reviewCount ?? 0,
        ),
      });
    }),
    total,
    page: safePage,
    pageSize,
    totalPages,
    categories,
    languages,
  };
  publicCoursesCache.set(cacheKey, payload);
  return c.json(payload);
});

coursesRouter.get('/:id/thumbnail', async (c) => {
  const courseId = requireUuidParam(c, 'id');
  const rows = await db
    .select({ thumbnailKey: courses.thumbnailKey })
    .from(courses)
    .where(eq(courses.id, courseId))
    .limit(1);
  const key = rows[0]?.thumbnailKey;
  if (!key) {
    throw new AppError('NOT_FOUND', 'Course thumbnail not found', 404);
  }
  const lower = key.toLowerCase();
  const contentType = lower.endsWith('.png')
    ? 'image/png'
    : lower.endsWith('.webp')
      ? 'image/webp'
      : lower.endsWith('.gif')
        ? 'image/gif'
        : 'image/jpeg';
  const stream = await openStoredFileStream(key);
  return new Response(stream, {
    status: 200,
    headers: {
      'Content-Type': contentType,
      'Cache-Control': 'public, max-age=300',
    },
  });
});

coursesRouter.use('*', requireAuth);

coursesRouter.get('/', async (c) => {
  const user = c.get('user');
  const qParam = c.req.query('q')?.trim() ?? '';
  const pageParam = Number.parseInt(c.req.query('page') ?? '1', 10);
  const pageSizeParam = Number.parseInt(c.req.query('pageSize') ?? '20', 10);

  const page = Number.isFinite(pageParam) && pageParam > 0 ? pageParam : 1;
  const pageSize =
    Number.isFinite(pageSizeParam) && pageSizeParam > 0 ? Math.min(pageSizeParam, 100) : 20;

  const listCacheKey = `${user.role}:${user.id}:${qParam}:${page}:${pageSize}`;
  const cachedList = coursesListCache.get(listCacheKey);
  if (cachedList) {
    return c.json(cachedList);
  }

  const searchCond = qParam
    ? or(ilike(courses.title, `%${qParam}%`), ilike(courses.description, `%${qParam}%`))
    : undefined;

  let courseRows: Array<typeof courses.$inferSelect> = [];
  let total = 0;

  if (user.role === 'admin') {
    const [rows, countRows] = await Promise.all([
      db
        .select()
        .from(courses)
        .where(searchCond)
        .orderBy(desc(courses.createdAt))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(courses)
        .where(searchCond),
    ]);
    courseRows = rows;
    total = countRows[0]?.count ?? 0;
  } else if (user.role === 'teacher') {
    const conditions: SQL[] = [eq(courseTeachers.teacherId, user.id)];
    if (searchCond) conditions.push(searchCond);
    const whereClause = and(...conditions);

    const [rows, countRows] = await Promise.all([
      db
        .select({ course: courses })
        .from(courses)
        .innerJoin(courseTeachers, eq(courseTeachers.courseId, courses.id))
        .where(whereClause)
        .orderBy(desc(courses.createdAt))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(courses)
        .innerJoin(courseTeachers, eq(courseTeachers.courseId, courses.id))
        .where(whereClause),
    ]);
    courseRows = rows.map((r) => r.course);
    total = countRows[0]?.count ?? 0;
  } else {
    const conditions: SQL[] = [
      eq(courseStudents.studentId, user.id),
      eq(courses.isPublished, true),
    ];
    if (searchCond) conditions.push(searchCond);
    const whereClause = and(...conditions);

    const [rows, countRows] = await Promise.all([
      db
        .select({ course: courses })
        .from(courses)
        .innerJoin(courseStudents, eq(courseStudents.courseId, courses.id))
        .where(whereClause)
        .orderBy(desc(courses.createdAt))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(courses)
        .innerJoin(courseStudents, eq(courseStudents.courseId, courses.id))
        .where(whereClause),
    ]);
    courseRows = rows.map((r) => r.course);
    total = countRows[0]?.count ?? 0;
  }

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  if (courseRows.length === 0) {
    const emptyPayload = { courses: [], total, page, pageSize, totalPages };
    coursesListCache.set(listCacheKey, emptyPayload);
    return c.json(emptyPayload);
  }

  const courseIds = courseRows.map((row) => row.id);
  const [teacherCounts, studentCounts, materialCounts] = await Promise.all([
    db
      .select({ courseId: courseTeachers.courseId, count: sql<number>`count(*)::int` })
      .from(courseTeachers)
      .where(inArray(courseTeachers.courseId, courseIds))
      .groupBy(courseTeachers.courseId),
    db
      .select({ courseId: courseStudents.courseId, count: sql<number>`count(*)::int` })
      .from(courseStudents)
      .where(inArray(courseStudents.courseId, courseIds))
      .groupBy(courseStudents.courseId),
    db
      .select({ courseId: materials.courseId, count: sql<number>`count(*)::int` })
      .from(materials)
      .where(inArray(materials.courseId, courseIds))
      .groupBy(materials.courseId),
  ]);

  const tMap = new Map(teacherCounts.map((r) => [r.courseId, r.count]));
  const sMap = new Map(studentCounts.map((r) => [r.courseId, r.count]));
  const mMap = new Map(materialCounts.map((r) => [r.courseId, r.count]));

  const payload = {
    courses: courseRows.map((row) =>
      toCourse(row, {
        teacherCount: tMap.get(row.id) ?? 0,
        studentCount: sMap.get(row.id) ?? 0,
        materialCount: mMap.get(row.id) ?? 0,
      }),
    ),
    total,
    page,
    pageSize,
    totalPages,
  };
  coursesListCache.set(listCacheKey, payload);
  return c.json(payload);
});

coursesRouter.post('/', requireRole('admin', 'teacher'), async (c) => {
  const user = c.get('user');
  const input = await parseJsonBody(c, CreateCourseSchema);

  const [created] = await db
    .insert(courses)
    .values({
      title: input.title,
      description: input.description,
      category: input.category,
      level: input.level,
      language: input.language,
      learningOutcomes: input.learningOutcomes,
      requirements: input.requirements,
      instructorBio: input.instructorBio,
      isPublished: input.isPublished,
      createdBy: user.id,
    })
    .returning();

  let teacherCount = 0;
  if (user.role === 'teacher') {
    await db
      .insert(courseTeachers)
      .values({ courseId: created.id, teacherId: user.id })
      .onConflictDoNothing();
    teacherCount = 1;
  }

  coursesListCache.clear();
  publicCoursesCache.clear();
  return c.json(
    { course: toCourse(created, { teacherCount, studentCount: 0, materialCount: 0 }) },
    201,
  );
});

coursesRouter.get('/:id', async (c) => {
  const user = c.get('user');
  const courseId = requireUuidParam(c, 'id');

  const courseRows = await db.select().from(courses).where(eq(courses.id, courseId)).limit(1);
  const course = courseRows[0];
  if (!course) {
    throw new AppError('NOT_FOUND', 'Course not found', 404);
  }

  const allowed = await canAccessCourse(user, courseId);
  if (!allowed && !course.isPublished) {
    throw new AppError('FORBIDDEN', 'You do not have access to this course', 403);
  }

  const teacherRows = await db
    .select({ user: users })
    .from(courseTeachers)
    .innerJoin(users, eq(courseTeachers.teacherId, users.id))
    .where(eq(courseTeachers.courseId, courseId))
    .orderBy(asc(users.name));

  const studentRows =
    user.role === 'student' || !allowed
      ? []
      : await db
          .select({ user: users })
          .from(courseStudents)
          .innerJoin(users, eq(courseStudents.studentId, users.id))
          .where(eq(courseStudents.courseId, courseId))
          .orderBy(asc(users.name));

  const [sectionRows, materialRows, progressRows, reviewRows] = await Promise.all([
    db
      .select()
      .from(courseSections)
      .where(eq(courseSections.courseId, courseId))
      .orderBy(asc(courseSections.sortOrder), asc(courseSections.createdAt)),
    db
      .select()
      .from(materials)
      .where(
        user.role === 'student'
          ? and(eq(materials.courseId, courseId), eq(materials.isAccessible, true))
          : eq(materials.courseId, courseId),
      )
      .orderBy(asc(materials.sortOrder), asc(materials.createdAt)),
    db
      .select()
      .from(lessonProgress)
      .where(and(eq(lessonProgress.courseId, courseId), eq(lessonProgress.userId, user.id))),
    db
      .select({ review: courseReviews, authorName: users.name, authorAvatarUrl: users.avatarUrl })
      .from(courseReviews)
      .innerJoin(users, eq(courseReviews.userId, users.id))
      .where(eq(courseReviews.courseId, courseId))
      .orderBy(desc(courseReviews.createdAt)),
  ]);

  const realReviewCount = reviewRows.length;
  const realAvgRating =
    realReviewCount > 0
      ? reviewRows.reduce((sum, r) => sum + r.review.rating, 0) / realReviewCount
      : 0;

  return c.json({
    course: {
      ...toCourse(course, {
        teacherCount: teacherRows.length,
        studentCount: studentRows.length,
        materialCount: materialRows.length,
        ...computeCourseRating(
          course.baseRating,
          course.baseReviewCount,
          realAvgRating,
          realReviewCount,
        ),
      }),
      isEnrolled: allowed,
      teachers: teacherRows.map((r) => toUserSummary(r.user)),
      students: studentRows.map((r) => toUserSummary(r.user)),
      sections: sectionRows.map(toSection),
      materials: materialRows.map((m) => ({
        ...toMaterial(m),
        noteContent: allowed ? m.noteContent : null,
      })),
      progress: progressRows.map(toLessonProgress),
      reviews: reviewRows.map((r) => toCourseReview(r.review, r.authorName, r.authorAvatarUrl)),
    },
  });
});

coursesRouter.post('/:id/enroll', async (c) => {
  const user = c.get('user');
  const courseId = requireUuidParam(c, 'id');

  if (user.role !== 'student') {
    throw new AppError('FORBIDDEN', 'Only student accounts can enroll in courses', 403);
  }

  const courseRows = await db.select().from(courses).where(eq(courses.id, courseId)).limit(1);
  const course = courseRows[0];
  if (!course) {
    throw new AppError('NOT_FOUND', 'Course not found', 404);
  }
  if (!course.isPublished) {
    throw new AppError('FORBIDDEN', 'This course is not open for enrollment', 403);
  }

  await db
    .insert(courseStudents)
    .values({ courseId, studentId: user.id })
    .onConflictDoNothing();

  coursesListCache.clear();
  publicCoursesCache.clear();
  invalidateCourseAccessCache(courseId);

  return c.json({ ok: true, enrolled: true });
});

coursesRouter.patch('/:id', async (c) => {
  const user = c.get('user');
  const courseId = requireUuidParam(c, 'id');
  if (!(await canManageCourse(user, courseId))) {
    throw new AppError('FORBIDDEN', 'You cannot modify this course', 403);
  }
  const input = await parseJsonBody(c, UpdateCourseSchema);

  const existing = await db.select().from(courses).where(eq(courses.id, courseId)).limit(1);
  if (!existing[0]) {
    throw new AppError('NOT_FOUND', 'Course not found', 404);
  }

  const [updated] = await db
    .update(courses)
    .set({
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.category !== undefined ? { category: input.category } : {}),
      ...(input.level !== undefined ? { level: input.level } : {}),
      ...(input.language !== undefined ? { language: input.language } : {}),
      ...(input.learningOutcomes !== undefined ? { learningOutcomes: input.learningOutcomes } : {}),
      ...(input.requirements !== undefined ? { requirements: input.requirements } : {}),
      ...(input.instructorBio !== undefined ? { instructorBio: input.instructorBio } : {}),
      ...(input.isPublished !== undefined ? { isPublished: input.isPublished } : {}),
      updatedAt: new Date(),
    })
    .where(eq(courses.id, courseId))
    .returning();

  coursesListCache.clear();
  publicCoursesCache.clear();
  invalidateCourseAccessCache(courseId);
  return c.json({ course: toCourse(updated) });
});

coursesRouter.delete('/:id', async (c) => {
  const user = c.get('user');
  const courseId = requireUuidParam(c, 'id');
  if (!(await canManageCourse(user, courseId))) {
    throw new AppError('FORBIDDEN', 'You cannot delete this course', 403);
  }
  const existing = await db.select().from(courses).where(eq(courses.id, courseId)).limit(1);
  if (!existing[0]) {
    throw new AppError('NOT_FOUND', 'Course not found', 404);
  }

  const courseMaterials = await db
    .select({ storageKey: materials.storageKey })
    .from(materials)
    .where(eq(materials.courseId, courseId));

  await db.delete(courses).where(eq(courses.id, courseId));

  coursesListCache.clear();
  publicCoursesCache.clear();
  invalidateCourseAccessCache(courseId);
  await Promise.all([
    removeStoredFile(existing[0].thumbnailKey),
    ...courseMaterials.map((m) => removeStoredFile(m.storageKey)),
  ]);
  return c.json({ ok: true });
});

coursesRouter.post('/:id/thumbnail', async (c) => {
  const user = c.get('user');
  const courseId = requireUuidParam(c, 'id');
  if (!(await canManageCourse(user, courseId))) {
    throw new AppError('FORBIDDEN', 'You cannot update this course thumbnail', 403);
  }

  const existing = await db.select().from(courses).where(eq(courses.id, courseId)).limit(1);
  if (!existing[0]) {
    throw new AppError('NOT_FOUND', 'Course not found', 404);
  }

  const formData = await c.req.formData();
  const fileEntry = formData.get('file');
  const file = fileEntry instanceof File && fileEntry.size > 0 ? fileEntry : null;
  if (!file || !file.type.startsWith('image/')) {
    throw new AppError('BAD_REQUEST', 'A valid image file is required for the thumbnail', 400);
  }

  const stored = await saveUploadedFile(file);
  const [updated] = await db
    .update(courses)
    .set({
      thumbnailKey: stored.storageKey,
      updatedAt: new Date(),
    })
    .where(eq(courses.id, courseId))
    .returning();

  if (existing[0].thumbnailKey && existing[0].thumbnailKey !== stored.storageKey) {
    await removeStoredFile(existing[0].thumbnailKey);
  }

  coursesListCache.clear();
  publicCoursesCache.clear();
  return c.json({ course: toCourse(updated) });
});

coursesRouter.post('/:id/sections', async (c) => {
  const user = c.get('user');
  const courseId = requireUuidParam(c, 'id');
  if (!(await canManageCourse(user, courseId))) {
    throw new AppError('FORBIDDEN', 'Only assigned teachers or admins can add sections', 403);
  }
  const courseRows = await db
    .select({ id: courses.id })
    .from(courses)
    .where(eq(courses.id, courseId))
    .limit(1);
  if (!courseRows[0]) {
    throw new AppError('NOT_FOUND', 'Course not found', 404);
  }
  const input = await parseJsonBody(c, CreateSectionSchema);
  const [created] = await db
    .insert(courseSections)
    .values({
      courseId,
      title: input.title,
      sortOrder: input.sortOrder,
    })
    .returning();
  return c.json({ section: toSection(created) }, 201);
});

coursesRouter.delete('/sections/:sectionId', async (c) => {
  const user = c.get('user');
  const sectionId = requireUuidParam(c, 'sectionId');
  const rows = await db
    .select()
    .from(courseSections)
    .where(eq(courseSections.id, sectionId))
    .limit(1);
  if (!rows[0]) {
    throw new AppError('NOT_FOUND', 'Section not found', 404);
  }
  if (!(await canManageCourse(user, rows[0].courseId))) {
    throw new AppError('FORBIDDEN', 'Access denied', 403);
  }
  await db.delete(courseSections).where(eq(courseSections.id, sectionId));
  return c.json({ ok: true });
});

coursesRouter.get('/:id/notes', async (c) => {
  const user = c.get('user');
  const courseId = requireUuidParam(c, 'id');
  if (!(await canAccessCourse(user, courseId))) {
    throw new AppError('FORBIDDEN', 'Access denied', 403);
  }
  const rows = await db
    .select()
    .from(lessonNotes)
    .where(and(eq(lessonNotes.courseId, courseId), eq(lessonNotes.userId, user.id)))
    .orderBy(asc(lessonNotes.timestampSeconds), desc(lessonNotes.createdAt));
  return c.json({ notes: rows.map(toLessonNote) });
});

coursesRouter.get('/:id/questions', async (c) => {
  const user = c.get('user');
  const courseId = requireUuidParam(c, 'id');
  if (!(await canAccessCourse(user, courseId))) {
    throw new AppError('FORBIDDEN', 'Access denied', 403);
  }
  const rows = await db
    .select({
      question: courseQuestions,
      authorName: users.name,
      authorRole: users.role,
    })
    .from(courseQuestions)
    .innerJoin(users, eq(courseQuestions.userId, users.id))
    .where(eq(courseQuestions.courseId, courseId))
    .orderBy(desc(courseQuestions.createdAt));

  return c.json({
    questions: rows.map((r) =>
      toCourseQuestion(r.question, { name: r.authorName, role: r.authorRole }),
    ),
  });
});

coursesRouter.post('/:id/questions', async (c) => {
  const user = c.get('user');
  const courseId = requireUuidParam(c, 'id');
  if (!(await canAccessCourse(user, courseId))) {
    throw new AppError('FORBIDDEN', 'Access denied', 403);
  }
  const courseRows = await db
    .select({ id: courses.id })
    .from(courses)
    .where(eq(courses.id, courseId))
    .limit(1);
  if (!courseRows[0]) {
    throw new AppError('NOT_FOUND', 'Course not found', 404);
  }
  const input = await parseJsonBody(c, CreateQuestionSchema);
  if (input.materialId) {
    const matRows = await db
      .select({ id: materials.id })
      .from(materials)
      .where(and(eq(materials.id, input.materialId), eq(materials.courseId, courseId)))
      .limit(1);
    if (!matRows[0]) {
      throw new AppError('BAD_REQUEST', 'Material does not belong to this course', 400);
    }
  }
  if (input.parentId) {
    const parentRows = await db
      .select({ id: courseQuestions.id })
      .from(courseQuestions)
      .where(and(eq(courseQuestions.id, input.parentId), eq(courseQuestions.courseId, courseId)))
      .limit(1);
    if (!parentRows[0]) {
      throw new AppError('BAD_REQUEST', 'Parent question does not belong to this course', 400);
    }
  }
  const [created] = await db
    .insert(courseQuestions)
    .values({
      courseId,
      materialId: input.materialId ?? null,
      parentId: input.parentId ?? null,
      userId: user.id,
      content: input.content,
    })
    .returning();

  return c.json(
    { question: toCourseQuestion(created, { name: user.name, role: user.role }) },
    201,
  );
});

coursesRouter.post('/:id/reviews', async (c) => {
  const user = c.get('user');
  const courseId = requireUuidParam(c, 'id');
  if (!(await canAccessCourse(user, courseId))) {
    throw new AppError('FORBIDDEN', 'Access denied', 403);
  }
  const courseRows = await db
    .select({ id: courses.id })
    .from(courses)
    .where(eq(courses.id, courseId))
    .limit(1);
  if (!courseRows[0]) {
    throw new AppError('NOT_FOUND', 'Course not found', 404);
  }
  const input = await parseJsonBody(c, UpsertReviewSchema);
  const [authorRow] = await db
    .select({ avatarUrl: users.avatarUrl })
    .from(users)
    .where(eq(users.id, user.id))
    .limit(1);

  const [saved] = await db
    .insert(courseReviews)
    .values({
      courseId,
      userId: user.id,
      rating: input.rating,
      comment: input.comment,
    })
    .onConflictDoUpdate({
      target: [courseReviews.courseId, courseReviews.userId],
      set: { rating: input.rating, comment: input.comment },
    })
    .returning();

  publicCoursesCache.clear();
  coursesListCache.clear();

  return c.json({ review: toCourseReview(saved, user.name, authorRow?.avatarUrl) });
});

coursesRouter.put('/:id/assignments', async (c) => {
  const user = c.get('user');
  const courseId = requireUuidParam(c, 'id');
  if (!(await canManageCourse(user, courseId))) {
    throw new AppError('FORBIDDEN', 'You cannot manage assignments for this course', 403);
  }
  const input = await parseJsonBody(c, AssignUsersSchema);

  const existing = await db.select().from(courses).where(eq(courses.id, courseId)).limit(1);
  if (!existing[0]) {
    throw new AppError('NOT_FOUND', 'Course not found', 404);
  }

  const uniqueTeacherIds = input.teacherIds !== undefined ? [...new Set(input.teacherIds)] : undefined;
  const uniqueStudentIds = input.studentIds !== undefined ? [...new Set(input.studentIds)] : undefined;

  if (uniqueTeacherIds && uniqueTeacherIds.length > 0) {
    const teacherRows = await db
      .select({ id: users.id, role: users.role })
      .from(users)
      .where(inArray(users.id, uniqueTeacherIds));
    if (
      teacherRows.length !== uniqueTeacherIds.length ||
      teacherRows.some((r) => r.role !== 'teacher' && r.role !== 'admin')
    ) {
      throw new AppError('BAD_REQUEST', 'One or more selected instructors are invalid', 400);
    }
  }

  if (uniqueStudentIds && uniqueStudentIds.length > 0) {
    const studentRows = await db
      .select({ id: users.id, role: users.role })
      .from(users)
      .where(inArray(users.id, uniqueStudentIds));
    if (
      studentRows.length !== uniqueStudentIds.length ||
      studentRows.some((r) => r.role !== 'student')
    ) {
      throw new AppError('BAD_REQUEST', 'One or more selected students are invalid', 400);
    }
  }

  await db.transaction(async (tx) => {
    if (uniqueTeacherIds !== undefined) {
      await tx.delete(courseTeachers).where(eq(courseTeachers.courseId, courseId));
      if (uniqueTeacherIds.length > 0) {
        await tx
          .insert(courseTeachers)
          .values(uniqueTeacherIds.map((teacherId) => ({ courseId, teacherId })))
          .onConflictDoNothing();
      }
    }

    if (uniqueStudentIds !== undefined) {
      await tx.delete(courseStudents).where(eq(courseStudents.courseId, courseId));
      if (uniqueStudentIds.length > 0) {
        await tx
          .insert(courseStudents)
          .values(uniqueStudentIds.map((studentId) => ({ courseId, studentId })))
          .onConflictDoNothing();
      }
    }
  });

  coursesListCache.clear();
  publicCoursesCache.clear();
  invalidateCourseAccessCache(courseId);
  return c.json({ ok: true });
});
