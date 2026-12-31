import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  Download,
  Eye,
  FileText,
  Film,
  FlaskConical,
  Globe,
  Lock,
  PanelRightOpen,
  Paperclip,
  Play,
  Star,
  X,
} from 'lucide-react';
import type { LmsClient } from '@lms/sdk';
import type {
  CourseDetail,
  CourseReview,
  LessonProgress,
  Material,
  UserSummary,
} from '@lms/shared';
import { Button } from '../components/button.js';
import { Card } from '../components/card.js';
import { Textarea } from '../components/form-controls.js';
import { toast } from '../components/toast.js';
import { computeCourseProgress } from '../utils/media.js';
import { DocumentViewerModal } from './document-viewer.js';
import { HlsVideo } from './hls-video.js';

export interface LessonPlayerViewProps {
  api: LmsClient;
  course: CourseDetail;
  currentUser: UserSummary;
  activeMaterialId: string;
  onSelectMaterial: (id: string) => void;
  onProgressUpdated: (progress: LessonProgress) => void;
  onReviewUpdated: (review: CourseReview) => void;
}

type LessonTab = 'content' | 'overview' | 'resources' | 'reviews';

function formatClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function LessonPlayerView({
  api,
  course,
  currentUser,
  activeMaterialId,
  onSelectMaterial,
  onProgressUpdated,
  onReviewUpdated,
}: LessonPlayerViewProps) {
  const [tab, setTab] = useState<LessonTab>(() =>
    typeof window !== 'undefined' && window.innerWidth < 1024 ? 'content' : 'overview',
  );
  const [streamUrl, setStreamUrl] = useState<string | null>(null);
  const [streamLoading, setStreamLoading] = useState(false);
  const [streamError, setStreamError] = useState<string | null>(null);

  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({});
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [upNextProgress, setUpNextProgress] = useState<number | null>(null);

  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [savingReview, setSavingReview] = useState(false);
  const [viewingResource, setViewingResource] = useState<Material | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(min-width: 1024px)');
    const onChange = (e: MediaQueryListEvent | MediaQueryList) => {
      if (e.matches) {
        setTab((prev) => (prev === 'content' ? 'overview' : prev));
      }
    };
    onChange(mq);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const lastSyncRef = useRef<number>(0);
  const restoredPositionIdRef = useRef<string | null>(null);
  const tabBtnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [tabIndicator, setTabIndicator] = useState<{ left: number; width: number }>({
    left: 0,
    width: 0,
  });

  useEffect(() => {
    const updateIndicator = () => {
      const btn = tabBtnRefs.current[tab];
      if (!btn || btn.offsetWidth === 0) return;
      setTabIndicator({ left: btn.offsetLeft, width: btn.offsetWidth });
    };
    const raf = window.requestAnimationFrame(updateIndicator);
    window.addEventListener('resize', updateIndicator);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', updateIndicator);
    };
  }, [tab, course.reviews.length, course.materials.length]);

  const videoMaterials = useMemo(
    () => course.materials.filter((m) => m.kind === 'video'),
    [course.materials],
  );

  const activeMaterial = useMemo(
    () => videoMaterials.find((m) => m.id === activeMaterialId) ?? videoMaterials[0] ?? null,
    [videoMaterials, activeMaterialId],
  );

  const progressMap = useMemo(
    () => new Map(course.progress.map((p) => [p.materialId, p])),
    [course.progress],
  );

  const { completedCount, progressPct } = useMemo(
    () => computeCourseProgress(videoMaterials, course.progress),
    [videoMaterials, course.progress],
  );

  const activeIndex = videoMaterials.findIndex((m) => m.id === activeMaterial?.id);
  const nextMaterial =
    activeIndex >= 0 && activeIndex + 1 < videoMaterials.length
      ? videoMaterials[activeIndex + 1]
      : null;

  const sectionTitleById = useMemo(
    () => new Map(course.sections.map((s) => [s.id, s.title])),
    [course.sections],
  );

  const groupedSections = useMemo(() => {
    const groups: { id: string; title: string; items: Material[] }[] = [];
    const bySection = new Map<string, Material[]>();
    const unsectioned: Material[] = [];

    for (const m of videoMaterials) {
      if (m.sectionId && sectionTitleById.has(m.sectionId)) {
        const arr = bySection.get(m.sectionId) ?? [];
        arr.push(m);
        bySection.set(m.sectionId, arr);
      } else {
        unsectioned.push(m);
      }
    }

    for (const sec of course.sections) {
      const items = bySection.get(sec.id) ?? [];
      if (items.length > 0) {
        groups.push({ id: sec.id, title: sec.title, items });
      }
    }
    if (unsectioned.length > 0) {
      groups.push({
        id: 'general',
        title: course.sections.length > 0 ? 'Additional Lectures' : 'Course Lectures',
        items: unsectioned,
      });
    }
    return groups;
  }, [videoMaterials, course.sections, sectionTitleById]);

  // Authorize & silently rotate stream token before expiry so long lectures never interrupt
  useEffect(() => {
    setStreamUrl(null);
    setStreamError(null);
    restoredPositionIdRef.current = null;
    if (!activeMaterial) return;
    if (activeMaterial.kind === 'note' && !activeMaterial.fileName) return;

    let cancelled = false;
    let refreshTimer: ReturnType<typeof setTimeout> | null = null;

    const fetchToken = async (initial: boolean) => {
      if (initial) setStreamLoading(true);
      try {
        const res = await api.getStreamUrl(activeMaterial.id);
        if (!cancelled) {
          setStreamUrl(res.streamUrl);
          const expiresMs = new Date(res.expiresAt).getTime();
          const delayMs = Number.isFinite(expiresMs)
            ? Math.max(30_000, expiresMs - Date.now() - 60_000)
            : 480_000;
          refreshTimer = setTimeout(() => {
            void fetchToken(false);
          }, delayMs);
        }
      } catch (err: unknown) {
        if (!cancelled) {
          if (initial) {
            setStreamError(err instanceof Error ? err.message : 'Unable to load lecture');
          } else {
            refreshTimer = setTimeout(() => {
              void fetchToken(false);
            }, 15_000);
          }
        }
      } finally {
        if (initial && !cancelled) setStreamLoading(false);
      }
    };

    void fetchToken(true);
    return () => {
      cancelled = true;
      if (refreshTimer) clearTimeout(refreshTimer);
    };
  }, [api, activeMaterial?.id, activeMaterial?.kind, activeMaterial?.fileName]);

  const syncProgress = useCallback(
    async (materialId: string, positionSec: number, completed?: boolean) => {
      if (completed !== undefined) {
        onProgressUpdated({
          materialId,
          completed,
          lastPositionSeconds: Math.floor(positionSec),
          updatedAt: new Date().toISOString(),
        });
      }
      try {
        const res = await api.upsertProgress(materialId, {
          lastPositionSeconds: Math.floor(positionSec),
          ...(completed !== undefined ? { completed } : {}),
        });
        onProgressUpdated(res.progress);
      } catch {
        // ignore transient progress sync errors
      }
    },
    [api, onProgressUpdated],
  );

  useEffect(() => {
    setUpNextProgress(null);
  }, [activeMaterialId]);

  const upNextActive = upNextProgress !== null;

  useEffect(() => {
    if (!upNextActive) return;
    const durationMs = 5000;
    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const ratio = Math.min(1, elapsed / durationMs);
      setUpNextProgress(ratio);
      if (ratio >= 1) {
        setUpNextProgress(null);
        if (nextMaterial) {
          onSelectMaterial(nextMaterial.id);
        }
        return;
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [upNextActive, nextMaterial, onSelectMaterial]);

  const handleTimeUpdate = () => {
    const el = videoRef.current;
    if (!el || !activeMaterial) return;

    const now = Date.now();
    const reachedEnd = el.duration > 0 && el.currentTime / el.duration >= 0.9;
    const alreadyDone = Boolean(progressMap.get(activeMaterial.id)?.completed);

    if (reachedEnd && !alreadyDone) {
      lastSyncRef.current = now;
      void syncProgress(activeMaterial.id, el.currentTime, true);
      return;
    }

    if (now - lastSyncRef.current >= 5000) {
      lastSyncRef.current = now;
      void syncProgress(
        activeMaterial.id,
        el.currentTime,
        reachedEnd ? true : undefined,
      );
    }
  };

  const handleSubmitReview = async (e: FormEvent) => {
    e.preventDefault();
    setSavingReview(true);
    try {
      const res = await api.upsertReview(course.id, {
        rating: reviewRating,
        comment: reviewComment.trim(),
      });
      onReviewUpdated(res.review);
      toast.success('Review saved.');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Unable to save review');
    } finally {
      setSavingReview(false);
    }
  };

  const handleDownloadDirect = async (m: Material) => {
    try {
      const { blob, fileName } = await api.downloadMaterialBlob(m.id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Unable to download resource');
    }
  };

  const resourceMaterials = useMemo(
    () =>
      course.materials.filter(
        (m) => m.kind !== 'video' && m.parentMaterialId === activeMaterial?.id,
      ),
    [course.materials, activeMaterial?.id],
  );

  if (!activeMaterial) {
    return (
      <Card>
        <p className="text-sm text-[#6a6f73]">
          No lectures or learning resources have been added to this course yet.
        </p>
      </Card>
    );
  }

  const isVideo = activeMaterial.kind === 'video';
  const activeSectionTitle =
    (activeMaterial.sectionId ? sectionTitleById.get(activeMaterial.sectionId) : null) ??
    'Curriculum';
  const avgRating =
    course.reviews.length > 0
      ? (
          course.reviews.reduce((sum, r) => sum + r.rating, 0) / course.reviews.length
        ).toFixed(1)
      : '0.0';

  const courseContentList = groupedSections.map((group, groupIdx) => {
    const collapsed = Boolean(collapsedSections[group.id]);
    const sectionDone = group.items.filter((i) => progressMap.get(i.id)?.completed).length;
    const sectionSecs = group.items.reduce((sum, i) => sum + (i.durationSeconds || 0), 0);
    const sectionMins = Math.round(sectionSecs / 60);
    const sectionDurationText =
      sectionMins >= 60
        ? `${Math.floor(sectionMins / 60)}hr ${sectionMins % 60}min`
        : `${sectionMins}min`;

    return (
      <div key={group.id}>
        <button
          type="button"
          onClick={() =>
            setCollapsedSections((prev) => ({ ...prev, [group.id]: !prev[group.id] }))
          }
          className="flex w-full items-start justify-between gap-2 bg-[#f7f9fa] px-4 py-3 text-left transition hover:bg-[#eef1f4] cursor-pointer"
        >
          <div className="min-w-0 flex-1 space-y-0.5">
            <p className="text-sm font-bold text-[#1c1d1f]">
              Section {groupIdx + 1}: {group.title}
            </p>
            <p className="text-[11px] text-[#6a6f73]">
              {sectionDone} / {group.items.length}
              {sectionSecs > 0 ? ` | ${sectionDurationText}` : ''}
            </p>
          </div>
          {collapsed ? (
            <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-[#1c1d1f]" />
          ) : (
            <ChevronDown className="mt-0.5 h-4 w-4 shrink-0 text-[#1c1d1f]" />
          )}
        </button>

        {!collapsed ? (
          <div className="divide-y divide-[#d1d7dc]/40">
            {group.items.map((item) => {
              const isActive = item.id === activeMaterial.id;
              const done = Boolean(progressMap.get(item.id)?.completed);
              const globalIndex = videoMaterials.findIndex((m) => m.id === item.id) + 1;
              const itemMins =
                item.durationSeconds > 0 ? Math.max(1, Math.round(item.durationSeconds / 60)) : 0;
              return (
                <div
                  key={item.id}
                  onClick={() => onSelectMaterial(item.id)}
                  className={`flex w-full items-start gap-3 px-4 py-3 text-left transition cursor-pointer ${
                    isActive ? 'bg-[#ede5f9]' : 'bg-white hover:bg-[#f7f9fa]'
                  }`}
                >
                  <button
                    type="button"
                    aria-label={
                      done
                        ? `Mark "${item.title}" as incomplete`
                        : `Mark "${item.title}" as complete`
                    }
                    aria-pressed={done}
                    onClick={(e) => {
                      e.stopPropagation();
                      const pos =
                        item.id === activeMaterial.id
                          ? videoRef.current?.currentTime ?? 0
                          : progressMap.get(item.id)?.lastPositionSeconds ?? 0;
                      void syncProgress(item.id, pos, !done);
                    }}
                    className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-[2px] border transition cursor-pointer ${
                      done
                        ? 'border-[#6d28d2] bg-[#6d28d2] text-white'
                        : isActive
                          ? 'border-[#6d28d2] bg-white hover:bg-[#f5efff]'
                          : 'border-[#2d2f31] bg-white hover:border-[#6d28d2]'
                    }`}
                  >
                    {done ? <Check className="h-3 w-3 stroke-[3]" /> : null}
                  </button>
                  <div className="min-w-0 flex-1 space-y-1">
                    <p
                      className={`text-xs leading-snug ${
                        isActive ? 'font-bold text-[#1c1d1f]' : 'font-medium text-[#1c1d1f]'
                      }`}
                    >
                      {globalIndex}. {item.title}
                    </p>
                    <p className="flex items-center gap-1.5 text-[11px] text-[#6a6f73]">
                      {item.kind === 'video' ? (
                        <Film className="h-3 w-3" />
                      ) : item.kind === 'research' ? (
                        <FlaskConical className="h-3 w-3" />
                      ) : item.kind === 'other' ? (
                        <Paperclip className="h-3 w-3" />
                      ) : (
                        <FileText className="h-3 w-3" />
                      )}
                      {itemMins > 0 ? <span>{itemMins}min</span> : <span>{item.kind}</span>}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        ) : null}
      </div>
    );
  });

  return (
    <div className="flex flex-1 flex-col lg:flex-row">
      {/* LEFT MAIN PLAYER & TABS COLUMN */}
      <div className="min-w-0 flex-1 bg-white">
        {/* Full-bleed Media Stage */}
        <div
          className="relative bg-[#1c1d1f]"
          onContextMenu={(e) => e.preventDefault()}
        >
          {!sidebarOpen ? (
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="absolute right-0 top-4 z-20 hidden items-center gap-2 border border-r-0 border-white/25 bg-[#1c1d1f]/90 px-3 py-2 text-xs font-bold text-white shadow-md backdrop-blur-sm transition hover:bg-[#2d2f31] cursor-pointer lg:inline-flex"
            >
              <PanelRightOpen className="h-4 w-4" />
              <span>Course content</span>
            </button>
          ) : null}

          {streamLoading ? (
            <div className="relative flex aspect-video max-h-[72vh] w-full items-center justify-center overflow-hidden bg-black text-sm text-white">
              {course.thumbnailUrl ? (
                <img
                  src={api.resolveAssetUrl(course.thumbnailUrl) ?? undefined}
                  alt={course.title}
                  className="absolute inset-0 h-full w-full object-cover opacity-35"
                />
              ) : null}
              <div className="relative z-10 flex items-center gap-2.5 rounded-full bg-black/60 px-4 py-2 text-xs font-medium backdrop-blur-xs">
                <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                <span>Loading lecture...</span>
              </div>
            </div>
          ) : streamError ? (
            <div className="flex aspect-video max-h-[72vh] w-full items-center justify-center bg-black p-6 text-center text-sm text-[#f5c2b8]">
              {streamError}
            </div>
          ) : activeMaterial.kind === 'note' && !activeMaterial.fileName ? (
            <div className="mx-auto min-h-[360px] max-h-[72vh] max-w-4xl overflow-y-auto bg-white p-6 text-sm leading-relaxed text-[#2d2f31] select-none">
              <p className="mb-2 text-xs font-bold uppercase tracking-wider text-[#6d28d2]">
                Study Note (Protected View)
              </p>
              <div className="whitespace-pre-wrap">{activeMaterial.noteContent ?? 'Empty note'}</div>
            </div>
          ) : streamUrl && isVideo ? (
            <div className="relative mx-auto flex justify-center bg-black">
              <HlsVideo
                videoRef={videoRef}
                key={activeMaterial.id}
                src={streamUrl}
                poster={course.thumbnailUrl ? api.resolveAssetUrl(course.thumbnailUrl) ?? undefined : undefined}
                controls
                controlsList="nodownload"
                disablePictureInPicture
                playsInline
                preload="metadata"
                onLoadedMetadata={() => {
                  const el = videoRef.current;
                  if (!el || restoredPositionIdRef.current === activeMaterial.id) return;
                  restoredPositionIdRef.current = activeMaterial.id;
                  const savedPos = progressMap.get(activeMaterial.id)?.lastPositionSeconds ?? 0;
                  if (savedPos > 0 && el.duration > 0 && savedPos < el.duration - 2) {
                    el.currentTime = savedPos;
                  }
                }}
                onTimeUpdate={handleTimeUpdate}
                onEnded={() => {
                  void syncProgress(
                    activeMaterial.id,
                    videoRef.current?.duration ?? 0,
                    true,
                  );
                  if (nextMaterial) {
                    setUpNextProgress(0);
                  }
                }}
                className="aspect-video max-h-[72vh] w-full bg-black"
              />
              {/* Subtle Subscriber Watermark Overlay */}
              <div className="pointer-events-none absolute right-3 top-3 select-none rounded bg-black/45 px-2 py-0.5 text-[10px] font-medium tracking-wide text-white/70">
                {currentUser.email}
              </div>

              {/* Udemy-style Up Next Countdown Overlay */}
              {upNextProgress !== null && nextMaterial ? (
                <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-4 bg-black/80 px-4 text-center text-white backdrop-blur-[2px]">
                  <p className="text-xs font-semibold uppercase tracking-wider text-white/75">
                    Up next
                  </p>
                  <p className="max-w-lg text-base font-bold leading-snug sm:text-xl">
                    {activeIndex + 2}. {nextMaterial.title}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setUpNextProgress(null);
                      onSelectMaterial(nextMaterial.id);
                    }}
                    aria-label={`Play next lecture: ${nextMaterial.title}`}
                    className="group relative flex h-16 w-16 items-center justify-center rounded-full cursor-pointer"
                  >
                    <svg className="absolute inset-0 h-16 w-16 -rotate-90" viewBox="0 0 64 64">
                      <circle
                        cx="32"
                        cy="32"
                        r="28"
                        fill="none"
                        stroke="rgba(255,255,255,0.25)"
                        strokeWidth="4"
                      />
                      <circle
                        cx="32"
                        cy="32"
                        r="28"
                        fill="none"
                        stroke="#ffffff"
                        strokeWidth="4"
                        strokeDasharray={2 * Math.PI * 28}
                        strokeDashoffset={2 * Math.PI * 28 * upNextProgress}
                      />
                    </svg>
                    <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white/15 transition group-hover:bg-white/25">
                      <Play className="ml-0.5 h-6 w-6 fill-white text-white" />
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setUpNextProgress(null)}
                    className="text-xs font-bold text-white/85 underline-offset-4 hover:text-white hover:underline cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              ) : null}
            </div>
          ) : streamUrl ? (
            <div className="bg-white">
              {activeMaterial.mimeType?.startsWith('image/') ? (
                <img
                  src={streamUrl}
                  alt={activeMaterial.title}
                  draggable={false}
                  className="mx-auto max-h-[72vh] object-contain p-4"
                />
              ) : (
                <iframe
                  title={activeMaterial.title}
                  src={`${streamUrl}#toolbar=0&navpanes=0`}
                  className="h-[68vh] w-full border-0"
                />
              )}
            </div>
          ) : null}
        </div>

        {/* Below Video: Title + Tabs */}
        <div className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-8">
          <div className="space-y-1">
            <h2 className="text-xl font-bold tracking-[-0.02em] text-[#1c1d1f] sm:text-2xl">
              {activeMaterial.title}
            </h2>
            <p className="text-xs text-[#6a6f73]">
              {activeSectionTitle} · Lecture {activeIndex + 1} of {videoMaterials.length}
            </p>
          </div>

          {/* Sub-navigation Tabs matching Udemy */}
          <div className="relative flex flex-nowrap items-center gap-5 overflow-x-auto whitespace-nowrap border-b border-[#d1d7dc] sm:gap-6 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
          {(
            [
              { id: 'content', label: 'Course content', mobileOnly: true },
              { id: 'overview', label: 'Overview', mobileOnly: false },
              { id: 'resources', label: `Resources (${resourceMaterials.length})`, mobileOnly: false },
              { id: 'reviews', label: `Reviews (${course.reviews.length})`, mobileOnly: false },
            ] as const
          ).map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                ref={(el) => {
                  tabBtnRefs.current[item.id] = el;
                }}
                type="button"
                onClick={(e) => {
                  setTab(item.id);
                  e.currentTarget.scrollIntoView({
                    behavior: 'smooth',
                    inline: 'center',
                    block: 'nearest',
                  });
                }}
                className={`shrink-0 pb-2.5 text-xs font-bold transition-colors duration-200 cursor-pointer sm:text-sm ${
                  item.mobileOnly ? 'lg:hidden' : ''
                } ${
                  active
                    ? 'text-[#1c1d1f]'
                    : 'text-[#6a6f73] hover:text-[#1c1d1f]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
          {tabIndicator.width > 0 ? (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-0 left-0 h-[2px] bg-[#6d28d2] transition-all duration-300 ease-out"
              style={{
                transform: `translateX(${tabIndicator.left}px)`,
                width: `${tabIndicator.width}px`,
              }}
            />
          ) : null}
        </div>

        {/* TAB: COURSE CONTENT (Mobile only) */}
        {tab === 'content' ? (
          <div className="divide-y divide-[#d1d7dc] overflow-hidden rounded-[8px] border border-[#d1d7dc] bg-white lg:hidden">
            {courseContentList}
          </div>
        ) : null}

        {/* TAB: OVERVIEW */}
        {tab === 'overview' ? (
          <div className="space-y-6">
            <div className="space-y-4 border-b border-[#d1d7dc] pb-6">
              <p className="text-base font-medium leading-relaxed text-[#1c1d1f] sm:text-lg">
                {course.description || activeMaterial.description || 'No description provided.'}
              </p>
              {activeMaterial.description &&
              course.description &&
              activeMaterial.description !== course.description ? (
                <p className="text-sm leading-relaxed text-[#475467]">
                  {activeMaterial.description}
                </p>
              ) : null}

              <div className="flex flex-wrap items-center gap-8 pt-1">
                <div>
                  <p className="flex items-center gap-1 text-base font-bold text-[#b4690e]">
                    {avgRating} <Star className="h-4 w-4 fill-[#b4690e] text-[#b4690e]" />
                  </p>
                  <p className="text-xs text-[#6a6f73]">{course.reviews.length} ratings</p>
                </div>
                <div>
                  <p className="text-base font-bold text-[#1c1d1f]">
                    {course.studentCount ?? 0}
                  </p>
                  <p className="text-xs text-[#6a6f73]">Students</p>
                </div>
                <div>
                  <p className="text-base font-bold text-[#1c1d1f]">
                    {(() => {
                      const secs = videoMaterials.reduce(
                        (sum, m) => sum + (m.durationSeconds || 0),
                        0,
                      );
                      if (secs >= 3600) {
                        return `${(secs / 3600).toFixed(1).replace(/\.0$/, '')} hours`;
                      }
                      if (secs >= 60) {
                        return `${Math.round(secs / 60)} mins`;
                      }
                      return `${videoMaterials.length} ${videoMaterials.length === 1 ? 'lecture' : 'lectures'}`;
                    })()}
                  </p>
                  <p className="text-xs text-[#6a6f73]">Total</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs text-[#475467]">
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-[#6a6f73]" />
                  Last updated{' '}
                  {new Date(course.updatedAt).toLocaleDateString('en-US', {
                    month: 'long',
                    year: 'numeric',
                  })}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Globe className="h-3.5 w-3.5 text-[#6a6f73]" />
                  {course.language}
                </span>
                <span>
                  {course.category} · {course.level}
                </span>
              </div>
            </div>

            {course.requirements.length > 0 ? (
              <div className="space-y-2.5 border-b border-[#d1d7dc] pb-6">
                <h3 className="text-base font-bold text-[#1c1d1f]">Requirements</h3>
                <ul className="list-disc space-y-1.5 pl-5 text-sm text-[#2d2f31]">
                  {course.requirements.map((req) => (
                    <li key={req}>{req}</li>
                  ))}
                </ul>
              </div>
            ) : null}

            {course.teachers.length > 0 ? (
              <div className="space-y-3">
                <h3 className="text-base font-bold text-[#1c1d1f]">Instructor</h3>
                <div className="flex items-center gap-3.5">
                  {course.teachers[0].avatarUrl ? (
                    <img
                      src={course.teachers[0].avatarUrl}
                      alt={course.teachers[0].name}
                      referrerPolicy="no-referrer"
                      className="h-12 w-12 shrink-0 rounded-full border border-[#d1d7dc] object-cover"
                    />
                  ) : (
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#1c1d1f] text-sm font-bold text-white">
                      {(course.teachers[0].name.trim()[0] || 'I').toUpperCase()}
                    </span>
                  )}
                  <div>
                    <p className="text-sm font-bold text-[#5b3df5]">
                      {course.teachers.map((t) => t.name).join(', ')}
                    </p>
                    <p className="text-xs text-[#6a6f73]">Software Architect</p>
                  </div>
                </div>
                {course.instructorBio ? (
                  <p className="text-sm leading-relaxed text-[#2d2f31]">{course.instructorBio}</p>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}

        {/* TAB: RESOURCES */}
        {tab === 'resources' ? (
          <div className="space-y-2.5">
            {resourceMaterials.length === 0 ? (
              <Card className="!px-4 !py-3">
                <p className="text-sm text-[#6a6f73]">No downloadable or reading documents yet.</p>
              </Card>
            ) : (
              resourceMaterials.map((m) => {
                const canView = m.viewEnabled;
                const canDownload = m.downloadEnabled;
                const isViewOnly = canView && !canDownload;
                return (
                  <Card
                    key={m.id}
                    className="flex flex-col gap-3 !px-4 !py-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] bg-[#f3e8ff] text-[#6d28d2]">
                        <FileText className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 flex-1 space-y-1">
                        <h4 className="line-clamp-2 text-sm font-bold leading-snug text-[#1c1d1f]">
                          {m.title}
                        </h4>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#6a6f73]">
                          <span>
                            {m.fileName ?? 'Study Note'} ·{' '}
                            {m.sizeBytes > 0 ? `${(m.sizeBytes / 1024).toFixed(1)} KB` : 'Text'}
                          </span>
                          {isViewOnly ? (
                            <span className="inline-flex items-center gap-1 rounded-[4px] border border-[#d1d7dc] bg-[#f7f9fa] px-1.5 py-0.5 text-[10px] font-semibold text-[#6a6f73]">
                              <Lock className="h-2.5 w-2.5" /> View Only
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center justify-end gap-2">
                      {canView ? (
                        <Button
                          size="sm"
                          variant={isViewOnly ? 'primary' : 'secondary'}
                          onClick={() => setViewingResource(m)}
                        >
                          <Eye className="h-3.5 w-3.5" /> View
                        </Button>
                      ) : null}
                      {canDownload ? (
                        <Button size="sm" onClick={() => void handleDownloadDirect(m)}>
                          <Download className="h-3.5 w-3.5" /> Download
                        </Button>
                      ) : null}
                    </div>
                  </Card>
                );
              })
            )}
          </div>
        ) : null}

        {/* TAB: REVIEWS */}
        {tab === 'reviews' ? (
          <div className="space-y-6">
            <form onSubmit={handleSubmitReview} className="space-y-3 border-b border-[#eaecf0] pb-6">
              <p className="text-sm font-bold text-[#1c1d1f]">Rate this course</p>
              <div className="flex gap-1.5">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setReviewRating(star)}
                    className="p-1 cursor-pointer"
                  >
                    <Star
                      className={`h-5 w-5 ${
                        star <= reviewRating
                          ? 'fill-[#b4690e] text-[#b4690e]'
                          : 'text-[#d1d7dc]'
                      }`}
                    />
                  </button>
                ))}
              </div>
              <Textarea
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder="Share feedback for the instructor and peers..."
              />
              <div className="flex items-center gap-3">
                <Button type="submit" size="sm" disabled={savingReview}>
                  {savingReview ? 'Saving...' : 'Save Review'}
                </Button>
              </div>
            </form>

            <div className="divide-y divide-[#eaecf0]">
              {course.reviews.map((rev) => {
                const avatarSrc = rev.authorAvatarUrl ? api.resolveAssetUrl(rev.authorAvatarUrl) : null;
                const initial = (rev.authorName.trim()[0] || 'S').toUpperCase();
                return (
                  <div key={rev.id} className="space-y-2 py-4 first:pt-0">
                    <div className="flex flex-wrap items-center gap-2.5">
                      {avatarSrc ? (
                        <img
                          src={avatarSrc}
                          alt={rev.authorName}
                          referrerPolicy="no-referrer"
                          className="h-8 w-8 shrink-0 rounded-full border border-[#d1d7dc] object-cover"
                        />
                      ) : (
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#1c1d1f] text-xs font-bold text-white">
                          {initial}
                        </span>
                      )}
                      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                        <span className="text-sm font-bold text-[#1c1d1f]">{rev.authorName}</span>
                        <span
                          aria-label={`${rev.rating} out of 5 stars`}
                          className="inline-flex items-center gap-0.5 text-xs text-[#6a6f73]"
                        >
                          <span>(</span>
                          {[1, 2, 3, 4, 5].map((star) => (
                            <Star
                              key={star}
                              className={`h-3 w-3 ${
                                star <= rev.rating
                                  ? 'fill-[#b4690e] text-[#b4690e]'
                                  : 'text-[#d1d7dc]'
                              }`}
                            />
                          ))}
                          <span>)</span>
                        </span>
                      </div>
                      <span className="ml-auto shrink-0 text-xs text-[#6a6f73]">
                        {new Date(rev.createdAt).toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </span>
                    </div>
                    {rev.comment ? <p className="pl-10.5 text-xs text-[#2d2f31]">{rev.comment}</p> : null}
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}
        </div>
      </div>

      {/* RIGHT UDEMY-STYLE COURSE CONTENT SIDEBAR (Desktop only) */}
      {sidebarOpen ? (
        <aside className="hidden w-full shrink-0 flex-col border-t border-[#d1d7dc] bg-white lg:sticky lg:top-14 lg:flex lg:h-[calc(100vh-3.5rem)] lg:w-[360px] lg:border-l lg:border-t-0 xl:w-[400px]">
          <div className="flex items-center justify-between border-b border-[#d1d7dc] px-4 py-3">
            <h3 className="text-sm font-bold text-[#1c1d1f]">Course content</h3>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              aria-label="Close course content"
              className="rounded p-1 text-[#1c1d1f] transition hover:bg-[#f2f4f7] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 divide-y divide-[#d1d7dc] overflow-y-auto">
            {courseContentList}
          </div>
        </aside>
      ) : null}

      <DocumentViewerModal
        api={api}
        material={viewingResource}
        onClose={() => setViewingResource(null)}
      />
    </div>
  );
}
