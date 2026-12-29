import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Trophy } from 'lucide-react';
import type { LmsClient } from '@lms/sdk';
import type {
  CourseDetail,
  CourseReview,
  LessonProgress,
  UserSummary,
} from '@lms/shared';
import { Card } from '../components/card.js';
import { CourseLearnSkeleton } from '../components/skeleton.js';
import { computeCourseProgress } from '../utils/media.js';
import { LessonPlayerView } from './lesson-player-view.js';

export interface CourseLearnViewProps {
  api: LmsClient;
  courseId: string;
  lessonId?: string;
  currentUser: UserSummary;
  onSelectLesson: (lessonId: string) => void;
  onBackToOverview: () => void;
}

export function CourseLearnView({
  api,
  courseId,
  lessonId,
  currentUser,
  onSelectLesson,
  onBackToOverview,
}: CourseLearnViewProps) {
  const [course, setCourse] = useState<CourseDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadCourse = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getCourse(courseId);
      setCourse(res.course);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load course');
    } finally {
      setLoading(false);
    }
  }, [api, courseId]);

  useEffect(() => {
    void loadCourse();
  }, [loadCourse]);

  const handleProgressUpdated = useCallback((updated: LessonProgress) => {
    setCourse((prev) => {
      if (!prev) return prev;
      const exists = prev.progress.some((p) => p.materialId === updated.materialId);
      const nextProgress = exists
        ? prev.progress.map((p) => (p.materialId === updated.materialId ? updated : p))
        : [...prev.progress, updated];
      return { ...prev, progress: nextProgress };
    });
  }, []);

  const handleReviewUpdated = useCallback((updated: CourseReview) => {
    setCourse((prev) => {
      if (!prev) return prev;
      const exists = prev.reviews.some((r) => r.id === updated.id);
      const nextReviews = exists
        ? prev.reviews.map((r) => (r.id === updated.id ? updated : r))
        : [updated, ...prev.reviews];
      return { ...prev, reviews: nextReviews };
    });
  }, []);

  const videoMaterials = useMemo(
    () => (course?.materials ?? []).filter((m) => m.kind === 'video'),
    [course?.materials],
  );

  const activeMaterialId = useMemo(() => {
    if (!course) return '';
    if (lessonId && videoMaterials.some((m) => m.id === lessonId)) {
      return lessonId;
    }
    return videoMaterials[0]?.id ?? '';
  }, [course, videoMaterials, lessonId]);

  const { completedCount, totalCount, progressPct } = useMemo(
    () => computeCourseProgress(videoMaterials, course?.progress ?? []),
    [course, videoMaterials],
  );

  if (loading) {
    return <CourseLearnSkeleton />;
  }

  if (!course) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f4f5fb] p-6">
        <Card className="max-w-md space-y-4 p-6">
          <p className="text-sm text-[#b32d0f]">{error ?? 'Course not found'}</p>
          <button
            type="button"
            onClick={onBackToOverview}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5b3df5] underline-offset-4 hover:underline cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Course
          </button>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-white text-[#1c1d1f]">
      {/* Top Udemy-style Learning Header */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-white/10 bg-[#1c1d1f] px-4 text-white sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onBackToOverview}
            className="inline-flex shrink-0 items-center gap-1.5 text-xs font-semibold text-white/85 transition hover:text-white cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span className="hidden sm:inline">Course overview</span>
          </button>
          <span className="h-4 w-px bg-white/20" />
          <h1 className="truncate text-sm font-semibold text-white">{course.title}</h1>
        </div>

        <div className="flex shrink-0 items-center gap-2 text-xs text-white/90">
          <Trophy className="h-4 w-4 text-[#eceb98]" />
          <span className="hidden sm:inline">Your progress:</span>
          <span className="font-bold">
            {completedCount}/{totalCount} (
            {progressPct === 0 || progressPct === 100 ? progressPct : progressPct.toFixed(2)}%)
          </span>
        </div>
      </header>

      <LessonPlayerView
        api={api}
        course={course}
        currentUser={currentUser}
        activeMaterialId={activeMaterialId}
        onSelectMaterial={onSelectLesson}
        onProgressUpdated={handleProgressUpdated}
        onReviewUpdated={handleReviewUpdated}
      />
    </div>
  );
}
