import { createCipheriv, randomBytes } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { Hono, type Context } from 'hono';
import { z } from 'zod';
import { hashToken, signMediaToken, verifyMediaToken } from '@lms/auth';
import {
  courses,
  courseSections,
  db,
  lessonNotes,
  lessonProgress,
  materials,
  platformSettings,
} from '@lms/db';
import {
  AppError,
  CreateNoteSchema,
  MaterialKindSchema,
  UpdateMaterialSchema,
  UpsertProgressSchema,
} from '@lms/shared';
import {
  canAccessMaterial,
  canManageCourse,
  loadActiveUserSession,
} from '../lib/access.js';
import { ensureHlsPackaged, getHlsPrefix, hasHlsManifest } from '../lib/hls.js';
import {
  parseJsonBody,
  requireUuidParam,
  toLessonNote,
  toLessonProgress,
  toMaterial,
} from '../lib/serialize.js';
import {
  getStorageBuffer,
  getStoredFileSize,
  openStoredFileStream,
  removeStoredFile,
  saveUploadedFile,
} from '../lib/storage.js';
import { requireAuth } from '../middleware/auth.js';

export const materialsRouter = new Hono();

const MAX_VIDEO_CHUNK_BYTES = 1024 * 1024; // 1 MiB chunk cap blocks full-file video downloads

function setNoCacheMediaHeaders(headers: Record<string, string>) {
  headers['Cache-Control'] = 'no-store, no-cache, must-revalidate, private';
  headers['Pragma'] = 'no-cache';
  headers['Expires'] = '0';
  headers['X-Content-Type-Options'] = 'nosniff';
  headers['Cross-Origin-Resource-Policy'] = 'cross-origin';
}

const UUID_SCHEMA = z.string().uuid();

async function assertValidCourseMaterialRefs(
  courseId: string,
  sectionId: string | null | undefined,
  parentMaterialId: string | null | undefined,
  selfMaterialId?: string,
) {
  if (sectionId) {
    if (!UUID_SCHEMA.safeParse(sectionId).success) {
      throw new AppError('BAD_REQUEST', 'Invalid sectionId', 400);
    }
    const secRows = await db
      .select({ id: courseSections.id })
      .from(courseSections)
      .where(and(eq(courseSections.id, sectionId), eq(courseSections.courseId, courseId)))
      .limit(1);
    if (!secRows[0]) {
      throw new AppError('BAD_REQUEST', 'Section does not belong to this course', 400);
    }
  }
  if (parentMaterialId) {
    if (!UUID_SCHEMA.safeParse(parentMaterialId).success || parentMaterialId === selfMaterialId) {
      throw new AppError('BAD_REQUEST', 'Invalid parentMaterialId', 400);
    }
    const parentRows = await db
      .select({ id: materials.id })
      .from(materials)
      .where(and(eq(materials.id, parentMaterialId), eq(materials.courseId, courseId)))
      .limit(1);
    if (!parentRows[0]) {
      throw new AppError('BAD_REQUEST', 'Parent material does not belong to this course', 400);
    }
  }
}

