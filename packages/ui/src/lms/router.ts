import { useCallback, useEffect, useState } from 'react';
import type { UserRole } from '@lms/shared';

export type InfoPageSlug =
  | 'terms'
  | 'privacy'
  | 'accessibility'
  | 'sitemap'
  | 'about'
  | 'contact'
  | 'help'
  | 'careers'
  | 'blog'
  | 'investors';

export type AppRoute =
  | { kind: 'landing' }
  | { kind: 'search'; query: string }
  | { kind: 'page'; slug: InfoPageSlug }
  | { kind: 'login' }
  | { kind: 'signup' }
  | { kind: 'admin'; section: 'dashboard' | 'users' | 'courses' }
  | { kind: 'teacher'; section: 'dashboard' | 'courses' }
  | { kind: 'student-courses' }
  | { kind: 'profile' }
  | { kind: 'course-create' }
  | { kind: 'course-manage'; courseId: string }
  | { kind: 'course'; courseId: string }
  | { kind: 'course-learn'; courseId: string; lessonId?: string };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parsePathname(pathname: string, search = ''): AppRoute {
  const clean = pathname.replace(/\/+$/, '') || '/';

  if (clean === '/') return { kind: 'landing' };
  if (clean === '/search') {
    const params = new URLSearchParams(search);
    return { kind: 'search', query: params.get('q') ?? '' };
  }
  if (clean === '/terms') return { kind: 'page', slug: 'terms' };
  if (clean === '/privacy') return { kind: 'page', slug: 'privacy' };
  if (clean === '/accessibility') return { kind: 'page', slug: 'accessibility' };
  if (clean === '/sitemap') return { kind: 'page', slug: 'sitemap' };
  if (clean === '/about') return { kind: 'page', slug: 'about' };
  if (clean === '/contact') return { kind: 'page', slug: 'contact' };
  if (clean === '/help') return { kind: 'page', slug: 'help' };
  if (clean === '/careers') return { kind: 'page', slug: 'careers' };
  if (clean === '/blog') return { kind: 'page', slug: 'blog' };
  if (clean === '/investors') return { kind: 'page', slug: 'investors' };
  if (clean === '/login') return { kind: 'login' };
  if (clean === '/signup' || clean === '/register') return { kind: 'signup' };

  if (clean === '/admin' || clean === '/admin/dashboard') {
    return { kind: 'admin', section: 'dashboard' };
  }
  if (clean === '/admin/users') {
    return { kind: 'admin', section: 'users' };
  }
  if (clean === '/admin/courses') {
    return { kind: 'admin', section: 'courses' };
  }

  if (
    clean === '/instructor' ||
    clean === '/instructor/dashboard' ||
    clean === '/teacher' ||
    clean === '/teacher/dashboard'
  ) {
    return { kind: 'teacher', section: 'dashboard' };
  }
  if (clean === '/instructor/courses' || clean === '/teacher/courses') {
    return { kind: 'teacher', section: 'courses' };
  }

  if (clean === '/courses') {
    return { kind: 'student-courses' };
  }
  if (clean === '/profile') {
    return { kind: 'profile' };
  }

  const parts = clean.split('/').filter(Boolean);
  if (
    (parts[0] === 'admin' || parts[0] === 'instructor' || parts[0] === 'teacher') &&
    parts[1] === 'courses' &&
    parts[2] === 'new'
  ) {
    return { kind: 'course-create' };
  }
  if (parts[0] === 'admin' && parts[1] === 'courses' && parts[2] && UUID_RE.test(parts[2])) {
    return { kind: 'course-manage', courseId: parts[2] };
  }
  if (
    (parts[0] === 'instructor' || parts[0] === 'teacher') &&
    parts[1] === 'courses' &&
    parts[2] &&
    UUID_RE.test(parts[2])
  ) {
    return { kind: 'course-manage', courseId: parts[2] };
  }
  if (parts[0] === 'courses' && parts[1] && UUID_RE.test(parts[1])) {
    if (parts[2] === 'manage') {
      return { kind: 'course-manage', courseId: parts[1] };
    }
    if (parts[2] === 'learn') {
      if (parts[3] === 'lecture' && parts[4] && UUID_RE.test(parts[4])) {
        return { kind: 'course-learn', courseId: parts[1], lessonId: parts[4] };
      }
      return { kind: 'course-learn', courseId: parts[1] };
    }
    if (parts[2] === 'lessons' && parts[3] && UUID_RE.test(parts[3])) {
      return { kind: 'course-learn', courseId: parts[1], lessonId: parts[3] };
    }
    return { kind: 'course', courseId: parts[1] };
  }

  return { kind: 'landing' };
}

export function defaultPathForRole(role: UserRole): string {
  if (role === 'admin') return '/admin/dashboard';
  if (role === 'teacher') return '/instructor/dashboard';
  return '/courses';
}

export function useAppRouter() {
  const [location, setLocation] = useState<{ pathname: string; search: string }>(() =>
    typeof window !== 'undefined'
      ? { pathname: window.location.pathname, search: window.location.search }
      : { pathname: '/', search: '' },
  );

  useEffect(() => {
    const onPopState = () => {
      setLocation({ pathname: window.location.pathname, search: window.location.search });
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((to: string, replace = false) => {
    if (typeof window === 'undefined') return;
    const hashIdx = to.indexOf('#');
    const cleanTo = hashIdx >= 0 ? to.slice(0, hashIdx) : to;
    const qIdx = cleanTo.indexOf('?');
    const nextPathname = qIdx >= 0 ? cleanTo.slice(0, qIdx) || '/' : cleanTo || '/';
    const nextSearch = qIdx >= 0 ? cleanTo.slice(qIdx) : '';

    const current = window.location.pathname + window.location.search;
    if (current !== cleanTo) {
      if (replace) {
        window.history.replaceState(null, '', to);
      } else {
        window.history.pushState(null, '', to);
      }
      window.scrollTo(0, 0);
    }
    setLocation((prev) =>
      prev.pathname === nextPathname && prev.search === nextSearch
        ? prev
        : { pathname: nextPathname, search: nextSearch },
    );
  }, []);

  return {
    pathname: location.pathname,
    route: parsePathname(location.pathname, location.search),
    navigate,
  };
}
