import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, resolve } from 'node:path';
import { Readable } from 'node:stream';
import {
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { eq } from 'drizzle-orm';
import { courses, db, materials } from '@lms/db';
import { AppError } from '@lms/shared';

import { MemoryCache } from './cache.js';

const STORAGE_ROOT = resolve(process.env.STORAGE_DIR ?? './storage/materials');
const fileSizeCache = new MemoryCache<number>({ defaultTtlMs: 300_000, maxSize: 5000 });

interface R2Config {
  endpoint: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
  keyPrefix: string;
}

let cachedR2Client: { signature: string; client: S3Client } | null = null;

function getR2Config(): R2Config | null {
  if (process.env.STORAGE_PROVIDER === 'local') {
    return null;
  }

  const accountId = process.env.R2_ACCOUNT_ID?.trim() ?? '';
  const rawEndpoint = process.env.R2_ENDPOINT?.trim() ?? '';
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim() ?? '';
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim() ?? '';
  const bucket = process.env.R2_BUCKET_NAME?.trim() ?? '';
  const keyPrefix = (process.env.R2_KEY_PREFIX?.trim() ?? 'materials').replace(/^\/+|\/+$/g, '');

  const endpoint =
    rawEndpoint || (accountId ? `https://${accountId}.r2.cloudflarestorage.com` : '');

  if (
    !endpoint ||
    !accessKeyId ||
    !secretAccessKey ||
    !bucket ||
    accessKeyId.startsWith('your-') ||
    secretAccessKey.startsWith('your-') ||
    accountId.startsWith('your-')
  ) {
    return null;
  }

  return { endpoint, accessKeyId, secretAccessKey, bucket, keyPrefix };
}

function getR2Client(cfg: R2Config): S3Client {
  const signature = `${cfg.endpoint}|${cfg.accessKeyId}|${cfg.bucket}`;
  if (cachedR2Client && cachedR2Client.signature === signature) {
    return cachedR2Client.client;
  }
  const client = new S3Client({
    region: 'auto',
    endpoint: cfg.endpoint,
    credentials: {
      accessKeyId: cfg.accessKeyId,
      secretAccessKey: cfg.secretAccessKey,
    },
  });
  cachedR2Client = { signature, client };
  return client;
}

function sanitizeRelativeKey(storageKey: string): string {
  const normalized = storageKey.replace(/\\/g, '/').replace(/^\/+/, '');
  if (!normalized || normalized.includes('..') || normalized.includes('\0')) {
    throw new Error('Invalid storage key');
  }
  return normalized;
}

function buildR2ObjectKey(storageKey: string, cfg: R2Config): string {
  const cleanKey = sanitizeRelativeKey(storageKey);
  return cfg.keyPrefix ? `${cfg.keyPrefix}/${cleanKey}` : cleanKey;
}

export function isR2StorageActive(): boolean {
  return getR2Config() !== null;
}

export async function ensureStorageRoot(): Promise<void> {
  await mkdir(STORAGE_ROOT, { recursive: true });
}

export function sanitizeFileName(name: string): string {
  const base = basename(name || 'resource');
  return base.replace(/[^a-zA-Z0-9._-]/g, '_');
}

export async function saveUploadedFile(file: File): Promise<{
  storageKey: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  deduplicated: boolean;
}> {
  const safeName = sanitizeFileName(file.name);
  const ext = extname(safeName).toLowerCase();
  const mimeType = file.type || 'application/octet-stream';
  const buffer = Buffer.from(await file.arrayBuffer());
  const contentHash = createHash('sha256').update(buffer).digest('hex');
  const storageKey = `${contentHash}${ext}`;
  let deduplicated = false;

  const r2 = getR2Config();
  if (r2) {
    const client = getR2Client(r2);
    const objectKey = buildR2ObjectKey(storageKey, r2);
    try {
      await client.send(
        new HeadObjectCommand({
          Bucket: r2.bucket,
          Key: objectKey,
        }),
      );
      deduplicated = true;
    } catch {
      await client.send(
        new PutObjectCommand({
          Bucket: r2.bucket,
          Key: objectKey,
          Body: buffer,
          ContentType: mimeType,
          ContentLength: buffer.byteLength,
        }),
      );
    }
  } else {
    await ensureStorageRoot();
    const fullPath = resolveStoragePath(storageKey);
    try {
      await stat(fullPath);
      deduplicated = true;
    } catch {
      await writeFile(fullPath, buffer);
    }
  }

  fileSizeCache.set(storageKey, buffer.byteLength);

  return {
    storageKey,
    fileName: safeName,
    mimeType,
    sizeBytes: buffer.byteLength,
    deduplicated,
  };
}

export function resolveStoragePath(storageKey: string): string {
  const cleanKey = sanitizeRelativeKey(storageKey);
  const fullPath = resolve(STORAGE_ROOT, cleanKey);
  if (fullPath !== STORAGE_ROOT && !fullPath.startsWith(`${STORAGE_ROOT}/`)) {
    throw new Error('Invalid storage key');
  }
  return fullPath;
}

export async function hasStorageObject(storageKey: string): Promise<boolean> {
  try {
    const r2 = getR2Config();
    if (r2) {
      const client = getR2Client(r2);
      await client.send(
        new HeadObjectCommand({
          Bucket: r2.bucket,
          Key: buildR2ObjectKey(storageKey, r2),
        }),
      );
      return true;
    }
    await stat(resolveStoragePath(storageKey));
    return true;
  } catch {
    return false;
  }
}

export async function putStorageObject(
  storageKey: string,
  body: Buffer,
  contentType: string,
): Promise<void> {
  const r2 = getR2Config();
  if (r2) {
    const client = getR2Client(r2);
    await client.send(
      new PutObjectCommand({
        Bucket: r2.bucket,
        Key: buildR2ObjectKey(storageKey, r2),
        Body: body,
        ContentType: contentType,
        ContentLength: body.byteLength,
      }),
    );
  } else {
    const fullPath = resolveStoragePath(storageKey);
    await mkdir(dirname(fullPath), { recursive: true });
    await writeFile(fullPath, body);
  }
  fileSizeCache.set(storageKey, body.byteLength);
}

function isNotFoundStorageError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { code?: string; name?: string; $metadata?: { httpStatusCode?: number } };
  return (
    e.code === 'ENOENT' ||
    e.name === 'NoSuchKey' ||
    e.name === 'NotFound' ||
    e.$metadata?.httpStatusCode === 404
  );
}