materialsRouter.post('/courses/:courseId/materials', requireAuth, async (c) => {
  const user = c.get('user');
  const courseId = requireUuidParam(c, 'courseId');

  if (!(await canManageCourse(user, courseId))) {
    throw new AppError('FORBIDDEN', 'You cannot upload materials to this course', 403);
  }

  const courseRows = await db.select().from(courses).where(eq(courses.id, courseId)).limit(1);
  if (!courseRows[0]) {
    throw new AppError('NOT_FOUND', 'Course not found', 404);
  }

  const formData = await c.req.formData();
  const title = String(formData.get('title') ?? '').trim();
  const description = String(formData.get('description') ?? '').trim();
  const kindParsed = MaterialKindSchema.safeParse(formData.get('kind'));
  if (!title || !kindParsed.success) {
    throw new AppError('BAD_REQUEST', 'Valid title and material kind are required', 400);
  }
  const kind = kindParsed.data;

  const requestedView = formData.get('viewEnabled');
  const requestedDownload = formData.get('downloadEnabled');
  const viewEnabled = kind === 'video' ? true : requestedView !== 'false';
  const downloadEnabled = kind === 'video' ? false : requestedDownload === 'true';
  if (!viewEnabled && !downloadEnabled) {
    throw new AppError(
      'BAD_REQUEST',
      'At least one of viewEnabled or downloadEnabled must be true.',
      400,
    );
  }

  if (kind !== 'video' && downloadEnabled && user.role !== 'admin') {
    const settingsRows = await db
      .select()
      .from(platformSettings)
      .where(eq(platformSettings.id, 1))
      .limit(1);
    const allowTeacherDownloadToggle = settingsRows[0]?.allowTeacherDownloadToggle ?? false;
    if (!allowTeacherDownloadToggle) {
      throw new AppError('FORBIDDEN', 'Only admins can enable downloads for resources', 403);
    }
  }

  const noteContentRaw = formData.get('noteContent');
  const noteContent = typeof noteContentRaw === 'string' && noteContentRaw.trim() ? noteContentRaw : null;
  const sectionIdRaw = String(formData.get('sectionId') ?? '').trim();
  const sectionId = sectionIdRaw || null;
  const parentMaterialIdRaw = String(formData.get('parentMaterialId') ?? '').trim();
  const parentMaterialId = parentMaterialIdRaw || null;
  await assertValidCourseMaterialRefs(courseId, sectionId, parentMaterialId);
  const durationRaw = Number.parseInt(String(formData.get('durationSeconds') ?? '0'), 10);
  const durationSeconds = Number.isFinite(durationRaw) && durationRaw > 0 ? durationRaw : 0;
  const sortOrderRaw = Number.parseInt(String(formData.get('sortOrder') ?? '0'), 10);
  const sortOrder = Number.isFinite(sortOrderRaw) && sortOrderRaw >= 0 ? sortOrderRaw : 0;
  const fileEntry = formData.get('file');
  const file = fileEntry instanceof File && fileEntry.size > 0 ? fileEntry : null;

  if (kind !== 'note' && !file) {
    throw new AppError('BAD_REQUEST', 'A file upload is required for this resource type', 400);
  }
  if (kind === 'note' && !file && !noteContent) {
    throw new AppError('BAD_REQUEST', 'Note content or file is required', 400);
  }

  let stored: { storageKey: string; fileName: string; mimeType: string; sizeBytes: number } | null =
    null;
  if (file) {
    stored = await saveUploadedFile(file);
  }

  const [created] = await db
    .insert(materials)
    .values({
      courseId,
      sectionId,
      parentMaterialId,
      title,
      description,
      kind,
      fileName: stored?.fileName ?? null,
      mimeType: stored?.mimeType ?? (noteContent ? 'text/plain; charset=utf-8' : null),
      sizeBytes: stored?.sizeBytes ?? (noteContent ? Buffer.byteLength(noteContent, 'utf8') : 0),
      durationSeconds,
      sortOrder,
      storageKey: stored?.storageKey ?? null,
      viewEnabled,
      downloadEnabled,
      isAccessible: true,
      noteContent,
      uploadedBy: user.id,
    })
    .returning();

  if (kind === 'video' && stored?.storageKey) {
    void ensureHlsPackaged(stored.storageKey);
  }

  return c.json({ material: toMaterial(created) }, 201);
});

