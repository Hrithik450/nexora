import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Layers,
  Plus,
  Search,
  Settings2,
  ShieldCheck,
} from 'lucide-react';
import type { LmsClient } from '@lms/sdk';
import type { Course, PlatformSettings, UserSummary } from '@lms/shared';
import { Button } from '../components/button.js';
import { TableRowsSkeleton } from '../components/skeleton.js';

export type InstructorSection = 'dashboard' | 'courses';

export interface TeacherDashboardProps {
  api: LmsClient;
  currentUser: UserSummary;
  settings: PlatformSettings;
  activeSection?: InstructorSection;
  onNavigateSection?: (section: InstructorSection) => void;
  onCreateCourse?: () => void;
  onOpenCourse?: (courseId: string) => void;
}

interface DonutSlice {
  label: string;
  value: number;
  color: string;
}

function DonutChart({
  slices,
  centerValue,
  centerLabel,
}: {
  slices: DonutSlice[];
  centerValue: number;
  centerLabel: string;
}) {
  const total = slices.reduce((sum, s) => sum + s.value, 0);
  const size = 148;
  const strokeWidth = 18;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  let cumulative = 0;

  return (
    <div className="relative flex h-[148px] w-[148px] shrink-0 items-center justify-center">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#f2f4f7"
          strokeWidth={strokeWidth}
        />
        {total > 0
          ? slices.map((slice) => {
              if (slice.value <= 0) return null;
              const fraction = slice.value / total;
              const dash = fraction * circumference;
              const offset = -(cumulative / total) * circumference;
              cumulative += slice.value;
              return (
                <circle
                  key={slice.label}
                  cx={size / 2}
                  cy={size / 2}
                  r={radius}
                  fill="none"
                  stroke={slice.color}
                  strokeWidth={strokeWidth}
                  strokeDasharray={`${dash} ${circumference - dash}`}
                  strokeDashoffset={offset}
                  strokeLinecap="butt"
                />
              );
            })
          : null}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-2xl font-bold tracking-[-0.02em] text-[#1c1d1f]">
          {centerValue}
        </span>
        <span className="text-[11px] font-medium text-[#6a6f73]">{centerLabel}</span>
      </div>
    </div>
  );
}

function WeeklyLearnersChart({ courses }: { courses: Course[] }) {
  const buckets = useMemo(() => {
    const now = Date.now();
    const weekMs = 7 * 24 * 60 * 60 * 1000;
    const labels = ['W1', 'W2', 'W3', 'W4', 'W5', 'W6', 'W7', 'W8'];
    const counts = new Array<number>(8).fill(0);

    for (const c of courses) {
      const created = new Date(c.createdAt).getTime();
      const ageWeeks = Number.isFinite(created)
        ? Math.floor((now - created) / weekMs)
        : 0;
      const startIdx = Math.max(0, Math.min(7, 7 - ageWeeks));
      const enrolled = c.studentCount ?? 0;
      for (let idx = startIdx; idx < 8; idx += 1) {
        counts[idx] += enrolled;
      }
    }

    return labels.map((label, i) => ({ label, value: counts[i] }));
  }, [courses]);

  const maxVal = Math.max(...buckets.map((b) => b.value), 1);
  const w = 520;
  const h = 165;
  const padX = 24;
  const padTop = 14;
  const padBottom = 26;
  const chartW = w - padX * 2;
  const chartH = h - padTop - padBottom;

  const points = buckets.map((b, i) => {
    const x = padX + (i / (buckets.length - 1)) * chartW;
    const y = padTop + chartH - (b.value / maxVal) * chartH;
    return { x, y, ...b };
  });

  const polyline = points.map((p) => `${p.x},${p.y}`).join(' ');

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-44 w-full">
      {[0, 0.25, 0.5, 0.75, 1].map((t) => {
        const y = padTop + chartH * t;
        return (
          <line
            key={t}
            x1={padX}
            y1={y}
            x2={w - padX}
            y2={y}
            stroke="#eef0f6"
            strokeWidth="1"
          />
        );
      })}
      <polyline
        fill="none"
        stroke="#5b3df5"
        strokeWidth="2.5"
        strokeLinejoin="round"
        strokeLinecap="round"
        points={polyline}
      />
      {points.map((p) => (
        <g key={p.label}>
          <circle cx={p.x} cy={p.y} r="4" fill="#5b3df5" />
          <text
            x={p.x}
            y={h - 6}
            textAnchor="middle"
            className="fill-[#667085] text-[10px] font-medium"
          >
            {p.label}
          </text>
        </g>
      ))}
    </svg>
  );
}

