import { useMemo, useState } from 'react';
import { Check } from 'lucide-react';
import type { CourseDetail } from '@lms/shared';

export interface CourseAnalyticsProps {
  course: CourseDetail;
}

interface WeeklyPoint {
  label: string;
  learners: number;
  lessons: number;
}

interface DonutSlice {
  label: string;
  value: number;
  color: string;
}

function formatTotalDuration(seconds: number): string {
  const totalMins = Math.round(Math.max(0, seconds) / 60);
  if (totalMins < 60) return `${totalMins} min`;
  const hrs = Math.floor(totalMins / 60);
  const remMins = totalMins % 60;
  return remMins > 0 ? `${hrs} h ${remMins} min` : `${hrs} h`;
}

function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function CourseWeeklyLineChart({ points }: { points: WeeklyPoint[] }) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const width = 560;
  const height = 200;
  const padLeft = 24;
  const padRight = 24;
  const padTop = 20;
  const padBottom = 34;

  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const maxVal = Math.max(1, ...points.map((p) => p.learners + p.lessons));
  const ySteps = 4;

  const coords = points.map((p, idx) => {
    const x =
      points.length > 1
        ? padLeft + (idx / (points.length - 1)) * plotW
        : padLeft + plotW / 2;
    const total = p.learners + p.lessons;
    const y = padTop + plotH - (total / maxVal) * plotH;
    return { ...p, total, x, y };
  });

  const polylinePoints = coords.map((c) => `${c.x},${c.y}`).join(' ');

  return (
    <div className="relative mt-4">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-auto w-full overflow-visible"
        role="img"
        aria-label="Weekly course activity over the last 8 weeks"
      >
        {Array.from({ length: ySteps + 1 }).map((_, idx) => {
          const y = padTop + (idx / ySteps) * plotH;
          return (
            <line
              key={idx}
              x1={padLeft}
              y1={y}
              x2={width - padRight}
              y2={y}
              stroke="#eaecf0"
              strokeWidth="1"
            />
          );
        })}

        {coords.length > 1 ? (
          <polyline
            fill="none"
            stroke="#5b3df5"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={polylinePoints}
          />
        ) : null}

        {coords.map((pt, idx) => {
          const isHovered = hoveredIdx === idx;
          return (
            <g
              key={pt.label}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
            >
              <circle cx={pt.x} cy={pt.y} r="14" fill="transparent" />
              {isHovered ? (
                <circle cx={pt.x} cy={pt.y} r="7" fill="#5b3df5" fillOpacity="0.18" />
              ) : null}
              <circle cx={pt.x} cy={pt.y} r={isHovered ? '5' : '4'} fill="#5b3df5" />
              <text
                x={pt.x}
                y={height - 8}
                textAnchor="middle"
                className="fill-[#6a6f73] text-[11px] font-medium"
              >
                {pt.label}
              </text>
              {isHovered ? (
                <g transform={`translate(${pt.x}, ${Math.max(pt.y - 16, 14)})`}>
                  <rect x="-46" y="-16" width="92" height="20" rx="6" fill="#101828" />
                  <text
                    x="0"
                    y="-3"
                    textAnchor="middle"
                    className="fill-white text-[10px] font-bold tabular-nums"
                  >
                    {pt.learners} learners · {pt.lessons} items
                  </text>
                </g>
              ) : null}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function ContentDonutChart({
  slices,
  totalCount,
}: {
  slices: DonutSlice[];
  totalCount: number;
}) {
  const radius = 50;
  const circumference = 2 * Math.PI * radius;

  const segments = useMemo(() => {
    if (totalCount === 0) return [];
    let accumulated = 0;
    return slices
      .filter((s) => s.value > 0)
      .map((s) => {
        const fraction = s.value / totalCount;
        const dashLength = fraction * circumference;
        const offset = -accumulated * circumference;
        accumulated += fraction;
        return { ...s, dashLength, offset };
      });
  }, [slices, totalCount, circumference]);

  return (
    <div className="relative flex h-32 w-32 shrink-0 items-center justify-center">
      <svg
        viewBox="0 0 132 132"
        className="h-32 w-32 -rotate-90"
        role="img"
        aria-label="Course content breakdown"
      >
        <circle cx="66" cy="66" r={radius} fill="none" stroke="#eef1f4" strokeWidth="15" />
        {segments.map((seg) => (
          <circle
            key={seg.label}
            cx="66"
            cy="66"
            r={radius}
            fill="none"
            stroke={seg.color}
            strokeWidth="15"
            strokeDasharray={`${seg.dashLength} ${circumference}`}
            strokeDashoffset={seg.offset}
          />
        ))}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-xl font-bold tabular-nums text-[#101828]">{totalCount}</span>
        <span className="text-[10px] font-medium text-[#667085]">Total items</span>
      </div>
    </div>
  );
}

export function CourseAnalytics({ course }: CourseAnalyticsProps) {
  const publishedMaterials = useMemo(
    () => course.materials.filter((m) => m.isAccessible),
    [course.materials],
  );
  const videoMaterials = useMemo(
    () => course.materials.filter((m) => m.kind === 'video'),
    [course.materials],
  );
  const pdfMaterials = useMemo(
    () => course.materials.filter((m) => m.kind === 'pdf'),
    [course.materials],
  );
  const noteMaterials = useMemo(
    () => course.materials.filter((m) => m.kind === 'note'),
    [course.materials],
  );
  const otherMaterials = useMemo(
    () => course.materials.filter((m) => m.kind === 'research' || m.kind === 'other'),
    [course.materials],
  );

  const totalDurationSeconds = useMemo(
    () => course.materials.reduce((sum, m) => sum + (m.durationSeconds ?? 0), 0),
    [course.materials],
  );
  const totalStorageBytes = useMemo(
    () => course.materials.reduce((sum, m) => sum + (m.sizeBytes ?? 0), 0),
    [course.materials],
  );

  const viewOnlyDocs = useMemo(
    () =>
      course.materials.filter((m) => m.kind !== 'video' && !m.downloadEnabled)
        .length,
    [course.materials],
  );
  const downloadableDocs = useMemo(
    () =>
      course.materials.filter(
        (m) => m.kind !== 'video' && m.downloadEnabled,
      ).length,
    [course.materials],
  );

  const avgRating = useMemo(() => {
    if (course.reviews.length === 0) return null;
    const sum = course.reviews.reduce((acc, r) => acc + r.rating, 0);
    return (sum / course.reviews.length).toFixed(1);
  }, [course.reviews]);

  const publishPct =
    course.materials.length > 0
      ? Math.round((publishedMaterials.length / course.materials.length) * 100)
      : 0;

  const activeStudentsCount = useMemo(
    () => course.students.filter((s) => s.isActive).length,
    [course.students],
  );

  const completedProgressCount = useMemo(
    () => course.progress.filter((p) => p.completed).length,
    [course.progress],
  );

  const weeklyPoints = useMemo<WeeklyPoint[]>(() => {
    const now = Date.now();
    const weekMs = 7 * 24 * 60 * 60 * 1000;
    return Array.from({ length: 8 }).map((_, idx) => {
      const weeksAgo = 7 - idx;
      const weekEnd = now - weeksAgo * weekMs;
      const learners = course.students.filter((s) => {
        const ts = Date.parse(s.createdAt);
        return Number.isNaN(ts) ? weeksAgo === 0 : ts <= weekEnd;
      }).length;
      const lessons = course.materials.filter((m) => {
        const ts = Date.parse(m.createdAt);
        return Number.isNaN(ts) ? weeksAgo === 0 : ts <= weekEnd;
      }).length;
      return { label: `W${idx + 1}`, learners, lessons };
    });
  }, [course.students, course.materials]);

  const contentSlices: DonutSlice[] = [
    { label: 'Videos', value: videoMaterials.length, color: '#5b3df5' },
    { label: 'PDFs', value: pdfMaterials.length, color: '#e11d48' },
    { label: 'Notes', value: noteMaterials.length, color: '#0284c7' },
    { label: 'Research & Other', value: otherMaterials.length, color: '#15803d' },
  ];

  const sectionBreakdown = useMemo(() => {
    return course.sections.map((sec) => {
      const count = course.materials.filter((m) => m.sectionId === sec.id).length;
      return { id: sec.id, title: sec.title, count };
    });
  }, [course.sections, course.materials]);

  const readinessSteps = useMemo(
    () => [
      { label: 'Course description', done: Boolean(course.description.trim()) },
      { label: 'Add a section', done: course.sections.length > 0 },
      { label: 'Upload first lesson', done: course.materials.length > 0 },
      { label: 'Assign an instructor', done: course.teachers.length > 0 },
      { label: 'Enrol learners', done: course.students.length > 0 },
    ],
    [course],
  );
  const completedReadiness = readinessSteps.filter((s) => s.done).length;

  return (
    <div className="space-y-5">
      {/* Row 1: Read-only Course Performance Summary */}
      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-[8px] border border-[#eef0f6] bg-white p-5 shadow-[0_2px_10px_rgba(16,24,40,0.03)]">
          <p className="text-xs font-medium text-[#667085]">Published lessons</p>
          <p className="mt-2 text-3xl font-bold tracking-[-0.02em] tabular-nums text-[#101828]">
            {publishedMaterials.length} / {course.materials.length}
          </p>
          <span className="mt-3 inline-flex items-center rounded-full bg-[#dcfce7] px-2.5 py-0.5 text-[11px] font-semibold text-[#15803d]">
            {publishPct}% visible to learners
          </span>
        </div>

        <div className="rounded-[8px] border border-[#eef0f6] bg-white p-5 shadow-[0_2px_10px_rgba(16,24,40,0.03)]">
          <p className="text-xs font-medium text-[#667085]">Total video runtime</p>
          <p className="mt-2 text-3xl font-bold tracking-[-0.02em] tabular-nums text-[#101828]">
            {formatTotalDuration(totalDurationSeconds)}
          </p>
          <span className="mt-3 inline-flex items-center rounded-full bg-[#ede9fe] px-2.5 py-0.5 text-[11px] font-semibold text-[#5b3df5]">
            {videoMaterials.length} streaming lectures
          </span>
        </div>

        <div className="rounded-[8px] border border-[#eef0f6] bg-white p-5 shadow-[0_2px_10px_rgba(16,24,40,0.03)]">
          <p className="text-xs font-medium text-[#667085]">Learner satisfaction</p>
          <p className="mt-2 text-3xl font-bold tracking-[-0.02em] tabular-nums text-[#101828]">
            {avgRating ? `${avgRating} / 5` : 'No ratings'}
          </p>
          <span className="mt-3 inline-flex items-center rounded-full bg-[#f2f4f7] px-2.5 py-0.5 text-[11px] font-semibold text-[#475467]">
            {course.reviews.length} {course.reviews.length === 1 ? 'review' : 'reviews'}
          </span>
        </div>
      </div>

      {/* Row 2: Weekly Activity Line Graph + Content Mix Donut */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="rounded-[8px] border border-[#eef0f6] bg-white p-6 shadow-[0_2px_10px_rgba(16,24,40,0.03)] lg:col-span-7">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[#101828]">
                Weekly enrolment & content growth
              </h2>
              <p className="mt-0.5 text-xs text-[#667085]">Last 8 weeks</p>
            </div>
            <span className="text-xs font-semibold tabular-nums text-[#667085]">
              {course.students.length} learners · {course.materials.length} items
            </span>
          </div>
          <CourseWeeklyLineChart points={weeklyPoints} />
        </div>

        <div className="rounded-[8px] border border-[#eef0f6] bg-white p-6 shadow-[0_2px_10px_rgba(16,24,40,0.03)] lg:col-span-5">
          <div>
            <h2 className="text-base font-bold text-[#101828]">Content mix & delivery</h2>
            <p className="mt-0.5 text-xs text-[#667085]">
              Resource types and student download rules
            </p>
          </div>

          <div className="mt-5 flex flex-col items-center gap-5 sm:flex-row">
            <ContentDonutChart slices={contentSlices} totalCount={course.materials.length} />
            <div className="w-full flex-1 space-y-2.5 text-xs">
              {contentSlices.map((slice) => (
                <div key={slice.label} className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 font-medium text-[#344054]">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: slice.color }}
                    />
                    {slice.label}
                  </span>
                  <span className="font-bold tabular-nums text-[#101828]">{slice.value}</span>
                </div>
              ))}

              <div className="border-t border-[#eaecf0] pt-2.5 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[#667085]">View-only docs</span>
                  <span className="font-semibold tabular-nums text-[#101828]">{viewOnlyDocs}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#667085]">Downloadable docs</span>
                  <span className="font-semibold tabular-nums text-[#101828]">
                    {downloadableDocs}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Row 3: Section Coverage, Learner Engagement, Read-Only Readiness */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="rounded-[8px] border border-[#eef0f6] bg-white p-5 shadow-[0_2px_10px_rgba(16,24,40,0.03)] lg:col-span-4">
          <h3 className="text-sm font-bold text-[#101828]">Section coverage</h3>
          <p className="mt-0.5 text-xs text-[#667085]">Items distributed by module</p>
          {sectionBreakdown.length === 0 ? (
            <p className="mt-4 text-xs text-[#667085]">No curriculum sections created yet.</p>
          ) : (
            <div className="mt-4 space-y-3">
              {sectionBreakdown.map((sec) => {
                const pct =
                  course.materials.length > 0
                    ? Math.round((sec.count / course.materials.length) * 100)
                    : 0;
                return (
                  <div key={sec.id} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-medium text-[#344054]">{sec.title}</span>
                      <span className="shrink-0 tabular-nums text-[#667085]">
                        {sec.count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#eef0f6]">
                      <div
                        className="h-full rounded-full bg-[#5b3df5]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="rounded-[8px] border border-[#eef0f6] bg-white p-5 shadow-[0_2px_10px_rgba(16,24,40,0.03)] lg:col-span-4">
          <h3 className="text-sm font-bold text-[#101828]">Learner engagement</h3>
          <p className="mt-0.5 text-xs text-[#667085]">Read-only course telemetry</p>
          <dl className="mt-4 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <dt className="text-[#667085]">Active learners</dt>
              <dd className="font-semibold tabular-nums text-[#101828]">
                {activeStudentsCount} / {course.students.length}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-[#667085]">Completed lesson records</dt>
              <dd className="font-semibold tabular-nums text-[#101828]">
                {completedProgressCount}
              </dd>
            </div>
          </dl>
        </div>

        <div className="rounded-[8px] border border-[#eef0f6] bg-white p-5 shadow-[0_2px_10px_rgba(16,24,40,0.03)] lg:col-span-4">
          <h3 className="text-sm font-bold text-[#101828]">Publish readiness</h3>
          <p className="mt-0.5 text-xs text-[#667085]">
            {completedReadiness} of {readinessSteps.length} steps complete
          </p>
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#eef0f6]">
            <div
              className="h-full rounded-full bg-[#5b3df5] transition-all"
              style={{
                width: `${(completedReadiness / Math.max(1, readinessSteps.length)) * 100}%`,
              }}
            />
          </div>
          <ul className="mt-4 space-y-2">
            {readinessSteps.map((step) => (
              <li key={step.label} className="flex items-center gap-2.5 text-xs">
                {step.done ? (
                  <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#5b3df5] text-white">
                    <Check className="h-2.5 w-2.5" />
                  </span>
                ) : (
                  <span className="h-4 w-4 shrink-0 rounded-full border border-[#d0d5dd] bg-white" />
                )}
                <span className={step.done ? 'font-medium text-[#101828]' : 'text-[#667085]'}>
                  {step.label}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