materialsRouter.patch('/materials/:id', requireAuth, async (c) => {
  const user = c.get('user');
  const materialId = requireUuidParam(c, 'id');
  const input = await parseJsonBody(c, UpdateMaterialSchema);

  const rows = await db.select().from(materials).where(eq(materials.id, materialId)).limit(1);
  const material = rows[0];
  if (!material) {
    throw new AppError('NOT_FOUND', 'Material not found', 404);
  }

  if (!(await canManageCourse(user, material.courseId))) {
    throw new AppError('FORBIDDEN', 'You cannot modify this material', 403);
  }

  const settingsRows = await db
    .select()
    .from(platformSettings)
    .where(eq(platformSettings.id, 1))
    .limit(1);
  const allowTeacherDownloadToggle = settingsRows[0]?.allowTeacherDownloadToggle ?? false;

  const updates: Partial<typeof materials.$inferInsert> = {
    updatedAt: new Date(),
  };

  await assertValidCourseMaterialRefs(
    material.courseId,
    input.sectionId,
    input.parentMaterialId,
    materialId,
  );

  if (input.title !== undefined) updates.title = input.title;
  if (input.description !== undefined) updates.description = input.description;
  if (input.sectionId !== undefined) updates.sectionId = input.sectionId;
  if (input.parentMaterialId !== undefined) updates.parentMaterialId = input.parentMaterialId;
  if (input.durationSeconds !== undefined) updates.durationSeconds = input.durationSeconds;
  if (input.sortOrder !== undefined) updates.sortOrder = input.sortOrder;
  if (input.noteContent !== undefined) {
    updates.noteContent = input.noteContent;
    if (!material.storageKey) {
      updates.sizeBytes = Buffer.byteLength(input.noteContent, 'utf8');
    }
  }

  if (input.viewEnabled !== undefined || input.downloadEnabled !== undefined) {
    if (material.kind === 'video') {
      throw new AppError('FORBIDDEN', 'Videos are streaming-only and cannot be downloadable', 403);
    }
    if (user.role !== 'admin' && !allowTeacherDownloadToggle) {
      throw new AppError('FORBIDDEN', 'Only admins can change download permissions', 403);
    }
    const nextView = input.viewEnabled ?? material.viewEnabled;
    const nextDownload = input.downloadEnabled ?? material.downloadEnabled;
    if (!nextView && !nextDownload) {
      throw new AppError(
        'BAD_REQUEST',
        'At least one of viewEnabled or downloadEnabled must be true.',
        400,
      );
    }
    updates.viewEnabled = nextView;
    updates.downloadEnabled = nextDownload;
  }

  if (input.isAccessible !== undefined) {
    if (user.role !== 'admin') {
      throw new AppError('FORBIDDEN', 'Only admins can change material availability', 403);
    }
    updates.isAccessible = input.isAccessible;
  }

  const [updated] = await db
    .update(materials)
    .set(updates)
    .where(eq(materials.id, materialId))
    .returning();

  return c.json({ material: toMaterial(updated) });
});

materialsRouter.delete('/materials/:id', requireAuth, async (c) => {
  const user = c.get('user');
  const materialId = requireUuidParam(c, 'id');

  const rows = await db.select().from(materials).where(eq(materials.id, materialId)).limit(1);
  const material = rows[0];
  if (!material) {
    throw new AppError('NOT_FOUND', 'Material not found', 404);
  }

  if (!(await canManageCourse(user, material.courseId))) {
    throw new AppError('FORBIDDEN', 'You cannot delete this material', 403);
  }

  await db.delete(materials).where(eq(materials.id, materialId));
  await removeStoredFile(material.storageKey);

  return c.json({ ok: true });
});

materialsRouter.post('/materials/:id/stream-token', requireAuth, async (c) => {
  const user = c.get('user');
  const materialId = requireUuidParam(c, 'id');

  const rows = await db.select().from(materials).where(eq(materials.id, materialId)).limit(1);
  const material = rows[0];
  if (!material) {
    throw new AppError('NOT_FOUND', 'Material not found', 404);
  }

  if (!(await canAccessMaterial(user, material))) {
    throw new AppError('FORBIDDEN', 'Access denied to this material', 403);
  }
  if (!material.viewEnabled && user.role === 'student') {
    throw new AppError('FORBIDDEN', 'View permission is disabled for this resource', 403);
  }
  if (!material.storageKey) {
    throw new AppError('BAD_REQUEST', 'This note does not have a binary file stream', 400);
  }

  const uaHash = hashToken(c.req.header('user-agent') ?? '');
  const { token, expiresAt } = await signMediaToken(
    {
      sub: user.id,
      sessionId: user.sessionId,
      materialId: material.id,
      mode: 'stream',
      uaHash,
    },
    600,
  );

  if (material.kind === 'video') {
    const hlsReady = await ensureHlsPackaged(material.storageKey);
    if (hlsReady) {
      return c.json({
        streamUrl: `/api/materials/${material.id}/hls/index.m3u8?token=${encodeURIComponent(token)}`,
        expiresAt: expiresAt.toISOString(),
      });
    }
  }

  return c.json({
    streamUrl: `/api/materials/${material.id}/stream?token=${encodeURIComponent(token)}`,
    expiresAt: expiresAt.toISOString(),
  });
});

