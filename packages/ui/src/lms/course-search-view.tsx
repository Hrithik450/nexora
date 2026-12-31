import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Star } from 'lucide-react';
import type { LmsClient } from '@lms/sdk';
import type { Course } from '@lms/shared';
import { Button } from '../components/button.js';
import { Card } from '../components/card.js';
import { CourseCardGridSkeleton } from '../components/skeleton.js';
import courseCloud from '../assets/course-cloud.jpg';
import courseFullstack from '../assets/course-fullstack.jpg';
import courseMl from '../assets/course-ml.jpg';
import courseSecurity from '../assets/course-security.jpg';
import { PublicNavbar } from './public-navbar.js';

export interface CourseSearchViewProps {
  api: LmsClient;
  siteName: string;
  initialQuery: string;
  isAuthenticated?: boolean;
  dashboardLabel?: string;
  onSearch: (query: string) => void;
  onBackHome: () => void;
  onOpenLogin: () => void;
  onOpenRegister: () => void;
  onOpenDashboard?: () => void;
  onOpenCourse?: (courseId: string) => void;
  onLogout?: () => void;
}

const FALLBACK_COVERS = [courseFullstack, courseSecurity, courseMl, courseCloud];

function coverForCourse(course: Course, index: number): string {
  const cat = course.category.toLowerCase();
  if (cat.includes('security') || cat.includes('crypto')) return courseSecurity;
  if (cat.includes('data') || cat.includes('machine') || cat.includes('ai')) return courseMl;
  if (cat.includes('cloud') || cat.includes('it')) return courseCloud;
  return FALLBACK_COVERS[index % FALLBACK_COVERS.length] ?? courseFullstack;
}

type SortOption = 'relevant' | 'newest' | 'popular';

const SORT_LABELS: Record<SortOption, string> = {
  relevant: 'Most Relevant',
  newest: 'Newest',
  popular: 'Most Popular',
};

interface PillDropdownOption {
  value: string;
  label: string;
}

interface PillDropdownProps {
  ariaLabel: string;
  displayLabel: string;
  value: string;
  options: PillDropdownOption[];
  onChange: (value: string) => void;
  bold?: boolean;
}

