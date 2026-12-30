import { useEffect, useRef, useState } from 'react';
import { ArrowRight, BookOpen, ChevronRight, Compass, Home, LogOut, Menu, Search, X } from 'lucide-react';
import type { LmsClient } from '@lms/sdk';
import type { Course } from '@lms/shared';
import { Button } from '../components/button.js';
import { BrandLogo } from './brand-mark.js';
import { ThemeToggle } from './theme.js';

export interface PublicNavbarProps {
  siteName?: string;
  api?: LmsClient;
  isAuthenticated?: boolean;
  dashboardLabel?: string;
  initialQuery?: string;
  courses?: Course[];
  showLandingLinks?: boolean;
  onLogoClick?: () => void;
  onSearch?: (query: string) => void;
  onOpenCourse?: (courseId: string) => void;
  onOpenDashboard?: () => void;
  onOpenLogin: () => void;
  onOpenRegister: () => void;
  onLogout?: () => void;
}

export function PublicNavbar({
  siteName = 'Nexora',
  api,
  isAuthenticated = false,
  dashboardLabel = 'Dashboard',
  initialQuery = '',
  courses = [],
  showLandingLinks = false,
  onLogoClick,
  onSearch,
  onOpenCourse,
  onOpenDashboard,
  onOpenLogin,
  onOpenRegister,
  onLogout,
}: PublicNavbarProps) {
  const [query, setQuery] = useState(initialQuery);
  const [desktopDropdownOpen, setDesktopDropdownOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const searchBoxRef = useRef<HTMLFormElement>(null);
  const mobileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setQuery(initialQuery);
  }, [initialQuery]);

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setDesktopDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, []);

  useEffect(() => {
    if (mobileSearchOpen) {
      mobileInputRef.current?.focus();
    }
  }, [mobileSearchOpen]);

  const trimmed = query.trim().toLowerCase();
  const matchingCourses =
    trimmed.length > 0 && courses.length > 0
      ? courses
          .filter(
            (c) =>
              c.title.toLowerCase().includes(trimmed) ||
              c.category.toLowerCase().includes(trimmed) ||
              (c.description ?? '').toLowerCase().includes(trimmed),
          )
          .slice(0, 6)
      : [];

  const submitSearch = (value: string) => {
    setDesktopDropdownOpen(false);
    setMobileSearchOpen(false);
    if (onSearch) {
      onSearch(value.trim());
    }
  };

  const renderCourseMatchRow = (c: Course, closeDropdown: () => void, rowPadding = 'px-4 py-2.5') => {
    const thumbSrc = api?.resolveAssetUrl(c.thumbnailUrl);
    return (
      <button
        key={c.id}
        type="button"
        onClick={() => {
          closeDropdown();
          if (onOpenCourse) {
            onOpenCourse(c.id);
          } else {
            onOpenLogin();
          }
        }}
        className={`flex w-full items-center gap-3 ${rowPadding} text-left transition hover:bg-[#f7f9fa] cursor-pointer`}
      >
        {thumbSrc ? (
          <img
            src={thumbSrc}
            alt={c.title}
            loading="lazy"
            decoding="async"
            className="h-10 w-16 shrink-0 rounded-[4px] object-cover"
          />
        ) : (
          <span className="flex h-10 w-16 shrink-0 items-center justify-center rounded-[4px] bg-[#f2f4f7] text-[#6a6f73]">
            <Search className="h-4 w-4" />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-[#1c1d1f]">{c.title}</p>
          <p className="truncate text-xs text-[#6a6f73]">
            {c.category} · {c.level}
          </p>
        </div>
        <ArrowRight className="h-4 w-4 shrink-0 text-[#6d28d2]" />
      </button>
    );
  };

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-[#d1d7dc] bg-white shadow-xs">
        {/* Mobile Udemy-style Single-Row Header (< md) */}
        <div className="flex h-14 items-center justify-between px-4 md:hidden">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Toggle menu"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[#1c1d1f] hover:bg-[#f7f9fa] cursor-pointer"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>

          <button
            type="button"
            onClick={onLogoClick}
            className="inline-flex items-center cursor-pointer"
          >
            <BrandLogo siteName={siteName} />
          </button>

          <div className="flex items-center gap-1">
            <ThemeToggle className="h-9 w-9 px-0 border-transparent bg-transparent" />
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                setMobileSearchOpen(true);
              }}
              aria-label="Open search"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[#1c1d1f] hover:bg-[#f7f9fa] cursor-pointer"
            >
              <Search className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Mobile Slide-Over Sidebar Drawer + Backdrop */}
        <div
          aria-hidden={!mobileMenuOpen}
          onClick={() => setMobileMenuOpen(false)}
          className={`fixed inset-0 z-50 bg-[#101828]/45 backdrop-blur-[1px] transition-opacity duration-200 md:hidden ${
            mobileMenuOpen ? 'opacity-100' : 'pointer-events-none opacity-0'
          }`}
        />
        <aside
          aria-label="Mobile navigation"
          className={`fixed inset-y-0 left-0 z-50 flex w-[290px] max-w-[84vw] flex-col justify-between border-r border-[#d1d7dc] bg-white shadow-2xl transition-transform duration-250 ease-out md:hidden ${
            mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          <div className="flex-1 overflow-y-auto">
            {/* Drawer Header */}
            <div className="flex h-14 items-center justify-between border-b border-[#d1d7dc] px-4">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onLogoClick?.();
                }}
                className="inline-flex items-center cursor-pointer"
              >
                <BrandLogo siteName={siteName} />
              </button>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close menu"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#6a6f73] transition hover:bg-[#f7f9fa] hover:text-[#1c1d1f] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Primary Navigation */}
            <nav className="space-y-1 px-3 py-4">
              <p className="px-3 pb-1 text-[11px] font-bold uppercase tracking-[0.1em] text-[#6a6f73]">
                Menu
              </p>

              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onLogoClick?.();
                }}
                className="flex w-full items-center justify-between rounded-[8px] px-3 py-2.5 text-left text-sm font-semibold text-[#1c1d1f] transition hover:bg-[#f7f9fa] cursor-pointer"
              >
                <span className="flex items-center gap-3">
                  <Home className="h-4 w-4 text-[#6d28d2]" />
                  <span>Home</span>
                </span>
                <ChevronRight className="h-4 w-4 text-[#98a2b3]" />
              </button>

              {onSearch ? (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onSearch('');
                  }}
                  className="flex w-full items-center justify-between rounded-[8px] px-3 py-2.5 text-left text-sm font-semibold text-[#1c1d1f] transition hover:bg-[#f7f9fa] cursor-pointer"
                >
                  <span className="flex items-center gap-3">
                    <Compass className="h-4 w-4 text-[#6d28d2]" />
                    <span>Explore Courses</span>
                  </span>
                  <ChevronRight className="h-4 w-4 text-[#98a2b3]" />
                </button>
              ) : null}

              {isAuthenticated && onOpenDashboard ? (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenDashboard();
                  }}
                  className="flex w-full items-center justify-between rounded-[8px] px-3 py-2.5 text-left text-sm font-semibold text-[#1c1d1f] transition hover:bg-[#f7f9fa] cursor-pointer"
                >
                  <span className="flex items-center gap-3">
                    <BookOpen className="h-4 w-4 text-[#6d28d2]" />
                    <span>{dashboardLabel}</span>
                  </span>
                  <ChevronRight className="h-4 w-4 text-[#98a2b3]" />
                </button>
              ) : null}
            </nav>

            {/* Quick Topics */}
            {onSearch ? (
              <div className="border-t border-[#eaecf0] px-3 py-4">
                <p className="px-3 pb-2 text-[11px] font-bold uppercase tracking-[0.1em] text-[#6a6f73]">
                  Popular Topics
                </p>
                <div className="space-y-0.5">
                  {['Engineering', 'Web Development', 'Data Science', 'Generative AI', 'Cloud Computing'].map(
                    (topic) => (
                      <button
                        key={topic}
                        type="button"
                        onClick={() => {
                          setMobileMenuOpen(false);
                          onSearch(topic);
                        }}
                        className="flex w-full items-center justify-between rounded-[8px] px-3 py-2 text-left text-xs font-medium text-[#2d2f31] transition hover:bg-[#f7f9fa] cursor-pointer"
                      >
                        <span>{topic}</span>
                        <ChevronRight className="h-3.5 w-3.5 text-[#98a2b3]" />
                      </button>
                    ),
                  )}
                </div>
              </div>
            ) : null}
          </div>

          {/* Drawer Footer Actions */}
          <div className="border-t border-[#eaecf0] bg-[#f9fafb] px-4 py-3">
            {isAuthenticated ? (
              <div className="flex items-center gap-2.5">
                <ThemeToggle className="h-10 w-10 shrink-0 px-0" />
                {onLogout ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    className="h-10 flex-1 py-2.5"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onLogout();
                    }}
                  >
                    <LogOut className="h-4 w-4" />
                    Logout
                  </Button>
                ) : null}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenLogin();
                  }}
                >
                  Log in
                </Button>
                <Button
                  size="sm"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenRegister();
                  }}
                >
                  Sign up
                </Button>
              </div>
            )}
          </div>
        </aside>

        {/* Desktop Header (md+) */}
        <div className="mx-auto hidden max-w-[1340px] items-center justify-between gap-4 px-6 py-3 md:flex">
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={onLogoClick}
              className="inline-flex shrink-0 items-center cursor-pointer"
            >
              <BrandLogo siteName={siteName} />
            </button>

            {showLandingLinks ? (
              <>
                <a
                  href="#skills"
                  onClick={(e) => {
                    e.preventDefault();
                    document
                      .getElementById('skills')
                      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }}
                  className="hidden text-sm font-medium text-[#2d2f31] transition-colors hover:text-[#6d28d2] lg:inline"
                >
                  Explore
                </a>
                <a
                  href="#tracks"
                  onClick={(e) => {
                    e.preventDefault();
                    document
                      .getElementById('tracks')
                      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }}
                  className="hidden text-sm font-medium text-[#2d2f31] transition-colors hover:text-[#6d28d2] lg:inline"
                >
                  Tracks
                </a>
              </>
            ) : null}
          </div>

          <form
            ref={searchBoxRef}
            onSubmit={(e) => {
              e.preventDefault();
              submitSearch(query);
            }}
            className="relative flex flex-1 max-w-2xl"
          >
            <div className="relative w-full">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6a6f73]" />
              <input
                type="search"
                value={query}
                onFocus={() => setDesktopDropdownOpen(true)}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setDesktopDropdownOpen(true);
                }}
                placeholder="Search for anything"
                className="w-full rounded-full border border-[#2d2f31]/40 bg-[#f7f9fa] py-2.5 pl-11 pr-4 text-sm text-[#2d2f31] placeholder:text-[#6a6f73] focus:border-[#6d28d2] focus:bg-white focus:outline-none"
              />
            </div>

            {desktopDropdownOpen && trimmed.length > 0 && matchingCourses.length > 0 ? (
              <div className="absolute left-0 right-0 top-full z-50 mt-2 overflow-hidden rounded-[8px] border border-[#d1d7dc] bg-white shadow-xl">
                <div className="divide-y divide-[#eef1f4]">
                  {matchingCourses.map((c) =>
                    renderCourseMatchRow(c, () => setDesktopDropdownOpen(false)),
                  )}
                  {onSearch ? (
                    <button
                      type="button"
                      onClick={() => submitSearch(query)}
                      className="flex w-full items-center justify-center gap-1.5 bg-[#f7f9fa] px-4 py-2.5 text-xs font-bold text-[#5b3df5] transition hover:bg-[#eef1f4] cursor-pointer"
                    >
                      <span>View all results for &ldquo;{query.trim()}&rdquo;</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </div>
              </div>
            ) : null}
          </form>

          <div className="flex shrink-0 items-center gap-2.5">
            <ThemeToggle />
            {isAuthenticated && onOpenDashboard ? (
              <>
                <Button size="sm" onClick={onOpenDashboard}>
                  {dashboardLabel}
                </Button>
                {onLogout ? (
                  <Button size="sm" variant="secondary" onClick={onLogout}>
                    Logout
                  </Button>
                ) : null}
              </>
            ) : (
              <>
                <Button size="sm" variant="secondary" onClick={onOpenLogin}>
                  Log in
                </Button>
                <Button size="sm" onClick={onOpenRegister}>
                  Sign up
                </Button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Full-Screen Udemy-style Mobile Search Overlay */}
      {mobileSearchOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Search courses"
          className="fixed inset-0 z-50 flex flex-col bg-white md:hidden"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitSearch(query);
            }}
            className="flex h-14 items-center gap-3 border-b border-[#d1d7dc] px-4"
          >
            <Search className="h-4 w-4 shrink-0 text-[#6a6f73]" />
            <input
              ref={mobileInputRef}
              type="text"
              enterKeyHint="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search for anything"
              className="min-w-0 flex-1 bg-transparent text-sm text-[#1c1d1f] placeholder:text-[#6a6f73] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setMobileSearchOpen(false)}
              aria-label="Close search"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#1c1d1f] hover:bg-[#f7f9fa] cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </form>

          <div className="flex-1 overflow-y-auto px-4 py-3">
            {trimmed.length > 0 && matchingCourses.length > 0 ? (
              <div className="divide-y divide-[#eef1f4]">
                {matchingCourses.map((c) =>
                  renderCourseMatchRow(c, () => setMobileSearchOpen(false), 'py-3'),
                )}
                {onSearch ? (
                  <button
                    type="button"
                    onClick={() => submitSearch(query)}
                    className="flex w-full items-center justify-center gap-1.5 py-3 text-xs font-bold text-[#5b3df5] cursor-pointer"
                  >
                    <span>See all results for &ldquo;{query.trim()}&rdquo;</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </div>
            ) : trimmed.length > 0 && onSearch ? (
              <button
                type="button"
                onClick={() => submitSearch(query)}
                className="flex w-full items-center gap-3 py-3 text-left text-sm font-medium text-[#5b3df5] cursor-pointer"
              >
                <Search className="h-4 w-4 shrink-0" />
                <span>Search for &ldquo;{query.trim()}&rdquo;</span>
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </>
  );
}