async function authorizeStreamRequest(c: Context, materialId: string, isKeyRequest = false) {
  const secFetchDest = c.req.header('sec-fetch-dest');
  const secFetchMode = c.req.header('sec-fetch-mode');
  const acceptHeader = c.req.header('accept') ?? '';
  if (
    secFetchDest === 'document' ||
    secFetchMode === 'navigate' ||
    acceptHeader.includes('text/html') ||
    (isKeyRequest && secFetchDest && secFetchDest !== 'empty')
  ) {
    throw new AppError('FORBIDDEN', 'Direct browser access is disabled', 403);
  }

  const token = c.req.query('token');
  if (!token) {
    throw new AppError('UNAUTHORIZED', 'Missing stream token', 401);
  }

  let claims;
  try {
    claims = await verifyMediaToken(token);
  } catch {
    throw new AppError('UNAUTHORIZED', 'Invalid or expired stream token', 401);
  }

  if (claims.materialId !== materialId || claims.mode !== 'stream') {
    throw new AppError('FORBIDDEN', 'Token mismatch', 403);
  }

  const currentUaHash = hashToken(c.req.header('user-agent') ?? '');
  if (claims.uaHash && claims.uaHash !== currentUaHash) {
    throw new AppError('FORBIDDEN', 'Stream token bound to another client', 403);
  }

  const activeUser = await loadActiveUserSession(claims.sub, claims.sessionId);
  if (!activeUser) {
    throw new AppError('UNAUTHORIZED', 'Session expired or logged out', 401);
  }

  const rows = await db.select().from(materials).where(eq(materials.id, materialId)).limit(1);
  const material = rows[0];
  if (!material || !material.storageKey) {
    throw new AppError('NOT_FOUND', 'Material not found', 404);
  }

  if (!(await canAccessMaterial(activeUser, material))) {
    throw new AppError('FORBIDDEN', 'Access denied to this material', 403);
  }
  if (!material.viewEnabled && activeUser.role === 'student') {
    throw new AppError('FORBIDDEN', 'View permission is disabled for this resource', 403);
  }

  return { token, material, storageKey: material.storageKey };
}

materialsRouter.get('/materials/:id/hls/index.m3u8', async (c) => {
  const materialId = requireUuidParam(c, 'id');
  const { token, storageKey } = await authorizeStreamRequest(c, materialId);
  const prefix = getHlsPrefix(storageKey);

  const rawPlaylist = (await getStorageBuffer(`${prefix}/index.m3u8`)).toString('utf8');
  const encodedToken = encodeURIComponent(token);
  const rewritten = rawPlaylist
    .replace(
      '__KEY_URI__',
      `/api/materials/${materialId}/hls/key?token=${encodedToken}`,
    )
    .split('\n')
    .map((line) => {
      const trimmed = line.trim();
      if (/^seg_\d+\.ts$/.test(trimmed)) {
        return `/api/materials/${materialId}/hls/${trimmed}?token=${encodedToken}`;
      }
      return line;
    })
    .join('\n');

  const headers: Record<string, string> = {
    'Content-Type': 'application/vnd.apple.mpegurl',
    'Content-Disposition': 'inline',
  };
  setNoCacheMediaHeaders(headers);
  return new Response(rewritten, { status: 200, headers });
});

materialsRouter.get('/materials/:id/hls/key', async (c) => {
  const materialId = requireUuidParam(c, 'id');
  const { storageKey } = await authorizeStreamRequest(c, materialId, true);
  const prefix = getHlsPrefix(storageKey);
  const keyBuf = await getStorageBuffer(`${prefix}/enc.key`);

  const headers: Record<string, string> = {
    'Content-Type': 'application/octet-stream',
    'Content-Length': String(keyBuf.byteLength),
  };
  setNoCacheMediaHeaders(headers);
  return new Response(new Uint8Array(keyBuf), { status: 200, headers });
});

