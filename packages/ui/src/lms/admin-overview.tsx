import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Layers,
  Plus,
  ShieldCheck,
} from 'lucide-react';
import type { Course, PlatformSettings, UserSummary } from '@lms/shared';
import { Button } from '../components/button.js';

export interface AdminOverviewProps {
  users: UserSummary[];
  courses: Course[];
  settings?: PlatformSettings;
  onCreateCourse: () => void;
  onOpenCourse: (courseId: string) => void;
  onNavigateSection: (section: 'users' | 'courses') => void;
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
  centerValue: string | number;
  centerLabel: string;
}) {
  const total = slices.reduce((sum, s) => sum + s.value, 0);
  const radius = 52;
  const circumference = 2 * Math.PI * radius;

  const segments = useMemo(() => {
    if (total === 0) return [];
    let accumulated = 0;
    return slices
      .filter((s) => s.value > 0)
      .map((s) => {
        const fraction = s.value / total;
        const dashLength = fraction * circumference;
        const offset = -accumulated * circumference;
        accumulated += fraction;
        return { ...s, dashLength, offset };
      });
  }, [slices, total, circumference]);

  return (
    <div className="relative flex h-36 w-36 shrink-0 items-center justify-center">
      <svg viewBox="0 0 140 140" className="h-36 w-36 -rotate-90" role="img" aria-label={centerLabel}>
        <circle
          cx="70"
          cy="70"
          r={radius}
          fill="none"
          stroke="#eef1f4"
          strokeWidth="16"
        />
        {segments.map((seg) => (
          <circle
            key={seg.label}
            cx="70"
            cy="70"
            r={radius}
            fill="none"
            stroke={seg.color}
            strokeWidth="16"
            strokeDasharray={`${seg.dashLength} ${circumference}`}
            strokeDashoffset={seg.offset}
            strokeLinecap="butt"
          />
        ))}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-2xl font-bold tabular-nums text-[#1c1d1f]">{centerValue}</span>
        <span className="text-[11px] font-medium text-[#6a6f73]">{centerLabel}</span>
      </div>
    </div>
  );
}

interface WeeklyPoint {
  label: string;
  value: number;
}

function WeeklyLineChart({ points }: { points: WeeklyPoint[] }) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const width = 560;
  const height = 200;
  const padLeft = 24;
  const padRight = 24;
  const padTop = 20;
  const padBottom = 34;

  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const maxVal = Math.max(1, ...points.map((p) => p.value));
  const ySteps = 4;

  const coords = points.map((p, idx) => {
    const x =
      points.length > 1
        ? padLeft + (idx / (points.length - 1)) * plotW
        : padLeft + plotW / 2;
    const y = padTop + plotH - (p.value / maxVal) * plotH;
    return { ...p, x, y };
  });

  const polylinePoints = coords.map((c) => `${c.x},${c.y}`).join(' ');

  return (
    <div className="relative mt-4">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-auto w-full overflow-visible"
        role="img"
        aria-label="Weekly active learners over the last 8 weeks"
      >
        {/* Horizontal gridlines */}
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

        {/* Main trend line */}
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

        {/* Data point dots and X-axis labels */}
        {coords.map((pt, idx) => {
          const isHovered = hoveredIdx === idx;
          return (
            <g
              key={pt.label}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="cursor-pointer"
            >
              {/* Invisible hit target */}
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
                  <rect
                    x="-28"
                    y="-16"
                    width="56"
                    height="20"
                    rx="6"
                    fill="#1c1d1f"
                  />
                  <text
                    x="0"
                    y="-3"
                    textAnchor="middle"
                    className="fill-white text-[10px] font-bold tabular-nums"
                  >
                    {pt.value} {pt.value === 1 ? 'learner' : 'learners'}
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

export function AdminOverview({
  users,
  courses,
  settings,
  onCreateCourse,
  onOpenCourse,
  onNavigateSection,
}: AdminOverviewProps) {
  const admins = useMemo(() => users.filter((u) => u.role === 'admin'), [users]);
  const teachers = useMemo(() => users.filter((u) => u.role === 'teacher'), [users]);
  const students = useMemo(() => users.filter((u) => u.role === 'student'), [users]);
  const activeUsers = useMemo(() => users.filter((u) => u.isActive), [users]);
  const googleUsers = useMemo(() => users.filter((u) => u.googleLinked), [users]);

  const publishedCourses = useMemo(() => courses.filter((c) => c.isPublished), [courses]);
  const hiddenCourses = useMemo(() => courses.filter((c) => !c.isPublished), [courses]);

  const totalEnrollments = useMemo(
    () => courses.reduce((sum, c) => sum + (c.studentCount ?? 0), 0),
    [courses],
  );
  const totalResources = useMemo(
    () => courses.reduce((sum, c) => sum + (c.materialCount ?? 0), 0),
    [courses],
  );

  const avgStudentsPerCourse =
    courses.length > 0 ? (totalEnrollments / courses.length).toFixed(1) : '0.0';
  const avgResourcesPerCourse =
    courses.length > 0 ? (totalResources / courses.length).toFixed(1) : '0.0';

  const activeRate = users.length > 0 ? Math.round((activeUsers.length / users.length) * 100) : 100;
  const publishRate =
    courses.length > 0 ? Math.round((publishedCourses.length / courses.length) * 100) : 0;

  const weeklyLearnerPoints = useMemo<WeeklyPoint[]>(() => {
    const now = Date.now();
    const weekMs = 7 * 24 * 60 * 60 * 1000;
    const activeLearners = users.filter((u) => u.role === 'student' && u.isActive);

    return Array.from({ length: 8 }).map((_, idx) => {
      const weeksAgo = 7 - idx;
      const weekEnd = now - weeksAgo * weekMs;
      const count = activeLearners.filter((u) => {
        const created = Date.parse(u.createdAt);
        return Number.isNaN(created) ? weeksAgo === 0 : created <= weekEnd;
      }).length;
      return { label: `W${idx + 1}`, value: count };
    });
  }, [users]);

  const coursesNeedingAttention = useMemo(() => {
    return courses.filter(
      (c) => (c.teacherCount ?? 0) === 0 || (c.materialCount ?? 0) === 0 || (c.studentCount ?? 0) === 0,
    );
  }, [courses]);

  const categoryCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of courses) {
      const cat = c.category || 'General';
      map.set(cat, (map.get(cat) ?? 0) + 1);
    }
    return Array.from(map.entries())
      .map(([category, count]) => ({ category, count }))
      .sort((a, b) => b.count - a.count);
  }, [courses]);

  const roleSlices: DonutSlice[] = [
    { label: 'Students', value: students.length, color: '#1e6055' },
    { label: 'Instructors', value: teachers.length, color: '#6d28d2' },
    { label: 'Admins', value: admins.length, color: '#b4690e' },
  ];

  return (
    <div className="space-y-6">
      {/* Top 4 KPI Stat Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-[8px] border border-[#eef0f6] bg-white p-5 shadow-[0_2px_10px_rgba(16,24,40,0.03)]">
          <p className="text-xs font-medium text-[#667085]">All users</p>
          <p className="mt-2 text-3xl font-bold tracking-[-0.02em] tabular-nums text-[#101828]">
            {users.length}
          </p>
          <p className="mt-2 text-xs text-[#667085]">
            {admins.length} Admins · {teachers.length} Instructors · {students.length} Students
          </p>
        </div>

        <div className="rounded-[8px] border border-[#eef0f6] bg-white p-5 shadow-[0_2px_10px_rgba(16,24,40,0.03)]">
          <p className="text-xs font-medium text-[#667085]">Instructors</p>
          <p className="mt-2 text-3xl font-bold tracking-[-0.02em] tabular-nums text-[#101828]">
            {teachers.length}
          </p>
          <p className="mt-2 text-xs text-[#667085]">
            {teachers.filter((t) => t.canManageUsers).length} Delegated · {activeRate}% Active
          </p>
        </div>

        <div className="rounded-[8px] border border-[#eef0f6] bg-white p-5 shadow-[0_2px_10px_rgba(16,24,40,0.03)]">
          <p className="text-xs font-medium text-[#667085]">Students & enrollments</p>
          <p className="mt-2 text-3xl font-bold tracking-[-0.02em] tabular-nums text-[#101828]">
            {students.length}
          </p>
          <p className="mt-2 text-xs text-[#667085]">
            {totalEnrollments} Enrollments · {avgStudentsPerCourse} avg/course
          </p>
        </div>

        <div className="rounded-[8px] border border-[#eef0f6] bg-white p-5 shadow-[0_2px_10px_rgba(16,24,40,0.03)]">
          <p className="text-xs font-medium text-[#667085]">Courses & content</p>
          <p className="mt-2 text-3xl font-bold tracking-[-0.02em] tabular-nums text-[#101828]">
            {courses.length}
          </p>
          <p className="mt-2 text-xs text-[#667085]">
            {publishedCourses.length} Active · {totalResources} Resources
          </p>
        </div>
      </div>

      {/* Primary Charts Row: Weekly Active Learners Line Graph + Role Composition Donut */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Weekly Active Learners Line Chart */}
        <div className="rounded-[8px] border border-[#eef0f6] bg-white p-6 shadow-[0_2px_10px_rgba(16,24,40,0.03)] lg:col-span-7">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#1c1d1f]">Weekly active learners</h2>
              <p className="mt-0.5 text-xs text-[#6a6f73]">Last 8 weeks</p>
            </div>
            <span className="text-xs font-semibold tabular-nums text-[#6a6f73]">
              {students.length} learners · {totalEnrollments} enrollments
            </span>
          </div>

          <WeeklyLineChart points={weeklyLearnerPoints} />
        </div>

        {/* User Composition & Auth Health */}
        <div className="rounded-[8px] border border-[#eef0f6] bg-white p-6 shadow-[0_2px_10px_rgba(16,24,40,0.03)] lg:col-span-5">
          <div className="flex items-start justify-between gap-2 border-b border-[#eaecf0] pb-4">
            <div>
              <h2 className="text-base font-bold text-[#1c1d1f]">User & Role Distribution</h2>
              <p className="mt-0.5 text-xs text-[#6a6f73]">
                Account breakdown by role and authentication method
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateSection('users')}
              className="inline-flex items-center gap-1 text-xs font-bold text-[#6d28d2] hover:underline cursor-pointer"
            >
              Directory <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mt-5 flex flex-col items-center gap-6 sm:flex-row">
            <DonutChart slices={roleSlices} centerValue={users.length} centerLabel="Total Users" />
            <div className="w-full flex-1 space-y-3">
              {roleSlices.map((slice) => {
                const pct = users.length > 0 ? Math.round((slice.value / users.length) * 100) : 0;
                return (
                  <div key={slice.label} className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-2 font-medium text-[#344054]">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: slice.color }}
                      />
                      {slice.label}
                    </span>
                    <span className="font-bold tabular-nums text-[#1c1d1f]">
                      {slice.value} <span className="font-normal text-[#6a6f73]">({pct}%)</span>
                    </span>
                  </div>
                );
              })}

              <div className="border-t border-[#eaecf0] pt-3 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[#6a6f73]">Active Accounts</span>
                  <span className="font-semibold tabular-nums text-[#12b76a]">
                    {activeUsers.length} / {users.length} ({activeRate}%)
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#6a6f73]">Google SSO Linked</span>
                  <span className="font-semibold tabular-nums text-[#1c1d1f]">
                    {googleUsers.length} {googleUsers.length === 1 ? 'user' : 'users'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#6a6f73]">Email &amp; Password</span>
                  <span className="font-semibold tabular-nums text-[#1c1d1f]">
                    {users.length - googleUsers.length}{' '}
                    {users.length - googleUsers.length === 1 ? 'user' : 'users'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Row: Catalog Categories, Courses Needing Attention, Security Posture */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Catalog Health & Categories */}
        <div className="rounded-[8px] border border-[#eef0f6] bg-white p-6 shadow-[0_2px_10px_rgba(16,24,40,0.03)] lg:col-span-4">
          <div className="flex items-center justify-between border-b border-[#eaecf0] pb-3.5">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-[#6d28d2]" />
              <h2 className="text-sm font-bold text-[#1c1d1f]">Catalog Mix</h2>
            </div>
            <span className="text-xs font-semibold text-[#1e6055]">{publishRate}% Published</span>
          </div>

          <div className="mt-4 space-y-3">
            {categoryCounts.length === 0 ? (
              <p className="text-xs text-[#6a6f73]">No course categories yet.</p>
            ) : (
              categoryCounts.map((item) => {
                const pct = courses.length > 0 ? Math.round((item.count / courses.length) * 100) : 0;
                return (
                  <div key={item.category} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[#344054]">{item.category}</span>
                      <span className="tabular-nums text-[#6a6f73]">
                        {item.count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#f2f4f7]">
                      <div
                        className="h-full rounded-full bg-[#6d28d2]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}

            <div className="border-t border-[#eaecf0] pt-3 flex items-center justify-between text-xs">
              <span className="text-[#6a6f73]">Avg Resources / Course</span>
              <span className="font-bold tabular-nums text-[#1c1d1f]">{avgResourcesPerCourse}</span>
            </div>
          </div>
        </div>

        {/* Courses Needing Attention */}
        <div className="rounded-[8px] border border-[#eef0f6] bg-white p-6 shadow-[0_2px_10px_rgba(16,24,40,0.03)] lg:col-span-4">
          <div className="flex items-center justify-between border-b border-[#eaecf0] pb-3.5">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-[#b4690e]" />
              <h2 className="text-sm font-bold text-[#1c1d1f]">Readiness Checks</h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigateSection('courses')}
              className="text-xs font-bold text-[#6d28d2] hover:underline cursor-pointer"
            >
              All Courses
            </button>
          </div>

          {coursesNeedingAttention.length === 0 ? (
            <div className="mt-5 flex items-start gap-2.5 rounded-[8px] bg-[#ecfdf3] p-3 text-xs text-[#027a48]">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <span>Every course has instructors, students, and learning resources assigned.</span>
            </div>
          ) : (
            <div className="mt-3 divide-y divide-[#eaecf0]">
              {coursesNeedingAttention.slice(0, 4).map((c) => {
                const missing: string[] = [];
                if ((c.teacherCount ?? 0) === 0) missing.push('No instructor');
                if ((c.studentCount ?? 0) === 0) missing.push('No students');
                if ((c.materialCount ?? 0) === 0) missing.push('No resources');
                return (
                  <div key={c.id} className="flex items-center justify-between gap-2 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-[#1c1d1f]">{c.title}</p>
                      <p className="truncate text-[11px] text-[#b4690e]">{missing.join(' · ')}</p>
                    </div>
                    <Button size="sm" variant="secondary" onClick={() => onOpenCourse(c.id)}>
                      Manage
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Security & Platform Governance */}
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
                {settings?.allowTeacherDownloadToggle ? 'Allowed' : 'Admin Only'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-[#6a6f73]">
                <Clock className="h-3.5 w-3.5" /> Session TTL
              </span>
              <span className="font-semibold tabular-nums text-[#1c1d1f]">
                {settings ? `${Math.round(settings.sessionTtlMinutes / 60)} hrs` : '8 hrs'}
              </span>
            </div>

            <div className="border-t border-[#eaecf0] pt-3 flex flex-wrap gap-2">
              <Button size="sm" onClick={onCreateCourse}>
                <Plus className="h-3.5 w-3.5" /> New Course
              </Button>
              <Button size="sm" variant="secondary" onClick={() => onNavigateSection('users')}>
                Manage Users
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