export async function getStorageBuffer(storageKey: string): Promise<Buffer> {
  try {
    const r2 = getR2Config();
    if (r2) {
      const stream = await openStoredFileStream(storageKey);
      const reader = stream.getReader();
      const chunks: Uint8Array[] = [];
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) chunks.push(value);
      }
      return Buffer.concat(chunks);
    }
    return await readFile(resolveStoragePath(storageKey));
  } catch (err) {
    if (isNotFoundStorageError(err)) {
      throw new AppError('NOT_FOUND', 'Media file not found', 404);
    }
    throw err;
  }
}

export async function getStoredFileSize(storageKey: string): Promise<number> {
  const cached = fileSizeCache.get(storageKey);
  if (cached !== undefined) return cached;

  try {
    const r2 = getR2Config();
    if (r2) {
      const client = getR2Client(r2);
      const head = await client.send(
        new HeadObjectCommand({
          Bucket: r2.bucket,
          Key: buildR2ObjectKey(storageKey, r2),
        }),
      );
      const size = Number(head.ContentLength ?? 0);
      fileSizeCache.set(storageKey, size);
      return size;
    }

    const info = await stat(resolveStoragePath(storageKey));
    fileSizeCache.set(storageKey, info.size);
    return info.size;
  } catch (err) {
    if (isNotFoundStorageError(err)) {
      throw new AppError('NOT_FOUND', 'Media file not found', 404);
    }
    throw err;
  }
}

export async function openStoredFileStream(
  storageKey: string,
  range?: { start: number; end: number },
): Promise<ReadableStream> {
  try {
    const r2 = getR2Config();
    if (r2) {
      const client = getR2Client(r2);
      const res = await client.send(
        new GetObjectCommand({
          Bucket: r2.bucket,
          Key: buildR2ObjectKey(storageKey, r2),
          ...(range ? { Range: `bytes=${range.start}-${range.end}` } : {}),
        }),
      );

      if (!res.Body) {
        throw new Error('Empty response body from R2');
      }

      if (typeof (res.Body as { transformToWebStream?: () => ReadableStream }).transformToWebStream === 'function') {
        return (res.Body as { transformToWebStream: () => ReadableStream }).transformToWebStream();
      }
      return Readable.toWeb(res.Body as Readable) as ReadableStream;
    }

    const filePath = resolveStoragePath(storageKey);
    await stat(filePath);
    const stream = range
      ? createReadStream(filePath, { start: range.start, end: range.end })
      : createReadStream(filePath);
    return Readable.toWeb(stream) as ReadableStream;
  } catch (err) {
    if (isNotFoundStorageError(err)) {
      throw new AppError('NOT_FOUND', 'Media file not found', 404);
    }
    throw err;
  }
}

export async function removeStoredFile(storageKey: string | null | undefined): Promise<void> {
  if (!storageKey) return;
  try {
    // Only delete the underlying object if no remaining material or course thumbnail references it
    const [materialRef, courseRef] = await Promise.all([
      db
        .select({ id: materials.id })
        .from(materials)
        .where(eq(materials.storageKey, storageKey))
        .limit(1),
      db
        .select({ id: courses.id })
        .from(courses)
        .where(eq(courses.thumbnailKey, storageKey))
        .limit(1),
    ]);
    if (materialRef.length > 0 || courseRef.length > 0) {
      return;
    }

    fileSizeCache.delete(storageKey);
    const base = basename(storageKey);
    const ext = extname(base);
    const stem = ext ? base.slice(0, -ext.length) : base;
    const hlsDirKey = `hls/${stem}`;

    const r2 = getR2Config();
    if (r2) {
      const client = getR2Client(r2);
      await client.send(
        new DeleteObjectCommand({
          Bucket: r2.bucket,
          Key: buildR2ObjectKey(storageKey, r2),
        }),
      );
      const hlsPrefix = `${buildR2ObjectKey(hlsDirKey, r2)}/`;
      const listed = await client.send(
        new ListObjectsV2Command({ Bucket: r2.bucket, Prefix: hlsPrefix }),
      );
      const objects = (listed.Contents ?? [])
        .map((obj) => obj.Key)
        .filter((k): k is string => Boolean(k))
        .map((Key) => ({ Key }));
      if (objects.length > 0) {
        await client.send(
          new DeleteObjectsCommand({
            Bucket: r2.bucket,
            Delete: { Objects: objects, Quiet: true },
          }),
        );
      }
      return;
    }
    await rm(resolveStoragePath(storageKey), { force: true });
    await rm(resolveStoragePath(hlsDirKey), { recursive: true, force: true });
  } catch {
    // Ignore missing files during cleanup
  }
}