materialsRouter.get('/materials/:id/hls/:segment', async (c) => {
  const materialId = requireUuidParam(c, 'id');
  const segment = c.req.param('segment') ?? '';
  if (!/^seg_\d+\.ts$/.test(segment)) {
    throw new AppError('BAD_REQUEST', 'Invalid segment name', 400);
  }
  const { storageKey } = await authorizeStreamRequest(c, materialId);
  const prefix = getHlsPrefix(storageKey);
  const segmentKey = `${prefix}/${segment}`;

  const [size, stream] = await Promise.all([
    getStoredFileSize(segmentKey),
    openStoredFileStream(segmentKey),
  ]);
  const headers: Record<string, string> = {
    'Content-Type': 'video/mp2t',
    'Content-Length': String(size),
    'Content-Disposition': 'inline',
  };
  setNoCacheMediaHeaders(headers);
  return new Response(stream, { status: 200, headers });
});

materialsRouter.get('/materials/:id/stream', async (c) => {
  const secFetchDest = c.req.header('sec-fetch-dest');
  const secFetchMode = c.req.header('sec-fetch-mode');
  const acceptHeader = c.req.header('accept') ?? '';
  if (
    secFetchDest === 'document' ||
    secFetchMode === 'navigate' ||
    acceptHeader.includes('text/html')
  ) {
    throw new AppError('FORBIDDEN', 'Direct browser access is disabled', 403);
  }

  const materialId = requireUuidParam(c, 'id');
  const token = c.req.query('token');
  if (!token) {
    throw new AppError('UNAUTHORIZED', 'Missing stream token', 401);
  }

  let claims;
  try {
    claims = await verifyMediaToken(token);
  } catch {
    throw new AppError('UNAUTHORIZED', 'Invalid or expired stream token', 401);
  }

  if (claims.materialId !== materialId || claims.mode !== 'stream') {
    throw new AppError('FORBIDDEN', 'Token mismatch', 403);
  }

  const currentUaHash = hashToken(c.req.header('user-agent') ?? '');
  if (claims.uaHash && claims.uaHash !== currentUaHash) {
    throw new AppError('FORBIDDEN', 'Stream token bound to another client', 403);
  }

  const activeUser = await loadActiveUserSession(claims.sub, claims.sessionId);
  if (!activeUser) {
    throw new AppError('UNAUTHORIZED', 'Session expired or logged out', 401);
  }

  const rows = await db.select().from(materials).where(eq(materials.id, materialId)).limit(1);
  const material = rows[0];
  if (!material || !material.storageKey) {
    throw new AppError('NOT_FOUND', 'Material not found', 404);
  }

  if (!(await canAccessMaterial(activeUser, material))) {
    throw new AppError('FORBIDDEN', 'Access denied to this material', 403);
  }
  if (!material.viewEnabled && activeUser.role === 'student') {
    throw new AppError('FORBIDDEN', 'View permission is disabled for this resource', 403);
  }
  if (material.kind === 'video' && (await hasHlsManifest(material.storageKey))) {
    throw new AppError('FORBIDDEN', 'Encrypted video must be streamed via HLS', 403);
  }

  const totalSize = await getStoredFileSize(material.storageKey);
  const mimeType = material.mimeType ?? 'application/octet-stream';
  const rangeHeader = c.req.header('Range');

  const headers: Record<string, string> = {
    'Content-Type': mimeType,
    'Accept-Ranges': 'bytes',
    'Content-Disposition': 'inline',
  };
  setNoCacheMediaHeaders(headers);

  if (totalSize > 0 && (rangeHeader || material.kind === 'video')) {
    let start = 0;
    let requestedEnd = totalSize - 1;

    if (rangeHeader) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
      if (!match) {
        return c.body(null, 416, { 'Content-Range': `bytes */${totalSize}` });
      }
      const [, startStr, endStr] = match;
      if (!startStr && !endStr) {
        return c.body(null, 416, { 'Content-Range': `bytes */${totalSize}` });
      }
      if (!startStr && endStr) {
        const suffixLength = Number.parseInt(endStr, 10);
        if (!Number.isFinite(suffixLength) || suffixLength <= 0) {
          return c.body(null, 416, { 'Content-Range': `bytes */${totalSize}` });
        }
        start = Math.max(0, totalSize - suffixLength);
        requestedEnd = totalSize - 1;
      } else {
        start = Number.parseInt(startStr, 10);
        requestedEnd = endStr
          ? Math.min(Number.parseInt(endStr, 10), totalSize - 1)
          : totalSize - 1;
      }
    }

    if (Number.isNaN(start) || Number.isNaN(requestedEnd) || start > requestedEnd || start >= totalSize) {
      return c.body(null, 416, { 'Content-Range': `bytes */${totalSize}` });
    }

    const end =
      material.kind === 'video'
        ? Math.min(requestedEnd, start + MAX_VIDEO_CHUNK_BYTES - 1, totalSize - 1)
        : requestedEnd;

    const chunkSize = end - start + 1;
    const stream = await openStoredFileStream(material.storageKey, { start, end });
    headers['Content-Range'] = `bytes ${start}-${end}/${totalSize}`;
    headers['Content-Length'] = String(chunkSize);

    return new Response(stream, {
      status: 206,
      headers,
    });
  }

  const stream = await openStoredFileStream(material.storageKey);
  headers['Content-Length'] = String(totalSize);
  return new Response(stream, {
    status: 200,
    headers,
  });
});

