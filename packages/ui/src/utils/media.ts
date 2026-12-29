import type { LessonProgress, Material } from '@lms/shared';

export interface CourseProgressSummary {
  completedCount: number;
  totalCount: number;
  completedDurationSeconds: number;
  totalDurationSeconds: number;
  progressPct: number;
  hasStarted: boolean;
}

/**
 * Computes course completion percentage from watched/completed video duration
 * (falling back to lecture count only when video durations are all 0).
 */
export function computeCourseProgress(
  videoMaterials: Material[],
  progress: LessonProgress[],
): CourseProgressSummary {
  const progressMap = new Map(progress.map((p) => [p.materialId, p]));
  let completedCount = 0;
  let completedDurationSeconds = 0;
  let totalDurationSeconds = 0;
  let hasStarted = false;

  for (const m of videoMaterials) {
    const duration = Math.max(0, m.durationSeconds || 0);
    totalDurationSeconds += duration;
    const p = progressMap.get(m.id);
    if (p?.completed) {
      completedCount += 1;
      completedDurationSeconds += duration;
      hasStarted = true;
    } else if (p && p.lastPositionSeconds > 0) {
      hasStarted = true;
      if (duration > 0) {
        completedDurationSeconds += Math.min(duration, p.lastPositionSeconds);
      }
    }
  }

  const totalCount = videoMaterials.length;
  const rawPct =
    totalDurationSeconds > 0
      ? (completedDurationSeconds / totalDurationSeconds) * 100
      : totalCount > 0
        ? (completedCount / totalCount) * 100
        : 0;
  const roundedPct = Math.round(rawPct * 100) / 100;
  const progressPct =
    totalCount > 0 && completedCount === totalCount
      ? 100
      : Math.min(99.99, Math.max(0, roundedPct));

  return {
    completedCount,
    totalCount,
    completedDurationSeconds,
    totalDurationSeconds,
    progressPct,
    hasStarted,
  };
}

/**
 * Reads the duration in whole seconds from a local video File via browser metadata.
 */
export function readVideoDurationSeconds(file: File): Promise<number> {
  if (typeof document === 'undefined' || !file.type.startsWith('video/')) {
    return Promise.resolve(0);
  }
  return new Promise((resolve) => {
    const video = document.createElement('video');
    const url = URL.createObjectURL(file);
    let settled = false;
    const finish = (secs: number) => {
      if (settled) return;
      settled = true;
      URL.revokeObjectURL(url);
      resolve(Number.isFinite(secs) && secs > 0 ? Math.round(secs) : 0);
    };
    video.preload = 'metadata';
    video.onloadedmetadata = () => finish(video.duration);
    video.onerror = () => finish(0);
    setTimeout(() => finish(0), 5000);
    video.src = url;
  });
}
