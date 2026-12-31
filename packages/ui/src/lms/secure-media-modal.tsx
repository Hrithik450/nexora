import { useEffect, useState } from 'react';
import { Calendar, Clock, Download, Eye, FileText, Lock, RefreshCw, ShieldAlert, ShieldCheck, X } from 'lucide-react';
import type { LmsClient } from '@lms/sdk';
import type { Material, UserRole } from '@lms/shared';
import { Button } from '../components/button.js';
import { Modal } from '../components/modal.js';
import { useSlidingTabIndicator } from '../utils/use-sliding-indicator.js';
import { DocumentViewerContent } from './document-viewer.js';
import { HlsVideo } from './hls-video.js';

export interface SecureMediaModalProps {
  api: LmsClient;
  material: Material | null;
  resources?: Material[];
  posterUrl?: string | null;
  role: UserRole;
  onClose: () => void;
}

function formatDuration(seconds: number): string {
  if (!seconds || seconds <= 0) return '0 min';
  const mins = Math.round(seconds / 60);
  if (mins >= 60) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return m > 0 ? `${h} h ${m} min` : `${h} h`;
  }
  return `${mins} min`;
}

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}

function formatCreatedDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Recently';
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function SecureMediaModal({
  api,
  material,
  resources = [],
  posterUrl,
  role,
  onClose,
}: SecureMediaModalProps) {
  const [activeTab, setActiveTab] = useState<'content' | 'resources'>('content');
  const [streamUrl, setStreamUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [viewingResource, setViewingResource] = useState<Material | null>(null);
  const { indicator: tabIndicator, setItemRef: setTabRef } = useSlidingTabIndicator(activeTab, [
    material?.id,
    material?.kind,
    resources.length,
  ]);

  useEffect(() => {
    setActiveTab('content');
    setRefreshKey(0);
  }, [material?.id]);

  useEffect(() => {
    setStreamUrl(null);
    setError(null);
    if (!material) return;

    if (material.kind === 'note' && !material.fileName) {
      return;
    }

    let cancelled = false;
    let refreshTimer: ReturnType<typeof setTimeout> | null = null;

    const loadStream = (initial: boolean) => {
      if (initial) setLoading(true);
      api
        .getStreamUrl(material.id)
        .then((res) => {
          if (!cancelled) {
            setStreamUrl(res.streamUrl);
            refreshTimer = setTimeout(() => {
              loadStream(false);
            }, 480_000);
          }
        })
        .catch((err: unknown) => {
          if (!cancelled && initial) {
            setError(err instanceof Error ? err.message : 'Failed to load media');
          }
        })
        .finally(() => {
          if (!cancelled && initial) setLoading(false);
        });
    };

    loadStream(true);

    return () => {
      cancelled = true;
      if (refreshTimer) clearTimeout(refreshTimer);
    };
  }, [api, material, refreshKey]);

  if (!material) return null;

  const isVideo = material.kind === 'video';
  const isViewOnly =
    isVideo || (role === 'student' && !material.downloadEnabled);

  const handleDownload = async (target: Material) => {
    const allowed =
      target.kind !== 'video' &&
      (role !== 'student' || target.downloadEnabled);
    if (!allowed) return;
    setDownloadingId(target.id);
    setError(null);
    try {
      const { blob, fileName } = await api.downloadMaterialBlob(target.id);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = fileName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Download failed');
    } finally {
      setDownloadingId(null);
    }
  };

  const mime = material.mimeType ?? '';
  const isImage = mime.startsWith('image/');
  const isPdf = material.kind === 'pdf' || mime === 'application/pdf';

  return (
    <Modal open={Boolean(material)} onClose={onClose} title={material.title} wide hideHeader>
      <div className="flex h-[70vh] flex-col overflow-hidden">
        {/* Root Tabs: Content | Resources + Close Button */}
        <div className="flex shrink-0 items-center justify-between gap-4 border-b border-[#eaecf0]">
          {isVideo ? (
            <div className="relative flex items-center gap-6 self-end">
              <button
                ref={setTabRef('content')}
                type="button"
                onClick={() => setActiveTab('content')}
                className={`-mb-px pb-3 text-sm font-semibold transition-colors duration-200 cursor-pointer ${
                  activeTab === 'content' ? 'text-[#101828]' : 'text-[#667085] hover:text-[#101828]'
                }`}
              >
                Content
              </button>
              <button
                ref={setTabRef('resources')}
                type="button"
                onClick={() => setActiveTab('resources')}
                className={`-mb-px inline-flex items-center gap-1.5 pb-3 text-sm font-semibold transition-colors duration-200 cursor-pointer ${
                  activeTab === 'resources'
                    ? 'text-[#101828]'
                    : 'text-[#667085] hover:text-[#101828]'
                }`}
              >
                <span>Resources</span>
                {resources.length > 0 ? (
                  <span className="rounded-full bg-[#f2f4f7] px-2 py-0.5 text-[11px] font-bold text-[#475467]">
                    {resources.length}
                  </span>
                ) : null}
              </button>
              {tabIndicator.width > 0 ? (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -bottom-px left-0 h-[2px] bg-[#5b3df5] transition-all duration-300 ease-out"
                  style={{
                    transform: `translateX(${tabIndicator.left}px)`,
                    width: `${tabIndicator.width}px`,
                  }}
                />
              ) : null}
            </div>
          ) : (
            <p className="truncate pb-3 text-sm font-semibold text-[#101828]">{material.title}</p>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="mb-2.5 rounded-[6px] border border-[#d1d7dc] bg-white p-1.5 text-[#2d2f31] hover:bg-[#f7f9fa] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="relative flex flex-1 flex-col overflow-hidden">
          {error ? (
            <div className="mt-4 shrink-0 flex items-center gap-2 rounded-[6px] border border-[#f5c2b8] bg-[#fff5f5] p-3 text-xs text-[#b32d0f]">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : null}

          <div
            className={`flex min-h-0 flex-1 transition-transform duration-300 ease-out ${
              isVideo ? 'w-[200%]' : 'w-full'
            } ${isVideo && activeTab === 'resources' ? '-translate-x-1/2' : 'translate-x-0'}`}
          >
            {/* PANE 1: CONTENT */}
            <div
              className={`${
                isVideo ? 'w-1/2' : 'w-full'
              } min-w-0 h-full space-y-5 overflow-y-auto pt-4 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden`}
            >
            {/* Metadata Details Grid */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#667085]">
                  Title
                </p>
                <p className="text-sm font-semibold text-[#101828]">{material.title}</p>
              </div>
              <div className="space-y-1">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#667085]">
                  Mode
                </p>
                <p className="inline-flex items-center gap-1.5 text-sm font-medium text-[#101828]">
                  <ShieldCheck className="h-4 w-4 text-[#15803d]" />
                  {isViewOnly ? 'Streaming only' : 'Download enabled'}
                </p>
              </div>
              <div className="space-y-1">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#667085]">
                  Duration
                </p>
                <p className="inline-flex items-center gap-1.5 text-sm font-medium text-[#101828]">
                  <Clock className="h-4 w-4 text-[#667085]" />
                  {formatDuration(material.durationSeconds)}
                </p>
              </div>
              <div className="space-y-1">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#667085]">
                  Created at
                </p>
                <p className="inline-flex items-center gap-1.5 text-sm font-medium text-[#101828]">
                  <Calendar className="h-4 w-4 text-[#667085]" />
                  {formatCreatedDate(material.createdAt)}
                </p>
              </div>
              <div className="space-y-1 sm:col-span-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#667085]">
                  Summary
                </p>
                <p className="text-sm leading-relaxed text-[#475467]">
                  {material.description?.trim() || 'No summary provided.'}
                </p>
              </div>
            </div>

            {/* Content Section */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold uppercase tracking-wide text-[#667085]">
                  Content
                </p>
                <button
                  type="button"
                  onClick={() => setRefreshKey((k) => k + 1)}
                  disabled={loading}
                  title="Refresh stream"
                  aria-label="Refresh stream"
                  className="inline-flex items-center gap-1.5 rounded-[6px] border border-[#eaecf0] bg-white px-2 py-1 text-[11px] font-medium text-[#475467] transition hover:bg-[#f9fafb] hover:text-[#101828] disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
              </div>

              {loading ? (
                <div className="flex h-64 items-center justify-center gap-2.5 rounded-[10px] border border-[#eaecf0] bg-[#f9fafb] text-sm text-[#667085]">
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#d0d5dd] border-t-[#5b3df5]" />
                  <span>{isVideo ? 'Loading video...' : 'Loading resource...'}</span>
                </div>
              ) : null}

              {!loading && material.kind === 'note' && !material.fileName ? (
                <div
                  onContextMenu={(e) => {
                    if (isViewOnly) e.preventDefault();
                  }}
                  className={`max-h-[60vh] overflow-y-auto whitespace-pre-wrap rounded-[10px] border border-[#eaecf0] bg-[#f9fafb] p-5 text-sm leading-relaxed text-[#2d2f31] ${
                    isViewOnly ? 'select-none' : ''
                  }`}
                >
                  {material.noteContent ?? 'Empty note'}
                </div>
              ) : null}

              {!loading && streamUrl && isVideo ? (
                <div
                  className="overflow-hidden rounded-[10px] border border-[#1c1d1f] bg-[#1c1d1f]"
                  onContextMenu={(e) => e.preventDefault()}
                >
                  <HlsVideo
                    key={`${material.id}-${refreshKey}`}
                    src={streamUrl}
                    poster={posterUrl ? api.resolveAssetUrl(posterUrl) ?? undefined : undefined}
                    controls
                    controlsList="nodownload"
                    disablePictureInPicture
                    playsInline
                    preload="metadata"
                    className="max-h-[60vh] w-full"
                  />
                </div>
              ) : null}

              {!loading && streamUrl && !isVideo && isImage ? (
                <div
                  className="flex justify-center overflow-hidden rounded-[10px] border border-[#eaecf0] bg-[#f9fafb] p-4"
                  onContextMenu={(e) => {
                    if (isViewOnly) e.preventDefault();
                  }}
                >
                  <img
                    src={streamUrl}
                    alt={material.title}
                    draggable={!isViewOnly}
                    className="max-h-[60vh] rounded-[4px] object-contain"
                  />
                </div>
              ) : null}

              {!loading && streamUrl && !isVideo && !isImage ? (
                <div
                  className="overflow-hidden rounded-[10px] border border-[#eaecf0] bg-[#f9fafb]"
                  onContextMenu={(e) => {
                    if (isViewOnly) e.preventDefault();
                  }}
                >
                  <iframe
                    title={material.title}
                    src={isPdf && isViewOnly ? `${streamUrl}#toolbar=0&navpanes=0` : streamUrl}
                    className="h-[60vh] w-full border-0"
                  />
                </div>
              ) : null}
            </div>
            </div>

            {/* PANE 2: RESOURCES */}
            {isVideo ? (
              <div className="h-full w-1/2 min-w-0 space-y-3 overflow-y-auto pt-4 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
                {resources.length === 0 ? (
                  <div className="rounded-[10px] border border-dashed border-[#eaecf0] bg-[#f9fafb] px-4 py-8 text-center text-xs text-[#667085]">
                    No resources attached to this lesson.
                  </div>
                ) : (
                  <div className="divide-y divide-[#eaecf0] rounded-[12px] border border-[#eaecf0] bg-white">
                    {resources.map((res) => {
                      const canView = role !== 'student' || res.viewEnabled;
                      const canDl = role !== 'student' || res.downloadEnabled;
                      const isOpen = viewingResource?.id === res.id;
                      return (
                        <div key={res.id}>
                          <div className="flex flex-wrap items-center justify-between gap-2.5 px-3 py-2.5 sm:gap-3 sm:px-4 sm:py-3.5">
                            <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
                              <FileText className="h-4 w-4 shrink-0 text-[#5b3df5]" />
                              <div className="min-w-0">
                                <p className="truncate text-xs font-semibold text-[#101828] sm:text-sm">
                                  {res.title}
                                </p>
                                <p className="text-[11px] text-[#667085]">
                                  {formatBytes(res.sizeBytes)}
                                </p>
                              </div>
                            </div>
                            <div className="flex shrink-0 items-center gap-2">
                              {canView ? (
                                <Button
                                  size="sm"
                                  variant={isOpen ? 'primary' : 'secondary'}
                                  onClick={() =>
                                    setViewingResource((prev) => (prev?.id === res.id ? null : res))
                                  }
                                >
                                  <Eye className="h-3.5 w-3.5" /> {isOpen ? 'Hide' : 'View'}
                                </Button>
                              ) : null}
                              {canDl ? (
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  disabled={downloadingId === res.id}
                                  onClick={() => void handleDownload(res)}
                                >
                                  <Download className="h-3.5 w-3.5" />
                                  {downloadingId === res.id ? 'Downloading...' : 'Download'}
                                </Button>
                              ) : null}
                            </div>
                          </div>

                          {isOpen ? (
                            <div className="border-t border-[#eaecf0] bg-white p-2 sm:p-3">
                              <DocumentViewerContent api={api} material={res} />
                            </div>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </Modal>
  );
}