materialsRouter.put('/materials/:id/progress', requireAuth, async (c) => {
  const user = c.get('user');
  const materialId = requireUuidParam(c, 'id');
  const input = await parseJsonBody(c, UpsertProgressSchema);

  const rows = await db.select().from(materials).where(eq(materials.id, materialId)).limit(1);
  const material = rows[0];
  if (!material) {
    throw new AppError('NOT_FOUND', 'Material not found', 404);
  }
  if (!(await canAccessMaterial(user, material))) {
    throw new AppError('FORBIDDEN', 'Access denied', 403);
  }

  const existing = await db
    .select()
    .from(lessonProgress)
    .where(and(eq(lessonProgress.userId, user.id), eq(lessonProgress.materialId, materialId)))
    .limit(1);

  const now = new Date();
  const nextCompleted = input.completed ?? existing[0]?.completed ?? false;
  const nextPos = input.lastPositionSeconds ?? existing[0]?.lastPositionSeconds ?? 0;

  const [saved] = await db
    .insert(lessonProgress)
    .values({
      userId: user.id,
      materialId,
      courseId: material.courseId,
      completed: nextCompleted,
      lastPositionSeconds: nextPos,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: [lessonProgress.userId, lessonProgress.materialId],
      set: {
        ...(input.completed !== undefined ? { completed: input.completed } : {}),
        ...(input.lastPositionSeconds !== undefined
          ? { lastPositionSeconds: input.lastPositionSeconds }
          : {}),
        updatedAt: now,
      },
    })
    .returning();

  return c.json({ progress: toLessonProgress(saved) });
});

materialsRouter.post('/materials/:id/notes', requireAuth, async (c) => {
  const user = c.get('user');
  const materialId = requireUuidParam(c, 'id');
  const input = await parseJsonBody(c, CreateNoteSchema);

  const rows = await db.select().from(materials).where(eq(materials.id, materialId)).limit(1);
  const material = rows[0];
  if (!material) {
    throw new AppError('NOT_FOUND', 'Material not found', 404);
  }
  if (!(await canAccessMaterial(user, material))) {
    throw new AppError('FORBIDDEN', 'Access denied', 403);
  }

  const [created] = await db
    .insert(lessonNotes)
    .values({
      userId: user.id,
      courseId: material.courseId,
      materialId,
      timestampSeconds: input.timestampSeconds,
      content: input.content,
    })
    .returning();

  return c.json({ note: toLessonNote(created) }, 201);
});

