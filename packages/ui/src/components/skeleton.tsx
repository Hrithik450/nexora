import { cn } from '../utils/cn.js';
import { Card } from './card.js';

export interface SkeletonProps {
  className?: string;
}

/**
 * Animated placeholder bar used to reserve layout space while data loads.
 */
export function Skeleton({ className }: SkeletonProps) {
  return <div className={cn('lms-skeleton animate-pulse rounded-[6px] bg-[#e4e8eb]', className)} />;
}

/**
 * Grid of course card skeletons matching the 3-column course catalog and dashboard cards.
 */
export function CourseCardGridSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: count }).map((_, idx) => (
        <Card key={idx} className="overflow-hidden !p-0">
          <Skeleton className="aspect-video w-full rounded-none" />
          <div className="space-y-3 p-4">
            <div className="space-y-1.5">
              <Skeleton className="h-4 w-5/6" />
              <Skeleton className="h-4 w-2/3" />
            </div>
            <Skeleton className="h-3 w-1/2" />
            <div className="flex items-center gap-2">
              <Skeleton className="h-3.5 w-10" />
              <Skeleton className="h-3 w-20" />
            </div>
            <Skeleton className="h-9 w-full rounded-[6px]" />
          </div>
        </Card>
      ))}
    </div>
  );
}

/**
 * Skeleton matching CourseDetailView (mobile inline preview + desktop right sidebar).
 */
export function CourseDetailSkeleton() {
  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0 space-y-8">
        <div className="space-y-4">
          <Skeleton className="h-3.5 w-40" />

          <div className="space-y-4 py-2 lg:hidden">
            <Skeleton className="aspect-video w-full rounded-[6px]" />
            <Skeleton className="h-10 w-full rounded-[6px]" />
          </div>

          <div className="space-y-2">
            <Skeleton className="h-8 w-4/5 sm:h-10" />
            <Skeleton className="h-8 w-3/5 sm:hidden" />
          </div>

          <div className="space-y-2">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-5/6" />
          </div>

          <Skeleton className="h-3.5 w-48" />
        </div>

        <Card className="space-y-3 p-4">
          <Skeleton className="h-5 w-44" />
          <div className="grid gap-3 sm:grid-cols-2">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-5/6" />
            <Skeleton className="h-4 w-4/5" />
            <Skeleton className="h-4 w-full" />
          </div>
        </Card>

        <div className="space-y-3">
          <Skeleton className="h-5 w-36" />
          <Card className="space-y-3 p-4">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </Card>
        </div>
      </div>

      <aside className="hidden lg:block">
        <Card className="space-y-5 p-5">
          <Skeleton className="aspect-video w-full rounded-[6px]" />
          <Skeleton className="h-2 w-full rounded-full" />
          <Skeleton className="h-10 w-full rounded-[6px]" />
          <div className="space-y-2.5 border-t border-[#d1d7dc] pt-4">
            <Skeleton className="h-4 w-36" />
            <Skeleton className="h-3.5 w-44" />
            <Skeleton className="h-3.5 w-36" />
          </div>
        </Card>
      </aside>
    </div>
  );
}

/**
 * Skeleton matching CourseLearnView (top player bar + video stage + tabs + desktop sidebar).
 */
export function CourseLearnSkeleton() {
  return (
    <div className="flex min-h-screen flex-col bg-white">
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-white/10 bg-[#1c1d1f] px-4">
        <div className="flex items-center gap-3">
          <Skeleton className="h-7 w-24 bg-white/15" />
          <Skeleton className="h-4 w-44 bg-white/15" />
        </div>
        <Skeleton className="h-4 w-24 bg-white/15" />
      </header>

      <div className="flex flex-1 flex-col lg:flex-row">
        <div className="min-w-0 flex-1 bg-white">
          <div className="aspect-video max-h-[72vh] w-full animate-pulse bg-[#1c1d1f]" />
          <div className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-8">
            <div className="space-y-2">
              <Skeleton className="h-6 w-2/3" />
              <Skeleton className="h-3.5 w-40" />
            </div>
            <div className="flex gap-6 border-b border-[#d1d7dc] pb-2.5">
              <Skeleton className="h-4 w-24 lg:hidden" />
              <Skeleton className="h-4 w-20" />
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-4 w-20" />
            </div>
            <div className="space-y-2.5">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-5/6" />
              <Skeleton className="h-4 w-2/3" />
            </div>
          </div>
        </div>

        <aside className="hidden w-[360px] shrink-0 flex-col border-l border-[#d1d7dc] bg-white lg:flex xl:w-[400px]">
          <div className="border-b border-[#d1d7dc] px-4 py-3">
            <Skeleton className="h-4 w-32" />
          </div>
          <div className="space-y-3 p-4">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        </aside>
      </div>
    </div>
  );
}

/**
 * Skeleton matching CourseManageView (header + tabs + 4 metric cards + content).
 */
export function CourseManageSkeleton() {
  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-8 w-2/3 max-w-md" />
        <div className="flex gap-6 border-b border-[#eaecf0] pb-3">
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-4 w-20" />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <Card key={idx} className="space-y-3 p-5">
            <Skeleton className="h-3.5 w-24" />
            <Skeleton className="h-7 w-14" />
            <Skeleton className="h-3 w-32" />
          </Card>
        ))}
      </div>

      <Card className="space-y-3 p-5">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
      </Card>
    </div>
  );
}

/**
 * Skeleton table rows for data tables while loading.
 */
export function TableRowsSkeleton({ cols = 8, rows = 4 }: { cols?: number; rows?: number }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, rIdx) => (
        <tr key={rIdx}>
          {Array.from({ length: cols }).map((__, cIdx) => (
            <td key={cIdx} className="px-4 py-3.5">
              <Skeleton className={cIdx === 0 ? 'h-4 w-44' : 'h-4 w-16'} />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

/**
 * Full-page boot skeleton while verifying an existing session token.
 */
export function AppBootSkeleton() {
  return (
    <div className="min-h-screen bg-white">
      <div className="flex h-14 items-center justify-between border-b border-[#d1d7dc] px-4 sm:px-6">
        <Skeleton className="h-8 w-28" />
        <div className="flex items-center gap-3">
          <Skeleton className="h-8 w-8 rounded-full" />
          <Skeleton className="h-8 w-20 rounded-[6px]" />
        </div>
      </div>
      <div className="mx-auto max-w-[1340px] space-y-6 px-4 py-8 sm:px-6">
        <div className="space-y-2">
          <Skeleton className="h-7 w-56" />
          <Skeleton className="h-4 w-80 max-w-full" />
        </div>
        <CourseCardGridSkeleton count={3} />
      </div>
    </div>
  );
}
