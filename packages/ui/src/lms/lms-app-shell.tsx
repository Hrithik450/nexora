import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  LayoutDashboard,
  LogOut,
  Menu,
  UserCircle,
  Users,
  X,
} from 'lucide-react';
import { LmsClient } from '@lms/sdk';
import { AppError, type AuthResponse, type PlatformSettings, type UserSummary } from '@lms/shared';
import { AppBootSkeleton } from '../components/skeleton.js';
import { ToastViewport } from '../components/toast.js';
import { AdminDashboard } from './admin-dashboard.js';
import { BrandLogo } from './brand-mark.js';
import { CourseCreateView } from './course-create-view.js';
import { CourseDetailView } from './course-detail-view.js';
import { CourseLearnView } from './course-learn-view.js';
import { CourseManageView } from './course-manage-view.js';
import { CourseSearchView } from './course-search-view.js';
import { InfoPageView } from './info-page-view.js';
import { LandingView } from './landing-view.js';
import { LoginView } from './login-view.js';
import { ProfileView } from './profile-view.js';
import { PublicNavbar } from './public-navbar.js';
import { defaultPathForRole, useAppRouter } from './router.js';
import { SiteFooter } from './site-footer.js';
import { StudentDashboard } from './student-dashboard.js';
import { TeacherDashboard } from './teacher-dashboard.js';
import { ThemeToggle } from './theme.js';

const TOKEN_STORAGE_KEY = 'lms_access_token';
const USER_STORAGE_KEY = 'lms_user';

function readStoredUser(): UserSummary | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(USER_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as UserSummary) : null;
  } catch {
    return null;
  }
}

const DEFAULT_SETTINGS: PlatformSettings = {
  siteName: 'Nexora',
  allowTeacherDownloadToggle: false,
  sessionTtlMinutes: 480,
  updatedAt: new Date(0).toISOString(),
};

export interface LmsAppShellProps {
  apiBaseUrl: string;
  platformLabel?: string;
  webAppUrl?: string;
  googleReturnTo?: string;
  onOpenExternalAuth?: (url: string) => void;
}

