import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  Eye,
  EyeOff,
  FileText,
  Film,
  FlaskConical,
  FolderPlus,
  Globe,
  Paperclip,
  Play,
  Plus,
  Smartphone,
  Star,
  Trash2,
  Users,
} from 'lucide-react';
import type { LmsClient } from '@lms/sdk';
import type {
  CourseDetail,
  CourseReview,
  LessonProgress,
  Material,
  MaterialKind,
  PlatformSettings,
  UserSummary,
} from '@lms/shared';
import { Badge } from '../components/badge.js';
import { Button } from '../components/button.js';
import { Card } from '../components/card.js';
import { Input, Select, Textarea } from '../components/form-controls.js';
import { Modal } from '../components/modal.js';
import { CourseDetailSkeleton } from '../components/skeleton.js';
import { toast } from '../components/toast.js';
import { readVideoDurationSeconds, computeCourseProgress } from '../utils/media.js';
import { SecureMediaModal } from './secure-media-modal.js';

export interface CourseDetailViewProps {
  api: LmsClient;
  courseId: string;
  onLessonNavigate?: (lessonId: string) => void;
  currentUser: UserSummary;
  settings: PlatformSettings;
  allTeachers?: UserSummary[];
  allStudents?: UserSummary[];
  onBack: () => void;
}

function formatClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function CourseDetailView({
  api,
  courseId,
  onLessonNavigate,
  currentUser,
  settings,
  allTeachers = [],
  allStudents = [],
  onBack,
}: CourseDetailViewProps) {
  const [course, setCourse] = useState<CourseDetail | null>(null);
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({});
  const [loadedTeachers, setLoadedTeachers] = useState<UserSummary[]>(allTeachers);
  const [loadedStudents, setLoadedStudents] = useState<UserSummary[]>(allStudents);

  const [loading, setLoading] = useState(true);
  const [enrolling, setEnrolling] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [viewingMaterial, setViewingMaterial] = useState<Material | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [sectionModalOpen, setSectionModalOpen] = useState(false);
  const [assignOpen, setAssignOpen] = useState(false);

  // Add section form
  const [newSectionTitle, setNewSectionTitle] = useState('');
  const [savingSection, setSavingSection] = useState(false);

  // Upload form state
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [kind, setKind] = useState<MaterialKind>('video');
  const [sectionId, setSectionId] = useState('');
  const [detectedDurationSeconds, setDetectedDurationSeconds] = useState(0);
  const [downloadEnabled, setDownloadEnabled] = useState(false);
  const [noteContent, setNoteContent] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  // Assign state
  const [selectedTeacherIds, setSelectedTeacherIds] = useState<Set<string>>(new Set());
  const [selectedStudentIds, setSelectedStudentIds] = useState<Set<string>>(new Set());
  const [savingAssign, setSavingAssign] = useState(false);

  const isAdmin = currentUser.role === 'admin';
  const isTeacher = currentUser.role === 'teacher';
  const canManage = isAdmin || isTeacher;
  const canToggleDownload = isAdmin || (isTeacher && settings.allowTeacherDownloadToggle);

  const loadCourse = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getCourse(courseId);
      setCourse(res.course);
      setSelectedTeacherIds(new Set(res.course.teachers.map((t) => t.id)));
      setSelectedStudentIds(new Set(res.course.students.map((s) => s.id)));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load course');
    } finally {
      setLoading(false);
    }
  }, [api, courseId]);

  useEffect(() => {
    if (!isAdmin || (allTeachers.length > 0 && allStudents.length > 0)) return;
    api
      .listUsers()
      .then((res) => {
        setLoadedTeachers(res.users.filter((u) => u.role === 'teacher'));
        setLoadedStudents(res.users.filter((u) => u.role === 'student'));
      })
      .catch(() => {
        // ignore if user fetch fails
      });
  }, [api, isAdmin, allTeachers.length, allStudents.length]);

  useEffect(() => {
    void loadCourse();
  }, [loadCourse]);

  const progressMap = useMemo(
    () => new Map((course?.progress ?? []).map((p) => [p.materialId, p])),
    [course?.progress],
  );

  const groupedSections = useMemo(() => {
    if (!course) return [];
    const sectionIds = new Set(course.sections.map((s) => s.id));
    const bySection = new Map<string, Material[]>();
    const unsectioned: Material[] = [];
    const lectures = course.materials.filter((m) => m.kind === 'video');

    for (const m of lectures) {
      if (m.sectionId && sectionIds.has(m.sectionId)) {
        const arr = bySection.get(m.sectionId) ?? [];
        arr.push(m);
        bySection.set(m.sectionId, arr);
      } else {
        unsectioned.push(m);
      }
    }

    const groups = course.sections.map((sec) => ({
      id: sec.id,
      title: sec.title,
      isCustomSection: true,
      items: bySection.get(sec.id) ?? [],
    }));

    if (unsectioned.length > 0 || groups.length === 0) {
      groups.push({
        id: 'general',
        title: course.sections.length > 0 ? 'Additional Lectures' : 'Section 1: Course Curriculum',
        isCustomSection: false,
        items: unsectioned,
      });
    }

    return groups;
  }, [course]);

  const handleCreateSection = async (e: FormEvent) => {
    e.preventDefault();
    if (!course || !newSectionTitle.trim()) return;
    setSavingSection(true);
    try {
      await api.createSection(course.id, {
        title: newSectionTitle.trim(),
        sortOrder: course.sections.length,
      });
      setNewSectionTitle('');
      setSectionModalOpen(false);
      await loadCourse();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to create section');
    } finally {
      setSavingSection(false);
    }
  };

  const handleDeleteSection = async (secId: string) => {
    setError(null);
    try {
      await api.deleteSection(secId);
      await loadCourse();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to delete section');
    }
  };

  const handleUpload = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setUploading(true);
    try {
      const durationSec =
        kind === 'video' && file
          ? detectedDurationSeconds || (await readVideoDurationSeconds(file))
          : 0;
      await api.uploadMaterial(courseId, {
        title,
        description,
        kind,
        sectionId: sectionId || null,
        durationSeconds: durationSec,
        viewEnabled: true,
        downloadEnabled: kind === 'video' ? false : downloadEnabled,
        noteContent: kind === 'note' ? noteContent : undefined,
        file,
      });
      setTitle('');
      setDescription('');
      setSectionId('');
      setDetectedDurationSeconds(0);
      setNoteContent('');
      setFile(null);
      setUploadOpen(false);
      await loadCourse();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const handleToggleDownload = async (m: Material) => {
    await api.updateMaterial(m.id, {
      viewEnabled: m.viewEnabled || m.downloadEnabled,
      downloadEnabled: !m.downloadEnabled,
    });
    await loadCourse();
  };

  const handleToggleAccessible = async (m: Material) => {
    await api.updateMaterial(m.id, { isAccessible: !m.isAccessible });
    await loadCourse();
  };

  const handleDeleteMaterial = async (m: Material) => {
    await api.deleteMaterial(m.id);
    await loadCourse();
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
      setError(err instanceof Error ? err.message : 'Download denied');
    }
  };

  const handleSaveAssignments = async () => {
    setSavingAssign(true);
    try {
      await api.assignCourseUsers(courseId, {
        teacherIds: Array.from(selectedTeacherIds),
        studentIds: Array.from(selectedStudentIds),
      });
      setAssignOpen(false);
      await loadCourse();
    } finally {
      setSavingAssign(false);
    }
  };

  const toggleId = (set: Set<string>, id: string): Set<string> => {
    const next = new Set(set);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  };

  const openLesson = (materialId?: string) => {
    if (course && course.isEnrolled === false) {
      toast.info('Enroll in this course to start watching lectures.');
      return;
    }
    const targetId = materialId ?? course?.materials[0]?.id ?? null;
    if (targetId) {
      onLessonNavigate?.(targetId);
    }
  };

  const handleEnroll = async () => {
    if (!course) return;
    setEnrolling(true);
    try {
      await api.enrollCourse(course.id);
      toast.success('Enrolled in course');
      await loadCourse();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Unable to enroll in course');
    } finally {
      setEnrolling(false);
    }
  };

  const renderKindIcon = (k: MaterialKind) => {
    switch (k) {
      case 'video':
        return <Film className="h-4 w-4 text-[#6d28d2]" />;
      case 'pdf':
      case 'note':
        return <FileText className="h-4 w-4 text-[#b4690e]" />;
      case 'research':
        return <FlaskConical className="h-4 w-4 text-[#1e6055]" />;
      default:
        return <Paperclip className="h-4 w-4 text-[#6a6f73]" />;
    }
  };

  if (loading && !course) {
    return <CourseDetailSkeleton />;
  }

  if (!course) {
    return (
      <Card className="space-y-4">
        <p className="text-sm text-[#b32d0f]">{error ?? 'Course not found'}</p>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5b3df5] underline-offset-4 hover:underline cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back
        </button>
      </Card>
    );
  }

  const videoMaterials = course.materials.filter((m) => m.kind === 'video');
  const {
    completedCount,
    totalDurationSeconds: totalVideoSeconds,
    progressPct,
    hasStarted,
  } = computeCourseProgress(videoMaterials, course.progress);
  const videoDurationLabel =
    totalVideoSeconds >= 3600
      ? `${(totalVideoSeconds / 3600).toFixed(1).replace(/\.0$/, '')} hours on-demand video`
      : totalVideoSeconds >= 60
        ? `${Math.round(totalVideoSeconds / 60)} mins on-demand video`
        : `${videoMaterials.length} on-demand ${videoMaterials.length === 1 ? 'video' : 'videos'}`;
  const resourceMaterials = course.materials.filter((m) => m.kind !== 'video');
  const downloadableCount = resourceMaterials.filter((m) => m.downloadEnabled).length;
  const totalReviewCount = course.reviewCount ?? course.reviews.length;
  const avgRating =
    course.averageRating !== undefined && totalReviewCount > 0
      ? course.averageRating.toFixed(1)
      : course.reviews.length > 0
        ? (
            course.reviews.reduce((sum, r) => sum + r.rating, 0) / course.reviews.length
          ).toFixed(1)
        : '0.0';
  const primaryInstructor = course.teachers[0]?.name ?? 'Nexora Faculty';
  const outcomes =
    course.learningOutcomes.length > 0
      ? course.learningOutcomes
      : [
          'Master core concepts with structured, section-by-section HD lectures',
          'Access authorized study guides, PDFs, and notes in one workspace',
          'Capture timestamped study notes and collaborate through course Q&A',
          'Track lecture completion and resume playback from your exact timestamp',
        ];
  const requirements =
    course.requirements.length > 0
      ? course.requirements
      : ['Modern browser or mobile app with an active authenticated session'];

  const ratingCounts = [5, 4, 3, 2, 1].map((star) => {
    const count = course.reviews.filter((r) => r.rating === star).length;
    const pct = course.reviews.length > 0 ? Math.round((count / course.reviews.length) * 100) : 0;
    return { star, pct };
  });

  return (
    <div className="space-y-6">
      {/* Top Course Navigation & Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5b3df5] underline underline-offset-4 hover:text-[#401b9c] cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back
          </button>
          {!course.isPublished ? <Badge variant="warning">Hidden / Draft</Badge> : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin ? (
            <Button variant="secondary" size="sm" onClick={() => setAssignOpen(true)}>
              <Users className="h-4 w-4" />
              Assign Users ({course.teachers.length}I / {course.students.length}S)
            </Button>
          ) : null}
          {canManage ? (
            <>
              <Button variant="secondary" size="sm" onClick={() => setSectionModalOpen(true)}>
                <FolderPlus className="h-4 w-4" /> Add Section
              </Button>
              <Button size="sm" onClick={() => setUploadOpen(true)}>
                <Plus className="h-4 w-4" /> Add Resource
              </Button>
            </>
          ) : null}
        </div>
      </div>

      {error ? (
        <div className="rounded-[6px] border border-[#f5c2b8] bg-[#fff5f5] p-3.5 text-xs text-[#b32d0f]">
          {error}
        </div>
      ) : null}

      {/* COURSE OVERVIEW MODE */}
      {(() => {
        const previewMediaAndActions = (
          <>
            <button
              type="button"
              disabled={course.materials.length === 0}
              onClick={() => openLesson()}
              className="group relative flex aspect-video w-full items-center justify-center overflow-hidden rounded-[6px] bg-[#1c1d1f] text-white cursor-pointer disabled:cursor-not-allowed"
            >
              {course.thumbnailUrl ? (
                <img
                  src={api.resolveAssetUrl(course.thumbnailUrl) ?? undefined}
                  alt={course.title}
                  className="absolute inset-0 h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                />
              ) : null}
              <div className="absolute inset-0 bg-black/35 transition group-hover:bg-black/45" />
              <div className="relative z-10 flex h-14 w-14 items-center justify-center rounded-full bg-[#6d28d2] text-white shadow-lg transition group-hover:scale-105">
                <Play className="ml-0.5 h-6 w-6" />
              </div>
              <span className="absolute bottom-2.5 z-10 text-xs font-bold text-white/95 drop-shadow">
                {course.materials.length > 0 ? 'Preview' : 'No Lectures Yet'}
              </span>
            </button>

            {course.isEnrolled === false ? (
              <Button
                className="w-full"
                disabled={enrolling}
                onClick={() => void handleEnroll()}
              >
                {enrolling ? 'Enrolling...' : 'Enroll Now'}
              </Button>
            ) : (
              <>
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-[#1c1d1f]">Your progress</span>
                    <span className="font-bold text-[#6d28d2]">
                      {progressPct === 0 || progressPct === 100 ? progressPct : progressPct.toFixed(2)}%
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#e4e8eb]">
                    <div
                      className="h-full bg-[#6d28d2]"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                </div>

                <Button
                  className="w-full"
                  disabled={course.materials.length === 0}
                  onClick={() => openLesson()}
                >
                  <Play className="h-4 w-4" />
                  {hasStarted || completedCount > 0 ? 'Continue Learning' : 'Start Course'}
                </Button>
              </>
            )}
          </>
        );

        const courseIncludesBlock = (
          <div className="space-y-2.5 pt-2 text-xs text-[#2d2f31] lg:border-t lg:border-[#d1d7dc] lg:pt-4">
            <p className="font-bold text-[#1c1d1f]">This course includes:</p>
            <p className="flex items-center gap-2">
              <Film className="h-4 w-4 text-[#6d28d2]" /> {videoDurationLabel}
            </p>
            {resourceMaterials.length > 0 ? (
              <p className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-[#6d28d2]" />{' '}
                {downloadableCount > 0
                  ? `${downloadableCount} downloadable ${downloadableCount === 1 ? 'resource' : 'resources'}`
                  : `${resourceMaterials.length} study ${resourceMaterials.length === 1 ? 'resource' : 'resources'}`}
              </p>
            ) : null}
            <p className="flex items-center gap-2">
              <Smartphone className="h-4 w-4 text-[#6d28d2]" /> Access on mobile and web
            </p>
          </div>
        );

        return (
          <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
            {/* Left Main Course Details */}
            <div className="min-w-0 space-y-8">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#6d28d2]">
                  <span>{course.category}</span>
                  <span>›</span>
                  <span>{course.level}</span>
                </div>

                {/* Mobile Preview & CTA (flat without outer card) between level and title */}
                <div className="space-y-4 py-2 lg:hidden">{previewMediaAndActions}</div>

                <h1 className="text-2xl font-bold tracking-[-0.02em] text-[#1c1d1f] sm:text-4xl">
                  {course.title}
                </h1>

              {course.description ? (
                <p className="text-sm leading-relaxed text-[#2d2f31] sm:text-base">
                  {course.description}
                </p>
              ) : null}

              <div className="flex flex-wrap items-center gap-3 text-xs">
                <span className="inline-flex items-center gap-1 font-bold text-[#b4690e]">
                  {avgRating} <Star className="h-3.5 w-3.5 fill-[#b4690e]" />
                </span>
                <span className="text-[#6a6f73]">
                  ({totalReviewCount.toLocaleString()} ratings) · {course.studentCount ?? 0} students
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs text-[#6a6f73]">
                <span>
                  Created by <strong className="text-[#1c1d1f]">{primaryInstructor}</strong>
                </span>
                <span className="inline-flex items-center gap-1">
                  <Globe className="h-3.5 w-3.5" /> {course.language}
                </span>
              </div>

              {/* Mobile "This course includes" after instructor & language */}
              <div className="pt-1 lg:hidden">{courseIncludesBlock}</div>
            </div>

            {/* What you will learn */}
            <Card className="space-y-3 p-4">
              <h2 className="text-lg font-bold text-[#1c1d1f]">What you will learn</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {outcomes.map((item) => (
                  <div key={item} className="flex items-start gap-2.5 text-xs leading-relaxed text-[#2d2f31]">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#1e6055]" />
                    <span>{item}</span>
                  </div>
                ))}
              </div>
            </Card>

            {/* Expandable Course Content */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-bold text-[#1c1d1f]">Course content</h2>
                <p className="text-xs text-[#6a6f73]">
                  {groupedSections.length} sections · {videoMaterials.length} lectures
                </p>
              </div>

              <div className="divide-y divide-[#d1d7dc] overflow-hidden rounded-[8px] border border-[#d1d7dc] bg-white">
                  {groupedSections.map((group) => {
                    const collapsed = Boolean(collapsedSections[group.id]);
                    return (
                      <div key={group.id}>
                        <div className="flex items-center justify-between bg-[#f7f9fa] px-4 py-3">
                          <button
                            type="button"
                            onClick={() =>
                              setCollapsedSections((prev) => ({
                                ...prev,
                                [group.id]: !prev[group.id],
                              }))
                            }
                            className="flex flex-1 items-center gap-2 text-left text-sm font-bold text-[#1c1d1f] cursor-pointer"
                          >
                            {collapsed ? (
                              <ChevronRight className="h-4 w-4 text-[#6a6f73]" />
                            ) : (
                              <ChevronDown className="h-4 w-4 text-[#6a6f73]" />
                            )}
                            <span>{group.title}</span>
                          </button>

                          <div className="flex items-center gap-3 text-xs text-[#6a6f73]">
                            <span>{group.items.length} lectures</span>
                            {canManage && group.isCustomSection ? (
                              <button
                                type="button"
                                onClick={() => void handleDeleteSection(group.id)}
                                className="text-[#b32d0f] hover:underline cursor-pointer"
                                title="Delete section (items remain in course)"
                              >
                                Remove
                              </button>
                            ) : null}
                          </div>
                        </div>

                        <div
                          className={`grid transition-[grid-template-rows] duration-200 ease-out ${
                            collapsed ? 'grid-rows-[0fr]' : 'grid-rows-[1fr]'
                          }`}
                        >
                          <div className="overflow-hidden">
                            <div className="divide-y divide-[#d1d7dc]/60 border-t border-[#d1d7dc]/60">
                              {group.items.length === 0 ? (
                                <p className="px-4 py-3 text-xs text-[#6a6f73]">
                                  No lectures in this section yet.
                                </p>
                              ) : (
                                group.items.map((m) => {
                                  const done = Boolean(progressMap.get(m.id)?.completed);

                                  return (
                                    <div
                                      key={m.id}
                                      onClick={() => openLesson(m.id)}
                                      className="flex cursor-pointer items-center justify-between gap-4 bg-white px-4 py-2.5 transition hover:bg-[#f7f9fa]"
                                    >
                                      <div className="flex min-w-0 items-center gap-3">
                                        {done ? (
                                          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#1e6055]" />
                                        ) : (
                                          <Film className="h-4 w-4 shrink-0 text-[#6a6f73]" />
                                        )}
                                        <span className="truncate text-sm text-[#2d2f31]">
                                          {m.title}
                                        </span>
                                      </div>

                                      <div className="flex shrink-0 items-center gap-4">
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            openLesson(m.id);
                                          }}
                                          className="text-xs font-semibold text-[#5b3df5] underline underline-offset-2 hover:text-[#401b9c] cursor-pointer"
                                        >
                                          Play
                                        </button>
                                        {m.durationSeconds > 0 ? (
                                          <span className="w-12 text-right text-xs tabular-nums text-[#6a6f73]">
                                            {formatClock(m.durationSeconds)}
                                          </span>
                                        ) : null}
                                      </div>
                                    </div>
                                  );
                                })
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>

            {/* Requirements */}
            <div className="space-y-2.5">
              <h2 className="text-lg font-bold text-[#1c1d1f]">Requirements</h2>
              <ul className="list-disc space-y-1.5 pl-5 text-sm text-[#2d2f31]">
                {requirements.map((req) => (
                  <li key={req}>{req}</li>
                ))}
              </ul>
            </div>

            {/* Instructor */}
            <div className="space-y-3">
              <h2 className="text-lg font-bold text-[#1c1d1f]">Your instructor</h2>
              <Card className="flex items-start gap-4 p-5">
                {course.teachers[0]?.avatarUrl ? (
                  <img
                    src={course.teachers[0].avatarUrl}
                    alt={primaryInstructor}
                    referrerPolicy="no-referrer"
                    className="h-12 w-12 shrink-0 rounded-full border border-[#e4e7ec] object-cover"
                  />
                ) : (
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#1c1d1f] text-sm font-bold text-white">
                    {primaryInstructor.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div className="space-y-1">
                  <p className="text-base font-bold text-[#1c1d1f]">{primaryInstructor}</p>
                  <p className="text-xs leading-relaxed text-[#6a6f73]">
                    {course.instructorBio ||
                      'Assigned Nexora faculty managing lectures, streaming labs, and verified study packs.'}
                  </p>
                </div>
              </Card>
            </div>

            {/* Student Feedback */}
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-[#1c1d1f]">Student feedback</h2>
              <Card className="grid gap-6 p-5 sm:grid-cols-[140px_1fr]">
                <div className="flex flex-col justify-center">
                  <p className="text-4xl font-bold text-[#b4690e]">{avgRating}</p>
                  <p className="text-xs font-bold text-[#b4690e]">Course rating</p>
                  <p className="mt-1 text-xs text-[#6a6f73]">
                    {totalReviewCount.toLocaleString()} reviews
                  </p>
                </div>
                <div className="space-y-1.5">
                  {ratingCounts.map((row) => (
                    <div key={row.star} className="flex items-center gap-3 text-xs">
                      <span className="w-8 font-bold text-[#2d2f31]">{row.star} ★</span>
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#e4e8eb]">
                        <div
                          className="h-full bg-[#b4690e]"
                          style={{ width: `${row.pct}%` }}
                        />
                      </div>
                      <span className="w-9 text-right text-[#6a6f73]">{row.pct}%</span>
                    </div>
                  ))}
                </div>
              </Card>

              {course.reviews.slice(0, 4).map((rev) => {
                const avatarSrc = rev.authorAvatarUrl ? api.resolveAssetUrl(rev.authorAvatarUrl) : null;
                const initial = (rev.authorName.trim()[0] || 'S').toUpperCase();
                return (
                  <Card key={rev.id} className="space-y-2 p-4">
                    <div className="flex flex-wrap items-center gap-2.5 text-xs">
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
                        <span className="font-bold text-[#1c1d1f]">{rev.authorName}</span>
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
                  </Card>
                );
              })}
            </div>
          </div>

          {/* Right Sticky Sidebar Preview Card (Desktop only) */}
          <aside className="hidden space-y-4 lg:block">
            <Card className="sticky top-20 space-y-5 p-5">
              {previewMediaAndActions}
              {courseIncludesBlock}
            </Card>
          </aside>
        </div>
        );
      })()}

      {/* ADD SECTION MODAL */}
      <Modal
        open={sectionModalOpen}
        onClose={() => setSectionModalOpen(false)}
        title="Add Curriculum Section"
        subtitle="Organize lectures and materials into clear modules."
      >
        <form onSubmit={handleCreateSection} className="space-y-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-[#1c1d1f]">Section Title</label>
            <Input
              required
              value={newSectionTitle}
              onChange={(e) => setNewSectionTitle(e.target.value)}
              placeholder="e.g., Section 1: Foundations"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setSectionModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={savingSection}>
              {savingSection ? 'Saving...' : 'Create Section'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* ADD RESOURCE MODAL */}
      <Modal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        title="Add Course Resource"
        subtitle="Videos are always streaming-only; documents follow permission rules."
      >
        <form onSubmit={handleUpload} className="space-y-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-[#1c1d1f]">Resource Type</label>
            <Select value={kind} onChange={(e) => setKind(e.target.value as MaterialKind)}>
              <option value="video">Video (Streaming Only)</option>
              <option value="pdf">PDF Document</option>
              <option value="note">Study Note</option>
              <option value="research">Research Material</option>
              <option value="other">Other Learning Resource</option>
            </Select>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-[#1c1d1f]">Title</label>
            <Input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Lecture 1: System Architecture"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-[#1c1d1f]">Description</label>
            <Input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional summary"
            />
          </div>

          {kind === 'note' ? (
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-[#1c1d1f]">
                Note Content (or attach a file below)
              </label>
              <Textarea
                value={noteContent}
                onChange={(e) => setNoteContent(e.target.value)}
                placeholder="Write lecture notes here..."
              />
            </div>
          ) : null}

          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-[#1c1d1f]">
              {kind === 'note' ? 'Optional File Attachment' : 'Upload File'}
            </label>
            <input
              type="file"
              accept={kind === 'video' ? 'video/*' : kind === 'pdf' ? '.pdf,application/pdf' : '*/*'}
              required={kind !== 'note'}
              onChange={(e) => {
                const selected = e.target.files?.[0] ?? null;
                setFile(selected);
                if (selected && kind === 'video') {
                  void readVideoDurationSeconds(selected).then(setDetectedDurationSeconds);
                } else {
                  setDetectedDurationSeconds(0);
                }
              }}
              className="block w-full text-xs text-[#6a6f73] file:mr-3 file:rounded-[6px] file:border file:border-[#d1d7dc] file:bg-[#f7f9fa] file:px-3 file:py-2 file:text-xs file:font-semibold file:text-[#2d2f31] hover:file:bg-[#e4e8eb]"
            />
          </div>

          {kind !== 'video' && canToggleDownload ? (
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-[#1c1d1f]">
                Student Download Permission
              </label>
              <Select
                value={downloadEnabled ? 'download_enabled' : 'view_only'}
                onChange={(e) => setDownloadEnabled(e.target.value === 'download_enabled')}
              >
                <option value="view_only">View Only (Online reading, no download)</option>
                <option value="download_enabled">Download Enabled</option>
              </Select>
            </div>
          ) : null}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setUploadOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={uploading}>
              {uploading ? 'Uploading...' : 'Save Resource'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* ASSIGN TEACHERS & STUDENTS MODAL */}
      <Modal
        open={assignOpen}
        onClose={() => setAssignOpen(false)}
        title="Assign Instructors & Students"
        subtitle={course.title}
        wide
      >
        <div className="grid gap-6 md:grid-cols-2">
          <div className="space-y-2">
            <h4 className="text-xs font-bold uppercase tracking-[0.14em] text-[#6a6f73]">
              Instructors ({selectedTeacherIds.size})
            </h4>
            <div className="max-h-64 space-y-2 overflow-y-auto rounded-[6px] border border-[#d1d7dc] bg-[#f7f9fa] p-3">
              {loadedTeachers.length === 0 ? (
                <p className="text-xs text-[#6a6f73]">No instructors available.</p>
              ) : (
                loadedTeachers.map((t) => (
                  <label
                    key={t.id}
                    className="flex cursor-pointer items-center gap-2.5 rounded-[4px] px-2.5 py-1.5 text-sm hover:bg-white"
                  >
                    <input
                      type="checkbox"
                      checked={selectedTeacherIds.has(t.id)}
                      onChange={() => setSelectedTeacherIds((prev) => toggleId(prev, t.id))}
                      className="accent-[#6d28d2]"
                    />
                    <span className="truncate font-medium text-[#1c1d1f]">{t.name}</span>
                    <span className="truncate text-xs text-[#6a6f73]">{t.email}</span>
                  </label>
                ))
              )}
            </div>
          </div>

          <div className="space-y-2">
            <h4 className="text-xs font-bold uppercase tracking-[0.14em] text-[#6a6f73]">
              Students ({selectedStudentIds.size})
            </h4>
            <div className="max-h-64 space-y-2 overflow-y-auto rounded-[6px] border border-[#d1d7dc] bg-[#f7f9fa] p-3">
              {loadedStudents.length === 0 ? (
                <p className="text-xs text-[#6a6f73]">No students available.</p>
              ) : (
                loadedStudents.map((s) => (
                  <label
                    key={s.id}
                    className="flex cursor-pointer items-center gap-2.5 rounded-[4px] px-2.5 py-1.5 text-sm hover:bg-white"
                  >
                    <input
                      type="checkbox"
                      checked={selectedStudentIds.has(s.id)}
                      onChange={() => setSelectedStudentIds((prev) => toggleId(prev, s.id))}
                      className="accent-[#6d28d2]"
                    />
                    <span className="truncate font-medium text-[#1c1d1f]">{s.name}</span>
                    <span className="truncate text-xs text-[#6a6f73]">{s.email}</span>
                  </label>
                ))
              )}
            </div>
          </div>
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setAssignOpen(false)}>
            Cancel
          </Button>
          <Button onClick={() => void handleSaveAssignments()} disabled={savingAssign}>
            {savingAssign ? 'Saving...' : 'Save Assignments'}
          </Button>
        </div>
      </Modal>

      <SecureMediaModal
        api={api}
        material={viewingMaterial}
        posterUrl={course.thumbnailUrl}
        role={currentUser.role}
        onClose={() => setViewingMaterial(null)}
      />
    </div>
  );
}