function PillDropdown({
  ariaLabel,
  displayLabel,
  value,
  options,
  onChange,
  bold = false,
}: PillDropdownProps) {
  const [open, setOpen] = useState(false);
  const [alignRight, setAlignRight] = useState(false);
  const [menuStyle, setMenuStyle] = useState<{ maxWidth: string }>({
    maxWidth: 'calc(100vw - 2rem)',
  });
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const toggleOpen = () => {
    if (!open && containerRef.current && typeof window !== 'undefined') {
      const rect = containerRef.current.getBoundingClientRect();
      const menuWidth = 200;
      const fitsLeft = rect.left + menuWidth <= window.innerWidth - 16;
      const fitsRight = rect.right - menuWidth >= 16;
      const useRight = !fitsLeft && fitsRight;
      setAlignRight(useRight);
      const availableWidth = useRight ? rect.right - 16 : window.innerWidth - rect.left - 16;
      setMenuStyle({ maxWidth: `${Math.max(160, Math.floor(availableWidth))}px` });
    }
    setOpen((prev) => !prev);
  };

  return (
    <div ref={containerRef} className="relative inline-block">
      <button
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={toggleOpen}
        className={`inline-flex items-center gap-1.5 rounded-full border bg-white px-3.5 py-2 text-xs transition hover:bg-[#f7f9fa] cursor-pointer ${
          bold ? 'font-bold' : 'font-semibold'
        } ${open ? 'border-[#6d28d2] text-[#1c1d1f]' : 'border-[#d1d7dc] text-[#1c1d1f]'}`}
      >
        <span>{displayLabel}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 text-[#6a6f73] transition-transform ${open ? 'rotate-180 text-[#6d28d2]' : ''}`}
        />
      </button>

      {open ? (
        <div
          role="listbox"
          style={menuStyle}
          className={`absolute top-full z-40 mt-1.5 w-48 max-h-60 overflow-y-auto rounded-[8px] border border-[#e4e7ec] bg-white p-1 shadow-lg ${
            alignRight ? 'right-0' : 'left-0'
          }`}
        >
          {options.map((opt) => {
            const active = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`flex w-full items-center gap-2 rounded-[6px] px-3 py-2 text-left text-xs font-semibold transition hover:bg-[#f7f9fa] cursor-pointer ${
                  active ? 'bg-[#f5efff]/60 text-[#5b3df5]' : 'text-[#1c1d1f]'
                }`}
              >
                <Check className={`h-3.5 w-3.5 shrink-0 ${active ? 'opacity-100' : 'opacity-0'}`} />
                <span className="truncate">{opt.label}</span>
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

export function CourseSearchView({
  api,
  siteName,
  initialQuery,
  isAuthenticated = false,
  dashboardLabel = 'Dashboard',
  onSearch,
  onBackHome,
  onOpenLogin,
  onOpenRegister,
  onOpenDashboard,
  onOpenCourse,
  onLogout,
}: CourseSearchViewProps) {
  const [courses, setCourses] = useState<Course[]>([]);
  const [allCategories, setAllCategories] = useState<string[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const pageSize = 12;
  const [loading, setLoading] = useState(true);

  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedLevel, setSelectedLevel] = useState<string>('all');
  const [selectedLanguage, setSelectedLanguage] = useState<string>('all');
  const [sortBy, setSortBy] = useState<SortOption>('relevant');

  useEffect(() => {
    setPage(1);
  }, [initialQuery, selectedCategory, selectedLevel, selectedLanguage, sortBy]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api
      .listPublicCourses({
        q: initialQuery.trim() || undefined,
        category: selectedCategory !== 'all' ? selectedCategory : undefined,
        level: selectedLevel !== 'all' ? selectedLevel : undefined,
        language: selectedLanguage !== 'all' ? selectedLanguage : undefined,
        sort: sortBy,
        page,
        pageSize,
      })
      .then((res) => {
        if (cancelled) return;
        setCourses(res.courses);
        setTotal(res.total);
        setTotalPages(res.totalPages);
        if (res.categories && res.categories.length > 0) {
          setAllCategories(res.categories);
        }
      })
      .catch(() => {
        if (cancelled) return;
        setCourses([]);
        setTotal(0);
        setTotalPages(1);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [api, initialQuery, selectedCategory, selectedLevel, selectedLanguage, sortBy, page]);

  const categories = useMemo(
    () =>
      allCategories.length > 0
        ? allCategories
        : Array.from(new Set(courses.map((c) => c.category).filter(Boolean))).sort(),
    [allCategories, courses],
  );
  const levels = useMemo(
    () => ['Beginner', 'Intermediate', 'Advanced'],
    [],
  );
  const languages = useMemo(
    () => Array.from(new Set(courses.map((c) => c.language).filter(Boolean))).sort(),
    [courses],
  );

  const filteredCourses = useMemo(() => {
    if (sortBy === 'popular') {
      return [...courses].sort((a, b) => (b.studentCount ?? 0) - (a.studentCount ?? 0));
    }
    return courses;
  }, [courses, sortBy]);

  const handleOpen = (courseId: string) => {
    if (isAuthenticated && onOpenCourse) {
      onOpenCourse(courseId);
    } else {
      onOpenLogin();
    }
  };

  return (
    <div className="min-h-screen overflow-x-hidden bg-white text-[#2d2f31]">
      <PublicNavbar
        siteName={siteName}
        api={api}
        isAuthenticated={isAuthenticated}
        dashboardLabel={dashboardLabel}
        initialQuery={initialQuery}
        courses={courses}
        onLogoClick={onBackHome}
        onSearch={onSearch}
        onOpenCourse={handleOpen}
        onOpenDashboard={onOpenDashboard}
        onOpenLogin={onOpenLogin}
        onOpenRegister={onOpenRegister}
        onLogout={onLogout}
      />

      <main className="mx-auto max-w-[1340px] space-y-5 px-4 py-5 sm:px-6 sm:py-6">
        {initialQuery.trim() ? (
          <p className="text-xs text-[#6a6f73]">
            Showing {total} {total === 1 ? 'result' : 'results'} for{' '}
            <strong className="text-[#1c1d1f]">&ldquo;{initialQuery.trim()}&rdquo;</strong>
          </p>
        ) : null}

        {/* Custom Filter Pills + Sort Dropdown */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <PillDropdown
              ariaLabel="Filter by category"
              displayLabel={selectedCategory === 'all' ? 'Category: All' : selectedCategory}
              value={selectedCategory}
              options={[
                { value: 'all', label: 'Category: All' },
                ...categories.map((cat) => ({ value: cat, label: cat })),
              ]}
              onChange={setSelectedCategory}
            />

            <PillDropdown
              ariaLabel="Filter by level"
              displayLabel={selectedLevel === 'all' ? 'Level: All' : selectedLevel}
              value={selectedLevel}
              options={[
                { value: 'all', label: 'Level: All' },
                ...levels.map((lvl) => ({ value: lvl, label: lvl })),
              ]}
              onChange={setSelectedLevel}
            />

            <PillDropdown
              ariaLabel="Filter by language"
              displayLabel={selectedLanguage === 'all' ? 'Language: All' : selectedLanguage}
              value={selectedLanguage}
              options={[
                { value: 'all', label: 'Language: All' },
                ...languages.map((lang) => ({ value: lang, label: lang })),
              ]}
              onChange={setSelectedLanguage}
            />
          </div>

          <PillDropdown
            ariaLabel="Sort courses"
            displayLabel={SORT_LABELS[sortBy]}
            value={sortBy}
            options={(Object.keys(SORT_LABELS) as SortOption[]).map((opt) => ({
              value: opt,
              label: SORT_LABELS[opt],
            }))}
            onChange={(next) => setSortBy(next as SortOption)}
            bold
          />
        </div>

        {/* Course Cards Grid */}
        {loading ? (
          <CourseCardGridSkeleton count={3} />
        ) : filteredCourses.length === 0 ? (
          <div className="rounded-[12px] border border-[#eaecf0] bg-[#f9fafb] px-6 py-12 text-center">
            <p className="text-sm font-semibold text-[#1c1d1f]">No matching courses found</p>
            <p className="mt-1 text-xs text-[#6a6f73]">
              Try adjusting your search query or clearing active filters.
            </p>
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredCourses.map((c, idx) => {
              const secs = c.totalDurationSeconds ?? 0;
              const durationChip =
                secs >= 3600
                  ? `${(secs / 3600).toFixed(1).replace(/\.0$/, '')} total hours`
                  : secs >= 60
                    ? `${Math.round(secs / 60)} mins`
                    : null;
              const ratingVal = (c.averageRating ?? 0).toFixed(1);
              const revCount = c.reviewCount ?? 0;

              return (
                <Card
                  key={c.id}
                  onClick={() => handleOpen(c.id)}
                  className="group flex cursor-pointer flex-col gap-2.5 !p-3 transition hover:border-[#d0d5dd] hover:shadow-md"
                >
                  <div className="relative aspect-video overflow-hidden rounded-[6px] border border-[#d1d7dc]/80 bg-[#1c1d1f]">
                    <img
                      src={api.resolveAssetUrl(c.thumbnailUrl) ?? coverForCourse(c, idx)}
                      alt={c.title}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                    />
                  </div>
                  <h2 className="line-clamp-2 min-h-[2.75rem] text-base font-bold leading-snug text-[#1c1d1f] group-hover:text-[#5b3df5]">
                    {c.title}
                  </h2>
                  <p className="line-clamp-1 text-xs text-[#6a6f73]">{c.category}</p>
                  <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-1 text-[11px] font-medium text-[#475467]">
                    <span className="inline-flex items-center gap-1 rounded-[4px] border border-[#d1d7dc] bg-white px-2 py-0.5 font-semibold text-[#1c1d1f]">
                      <Star className="h-3 w-3 fill-[#b4690e] text-[#b4690e]" />
                      {ratingVal}
                    </span>
                    <span className="rounded-[4px] border border-[#d1d7dc] bg-white px-2 py-0.5">
                      {revCount} {revCount === 1 ? 'rating' : 'ratings'}
                    </span>
                    {durationChip ? (
                      <span className="rounded-[4px] border border-[#d1d7dc] bg-white px-2 py-0.5">
                        {durationChip}
                      </span>
                    ) : null}
                  </div>
                </Card>
              );
            })}
          </div>
        )}

        {!loading && total > 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#eaecf0] pt-4 text-xs text-[#667085]">
            <span>
              Showing {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, total)} of {total}{' '}
              {total === 1 ? 'course' : 'courses'}
            </span>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="secondary"
                disabled={page <= 1}
                onClick={() => {
                  setPage((p) => Math.max(1, p - 1));
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              >
                Previous
              </Button>
              <span className="font-medium tabular-nums text-[#344054]">
                Page {page} of {totalPages}
              </span>
              <Button
                size="sm"
                variant="secondary"
                disabled={page >= totalPages}
                onClick={() => {
                  setPage((p) => Math.min(totalPages, p + 1));
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              >
                Next
              </Button>
            </div>
          </div>
        ) : null}
      </main>
    </div>
  );
}