materialsRouter.delete('/notes/:id', requireAuth, async (c) => {
  const user = c.get('user');
  const noteId = requireUuidParam(c, 'id');

  const rows = await db.select().from(lessonNotes).where(eq(lessonNotes.id, noteId)).limit(1);
  if (!rows[0]) {
    throw new AppError('NOT_FOUND', 'Note not found', 404);
  }
  if (rows[0].userId !== user.id && user.role !== 'admin') {
    throw new AppError('FORBIDDEN', 'Cannot delete another user note', 403);
  }

  await db.delete(lessonNotes).where(eq(lessonNotes.id, noteId));
  return c.json({ ok: true });
});

materialsRouter.get('/materials/:id/view', requireAuth, async (c) => {
  const user = c.get('user');
  const materialId = requireUuidParam(c, 'id');

  const rows = await db.select().from(materials).where(eq(materials.id, materialId)).limit(1);
  const material = rows[0];
  if (!material) {
    throw new AppError('NOT_FOUND', 'Material not found', 404);
  }

  if (!(await canAccessMaterial(user, material))) {
    throw new AppError('FORBIDDEN', 'Access denied to this material', 403);
  }
  if (!material.viewEnabled && user.role === 'student') {
    throw new AppError('FORBIDDEN', 'View permission is disabled for this resource', 403);
  }

  if (material.kind === 'video') {
    throw new AppError('FORBIDDEN', 'Videos must be streamed via HLS', 403);
  }

  if (!material.storageKey) {
    const content = material.noteContent ?? '';
    const safeName = `${material.title.replace(/[^a-zA-Z0-9._-]/g, '_')}.txt`;
    const headers: Record<string, string> = {
      'Content-Type': 'text/plain; charset=utf-8',
      'Content-Disposition': `inline; filename="${safeName}"`,
    };
    setNoCacheMediaHeaders(headers);
    return new Response(content, { status: 200, headers });
  }

  const totalSize = await getStoredFileSize(material.storageKey);
  const fileName = material.fileName ?? 'resource';
  const stream = await openStoredFileStream(material.storageKey);

  const headers: Record<string, string> = {
    'Content-Type': material.mimeType ?? 'application/octet-stream',
    'Content-Length': String(totalSize),
    'Content-Disposition': `inline; filename="${fileName}"`,
  };
  setNoCacheMediaHeaders(headers);

  return new Response(stream, {
    status: 200,
    headers,
  });
});

materialsRouter.get('/materials/:id/download', requireAuth, async (c) => {
  const user = c.get('user');
  const materialId = requireUuidParam(c, 'id');

  const rows = await db.select().from(materials).where(eq(materials.id, materialId)).limit(1);
  const material = rows[0];
  if (!material) {
    throw new AppError('NOT_FOUND', 'Material not found', 404);
  }

  if (!(await canAccessMaterial(user, material))) {
    throw new AppError('FORBIDDEN', 'Access denied to this material', 403);
  }

  if (material.kind === 'video') {
    throw new AppError('FORBIDDEN', 'Video downloading is strictly disabled', 403);
  }

  if (!material.downloadEnabled && user.role === 'student') {
    throw new AppError('FORBIDDEN', 'Downloading is disabled for this view-only material', 403);
  }

  if (!material.storageKey) {
    const content = material.noteContent ?? '';
    const safeName = `${material.title.replace(/[^a-zA-Z0-9._-]/g, '_')}.txt`;
    const headers: Record<string, string> = {
      'Content-Type': 'text/plain; charset=utf-8',
      'Content-Disposition': `attachment; filename="${safeName}"`,
    };
    setNoCacheMediaHeaders(headers);
    return new Response(content, { status: 200, headers });
  }

  const totalSize = await getStoredFileSize(material.storageKey);
  const fileName = material.fileName ?? 'resource';
  const stream = await openStoredFileStream(material.storageKey);

  const headers: Record<string, string> = {
    'Content-Type': material.mimeType ?? 'application/octet-stream',
    'Content-Length': String(totalSize),
    'Content-Disposition': `attachment; filename="${fileName}"`,
  };
  setNoCacheMediaHeaders(headers);

  return new Response(stream, {
    status: 200,
    headers,
  });
});
