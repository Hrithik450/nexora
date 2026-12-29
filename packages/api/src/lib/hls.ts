import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, extname, join } from 'node:path';
import { promisify } from 'node:util';
import { MemoryCache } from './cache.js';
import {
  getStorageBuffer,
  hasStorageObject,
  isR2StorageActive,
  putStorageObject,
  resolveStoragePath,
} from './storage.js';

const execFileAsync = promisify(execFile);

const hlsReadyCache = new MemoryCache<boolean>({ defaultTtlMs: 300_000, maxSize: 5000 });
const inFlightPackages = new Map<string, Promise<boolean>>();

export function getHlsPrefix(storageKey: string): string {
  const base = basename(storageKey);
  const ext = extname(base);
  const stem = ext ? base.slice(0, -ext.length) : base;
  return `hls/${stem}`;
}

export async function hasHlsManifest(storageKey: string): Promise<boolean> {
  const prefix = getHlsPrefix(storageKey);
  if (hlsReadyCache.get(prefix)) return true;
  const ready = await hasStorageObject(`${prefix}/index.m3u8`);
  if (ready) hlsReadyCache.set(prefix, true);
  return ready;
}

async function runFfmpeg(args: string[]): Promise<void> {
  await execFileAsync('ffmpeg', args, { timeout: 120_000, maxBuffer: 10 * 1024 * 1024 });
}

export async function ensureHlsPackaged(storageKey: string): Promise<boolean> {
  const prefix = getHlsPrefix(storageKey);
  if (hlsReadyCache.get(prefix)) {
    return true;
  }

  const existing = inFlightPackages.get(prefix);
  if (existing) {
    return existing;
  }

  const task = (async () => {
    const playlistKey = `${prefix}/index.m3u8`;
    const encKeyPath = `${prefix}/enc.key`;

    const [hasPlaylist, hasKey] = await Promise.all([
      hasStorageObject(playlistKey),
      hasStorageObject(encKeyPath),
    ]);
    if (hasPlaylist && hasKey) {
      hlsReadyCache.set(prefix, true);
      return true;
    }

    const workDir = await mkdtemp(join(tmpdir(), 'lms-hls-'));
    try {
      let inputPath: string;
      if (isR2StorageActive()) {
        const videoBuf = await getStorageBuffer(storageKey);
        inputPath = join(workDir, basename(storageKey));
        await writeFile(inputPath, videoBuf);
      } else {
        inputPath = resolveStoragePath(storageKey);
      }

      const keyBuf = randomBytes(16);
      const localKeyFile = join(workDir, 'enc.key');
      const localKeyInfo = join(workDir, 'keyinfo.txt');
      const localPlaylist = join(workDir, 'index.m3u8');
      const segmentPattern = join(workDir, 'seg_%04d.ts');

      await writeFile(localKeyFile, keyBuf);
      await writeFile(localKeyInfo, `__KEY_URI__\n${localKeyFile}\n`);

      const commonArgs = [
        '-y',
        '-i',
        inputPath,
        '-hls_time',
        '4',
        '-hls_playlist_type',
        'vod',
        '-hls_list_size',
        '0',
        '-hls_key_info_file',
        localKeyInfo,
        '-hls_segment_filename',
        segmentPattern,
      ];

      try {
        await runFfmpeg([...commonArgs, '-c', 'copy', localPlaylist]);
      } catch {
        // Remove any partial segments from failed -c copy before libx264 transcode
        const partial = await readdir(workDir);
        await Promise.all(
          partial
            .filter((f) => f.endsWith('.ts') || f === 'index.m3u8')
            .map((f) => rm(join(workDir, f), { force: true })),
        );
        // Fallback to fast H.264/AAC transcode if source codec is incompatible with MPEG-TS copy
        await runFfmpeg([
          ...commonArgs,
          '-c:v',
          'libx264',
          '-preset',
          'veryfast',
          '-crf',
          '23',
          '-c:a',
          'aac',
          '-b:a',
          '128k',
          localPlaylist,
        ]);
      }

      const files = await readdir(workDir);
      const segmentFiles = files.filter((f) => f.endsWith('.ts')).sort();
      if (segmentFiles.length === 0) {
        return false;
      }

      const playlistBuf = await readFile(localPlaylist);
      await putStorageObject(encKeyPath, keyBuf, 'application/octet-stream');
      await Promise.all(
        segmentFiles.map(async (seg) => {
          const buf = await readFile(join(workDir, seg));
          await putStorageObject(`${prefix}/${seg}`, buf, 'video/mp2t');
        }),
      );
      await putStorageObject(playlistKey, playlistBuf, 'application/vnd.apple.mpegurl');

      hlsReadyCache.set(prefix, true);
      return true;
    } catch {
      return false;
    } finally {
      await rm(workDir, { recursive: true, force: true }).catch(() => undefined);
    }
  })();

  inFlightPackages.set(prefix, task);
  try {
    return await task;
  } finally {
    inFlightPackages.delete(prefix);
  }
}