export function LmsAppShell({
  apiBaseUrl,
  platformLabel,
  webAppUrl,
  googleReturnTo,
  onOpenExternalAuth,
}: LmsAppShellProps) {
  const { route, navigate } = useAppRouter();
  const [user, setUser] = useState<UserSummary | null>(() => readStoredUser());
  const [settings, setSettings] = useState<PlatformSettings>(DEFAULT_SETTINGS);
  const [initialAuthError, setInitialAuthError] = useState<string | null>(null);
  const [booting, setBooting] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const hasToken = Boolean(localStorage.getItem(TOKEN_STORAGE_KEY));
    return hasToken && !readStoredUser();
  });
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [courseReturnPath, setCourseReturnPath] = useState<string>('');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (
      route.kind === 'landing' ||
      route.kind === 'search' ||
      route.kind === 'student-courses' ||
      route.kind === 'admin' ||
      route.kind === 'teacher' ||
      route.kind === 'course-manage'
    ) {
      setCourseReturnPath(window.location.pathname + window.location.search);
    }
  }, [route]);

  const clearSession = useCallback(() => {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    localStorage.removeItem(USER_STORAGE_KEY);
    setUser(null);
    setSettings(DEFAULT_SETTINGS);
    navigate('/', true);
  }, [navigate]);

  const api = useMemo(
    () =>
      new LmsClient({
        baseUrl: apiBaseUrl,
        getToken: () => localStorage.getItem(TOKEN_STORAGE_KEY),
        onUnauthorized: clearSession,
      }),
    [apiBaseUrl, clearSession],
  );

  useEffect(() => {
    let hadOAuthToken = false;
    if (typeof window !== 'undefined') {
      const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
      const urlParams = new URLSearchParams(window.location.search);
      const oauthToken = hashParams.get('auth_token');
      const oauthError = urlParams.get('auth_error');

      if (oauthToken) {
        hadOAuthToken = true;
        localStorage.setItem(TOKEN_STORAGE_KEY, oauthToken);
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      } else if (oauthError) {
        setInitialAuthError(oauthError);
        urlParams.delete('auth_error');
        const nextSearch = urlParams.toString();
        navigate('/login' + (nextSearch ? `?${nextSearch}` : ''), true);
      }
    }

    const token = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (!token) {
      localStorage.removeItem(USER_STORAGE_KEY);
      setUser(null);
      setBooting(false);
      return;
    }

    let cancelled = false;
    api
      .me()
      .then((meRes) => {
        if (cancelled) return;
        localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(meRes.user));
        setUser(meRes.user);
        if (hadOAuthToken) {
          if (webAppUrl && (meRes.user.role === 'admin' || meRes.user.role === 'teacher')) {
            navigate('/', true);
          } else {
            navigate(defaultPathForRole(meRes.user.role), true);
          }
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof AppError && err.status === 401) {
          clearSession();
        }
      })
      .finally(() => {
        if (!cancelled) setBooting(false);
      });

    api
      .getSettings()
      .then((settingsRes) => {
        if (!cancelled) setSettings(settingsRes.settings);
      })
      .catch(() => {
        // Keep default settings on transient failure
      });

    return () => {
      cancelled = true;
    };
  }, [api, clearSession, navigate]);

  // Protect private routes when unauthenticated and enforce role routes when signed in
  useEffect(() => {
    if (booting) return;

    if (!user) {
      if (
        route.kind !== 'landing' &&
        route.kind !== 'search' &&
        route.kind !== 'page' &&
        route.kind !== 'login' &&
        route.kind !== 'signup'
      ) {
        navigate('/login', true);
      }
      return;
    }

    if (route.kind === 'login' || route.kind === 'signup') {
      navigate(defaultPathForRole(user.role), true);
      return;
    }
    if (route.kind === 'admin' && user.role !== 'admin') {
      navigate(defaultPathForRole(user.role), true);
      return;
    }
    if (route.kind === 'teacher' && user.role !== 'teacher') {
      navigate(defaultPathForRole(user.role), true);
      return;
    }
    if (route.kind === 'course-create' && user.role === 'student') {
      navigate(defaultPathForRole(user.role), true);
      return;
    }
    if (route.kind === 'course-manage' && user.role === 'student') {
      navigate(`/courses/${route.courseId}`, true);
      return;
    }
    if (
      webAppUrl &&
      (user.role === 'admin' || user.role === 'teacher') &&
      (route.kind === 'admin' ||
        route.kind === 'teacher' ||
        route.kind === 'course-create' ||
        route.kind === 'course-manage')
    ) {
      const target = `${webAppUrl.replace(/\/+$/, '')}${window.location.pathname}${window.location.search}`;
      if (onOpenExternalAuth) {
        navigate('/', true);
        onOpenExternalAuth(target);
      } else {
        window.location.assign(target);
      }
    }
  }, [booting, user, route, navigate, webAppUrl, onOpenExternalAuth]);

  const navItemRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [navIndicator, setNavIndicator] = useState<{
    top: number;
    height: number;
    visible: boolean;
  }>({ top: 0, height: 0, visible: false });

  const activeNavId =
    user?.role === 'admin'
      ? route.kind === 'profile'
        ? 'profile'
        : route.kind === 'admin' && route.section === 'users'
          ? 'users'
          : route.kind === 'admin' && route.section === 'courses'
            ? 'courses'
            : route.kind === 'course-create' || route.kind === 'course-manage'
              ? 'courses'
              : 'dashboard'
      : user?.role === 'teacher'
        ? route.kind === 'profile'
          ? 'profile'
          : (route.kind === 'teacher' && route.section === 'courses') ||
              route.kind === 'course-create' ||
              route.kind === 'course-manage'
            ? 'courses'
            : 'dashboard'
        : route.kind === 'profile'
          ? 'profile'
          : 'courses';

  useEffect(() => {
    const updateIndicator = () => {
      const btn = navItemRefs.current[activeNavId];
      if (!btn) {
        setNavIndicator((prev) => (prev.visible ? { ...prev, visible: false } : prev));
        return;
      }
      setNavIndicator({ top: btn.offsetTop, height: btn.offsetHeight, visible: true });
    };
    const raf = window.requestAnimationFrame(updateIndicator);
    window.addEventListener('resize', updateIndicator);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', updateIndicator);
    };
  }, [activeNavId, user?.role, mobileNavOpen, booting, route.kind]);

  const openDashboard = useCallback(() => {
    if (!user) {
      navigate('/login');
      return;
    }
    if (webAppUrl && (user.role === 'admin' || user.role === 'teacher')) {
      const target = `${webAppUrl.replace(/\/+$/, '')}${defaultPathForRole(user.role)}`;
      if (onOpenExternalAuth) {
        onOpenExternalAuth(target);
      } else {
        window.location.assign(target);
      }
      return;
    }
    navigate(defaultPathForRole(user.role));
  }, [user, webAppUrl, onOpenExternalAuth, navigate]);

  const handleLoginSuccess = async (auth: AuthResponse) => {
    localStorage.setItem(TOKEN_STORAGE_KEY, auth.token);
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(auth.user));
    setUser(auth.user);
    if (webAppUrl && (auth.user.role === 'admin' || auth.user.role === 'teacher')) {
      navigate('/', true);
    } else {
      navigate(defaultPathForRole(auth.user.role), true);
    }
    try {
      const s = await api.getSettings();
      setSettings(s.settings);
    } catch {
      // Fall back to default settings if settings fetch fails
    }
  };

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch {
      // Clear local session regardless of network errors
    } finally {
      clearSession();
    }
  };

  const renderShellContent = () => {
    if (booting) {
      return <AppBootSkeleton />;
    }

    if (!user) {
      if (route.kind === 'landing') {
        return (
          <LandingView
            api={api}
            siteName={settings.siteName}
            onOpenLogin={() => navigate('/login')}
            onOpenRegister={() => navigate('/signup')}
            onSearch={(q) => navigate(q.trim() ? `/search?q=${encodeURIComponent(q.trim())}` : '/search')}
            onOpenPage={(slug) => navigate(`/${slug}`)}
          />
        );
      }
      if (route.kind === 'page') {
        return (
          <InfoPageView
            slug={route.slug}
            siteName={settings.siteName}
            onBackHome={() => navigate('/')}
            onOpenLogin={() => navigate('/login')}
            onOpenRegister={() => navigate('/signup')}
            onOpenPage={(slug) => navigate(`/${slug}`)}
          />
        );
      }
      if (route.kind === 'search') {
        return (
          <CourseSearchView
            api={api}
            siteName={settings.siteName}
            initialQuery={route.query}
            onSearch={(q) => navigate(q.trim() ? `/search?q=${encodeURIComponent(q.trim())}` : '/search')}
            onBackHome={() => navigate('/')}
            onOpenLogin={() => navigate('/login')}
            onOpenRegister={() => navigate('/signup')}
          />
        );
      }
      const mode = route.kind === 'signup' ? 'register' : 'login';
      return (
        <LoginView
          key={mode}
          api={api}
          siteName={settings.siteName}
          initialMode={mode}
          initialError={initialAuthError}
          googleReturnTo={googleReturnTo}
          onOpenExternalAuth={onOpenExternalAuth}
          onBack={() => {
            setInitialAuthError(null);
            navigate('/');
          }}
          onOpenPage={(slug) => navigate(`/${slug}`)}
          onSuccess={(auth) => {
            setInitialAuthError(null);
            void handleLoginSuccess(auth);
          }}
        />
      );
    }

    if (route.kind === 'landing') {
      return (
        <LandingView
          api={api}
          siteName={settings.siteName}
          isAuthenticated
          dashboardLabel={user.role === 'student' ? 'My Courses' : 'Dashboard'}
          onOpenLogin={() => navigate(defaultPathForRole(user.role))}
          onOpenRegister={() => navigate(defaultPathForRole(user.role))}
          onOpenDashboard={openDashboard}
          onOpenCourse={(courseId) =>
            navigate(
              !webAppUrl && user.role === 'admin'
                ? `/admin/courses/${courseId}`
                : !webAppUrl && user.role === 'teacher'
                  ? `/instructor/courses/${courseId}`
                  : `/courses/${courseId}`,
            )
          }
          onSearch={(q) => navigate(q.trim() ? `/search?q=${encodeURIComponent(q.trim())}` : '/search')}
          onOpenPage={(slug) => navigate(`/${slug}`)}
          onLogout={() => void handleLogout()}
        />
      );
    }

    if (route.kind === 'page') {
      return (
        <InfoPageView
          slug={route.slug}
          siteName={settings.siteName}
          isAuthenticated
          onBackHome={() => navigate('/')}
          onOpenLogin={() => navigate(defaultPathForRole(user.role))}
          onOpenRegister={() => navigate(defaultPathForRole(user.role))}
          onOpenDashboard={openDashboard}
          onOpenPage={(slug) => navigate(`/${slug}`)}
        />
      );
    }

    if (route.kind === 'search') {
      return (
        <CourseSearchView
          api={api}
          siteName={settings.siteName}
          initialQuery={route.query}
          isAuthenticated
          dashboardLabel={user.role === 'student' ? 'My Courses' : 'Dashboard'}
          onSearch={(q) => navigate(q.trim() ? `/search?q=${encodeURIComponent(q.trim())}` : '/search')}
          onBackHome={() => navigate('/')}
          onOpenLogin={() => navigate(defaultPathForRole(user.role))}
          onOpenRegister={() => navigate(defaultPathForRole(user.role))}
          onOpenDashboard={openDashboard}
          onOpenCourse={(courseId) =>
            navigate(
              !webAppUrl && user.role === 'admin'
                ? `/admin/courses/${courseId}`
                : !webAppUrl && user.role === 'teacher'
                  ? `/instructor/courses/${courseId}`
                  : `/courses/${courseId}`,
            )
          }
          onLogout={() => void handleLogout()}
        />
      );
    }

    if (route.kind === 'course') {
      return (
        <div className="min-h-screen overflow-x-hidden bg-white text-[#2d2f31]">
          <PublicNavbar
            siteName={settings.siteName}
            api={api}
            isAuthenticated
            dashboardLabel={user.role === 'student' ? 'My Courses' : 'Dashboard'}
            onLogoClick={() => navigate('/')}
            onSearch={(q) => navigate(q ? `/search?q=${encodeURIComponent(q)}` : '/search')}
            onOpenDashboard={openDashboard}
            onOpenLogin={() => navigate(defaultPathForRole(user.role))}
            onOpenRegister={() => navigate(defaultPathForRole(user.role))}
            onLogout={() => void handleLogout()}
          />

          <main className="mx-auto max-w-[1340px] px-4 py-6 sm:px-6">
            <CourseDetailView
              api={api}
              courseId={route.courseId}
              onLessonNavigate={(lessonId) =>
                navigate(`/courses/${route.courseId}/learn/lecture/${lessonId}`)
              }
              currentUser={user}
              settings={settings}
              onBack={() =>
                navigate(
                  courseReturnPath ||
                    (user.role === 'admin'
                      ? `/admin/courses/${route.courseId}`
                      : user.role === 'teacher'
                        ? `/instructor/courses/${route.courseId}`
                        : '/'),
                )
              }
            />
          </main>

          <SiteFooter
            siteName={settings.siteName}
            onOpenLogin={() => navigate(defaultPathForRole(user.role))}
            onOpenRegister={() => navigate(defaultPathForRole(user.role))}
            onOpenPage={(slug) => navigate(`/${slug}`)}
          />
        </div>
      );
    }

    if (route.kind === 'course-learn') {
      return (
        <CourseLearnView
          api={api}
          courseId={route.courseId}
          lessonId={route.lessonId}
          currentUser={user}
          onSelectLesson={(lessonId) =>
            navigate(`/courses/${route.courseId}/learn/lecture/${lessonId}`)
          }
          onBackToOverview={() => navigate(`/courses/${route.courseId}`)}
        />
      );
    }

    const adminSection = route.kind === 'admin' ? route.section : 'dashboard';
    const teacherSection = route.kind === 'teacher' ? route.section : 'dashboard';

    const navLinks: {
      id: string;
      label: string;
      icon: typeof Users;
      active: boolean;
      onClick: () => void;
    }[] =
      user.role === 'admin'
        ? [
            {
              id: 'dashboard',
              label: 'Dashboard',
              icon: LayoutDashboard,
              active: route.kind === 'admin' && adminSection === 'dashboard',
              onClick: () => navigate('/admin/dashboard'),
            },
            {
              id: 'users',
              label: 'Users',
              icon: Users,
              active: route.kind === 'admin' && adminSection === 'users',
              onClick: () => navigate('/admin/users'),
            },
            {
              id: 'courses',
              label: 'Courses',
              icon: BookOpen,
              active:
                (route.kind === 'admin' && adminSection === 'courses') ||
                route.kind === 'course-create' ||
                route.kind === 'course-manage',
              onClick: () => navigate('/admin/courses'),
            },
            {
              id: 'profile',
              label: 'Profile',
              icon: UserCircle,
              active: route.kind === 'profile',
              onClick: () => navigate('/profile'),
            },
          ]
        : user.role === 'teacher'
          ? [
              {
                id: 'dashboard',
                label: 'Dashboard',
                icon: LayoutDashboard,
                active: route.kind === 'teacher' && teacherSection === 'dashboard',
                onClick: () => navigate('/instructor/dashboard'),
              },
              {
                id: 'courses',
                label: 'Courses',
                icon: BookOpen,
                active:
                  (route.kind === 'teacher' && teacherSection === 'courses') ||
                  route.kind === 'course-create' ||
                  route.kind === 'course-manage',
                onClick: () => navigate('/instructor/courses'),
              },
              {
                id: 'profile',
                label: 'Profile',
                icon: UserCircle,
                active: route.kind === 'profile',
                onClick: () => navigate('/profile'),
              },
            ]
          : [
              {
                id: 'courses',
                label: 'My Courses',
                icon: BookOpen,
                active: route.kind === 'student-courses',
                onClick: () => navigate('/courses'),
              },
              {
                id: 'profile',
                label: 'Profile',
                icon: UserCircle,
                active: route.kind === 'profile',
                onClick: () => navigate('/profile'),
              },
            ];

    return (
      <div className="min-h-screen bg-[#f4f5fb] text-[#1c1d1f] lg:flex">
        {/* MOBILE DRAWER BACKDROP */}
        <div
          aria-hidden={!mobileNavOpen}
          onClick={() => setMobileNavOpen(false)}
          className={`fixed inset-0 z-40 bg-[#101828]/45 backdrop-blur-[1px] transition-opacity duration-200 lg:hidden ${
            mobileNavOpen ? 'opacity-100' : 'pointer-events-none opacity-0'
          }`}
        />

        {/* STANDARD FULL-HEIGHT PURPLE SIDEBAR (Flush left, top, and bottom) */}
        <aside
          className={`fixed inset-y-0 left-0 z-50 flex w-[260px] max-w-[84vw] shrink-0 flex-col justify-between gap-4 bg-[#6d28d2] p-4 text-white shadow-xl transition-transform duration-300 ease-out lg:static lg:z-auto lg:sticky lg:top-0 lg:h-screen lg:w-[248px] lg:translate-x-0 lg:shadow-none ${
            mobileNavOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          <div className="space-y-5">
            {/* Brand + Vertically Centered Icon + Subtle Muted Role */}
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setMobileNavOpen(false);
                  navigate('/');
                }}
                className="flex items-center gap-3 text-left cursor-pointer"
                title="Go to Home"
              >
                <span className="brand-logo-box flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-[8px] border border-white/15 bg-white">
                  <BrandLogo siteName={settings.siteName} iconOnly />
                </span>
                <div className="flex flex-col leading-tight">
                  <span className="text-lg font-bold tracking-[-0.03em] text-white">
                    {settings.siteName}
                  </span>
                  <span className="text-[11px] font-medium capitalize text-white/70">
                    {user.role === 'teacher' ? 'Instructor' : user.role}
                  </span>
                </div>
              </button>
              <div className="flex items-center gap-1.5">
                {platformLabel ? (
                  <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-bold text-white/90">
                    {platformLabel}
                  </span>
                ) : null}
                <button
                  type="button"
                  onClick={() => setMobileNavOpen(false)}
                  aria-label="Close navigation menu"
                  className="flex h-8 w-8 items-center justify-center rounded-[8px] bg-white/10 text-white hover:bg-white/20 lg:hidden cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Sidebar Nav Items */}
            <nav aria-label="Workspace navigation" className="relative flex flex-col gap-1.5">
              {navIndicator.visible ? (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute left-0 right-0 top-0 rounded-[10px] bg-[#eceb98] shadow-xs transition-all duration-300 ease-out"
                  style={{
                    transform: `translateY(${navIndicator.top}px)`,
                    height: `${navIndicator.height}px`,
                  }}
                />
              ) : null}
              {navLinks.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    ref={(el) => {
                      navItemRefs.current[item.id] = el;
                    }}
                    type="button"
                    onClick={() => {
                      setMobileNavOpen(false);
                      item.onClick();
                    }}
                    className={`relative z-10 flex items-center gap-3 rounded-[10px] px-3 py-2.5 text-left text-sm font-bold transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60 cursor-pointer ${
                      item.active
                        ? `${!navIndicator.visible ? 'bg-[#eceb98] shadow-xs ' : ''}text-[#1c1d1f]`
                        : 'text-white/85 hover:bg-white/12 hover:text-white'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Bottom Theme + Logout */}
          <div className="flex items-center gap-2 border-t border-white/15 pt-3">
            <ThemeToggle variant="sidebar" className="h-9 w-9 shrink-0 px-0" />
            <button
              type="button"
              onClick={() => {
                setMobileNavOpen(false);
                void handleLogout();
              }}
              className="inline-flex h-9 flex-1 items-center justify-center gap-2 rounded-[10px] border border-white/20 bg-white/15 px-3 text-xs font-bold text-white transition hover:bg-white/25 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Logout</span>
            </button>
          </div>
        </aside>

        {/* MAIN RIGHT CONTENT WORKSPACE */}
        <div className="flex min-w-0 flex-1 flex-col gap-4 px-4 pt-3.5 pb-4 sm:gap-5 sm:px-6 sm:pt-6 sm:pb-4 lg:px-8 lg:pt-6 lg:pb-4">
          {/* MOBILE HAMBURGER TRIGGER */}
          <div className="flex items-center justify-start lg:hidden">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="inline-flex h-10 w-10 items-center justify-center rounded-[12px] border border-[#e4e7ec] bg-white text-[#1c1d1f] shadow-2xs transition hover:bg-[#f9fafb] cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>
          </div>

          <main className="mx-auto flex w-full max-w-[1400px] min-w-0 flex-1 flex-col">
            {route.kind === 'profile' ? (
              <ProfileView
                api={api}
                currentUser={user}
                onUserUpdated={(updated) => {
                  localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(updated));
                  setUser(updated);
                }}
              />
            ) : route.kind === 'course-create' ? (
              <CourseCreateView
                api={api}
                onCancel={() =>
                  navigate(user.role === 'admin' ? '/admin/courses' : '/instructor/courses')
                }
                onCreated={(courseId) =>
                  navigate(
                    user.role === 'admin'
                      ? `/admin/courses/${courseId}`
                      : `/instructor/courses/${courseId}`,
                  )
                }
              />
            ) : route.kind === 'course-manage' ? (
              <CourseManageView
                api={api}
                courseId={route.courseId}
                currentUser={user}
                settings={settings}
                onBack={() =>
                  navigate(user.role === 'admin' ? '/admin/courses' : '/instructor/courses')
                }
                onOpenPreview={(courseId) => navigate(`/courses/${courseId}`)}
              />
            ) : user.role === 'admin' ? (
              <AdminDashboard
                api={api}
                currentUser={user}
                settings={settings}
                activeSection={adminSection}
                onNavigateSection={(section) => navigate(`/admin/${section}`)}
                onCreateCourse={() => navigate('/admin/courses/new')}
                onOpenCourse={(courseId) => navigate(`/admin/courses/${courseId}`)}
              />
            ) : user.role === 'teacher' ? (
              <TeacherDashboard
                api={api}
                currentUser={user}
                settings={settings}
                activeSection={teacherSection}
                onNavigateSection={(section) => navigate(`/instructor/${section}`)}
                onCreateCourse={() => navigate('/instructor/courses/new')}
                onOpenCourse={(courseId) => navigate(`/instructor/courses/${courseId}`)}
              />
            ) : (
              <StudentDashboard
                api={api}
                currentUser={user}
                settings={settings}
                onOpenCourse={(courseId) => navigate(`/courses/${courseId}`)}
                onExploreCourses={() => navigate('/search')}
              />
            )}
          </main>
        </div>
      </div>
    );
  };

  return (
    <>
      <ToastViewport />
      {renderShellContent()}
    </>
  );
}