const DONUT_COLORS = ['#5b3df5', '#1e6055', '#b4690e', '#0369a1'];

export function TeacherDashboard({
  api,
  settings,
  activeSection = 'dashboard',
  onNavigateSection,
  onCreateCourse,
  onOpenCourse,
}: TeacherDashboardProps) {
  const [courses, setCourses] = useState<Course[]>([]);
  const [courseSearch, setCourseSearch] = useState('');
  const [debouncedCourseSearch, setDebouncedCourseSearch] = useState('');
  const [coursePage, setCoursePage] = useState(1);
  const [courseTotal, setCourseTotal] = useState(0);
  const [courseTotalPages, setCourseTotalPages] = useState(1);
  const [allAssignedCourses, setAllAssignedCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedCourseSearch(courseSearch.trim());
      setCoursePage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [courseSearch]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [overviewRes, listRes] = await Promise.all([
        api.listCourses({ page: 1, pageSize: 50 }),
        api.listCourses({
          q: debouncedCourseSearch || undefined,
          page: coursePage,
          pageSize: 10,
        }),
      ]);
      setAllAssignedCourses(overviewRes.courses);
      setCourses(listRes.courses);
      setCourseTotal(listRes.total ?? listRes.courses.length);
      setCourseTotalPages(listRes.totalPages ?? 1);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load assigned courses');
    } finally {
      setLoading(false);
    }
  }, [api, debouncedCourseSearch, coursePage]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Derived metrics scoped strictly to this instructor's assigned courses
  const activeCourses = useMemo(
    () => allAssignedCourses.filter((c) => c.isPublished),
    [allAssignedCourses],
  );
  const totalEnrollments = useMemo(
    () => allAssignedCourses.reduce((sum, c) => sum + (c.studentCount ?? 0), 0),
    [allAssignedCourses],
  );
  const totalMaterials = useMemo(
    () => allAssignedCourses.reduce((sum, c) => sum + (c.materialCount ?? 0), 0),
    [allAssignedCourses],
  );
  const avgStudentsPerCourse =
    allAssignedCourses.length > 0
      ? (totalEnrollments / allAssignedCourses.length).toFixed(1)
      : '0.0';
  const avgMaterialsPerCourse =
    allAssignedCourses.length > 0
      ? (totalMaterials / allAssignedCourses.length).toFixed(1)
      : '0.0';

  const coursesNeedingAttention = useMemo(
    () =>
      allAssignedCourses.filter(
        (c) => (c.materialCount ?? 0) === 0 || (c.studentCount ?? 0) === 0,
      ),
    [allAssignedCourses],
  );

  const readyCount = allAssignedCourses.length - coursesNeedingAttention.length;
  const readinessRate =
    allAssignedCourses.length > 0
      ? Math.round((readyCount / allAssignedCourses.length) * 100)
      : 100;
  const publishedRate =
    allAssignedCourses.length > 0
      ? Math.round((activeCourses.length / allAssignedCourses.length) * 100)
      : 0;

  const categoryBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of allAssignedCourses) {
      map.set(c.category, (map.get(c.category) ?? 0) + 1);
    }
    return Array.from(map.entries())
      .map(([category, count]) => ({ category, count }))
      .sort((a, b) => b.count - a.count);
  }, [allAssignedCourses]);

  const courseSlices: DonutSlice[] = useMemo(() => {
    if (totalEnrollments > 0) {
      return allAssignedCourses.slice(0, 4).map((c, idx) => ({
        label: c.title,
        value: c.studentCount ?? 0,
        color: DONUT_COLORS[idx % DONUT_COLORS.length],
      }));
    }
    return [
      { label: 'Active', value: activeCourses.length, color: '#1e6055' },
      {
        label: 'Hidden / Draft',
        value: allAssignedCourses.length - activeCourses.length,
        color: '#b4690e',
      },
    ];
  }, [allAssignedCourses, activeCourses.length, totalEnrollments]);

  return (
    <div className="flex flex-1 flex-col gap-6">
      {/* Top Heading */}
      <div>
        <h1 className="text-xl font-bold tracking-[-0.02em] text-[#1c1d1f] sm:text-3xl">
          {activeSection === 'dashboard' ? 'Instructor Overview' : 'Assigned Courses'}
        </h1>
        <p className="mt-0.5 text-xs text-[#6a6f73] sm:text-sm">
          {activeSection === 'dashboard'
            ? 'Enrollment metrics, content readiness, and activity across your assigned courses.'
            : 'Manage curriculum, upload videos & resources, and assign learners to your courses.'}
        </p>
      </div>

      {error ? (
        <div className="rounded-[6px] border border-[#f5c2b8] bg-[#fff5f5] p-3.5 text-xs font-medium text-[#b32d0f]">
          {error}
        </div>
      ) : null}

      {activeSection === 'dashboard' ? (
        <div className="space-y-6">
          {/* Top 4 KPI Cards */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-[8px] border border-[#eef0f6] bg-white p-5 shadow-[0_2px_10px_rgba(16,24,40,0.03)]">
              <p className="text-xs font-medium text-[#667085]">Assigned courses</p>
              <p className="mt-2 text-3xl font-bold tracking-[-0.02em] tabular-nums text-[#101828]">
                {allAssignedCourses.length}
              </p>
              <p className="mt-2 text-xs text-[#667085]">
                {activeCourses.length} Active ·{' '}
                {allAssignedCourses.length - activeCourses.length} Draft
              </p>
            </div>

            <div className="rounded-[8px] border border-[#eef0f6] bg-white p-5 shadow-[0_2px_10px_rgba(16,24,40,0.03)]">
              <p className="text-xs font-medium text-[#667085]">Enrolled students</p>
              <p className="mt-2 text-3xl font-bold tracking-[-0.02em] tabular-nums text-[#101828]">
                {totalEnrollments}
              </p>
              <p className="mt-2 text-xs text-[#667085]">
                {avgStudentsPerCourse} avg/course
              </p>
            </div>

            <div className="rounded-[8px] border border-[#eef0f6] bg-white p-5 shadow-[0_2px_10px_rgba(16,24,40,0.03)]">
              <p className="text-xs font-medium text-[#667085]">Lessons & resources</p>
              <p className="mt-2 text-3xl font-bold tracking-[-0.02em] tabular-nums text-[#101828]">
                {totalMaterials}
              </p>
              <p className="mt-2 text-xs text-[#667085]">
                {avgMaterialsPerCourse} avg/course
              </p>
            </div>

            <div className="rounded-[8px] border border-[#eef0f6] bg-white p-5 shadow-[0_2px_10px_rgba(16,24,40,0.03)]">
              <p className="text-xs font-medium text-[#667085]">Course readiness</p>
              <p className="mt-2 text-3xl font-bold tracking-[-0.02em] tabular-nums text-[#101828]">
                {readinessRate}%
              </p>
              <p className="mt-2 text-xs text-[#667085]">
                {readyCount} / {allAssignedCourses.length} Ready
              </p>
            </div>
          </div>

          {/* Primary Analytics Charts Row */}
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="rounded-[8px] border border-[#eef0f6] bg-white p-6 shadow-[0_2px_10px_rgba(16,24,40,0.03)] lg:col-span-7">
              <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-[#101828]">Weekly active learners</h2>
                  <p className="text-xs text-[#667085]">
                    Last 8 weeks across your assigned courses
                  </p>
                </div>
                <span className="text-xs font-semibold text-[#667085]">
                  {totalEnrollments} enrollments
                </span>
              </div>
              <WeeklyLearnersChart courses={allAssignedCourses} />
            </div>

            <div className="rounded-[8px] border border-[#eef0f6] bg-white p-6 shadow-[0_2px_10px_rgba(16,24,40,0.03)] lg:col-span-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-[#101828]">
                    {totalEnrollments > 0
                      ? 'Enrollment by Course'
                      : 'Course Status Distribution'}
                  </h2>
                  <p className="text-xs text-[#667085]">
                    Breakdown across your active assigned courses
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateSection?.('courses')}
                  className="text-xs font-semibold text-[#5b3df5] hover:underline cursor-pointer"
                >
                  Courses ↗
                </button>
              </div>

              <div className="mt-5 flex flex-col items-center gap-6 sm:flex-row">
                <DonutChart
                  slices={courseSlices}
                  centerValue={totalEnrollments > 0 ? totalEnrollments : allAssignedCourses.length}
                  centerLabel={totalEnrollments > 0 ? 'Enrollments' : 'Courses'}
                />
                <div className="w-full flex-1 space-y-2.5 text-xs">
                  {courseSlices.map((slice) => (
                    <div key={slice.label} className="flex items-center justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-2 text-[#475467]">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: slice.color }}
                        />
                        <span className="truncate">{slice.label}</span>
                      </span>
                      <span className="shrink-0 font-bold tabular-nums text-[#101828]">
                        {slice.value}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Row: Catalog Mix, Readiness Checks, Security */}
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="rounded-[8px] border border-[#eef0f6] bg-white p-6 shadow-[0_2px_10px_rgba(16,24,40,0.03)] lg:col-span-4">
              <div className="flex items-center justify-between border-b border-[#eaecf0] pb-3.5">
                <div className="flex items-center gap-2">
                  <Layers className="h-4 w-4 text-[#5b3df5]" />
                  <h2 className="text-sm font-bold text-[#1c1d1f]">Catalog Mix</h2>
                </div>
                <span className="text-xs font-semibold text-[#1e6055]">
                  {publishedRate}% Published
                </span>
              </div>

              <div className="mt-4 space-y-3">
                {categoryBreakdown.length === 0 ? (
                  <p className="text-xs text-[#6a6f73]">No courses assigned yet.</p>
                ) : (
                  categoryBreakdown.slice(0, 4).map(({ category, count }) => {
                    const pct = Math.round((count / allAssignedCourses.length) * 100);
                    return (
                      <div key={category} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-[#1c1d1f]">{category}</span>
                          <span className="tabular-nums text-[#6a6f73]">
                            {count} ({pct}%)
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#f2f4f7]">
                          <div
                            className="h-full rounded-full bg-[#5b3df5]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            <div className="rounded-[8px] border border-[#eef0f6] bg-white p-6 shadow-[0_2px_10px_rgba(16,24,40,0.03)] lg:col-span-4">
              <div className="flex items-center justify-between border-b border-[#eaecf0] pb-3.5">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-[#b4690e]" />
                  <h2 className="text-sm font-bold text-[#1c1d1f]">Readiness Checks</h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateSection?.('courses')}
                  className="text-xs font-semibold text-[#5b3df5] hover:underline cursor-pointer"
                >
                  All Courses
                </button>
              </div>

              {coursesNeedingAttention.length === 0 ? (
                <div className="mt-5 flex items-start gap-2.5 rounded-[8px] bg-[#ecfdf3] p-3 text-xs text-[#027a48]">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>All of your assigned courses have learners and content ready.</span>
                </div>
              ) : (
                <div className="mt-3 divide-y divide-[#eaecf0]">
                  {coursesNeedingAttention.slice(0, 4).map((c) => {
                    const missing: string[] = [];
                    if ((c.studentCount ?? 0) === 0) missing.push('No students');
                    if ((c.materialCount ?? 0) === 0) missing.push('No resources');
                    return (
                      <div key={c.id} className="flex items-center justify-between gap-2 py-2.5">
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-[#1c1d1f]">{c.title}</p>
                          <p className="truncate text-[11px] text-[#b4690e]">
                            {missing.join(' · ')}
                          </p>
                        </div>
                        <Button size="sm" variant="secondary" onClick={() => onOpenCourse?.(c.id)}>
                          Manage
                        </Button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="rounded-[8px] border border-[#eef0f6] bg-white p-6 shadow-[0_2px_10px_rgba(16,24,40,0.03)] lg:col-span-4">
              <div className="flex items-center gap-2 border-b border-[#eaecf0] pb-3.5">
                <ShieldCheck className="h-4 w-4 text-[#1e6055]" />
                <h2 className="text-sm font-bold text-[#1c1d1f]">Security & Governance</h2>
              </div>

              <div className="mt-4 space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[#6a6f73]">Video Streaming Protection</span>
                  <span className="rounded-full bg-[#ecfdf3] px-2.5 py-0.5 font-semibold text-[#027a48]">
                    Token-Gated
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#6a6f73]">Instructor Download Control</span>
                  <span className="font-semibold text-[#1c1d1f]">
                    {settings.allowTeacherDownloadToggle ? 'Allowed' : 'Admin Only'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-[#6a6f73]">
                    <Clock className="h-3.5 w-3.5" /> Session TTL
                  </span>
                  <span className="font-semibold text-[#1c1d1f]">
                    {settings.sessionTtlMinutes} mins
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* SECTION: ASSIGNED COURSES TABLE */
        <div className="flex flex-1 flex-col gap-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative w-full sm:w-80">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#667085]" />
              <input
                type="search"
                value={courseSearch}
                onChange={(e) => setCourseSearch(e.target.value)}
                placeholder="Search assigned courses..."
                className="w-full rounded-[8px] border border-[#e4e7ec] bg-white py-2 pl-9 pr-3 text-sm text-[#1c1d1f] placeholder:text-[#98a2b3] focus:border-[#5b3df5] focus:outline-none"
              />
            </div>
            {onCreateCourse ? (
              <Button size="sm" onClick={onCreateCourse}>
                <Plus className="h-4 w-4" /> Create Course
              </Button>
            ) : null}
          </div>

          <div className="overflow-x-auto rounded-[12px] border border-[#e4e7ec] bg-white shadow-2xs [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
            <table className="w-full min-w-[760px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[#e4e7ec] bg-[#f9fafb] text-[11px] font-bold uppercase tracking-[0.06em] text-[#667085]">
                  <th className="px-4 py-3 text-left whitespace-nowrap">Course</th>
                  <th className="px-4 py-3 text-left whitespace-nowrap">Category</th>
                  <th className="px-4 py-3 text-left whitespace-nowrap">Level</th>
                  <th className="px-4 py-3 text-left whitespace-nowrap">Instructors</th>
                  <th className="px-4 py-3 text-left whitespace-nowrap">Students</th>
                  <th className="px-4 py-3 text-left whitespace-nowrap">Resources</th>
                  <th className="px-4 py-3 text-left whitespace-nowrap">Status</th>
                  <th className="px-4 py-3 text-left whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eaecf0] text-sm">
                {loading ? (
                  <TableRowsSkeleton cols={8} rows={4} />
                ) : courses.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-sm text-[#667085]">
                      {debouncedCourseSearch
                        ? 'No assigned courses match your search.'
                        : 'No courses are assigned to your account yet. Contact your administrator.'}
                    </td>
                  </tr>
                ) : (
                  courses.map((c) => (
                    <tr key={c.id} className="transition hover:bg-[#f9fafb]">
                      <td className="max-w-md px-4 py-3">
                        <p className="truncate text-sm font-semibold text-[#1c1d1f]">{c.title}</p>
                        <p className="truncate text-xs text-[#667085]">
                          {c.description || 'No description'}
                        </p>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-[#667085]">
                        {c.category}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-[#667085]">
                        {c.level}
                      </td>
                      <td className="px-4 py-3 text-xs font-medium tabular-nums text-[#344054]">
                        {c.teacherCount ?? 0}
                      </td>
                      <td className="px-4 py-3 text-xs font-medium tabular-nums text-[#344054]">
                        {c.studentCount ?? 0}
                      </td>
                      <td className="px-4 py-3 text-xs font-medium tabular-nums text-[#344054]">
                        {c.materialCount ?? 0}
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center gap-2 text-xs font-medium text-[#344054]">
                          <span
                            className={`h-2 w-2 rounded-full ${
                              c.isPublished ? 'bg-[#12b76a]' : 'bg-[#f79009]'
                            }`}
                          />
                          <span>{c.isPublished ? 'Active' : 'Hidden'}</span>
                        </span>
                      </td>
                      <td className="px-4 py-3 text-left">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => onOpenCourse?.(c.id)}
                        >
                          <Settings2 className="h-3.5 w-3.5" /> Manage
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {courseTotalPages > 1 || courseTotal > 0 ? (
            <div className="mt-auto flex items-center justify-end gap-2 border-t border-[#eaecf0] pt-3 text-xs text-[#667085]">
              <Button
                size="sm"
                variant="secondary"
                disabled={coursePage <= 1}
                onClick={() => setCoursePage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <span className="font-medium tabular-nums text-[#344054]">
                Page {coursePage} of {courseTotalPages}
              </span>
              <Button
                size="sm"
                variant="secondary"
                disabled={coursePage >= courseTotalPages}
                onClick={() => setCoursePage((p) => Math.min(courseTotalPages, p + 1))}
              >
                Next
              </Button>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
