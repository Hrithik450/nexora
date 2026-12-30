import { useCallback, useEffect, useState } from 'react';
import { BookOpen, Compass, PlayCircle } from 'lucide-react';
import type { LmsClient } from '@lms/sdk';
import type { Course, PlatformSettings, UserSummary } from '@lms/shared';
import { Button } from '../components/button.js';
import { Card } from '../components/card.js';
import { CourseCardGridSkeleton } from '../components/skeleton.js';
import { CourseDetailView } from './course-detail-view.js';

export interface StudentDashboardProps {
  api: LmsClient;
  currentUser: UserSummary;
  settings: PlatformSettings;
  onOpenCourse?: (courseId: string) => void;
  onExploreCourses?: () => void;
}

export function StudentDashboard({
  api,
  currentUser,
  settings,
  onOpenCourse,
  onExploreCourses,
}: StudentDashboardProps) {
  const [courses, setCourses] = useState<Course[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadCourses = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.listCourses();
      setCourses(res.courses);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load courses');
    } finally {
      setLoading(false);
    }
  }, [api]);

  useEffect(() => {
    void loadCourses();
  }, [loadCourses]);

  if (selectedCourseId) {
    return (
      <CourseDetailView
        api={api}
        courseId={selectedCourseId}
        currentUser={currentUser}
        settings={settings}
        onBack={() => {
          setSelectedCourseId(null);
          void loadCourses();
        }}
      />
    );
  }

  return (
    <div className="space-y-8 pt-1">
      <div className="space-y-2">
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#6d28d2]">
          My Learning
        </p>
        <h2 className="text-2xl font-bold tracking-[-0.02em] text-[#1c1d1f]">
          My Enrolled Courses
        </h2>
        <p className="text-sm text-[#6a6f73]">
          Access your assigned courses, streaming lectures, and authorised study materials.
        </p>
      </div>

      {error ? (
        <div className="rounded-[6px] border border-[#f5c2b8] bg-[#fff5f5] p-3.5 text-xs text-[#b32d0f]">
          {error}
        </div>
      ) : null}

      {loading ? (
        <CourseCardGridSkeleton count={3} />
      ) : courses.length === 0 ? (
        <Card className="flex flex-col items-center justify-center gap-4 py-12 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#f5efff] text-[#6d28d2]">
            <BookOpen className="h-6 w-6" />
          </div>
          <div className="max-w-md space-y-1">
            <h3 className="text-base font-bold text-[#1c1d1f]">
              You haven&apos;t enrolled in any courses yet
            </h3>
            <p className="text-xs leading-relaxed text-[#6a6f73]">
              Explore our catalog, preview course curricula, and enroll to start learning.
            </p>
          </div>
          {onExploreCourses ? (
            <Button onClick={onExploreCourses}>
              <Compass className="h-4 w-4" /> Explore Courses
            </Button>
          ) : null}
        </Card>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {courses.map((c) => (
            <Card key={c.id} className="flex flex-col justify-between gap-3 !p-3.5">
              <div className="space-y-2.5">
                <div
                  onClick={() =>
                    onOpenCourse ? onOpenCourse(c.id) : setSelectedCourseId(c.id)
                  }
                  className="aspect-video w-full cursor-pointer overflow-hidden rounded-[6px] border border-[#e4e7ec] bg-[#f4f5fb]"
                >
                  {c.thumbnailUrl ? (
                    <img
                      src={api.resolveAssetUrl(c.thumbnailUrl) ?? undefined}
                      alt={c.title}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover transition duration-300 hover:scale-[1.02]"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-[#6d28d2]">
                      <BookOpen className="h-7 w-7 opacity-60" />
                    </div>
                  )}
                </div>
                <div className="space-y-1">
                  <h3 className="line-clamp-2 text-base font-bold leading-snug text-[#1c1d1f]">
                    {c.title}
                  </h3>
                  <p className="line-clamp-2 text-xs text-[#6a6f73]">
                    {c.description || 'No description'}
                  </p>
                </div>
              </div>
              <div className="pt-1">
                <Button
                  size="sm"
                  className="w-full"
                  onClick={() =>
                    onOpenCourse ? onOpenCourse(c.id) : setSelectedCourseId(c.id)
                  }
                >
                  <PlayCircle className="h-4 w-4" /> Open Course
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
