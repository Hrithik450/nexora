import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Check,
  ChevronDown,
  Download,
  Edit3,
  Eye,
  FileText,
  Film,
  GraduationCap,
  Layers,
  Lock,
  Play,
  Plus,
  Search,
  Star,
  Trash2,
  UploadCloud,
  UserCheck,
  X,
} from 'lucide-react';
import type { LmsClient } from '@lms/sdk';
import type {
  CourseDetail,
  Material,
  MaterialKind,
  PlatformSettings,
  UserSummary,
} from '@lms/shared';
import { Badge } from '../components/badge.js';
import { Button } from '../components/button.js';
import { ConfirmDeleteModal } from '../components/confirm-delete-modal.js';
import { Input, Select, Textarea } from '../components/form-controls.js';
import { Modal } from '../components/modal.js';
import { CourseManageSkeleton } from '../components/skeleton.js';
import { toast } from '../components/toast.js';
import { readVideoDurationSeconds } from '../utils/media.js';
import { useSlidingTabIndicator } from '../utils/use-sliding-indicator.js';
import { CourseAnalytics } from './course-analytics.js';
import { DocumentViewerModal } from './document-viewer.js';
import { SecureMediaModal } from './secure-media-modal.js';

export interface CourseManageViewProps {
  api: LmsClient;
  courseId: string;
  currentUser: UserSummary;
  settings: PlatformSettings;
  onBack: () => void;
  onOpenPreview: (courseId: string) => void;
}

type ManageTab = 'curriculum' | 'people' | 'analytics' | 'ratings' | 'settings';

function formatClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function formatTotalDuration(seconds: number): string {
  const totalMins = Math.round(Math.max(0, seconds) / 60);
  if (totalMins < 60) return `${totalMins} min`;
  const hrs = Math.floor(totalMins / 60);
  const remMins = totalMins % 60;
  return remMins > 0 ? `${hrs} h ${remMins} min` : `${hrs} h`;
}

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Unknown';
  return d.toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

function readTabFromUrl(): ManageTab {
  if (typeof window === 'undefined') return 'analytics';
  const param = new URLSearchParams(window.location.search).get('tab');
  if (
    param === 'curriculum' ||
    param === 'people' ||
    param === 'analytics' ||
    param === 'ratings' ||
    param === 'settings'
  ) {
    return param;
  }
  return 'analytics';
}

export function CourseManageView({
  api,
  courseId,
  currentUser,
  settings,
  onBack,
}: CourseManageViewProps) {
  const [course, setCourse] = useState<CourseDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Navigation & filters (persisted via ?tab= query parameter)
  const [activeTab, setActiveTabState] = useState<ManageTab>(readTabFromUrl);

  const setActiveTab = useCallback((tab: ManageTab) => {
    setActiveTabState(tab);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('tab', tab);
      window.history.replaceState(null, '', url.pathname + url.search + url.hash);
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onPopState = () => {
      setActiveTabState(readTabFromUrl());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);
  const [teacherSearch, setTeacherSearch] = useState('');
  const [studentSearch, setStudentSearch] = useState('');
  const { indicator: tabIndicator, setItemRef: setTabRef } = useSlidingTabIndicator(activeTab, [
    Boolean(course),
    course?.teachers.length ?? 0,
    course?.students.length ?? 0,
    course?.reviews.length ?? 0,
  ]);
  const [collapsedSections, setCollapsedSections] = useState<Set<string>>(new Set());

  // Modals & Drawers
  const [viewingMaterial, setViewingMaterial] = useState<Material | null>(null);
  const [previewingResource, setPreviewingResource] = useState<Material | null>(null);
  const [togglingDocId, setTogglingDocId] = useState<string | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [sectionModalOpen, setSectionModalOpen] = useState(false);
  const [editCourseOpen, setEditCourseOpen] = useState(false);
  const [confirmDeleteCourse, setConfirmDeleteCourse] = useState(false);
  const [confirmDeleteSection, setConfirmDeleteSection] = useState<{
    id: string;
    title: string;
    itemCount: number;
  } | null>(null);
  const [confirmDeleteMaterial, setConfirmDeleteMaterial] = useState<Material | null>(null);
  const [editingMaterial, setEditingMaterial] = useState<Material | null>(null);

  // Edit course form
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editCategory, setEditCategory] = useState('Engineering');
  const [editLevel, setEditLevel] = useState('Intermediate');
  const [editLanguage, setEditLanguage] = useState('English');
  const [editPublished, setEditPublished] = useState(true);
  const [savingCourse, setSavingCourse] = useState(false);
  const [uploadingThumbnail, setUploadingThumbnail] = useState(false);

  // Section form
  const [newSectionTitle, setNewSectionTitle] = useState('');
  const [savingSection, setSavingSection] = useState(false);

  // Upload drawer form
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [kind, setKind] = useState<MaterialKind>('video');
  const [sectionId, setSectionId] = useState('');
  const [detectedDurationSeconds, setDetectedDurationSeconds] = useState(0);
  const [publishImmediately, setPublishImmediately] = useState(true);
  const [noteContent, setNoteContent] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [drawerTab, setDrawerTab] = useState<'content' | 'documents'>('content');
  const [resourceFiles, setResourceFiles] = useState<
    Array<{ file: File; viewEnabled: boolean; downloadEnabled: boolean }>
  >([]);
  const [uploading, setUploading] = useState(false);
  const [drawerError, setDrawerError] = useState<string | null>(null);

  // In-place GitHub-style scalable assignments (show selected, search backend on demand)
  const [draftTeachers, setDraftTeachers] = useState<UserSummary[]>([]);
  const [draftStudents, setDraftStudents] = useState<UserSummary[]>([]);
  const [savingAssign, setSavingAssign] = useState(false);

  const [manageTeachersOpen, setManageTeachersOpen] = useState(false);
  const [teacherQuery, setTeacherQuery] = useState('');
  const [teacherResults, setTeacherResults] = useState<UserSummary[]>([]);
  const [teacherLoading, setTeacherLoading] = useState(false);

  const [manageStudentsOpen, setManageStudentsOpen] = useState(false);
  const [studentAssignQuery, setStudentAssignQuery] = useState('');
  const [studentResults, setStudentResults] = useState<UserSummary[]>([]);
  const [studentLoading, setStudentLoading] = useState(false);

  const isAdmin = currentUser.role === 'admin';
  const isTeacher = currentUser.role === 'teacher';
  const canManageCourse = isAdmin || isTeacher;
  const canToggleDownload = isAdmin || (isTeacher && settings.allowTeacherDownloadToggle);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const courseRes = await api.getCourse(courseId);
      setCourse(courseRes.course);
      setEditTitle(courseRes.course.title);
      setEditDesc(courseRes.course.description);
      setEditCategory(courseRes.course.category);
      setEditLevel(courseRes.course.level);
      setEditLanguage(courseRes.course.language);
      setEditPublished(courseRes.course.isPublished);
      setDraftTeachers(courseRes.course.teachers);
      setDraftStudents(courseRes.course.students);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load course management data');
    } finally {
      setLoading(false);
    }
  }, [api, courseId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // On-demand backend search for teachers (only when user types)
  useEffect(() => {
    if (!manageTeachersOpen || !canManageCourse) return;
    const q = teacherQuery.trim();
    if (!q) {
      setTeacherResults([]);
      setTeacherLoading(false);
      return;
    }
    let cancelled = false;
    setTeacherLoading(true);
    const timer = setTimeout(() => {
      api
        .listUsers({ role: 'teacher', q, activeOnly: true, page: 1, pageSize: 8 })
        .then((res) => {
          if (!cancelled) setTeacherResults(res.users);
        })
        .catch(() => {
          if (!cancelled) setTeacherResults([]);
        })
        .finally(() => {
          if (!cancelled) setTeacherLoading(false);
        });
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [api, canManageCourse, manageTeachersOpen, teacherQuery]);

  // On-demand backend search for students (only when user types)
  useEffect(() => {
    if (!manageStudentsOpen || !canManageCourse) return;
    const q = studentAssignQuery.trim();
    if (!q) {
      setStudentResults([]);
      setStudentLoading(false);
      return;
    }
    let cancelled = false;
    setStudentLoading(true);
    const timer = setTimeout(() => {
      api
        .listUsers({ role: 'student', q, activeOnly: true, page: 1, pageSize: 8 })
        .then((res) => {
          if (!cancelled) setStudentResults(res.users);
        })
        .catch(() => {
          if (!cancelled) setStudentResults([]);
        })
        .finally(() => {
          if (!cancelled) setStudentLoading(false);
        });
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [api, canManageCourse, manageStudentsOpen, studentAssignQuery]);

  const videoCount = useMemo(
    () => (course?.materials ?? []).filter((m) => m.kind === 'video').length,
    [course?.materials],
  );
  const docCount = useMemo(
    () => (course?.materials ?? []).filter((m) => m.kind !== 'video').length,
    [course?.materials],
  );
  const totalDurationSeconds = useMemo(
    () => (course?.materials ?? []).reduce((sum, m) => sum + (m.durationSeconds ?? 0), 0),
    [course?.materials],
  );

  const getLessonResources = useCallback(
    (lesson: Material): Material[] => {
      if (!course) return [];
      return course.materials.filter(
        (m) => m.kind !== 'video' && m.parentMaterialId === lesson.id,
      );
    },
    [course],
  );

  const groupedSections = useMemo(() => {
    if (!course) return [];
    const sectionIds = new Set(course.sections.map((s) => s.id));
    const bySection = new Map<string, Material[]>();
    const unsectioned: Material[] = [];
    const lessons = course.materials.filter((m) => m.kind === 'video');

    for (const m of lessons) {
      if (m.sectionId && sectionIds.has(m.sectionId)) {
        const arr = bySection.get(m.sectionId) ?? [];
        arr.push(m);
        bySection.set(m.sectionId, arr);
      } else {
        unsectioned.push(m);
      }
    }

    const groups = course.sections.map((sec) => {
      const items = bySection.get(sec.id) ?? [];
      const secDuration = items.reduce((s, item) => s + (item.durationSeconds ?? 0), 0);
      return {
        id: sec.id,
        title: sec.title,
        isCustomSection: true,
        items,
        durationSeconds: secDuration,
      };
    });

    if (unsectioned.length > 0 || (groups.length === 0 && lessons.length > 0)) {
      const secDuration = unsectioned.reduce((s, item) => s + (item.durationSeconds ?? 0), 0);
      groups.push({
        id: 'general',
        title: course.sections.length > 0 ? 'Unassigned / General' : 'Course Curriculum',
        isCustomSection: false,
        items: unsectioned,
        durationSeconds: secDuration,
      });
    }

    return groups;
  }, [course]);

  const filteredTeachers = useMemo(() => {
    const q = teacherSearch.trim().toLowerCase();
    return (course?.teachers ?? []).filter(
      (t) => !q || t.name.toLowerCase().includes(q) || t.email.toLowerCase().includes(q),
    );
  }, [course?.teachers, teacherSearch]);

  const filteredStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    return (course?.students ?? []).filter(
      (s) => !q || s.name.toLowerCase().includes(q) || s.email.toLowerCase().includes(q),
    );
  }, [course?.students, studentSearch]);

  const readinessSteps = useMemo(() => {
    if (!course) return [];
    return [
      { label: 'Course description', done: Boolean(course.description.trim()) },
      { label: 'Add a section', done: course.sections.length > 0 },
      { label: 'Upload first lesson', done: course.materials.length > 0 },
      { label: 'Assign an instructor', done: course.teachers.length > 0 },
      { label: 'Enrol learners', done: course.students.length > 0 },
    ];
  }, [course]);

  const completedReadinessCount = readinessSteps.filter((s) => s.done).length;
  const isZeroState =
    Boolean(course) && course!.sections.length === 0 && course!.materials.length === 0;

  const openUploadDrawer = (presetKind: MaterialKind = 'video', presetSectionId = '') => {
    setEditingMaterial(null);
    setDrawerError(null);
    setDrawerTab('content');
    setKind(presetKind);
    setSectionId(presetSectionId || course?.sections[0]?.id || '');
    setTitle('');
    setDescription('');
    setDetectedDurationSeconds(0);
    setNoteContent('');
    setFile(null);
    setResourceFiles([]);
    setPublishImmediately(true);
    setUploadOpen(true);
  };

  const toggleSectionCollapse = (id: string) => {
    setCollapsedSections((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSaveCourseDetails = async (e: FormEvent) => {
    e.preventDefault();
    if (!course) return;
    setSavingCourse(true);
    setError(null);
    try {
      await api.updateCourse(course.id, {
        title: editTitle,
        description: editDesc,
        category: editCategory,
        level: editLevel,
        language: editLanguage,
        isPublished: editPublished,
      });
      setEditCourseOpen(false);
      await loadData();
      toast.success('Course settings updated');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to update course');
      setError(err instanceof Error ? err.message : 'Failed to update course');
    } finally {
      setSavingCourse(false);
    }
  };

  const handleDeleteCourse = async () => {
    if (!course) return;
    setError(null);
    try {
      await api.deleteCourse(course.id);
      toast.success('Course deleted');
      onBack();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete course');
      setError(err instanceof Error ? err.message : 'Failed to delete course');
    }
  };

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
      await loadData();
      toast.success('Section created');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to add section');
    } finally {
      setSavingSection(false);
    }
  };

  const inferResourceKind = (fileName: string): MaterialKind => {
    const ext = fileName.split('.').pop()?.toLowerCase() ?? '';
    if (ext === 'pdf') return 'pdf';
    if (ext === 'md' || ext === 'txt') return 'note';
    return 'other';
  };

  const handleDeleteSection = async (secId: string) => {
    try {
      await api.deleteSection(secId);
      await loadData();
      toast.success('Section removed');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Unable to remove section');
    }
  };

  const handleUpload = async (e: FormEvent) => {
    e.preventDefault();
    if (!sectionId) {
      setDrawerError('Please create and select a section before publishing.');
      return;
    }
    setDrawerError(null);
    setUploading(true);
    try {
      const durationSec = editingMaterial
        ? editingMaterial.durationSeconds
        : file
          ? detectedDurationSeconds || (await readVideoDurationSeconds(file))
          : 0;
      if (editingMaterial) {
        await api.updateMaterial(editingMaterial.id, {
          title: title.trim(),
          description: description.trim(),
          sectionId: sectionId || null,
          durationSeconds: durationSec,
          ...(isAdmin ? { isAccessible: publishImmediately } : {}),
        });
        for (const item of resourceFiles) {
          const docTitle = item.file.name.replace(/\.[^.]+$/, '') || item.file.name;
          await api.uploadMaterial(courseId, {
            title: docTitle,
            description: '',
            kind: inferResourceKind(item.file.name),
            sectionId: sectionId || null,
            parentMaterialId: editingMaterial.id,
            durationSeconds: 0,
            viewEnabled: canToggleDownload ? item.viewEnabled : true,
            downloadEnabled: canToggleDownload ? item.downloadEnabled : false,
            file: item.file,
          });
        }
        setUploadOpen(false);
        setEditingMaterial(null);
        setResourceFiles([]);
        await loadData();
        toast.success('Item updated');
      } else {
        if (!file) {
          setDrawerError('Please upload a video in the Content tab before publishing.');
          setDrawerTab('content');
          setUploading(false);
          return;
        }
        const created = await api.uploadMaterial(courseId, {
          title: title.trim(),
          description: description.trim(),
          kind: 'video',
          sectionId: sectionId || null,
          durationSeconds: durationSec,
          viewEnabled: true,
          downloadEnabled: false,
          file,
        });
        if (!publishImmediately && isAdmin) {
          await api.updateMaterial(created.material.id, { isAccessible: false });
        }
        for (const item of resourceFiles) {
          const docTitle = item.file.name.replace(/\.[^.]+$/, '') || item.file.name;
          const uploadedDoc = await api.uploadMaterial(courseId, {
            title: docTitle,
            description: '',
            kind: inferResourceKind(item.file.name),
            sectionId: sectionId || null,
            parentMaterialId: created.material.id,
            durationSeconds: 0,
            viewEnabled: canToggleDownload ? item.viewEnabled : true,
            downloadEnabled: canToggleDownload ? item.downloadEnabled : false,
            file: item.file,
          });
          if (!publishImmediately && isAdmin) {
            await api.updateMaterial(uploadedDoc.material.id, { isAccessible: false });
          }
        }
        setUploadOpen(false);
        await loadData();
        toast.success('Item uploaded');
      }
    } catch (err: unknown) {
      setDrawerError(
        err instanceof Error ? err.message : editingMaterial ? 'Update failed' : 'Upload failed',
      );
    } finally {
      setUploading(false);
    }
  };

  const handleToggleDownload = async (m: Material) => {
    try {
      await api.updateMaterial(m.id, {
        viewEnabled: m.viewEnabled || m.downloadEnabled,
        downloadEnabled: !m.downloadEnabled,
      });
      await loadData();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Unable to update access');
    }
  };

  const handleDeleteMaterial = async (m: Material) => {
    try {
      await api.deleteMaterial(m.id);
      await loadData();
      toast.success(m.kind === 'video' ? 'Item removed' : 'Resource removed');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Unable to delete item');
    }
  };

  const openEditMaterial = (m: Material) => {
    setEditingMaterial(m);
    setDrawerError(null);
    setDrawerTab('content');
    setKind(m.kind);
    setSectionId(m.sectionId || course?.sections[0]?.id || '');
    setTitle(m.title);
    setDescription(m.description ?? '');
    setDetectedDurationSeconds(m.durationSeconds || 0);
    setPublishImmediately(m.isAccessible);
    setFile(null);
    setResourceFiles([]);
    setUploadOpen(true);
  };

  const nextAccessFlags = (
    currentView: boolean,
    currentDownload: boolean,
    flag: 'view' | 'download',
  ): { viewEnabled: boolean; downloadEnabled: boolean } | null => {
    const viewEnabled = flag === 'view' ? !currentView : currentView;
    const downloadEnabled = flag === 'download' ? !currentDownload : currentDownload;
    if (!viewEnabled && !downloadEnabled) {
      toast.error('At least one access mode (View or Download) must remain active.');
      return null;
    }
    return { viewEnabled, downloadEnabled };
  };

  const handleToggleResourceFlag = async (doc: Material, flag: 'view' | 'download') => {
    const next = nextAccessFlags(doc.viewEnabled, doc.downloadEnabled, flag);
    if (!next) return;
    setTogglingDocId(doc.id);
    try {
      const res = await api.updateMaterial(doc.id, next);
      setCourse((prev) =>
        prev
          ? {
              ...prev,
              materials: prev.materials.map((m) => (m.id === doc.id ? res.material : m)),
            }
          : prev,
      );
      toast.success(
        flag === 'view'
          ? next.viewEnabled
            ? 'View enabled'
            : 'View disabled'
          : next.downloadEnabled
            ? 'Download enabled'
            : 'Download disabled',
      );
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Unable to update permission');
    } finally {
      setTogglingDocId(null);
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

  const handleSaveAssignments = async (target: 'teachers' | 'students') => {
    setSavingAssign(true);
    try {
      await api.assignCourseUsers(courseId, {
        teacherIds: draftTeachers.map((t) => t.id),
        studentIds: draftStudents.map((s) => s.id),
      });
      if (target === 'teachers') setManageTeachersOpen(false);
      else setManageStudentsOpen(false);
      await loadData();
      toast.success(
        target === 'teachers' ? 'Instructors updated' : 'Students updated',
      );
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Unable to save assignments');
    } finally {
      setSavingAssign(false);
    }
  };

  if (loading && !course) {
    return <CourseManageSkeleton />;
  }

  if (!course) {
    return (
      <div className="space-y-4 rounded-[8px] border border-[#eef0f6] bg-white p-6 shadow-[0_2px_10px_rgba(16,24,40,0.03)]">
        <p className="text-sm text-[#b32d0f]">{error ?? 'Course not found'}</p>
        <Button variant="secondary" onClick={onBack}>
          Back to Courses
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Breadcrumb + Top Header */}
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-xs font-medium">
            <button
              type="button"
              onClick={onBack}
              className="shrink-0 text-[#5b3df5] hover:underline cursor-pointer"
            >
              Courses
            </button>
            <span className="shrink-0 text-[#98a2b3]">&rsaquo;</span>
            <span className="truncate text-[#667085]">{course.title}</span>
          </nav>
          <span
            className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold shadow-2xs ${
              course.isPublished
                ? 'border-[#bbf7d0] bg-[#ecfdf3] text-[#027a48]'
                : 'border-[#fde68a] bg-[#fffbeb] text-[#b45309]'
            }`}
          >
            {course.isPublished ? 'Active' : 'Hidden'}
          </span>
        </div>

        <div className="space-y-1.5">
          <h1 className="text-xl font-bold tracking-[-0.02em] text-[#101828] sm:text-3xl">
            {course.title}
          </h1>
          {course.description ? (
            <p className="max-w-3xl text-xs leading-relaxed text-[#667085] sm:text-sm">
              {course.description}
            </p>
          ) : null}
        </div>

        {/* Sub-navigation Tabs */}
        <div className="relative flex items-center gap-6 overflow-x-auto whitespace-nowrap border-b border-[#eaecf0] text-sm [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
          {(
            [
              { id: 'analytics', label: 'Analytics' },
              { id: 'curriculum', label: 'Curriculum' },
              {
                id: 'people',
                label: `People (${course.teachers.length + course.students.length})`,
              },
              {
                id: 'ratings',
                label: `Ratings (${course.reviews.length})`,
              },
              { id: 'settings', label: 'Settings' },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                ref={setTabRef(tab.id)}
                type="button"
                onClick={(e) => {
                  setActiveTab(tab.id);
                  e.currentTarget.scrollIntoView({
                    behavior: 'smooth',
                    inline: 'center',
                    block: 'nearest',
                  });
                }}
                className={`shrink-0 pb-3 text-xs font-semibold transition-colors duration-200 sm:text-sm cursor-pointer ${
                  active ? 'text-[#101828]' : 'text-[#667085] hover:text-[#101828]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
          {tabIndicator.width > 0 ? (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-0 left-0 h-[2px] bg-[#5b3df5] transition-all duration-300 ease-out"
              style={{
                transform: `translateX(${tabIndicator.left}px)`,
                width: `${tabIndicator.width}px`,
              }}
            />
          ) : null}
        </div>
      </div>

      {error ? (
        <div className="rounded-[12px] border border-[#fecdca] bg-[#fef3f2] p-3.5 text-xs text-[#b42318]">
          {error}
        </div>
      ) : null}

      {/* TAB: CURRICULUM */}
      {activeTab === 'curriculum' ? (
        <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-[#101828]">Curriculum</h2>
                  <p className="text-xs text-[#667085]">
                    {course.sections.length} sections ·{' '}
                    {course.materials.filter((m) => m.kind === 'video').length} items
                    {totalDurationSeconds > 0
                      ? ` · ${formatTotalDuration(totalDurationSeconds)}`
                      : ''}
                  </p>
                </div>

                <Button
                  size="sm"
                  onClick={() => setSectionModalOpen(true)}
                >
                  <Plus className="h-3.5 w-3.5" /> Add section
                </Button>
              </div>

              {isZeroState ? (
                /* ZERO STATE: Only Add a section (items belong inside a section) */
                <div className="rounded-[8px] border border-[#eef0f6] bg-white px-6 py-12 text-center shadow-[0_2px_10px_rgba(16,24,40,0.03)]">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-[12px] bg-[#ede9fe] text-[#5b3df5]">
                    <Layers className="h-6 w-6" />
                  </div>
                  <h3 className="mt-4 text-base font-bold text-[#101828]">Build your curriculum</h3>
                  <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-[#667085]">
                    Create your first section (such as Introduction or Week 1), then add videos,
                    PDFs, and notes inside it.
                  </p>

                  <div className="mt-6 flex justify-center">
                    <Button onClick={() => setSectionModalOpen(true)}>
                      <Plus className="h-4 w-4" /> Add a section
                    </Button>
                  </div>
                </div>
              ) : (
                /* POPULATED SECTIONS */
                <div className="mt-5 space-y-3">
                  {groupedSections.length === 0 ? (
                    <p className="py-6 text-center text-xs text-[#667085]">
                      No curriculum items match your search or filter.
                    </p>
                  ) : (
                    groupedSections.map((group) => {
                      const isCollapsed = collapsedSections.has(group.id);
                      return (
                        <div
                          key={group.id}
                          className="overflow-hidden rounded-[12px] border border-[#eaecf0] bg-white"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 bg-[#f9fafb] px-4 py-3">
                            <button
                              type="button"
                              onClick={() => toggleSectionCollapse(group.id)}
                              className="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer"
                            >
                              <ChevronDown
                                className={`h-4 w-4 shrink-0 text-[#667085] transition-transform duration-200 ${
                                  isCollapsed ? '-rotate-90' : 'rotate-0'
                                }`}
                              />
                              <div className="min-w-0">
                                <p className="truncate text-sm font-bold text-[#101828]">{group.title}</p>
                                <p className="text-[11px] text-[#667085]">
                                  {group.items.length} items
                                  {group.durationSeconds > 0
                                    ? ` · ${formatTotalDuration(group.durationSeconds)}`
                                    : ''}
                                </p>
                              </div>
                            </button>

                            <div className="flex items-center gap-2">
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() =>
                                  openUploadDrawer(
                                    'video',
                                    group.isCustomSection ? group.id : '',
                                  )
                                }
                              >
                                <Plus className="h-3.5 w-3.5" /> Add item
                              </Button>
                              {group.isCustomSection ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setConfirmDeleteSection({
                                      id: group.id,
                                      title: group.title,
                                      itemCount: group.items.length,
                                    })
                                  }
                                  title="Remove section"
                                  className="rounded-[8px] p-1.5 text-[#667085] hover:bg-[#fef3f2] hover:text-[#d92d20] cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              ) : null}
                            </div>
                          </div>

                          <div
                            className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out ${
                              isCollapsed ? 'grid-rows-[0fr] opacity-0' : 'grid-rows-[1fr] opacity-100'
                            }`}
                          >
                            <div className="overflow-hidden">
                              {group.items.length === 0 ? (
                                <p className="border-t border-[#eaecf0] px-4 py-4 text-xs text-[#667085]">
                                  No items in this section yet. Click &ldquo;Add item&rdquo; to
                                  upload a video or resource.
                                </p>
                              ) : (
                              <div className="divide-y divide-[#eaecf0] border-t border-[#eaecf0]">
                                {group.items.map((m) => {
                                  const attachedDocs = getLessonResources(m);
                                  return (
                                    <div
                                      key={m.id}
                                      className="flex flex-col gap-3 px-4 py-3 transition hover:bg-[#fcfcfd] sm:flex-row sm:items-center sm:justify-between"
                                    >
                                      <div className="flex min-w-0 items-center gap-3">
                                        <div className="min-w-0">
                                          <p className="truncate text-sm font-semibold text-[#101828]">
                                            {m.title}
                                          </p>
                                          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-[#667085]">
                                            {m.durationSeconds > 0 ? (
                                              <span>{formatClock(m.durationSeconds)}</span>
                                            ) : null}
                                            <span>Streaming</span>
                                            {attachedDocs.length > 0 ? (
                                              <span>
                                                {attachedDocs.length}{' '}
                                                {attachedDocs.length === 1
                                                  ? 'resource'
                                                  : 'resources'}
                                              </span>
                                            ) : null}
                                            <span
                                              className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                                m.isAccessible
                                                  ? 'bg-[#dcfce7] text-[#15803d]'
                                                  : 'bg-[#fef3c7] text-[#b45309]'
                                              }`}
                                            >
                                              {m.isAccessible ? 'Published' : 'Restricted'}
                                            </span>
                                          </div>
                                        </div>
                                      </div>

                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <Button
                                          size="sm"
                                          variant="secondary"
                                          onClick={() => setViewingMaterial(m)}
                                        >
                                          <Eye className="h-3.5 w-3.5" />
                                          View
                                        </Button>

                                        <button
                                          type="button"
                                          onClick={() => openEditMaterial(m)}
                                          title="Edit item"
                                          className="rounded-[8px] p-1.5 text-[#667085] hover:bg-[#f2f4f7] hover:text-[#101828] cursor-pointer"
                                        >
                                          <Edit3 className="h-3.5 w-3.5" />
                                        </button>

                                        <button
                                          type="button"
                                          onClick={() => setConfirmDeleteMaterial(m)}
                                          title="Delete item"
                                          className="rounded-[8px] p-1.5 text-[#667085] hover:bg-[#fef3f2] hover:text-[#d92d20] cursor-pointer"
                                        >
                                          <Trash2 className="h-3.5 w-3.5" />
                                        </button>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </div>
      ) : null}

      {/* TAB: PEOPLE */}
      {activeTab === 'people' ? (
        <div className="space-y-5">
          {/* Assigned Instructors (In-place management) */}
          <div className="rounded-[8px] border border-[#eef0f6] bg-white px-5 py-3.5 shadow-[0_2px_10px_rgba(16,24,40,0.03)]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#101828]">
                Assigned Instructors ({manageTeachersOpen ? draftTeachers.length : course.teachers.length})
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                {!manageTeachersOpen ? (
                  <div className="relative w-40 sm:w-48">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#98a2b3]" />
                    <input
                      type="search"
                      value={teacherSearch}
                      onChange={(e) => setTeacherSearch(e.target.value)}
                      placeholder="Search"
                      className="h-9 w-full rounded-[8px] border border-[#e4e7ec] bg-[#f9fafb] pl-8 pr-2.5 text-xs text-[#101828] placeholder:text-[#98a2b3] focus:border-[#5b3df5] focus:bg-white focus:outline-none"
                    />
                  </div>
                ) : null}
                {canManageCourse ? (
                  manageTeachersOpen ? (
                    <>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setDraftTeachers(course.teachers);
                          setTeacherQuery('');
                          setTeacherResults([]);
                          setManageTeachersOpen(false);
                        }}
                      >
                        Cancel
                      </Button>
                      <Button
                        size="sm"
                        onClick={() => void handleSaveAssignments('teachers')}
                        disabled={savingAssign}
                      >
                        {savingAssign ? 'Saving...' : 'Save instructors'}
                      </Button>
                    </>
                  ) : (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setDraftTeachers(course.teachers);
                        setTeacherQuery('');
                        setTeacherResults([]);
                        setManageTeachersOpen(true);
                      }}
                    >
                      Manage
                    </Button>
                  )
                ) : null}
              </div>
            </div>

            {manageTeachersOpen && canManageCourse ? (
              <div className="mt-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="relative flex-1 min-w-[220px] max-w-sm">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#98a2b3]" />
                    <input
                      type="search"
                      value={teacherQuery}
                      onChange={(e) => setTeacherQuery(e.target.value)}
                      placeholder="Find an instructor to add..."
                      className="h-9 w-full rounded-[8px] border border-[#e4e7ec] bg-[#f9fafb] pl-8 pr-3 text-xs text-[#101828] placeholder:text-[#98a2b3] focus:border-[#5b3df5] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <span className="text-xs font-medium text-[#667085]">
                    {draftTeachers.length} selected
                  </span>
                </div>

                {teacherQuery.trim() ? (
                  <div className="divide-y divide-[#eaecf0] rounded-[10px] border border-[#eaecf0] bg-[#fcfcfd]">
                    {teacherLoading ? (
                      <p className="px-3.5 py-2.5 text-xs text-[#667085]">Searching...</p>
                    ) : teacherResults.length === 0 ? (
                      <p className="px-3.5 py-2.5 text-xs text-[#667085]">
                        No active instructors found matching &ldquo;{teacherQuery.trim()}&rdquo;.
                      </p>
                    ) : (
                      teacherResults.map((t) => {
                        const added = draftTeachers.some((x) => x.id === t.id);
                        return (
                          <div
                            key={t.id}
                            className="flex items-center justify-between gap-3 px-3.5 py-2 text-xs"
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#ede9fe] text-[10px] font-bold text-[#5b3df5]">
                                {getInitials(t.name)}
                              </span>
                              <div className="min-w-0">
                                <p className="truncate font-semibold text-[#101828]">{t.name}</p>
                                <p className="truncate text-[11px] text-[#667085]">{t.email}</p>
                              </div>
                            </div>
                            <Button
                              size="sm"
                              variant={added ? 'secondary' : 'primary'}
                              disabled={added}
                              onClick={() => {
                                if (!added) setDraftTeachers((prev) => [...prev, t]);
                                setTeacherQuery('');
                                setTeacherResults([]);
                              }}
                            >
                              {added ? 'Added' : 'Add'}
                            </Button>
                          </div>
                        );
                      })
                    )}
                  </div>
                ) : null}

                {draftTeachers.length === 0 ? (
                  <p className="py-2 text-xs text-[#667085]">
                    No instructors assigned. Search above to add one.
                  </p>
                ) : (
                  <div className="divide-y divide-[#eaecf0] rounded-[10px] border border-[#eaecf0]">
                    {draftTeachers.map((t) => (
                      <div
                        key={t.id}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#ede9fe] text-[11px] font-bold text-[#5b3df5]">
                            {getInitials(t.name)}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-[#101828]">{t.name}</p>
                            <p className="truncate text-[11px] text-[#667085]">{t.email}</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setDraftTeachers((prev) => prev.filter((x) => x.id !== t.id))
                          }
                          title="Remove instructor"
                          className="rounded-[8px] border border-[#e4e7ec] p-1.5 text-[#d92d20] hover:bg-[#fef3f2] cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : course.teachers.length === 0 ? (
              <p className="mt-2.5 text-xs text-[#667085]">No instructors assigned yet.</p>
            ) : filteredTeachers.length === 0 ? (
              <p className="mt-2.5 text-xs text-[#667085]">
                No instructors matching &ldquo;{teacherSearch.trim()}&rdquo;.
              </p>
            ) : (
              <div className="mt-2.5 divide-y divide-[#eaecf0]">
                {filteredTeachers.map((t) => (
                  <div key={t.id} className="flex items-center justify-between py-2 text-xs">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#ede9fe] text-[11px] font-bold text-[#5b3df5]">
                        {getInitials(t.name)}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-[#101828]">{t.name}</p>
                        <p className="truncate text-[#667085]">{t.email}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Enrolled Students (In-place management) */}
          <div className="rounded-[8px] border border-[#eef0f6] bg-white px-5 py-3.5 shadow-[0_2px_10px_rgba(16,24,40,0.03)]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#101828]">
                Enrolled Students ({manageStudentsOpen ? draftStudents.length : course.students.length})
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                {!manageStudentsOpen ? (
                  <div className="relative w-40 sm:w-48">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#98a2b3]" />
                    <input
                      type="search"
                      value={studentSearch}
                      onChange={(e) => setStudentSearch(e.target.value)}
                      placeholder="Search"
                      className="h-9 w-full rounded-[8px] border border-[#e4e7ec] bg-[#f9fafb] pl-8 pr-2.5 text-xs text-[#101828] placeholder:text-[#98a2b3] focus:border-[#5b3df5] focus:bg-white focus:outline-none"
                    />
                  </div>
                ) : null}
                {canManageCourse ? (
                  manageStudentsOpen ? (
                    <>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setDraftStudents(course.students);
                          setStudentAssignQuery('');
                          setStudentResults([]);
                          setManageStudentsOpen(false);
                        }}
                      >
                        Cancel
                      </Button>
                      <Button
                        size="sm"
                        onClick={() => void handleSaveAssignments('students')}
                        disabled={savingAssign}
                      >
                        {savingAssign ? 'Saving...' : 'Save students'}
                      </Button>
                    </>
                  ) : (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setDraftStudents(course.students);
                        setStudentAssignQuery('');
                        setStudentResults([]);
                        setManageStudentsOpen(true);
                      }}
                    >
                      Manage
                    </Button>
                  )
                ) : null}
              </div>
            </div>

            {manageStudentsOpen && canManageCourse ? (
              <div className="mt-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="relative flex-1 min-w-[220px] max-w-sm">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#98a2b3]" />
                    <input
                      type="search"
                      value={studentAssignQuery}
                      onChange={(e) => setStudentAssignQuery(e.target.value)}
                      placeholder="Find a student to add..."
                      className="h-9 w-full rounded-[8px] border border-[#e4e7ec] bg-[#f9fafb] pl-8 pr-3 text-xs text-[#101828] placeholder:text-[#98a2b3] focus:border-[#5b3df5] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <span className="text-xs font-medium text-[#667085]">
                    {draftStudents.length} selected
                  </span>
                </div>

                {studentAssignQuery.trim() ? (
                  <div className="divide-y divide-[#eaecf0] rounded-[10px] border border-[#eaecf0] bg-[#fcfcfd]">
                    {studentLoading ? (
                      <p className="px-3.5 py-2.5 text-xs text-[#667085]">Searching...</p>
                    ) : studentResults.length === 0 ? (
                      <p className="px-3.5 py-2.5 text-xs text-[#667085]">
                        No active students found matching &ldquo;{studentAssignQuery.trim()}&rdquo;.
                      </p>
                    ) : (
                      studentResults.map((s) => {
                        const added = draftStudents.some((x) => x.id === s.id);
                        return (
                          <div
                            key={s.id}
                            className="flex items-center justify-between gap-3 px-3.5 py-2 text-xs"
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#f2f4f7] text-[10px] font-bold text-[#344054]">
                                {getInitials(s.name)}
                              </span>
                              <div className="min-w-0">
                                <p className="truncate font-semibold text-[#101828]">{s.name}</p>
                                <p className="truncate text-[11px] text-[#667085]">{s.email}</p>
                              </div>
                            </div>
                            <Button
                              size="sm"
                              variant={added ? 'secondary' : 'primary'}
                              disabled={added}
                              onClick={() => {
                                if (!added) setDraftStudents((prev) => [...prev, s]);
                                setStudentAssignQuery('');
                                setStudentResults([]);
                              }}
                            >
                              {added ? 'Added' : 'Add'}
                            </Button>
                          </div>
                        );
                      })
                    )}
                  </div>
                ) : null}

                {draftStudents.length === 0 ? (
                  <p className="py-2 text-xs text-[#667085]">
                    No students enrolled. Search above to add a student.
                  </p>
                ) : (
                  <div className="divide-y divide-[#eaecf0] rounded-[10px] border border-[#eaecf0]">
                    {draftStudents.map((s) => (
                      <div
                        key={s.id}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#f2f4f7] text-[11px] font-bold text-[#344054]">
                            {getInitials(s.name)}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-[#101828]">{s.name}</p>
                            <p className="truncate text-[11px] text-[#667085]">{s.email}</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setDraftStudents((prev) => prev.filter((x) => x.id !== s.id))
                          }
                          title="Remove student"
                          className="rounded-[8px] border border-[#e4e7ec] p-1.5 text-[#d92d20] hover:bg-[#fef3f2] cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : course.students.length === 0 ? (
              <p className="mt-2.5 text-xs text-[#667085]">No students enrolled yet.</p>
            ) : (
              <div className="mt-2.5 divide-y divide-[#eaecf0]">
                {filteredStudents.map((s) => (
                  <div key={s.id} className="flex items-center justify-between py-2 text-xs">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#f2f4f7] text-[11px] font-bold text-[#344054]">
                        {getInitials(s.name)}
                      </span>
                      <div>
                        <p className="font-semibold text-[#101828]">{s.name}</p>
                        <p className="text-[#667085]">{s.email}</p>
                      </div>
                    </div>
                    <Badge>{s.isActive ? 'Enrolled' : 'Suspended'}</Badge>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : null}

      {/* TAB: ANALYTICS */}
      {activeTab === 'analytics' ? (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-[8px] border border-[#eef0f6] bg-white p-5 shadow-[0_2px_10px_rgba(16,24,40,0.03)]">
              <div className="flex items-center justify-between text-xs font-medium text-[#667085]">
                <span>Instructors</span>
                <UserCheck className="h-4 w-4 text-[#5b3df5]" />
              </div>
              <p className="mt-2 text-2xl font-bold tabular-nums text-[#101828]">
                {course.teachers.length}
              </p>
              <p className="mt-1 text-[11px] text-[#667085]">Assigned to this course</p>
            </div>

            <div className="rounded-[8px] border border-[#eef0f6] bg-white p-5 shadow-[0_2px_10px_rgba(16,24,40,0.03)]">
              <div className="flex items-center justify-between text-xs font-medium text-[#667085]">
                <span>Enrolled students</span>
                <GraduationCap className="h-4 w-4 text-[#1e6055]" />
              </div>
              <p className="mt-2 text-2xl font-bold tabular-nums text-[#101828]">
                {course.students.length}
              </p>
              <p className="mt-1 text-[11px] text-[#667085]">Authorised learners</p>
            </div>

            <div className="rounded-[8px] border border-[#eef0f6] bg-white p-5 shadow-[0_2px_10px_rgba(16,24,40,0.03)]">
              <div className="flex items-center justify-between text-xs font-medium text-[#667085]">
                <span>Video lectures</span>
                <Film className="h-4 w-4 text-[#5b3df5]" />
              </div>
              <p className="mt-2 text-2xl font-bold tabular-nums text-[#101828]">{videoCount}</p>
              <p className="mt-1 text-[11px] text-[#667085]">Streaming-only delivery</p>
            </div>

            <div className="rounded-[8px] border border-[#eef0f6] bg-white p-5 shadow-[0_2px_10px_rgba(16,24,40,0.03)]">
              <div className="flex items-center justify-between text-xs font-medium text-[#667085]">
                <span>Study resources</span>
                <FileText className="h-4 w-4 text-[#b4690e]" />
              </div>
              <p className="mt-2 text-2xl font-bold tabular-nums text-[#101828]">{docCount}</p>
              <p className="mt-1 text-[11px] text-[#667085]">PDFs, notes and research docs</p>
            </div>
          </div>

          <CourseAnalytics course={course} />
        </div>
      ) : null}

      {/* TAB: RATINGS */}
      {activeTab === 'ratings' ? (
        <div className="space-y-5">
          <div>
            <h2 className="text-base font-bold text-[#101828]">Course Ratings &amp; Reviews</h2>
            <p className="mt-0.5 text-xs text-[#667085]">
              Feedback and star ratings submitted by enrolled learners.
            </p>
          </div>

          {course.reviews.length === 0 ? (
            <div className="rounded-[8px] border border-[#eaecf0] bg-white p-8 text-center">
              <Star className="mx-auto h-7 w-7 text-[#d1d7dc]" />
              <p className="mt-3 text-sm font-semibold text-[#101828]">No ratings yet</p>
              <p className="mt-1 text-xs text-[#667085]">
                Student ratings and written reviews for this course will appear here.
              </p>
            </div>
          ) : (
            <>
              {(() => {
                const avg = (
                  course.reviews.reduce((sum, r) => sum + r.rating, 0) / course.reviews.length
                ).toFixed(1);
                const breakdown = [5, 4, 3, 2, 1].map((star) => {
                  const count = course.reviews.filter((r) => r.rating === star).length;
                  const pct = Math.round((count / course.reviews.length) * 100);
                  return { star, count, pct };
                });

                return (
                  <div className="grid gap-6 rounded-[8px] border border-[#eef0f6] bg-white p-5 shadow-[0_2px_10px_rgba(16,24,40,0.03)] sm:grid-cols-[160px_1fr]">
                    <div className="flex flex-col justify-center">
                      <p className="text-4xl font-bold text-[#b4690e]">{avg}</p>
                      <div className="mt-1 flex items-center gap-0.5">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <Star
                            key={star}
                            className={`h-3.5 w-3.5 ${
                              star <= Math.round(Number(avg))
                                ? 'fill-[#b4690e] text-[#b4690e]'
                                : 'text-[#d1d7dc]'
                            }`}
                          />
                        ))}
                      </div>
                      <p className="mt-1 text-xs text-[#667085]">
                        {course.reviews.length}{' '}
                        {course.reviews.length === 1 ? 'rating' : 'ratings'}
                      </p>
                    </div>
                    <div className="space-y-1.5">
                      {breakdown.map((row) => (
                        <div key={row.star} className="flex items-center gap-3 text-xs">
                          <span className="w-8 font-bold text-[#101828]">{row.star} ★</span>
                          <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#e4e8eb]">
                            <div
                              className="h-full bg-[#b4690e]"
                              style={{ width: `${row.pct}%` }}
                            />
                          </div>
                          <span className="w-12 text-right text-[#667085]">
                            {row.pct}% ({row.count})
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}

              <div className="space-y-3">
                {course.reviews.map((rev) => {
                  const avatarSrc = rev.authorAvatarUrl
                    ? api.resolveAssetUrl(rev.authorAvatarUrl)
                    : null;
                  const initial = (rev.authorName.trim()[0] || 'S').toUpperCase();
                  return (
                    <div
                      key={rev.id}
                      className="space-y-2 rounded-[8px] border border-[#eaecf0] bg-white p-4"
                    >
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
                          <span className="font-bold text-[#101828]">{rev.authorName}</span>
                          <span
                            aria-label={`${rev.rating} out of 5 stars`}
                            className="inline-flex items-center gap-0.5 text-xs text-[#667085]"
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
                        <span className="ml-auto shrink-0 text-xs text-[#667085]">
                          {new Date(rev.createdAt).toLocaleDateString('en-US', {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                          })}
                        </span>
                      </div>
                      {rev.comment ? (
                        <p className="text-sm leading-relaxed text-[#344054]">{rev.comment}</p>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      ) : null}

      {/* TAB: SETTINGS */}
      {activeTab === 'settings' ? (
        <div className="w-full space-y-5">
          <div>
            <h3 className="text-base font-bold text-[#101828]">Course Settings</h3>
            <p className="mt-0.5 text-xs text-[#667085]">
              Update title, metadata, and learner availability.
            </p>
          </div>
          <form onSubmit={handleSaveCourseDetails} className="space-y-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-[#101828]">Course Thumbnail</label>
              <div className="flex flex-col items-start gap-2.5">
                {course.thumbnailUrl ? (
                  <img
                    src={api.resolveAssetUrl(course.thumbnailUrl) ?? undefined}
                    alt={course.title}
                    className="aspect-video w-48 shrink-0 rounded-[8px] border border-[#e4e7ec] object-cover"
                  />
                ) : (
                  <div className="flex aspect-video w-48 shrink-0 items-center justify-center rounded-[8px] border border-dashed border-[#d0d5dd] bg-[#f9fafb] text-xs text-[#667085]">
                    No thumbnail
                  </div>
                )}
                {canManageCourse ? (
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-[8px] border border-[#e4e7ec] bg-white px-3.5 py-2 text-xs font-semibold text-[#344054] shadow-2xs transition hover:bg-[#f9fafb]">
                    <UploadCloud className="h-4 w-4 text-[#5b3df5]" />
                    <span>
                      {uploadingThumbnail
                        ? 'Uploading...'
                        : course.thumbnailUrl
                          ? 'Change thumbnail'
                          : 'Upload thumbnail'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      disabled={uploadingThumbnail}
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (!file) return;
                        setUploadingThumbnail(true);
                        try {
                          await api.uploadCourseThumbnail(course.id, file);
                          await loadData();
                          toast.success('Course thumbnail updated');
                        } catch (err: unknown) {
                          toast.error(
                            err instanceof Error ? err.message : 'Failed to upload thumbnail',
                          );
                        } finally {
                          setUploadingThumbnail(false);
                        }
                      }}
                      className="sr-only"
                    />
                  </label>
                ) : null}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-[#101828]">Course Title</label>
              <Input
                required
                disabled={!canManageCourse}
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="bg-white"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-[#101828]">Description</label>
              <Textarea
                disabled={!canManageCourse}
                value={editDesc}
                onChange={(e) => setEditDesc(e.target.value)}
                className="bg-white"
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-[#101828]">Category</label>
                <Input
                  disabled={!canManageCourse}
                  value={editCategory}
                  onChange={(e) => setEditCategory(e.target.value)}
                  className="bg-white"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-[#101828]">Level</label>
                <Select
                  disabled={!canManageCourse}
                  value={editLevel}
                  onChange={(e) => setEditLevel(e.target.value)}
                  className="bg-white"
                >
                  <option value="Beginner">Beginner</option>
                  <option value="Intermediate">Intermediate</option>
                  <option value="Advanced">Advanced</option>
                </Select>
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-[#101828]">Language</label>
                <Input
                  disabled={!canManageCourse}
                  value={editLanguage}
                  onChange={(e) => setEditLanguage(e.target.value)}
                  className="bg-white"
                />
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-[#101828]">
                  Course ID <span className="font-normal text-[#667085]">(read-only)</span>
                </label>
                <Input
                  readOnly
                  tabIndex={-1}
                  value={course.id}
                  className="pointer-events-none border-[#eaecf0] bg-[#f2f4f7] font-mono text-xs text-[#667085]"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-[#101828]">
                  Created At <span className="font-normal text-[#667085]">(read-only)</span>
                </label>
                <Input
                  readOnly
                  tabIndex={-1}
                  value={formatDateTime(course.createdAt)}
                  className="pointer-events-none border-[#eaecf0] bg-[#f2f4f7] text-[#667085]"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-[#101828]">
                  Last Updated <span className="font-normal text-[#667085]">(read-only)</span>
                </label>
                <Input
                  readOnly
                  tabIndex={-1}
                  value={formatDateTime(course.updatedAt)}
                  className="pointer-events-none border-[#eaecf0] bg-[#f2f4f7] text-[#667085]"
                />
              </div>
            </div>
            <label className="flex cursor-pointer items-center gap-2.5 text-sm text-[#344054]">
              <input
                type="checkbox"
                disabled={!canManageCourse}
                checked={editPublished}
                onChange={(e) => setEditPublished(e.target.checked)}
                className="accent-[#5b3df5]"
              />
              Course is active and visible to assigned students
            </label>
            {canManageCourse ? (
              <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[#eaecf0] pt-3">
                <Button
                  type="button"
                  size="sm"
                  variant="danger"
                  onClick={() => setConfirmDeleteCourse(true)}
                >
                  <Trash2 className="h-3.5 w-3.5" /> Delete Course
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={
                    savingCourse ||
                    !editTitle.trim() ||
                    (editTitle.trim() === course.title.trim() &&
                      editDesc.trim() === (course.description ?? '').trim() &&
                      editCategory.trim() === course.category.trim() &&
                      editLevel === course.level &&
                      editLanguage.trim() === course.language.trim() &&
                      editPublished === course.isPublished)
                  }
                >
                  {savingCourse ? 'Saving...' : 'Save Changes'}
                </Button>
              </div>
            ) : null}
          </form>
        </div>
      ) : null}

      {/* DELETE SECTION CONFIRMATION MODAL */}
      {/* REMOVE SECTION CONFIRMATION MODAL */}
      <ConfirmDeleteModal
        open={Boolean(confirmDeleteSection)}
        onClose={() => setConfirmDeleteSection(null)}
        onConfirm={() => {
          if (!confirmDeleteSection) return;
          const targetId = confirmDeleteSection.id;
          setConfirmDeleteSection(null);
          void handleDeleteSection(targetId);
        }}
        title="Remove Section"
        confirmLabel="Remove Section"
        description={
          <p>
            Are you sure you want to remove{' '}
            <span className="font-semibold text-[#101828]">
              &ldquo;{confirmDeleteSection?.title}&rdquo;
            </span>
            ?
            {confirmDeleteSection && confirmDeleteSection.itemCount > 0
              ? ` Its ${confirmDeleteSection.itemCount} item(s) will be unassigned from this section.`
              : ''}
          </p>
        }
      />

      {/* DELETE ITEM CONFIRMATION MODAL */}
      <ConfirmDeleteModal
        open={Boolean(confirmDeleteMaterial)}
        onClose={() => setConfirmDeleteMaterial(null)}
        onConfirm={() => {
          if (!confirmDeleteMaterial) return;
          const target = confirmDeleteMaterial;
          setConfirmDeleteMaterial(null);
          void handleDeleteMaterial(target);
        }}
        title="Delete Item"
        confirmLabel="Delete Item"
        itemName={confirmDeleteMaterial?.title}
      />

      {/* DELETE COURSE CONFIRMATION MODAL */}
      <ConfirmDeleteModal
        open={confirmDeleteCourse}
        onClose={() => setConfirmDeleteCourse(false)}
        onConfirm={() => void handleDeleteCourse()}
        title="Delete Course"
        confirmLabel="Delete Course"
        description={
          <p>
            Are you sure you want to permanently delete{' '}
            <span className="font-semibold text-[#101828]">&ldquo;{course.title}&rdquo;</span>? All
            curriculum sections, streaming videos, and study resources will be removed.
          </p>
        }
      />

      {/* EDIT COURSE MODAL */}
      <Modal
        open={editCourseOpen}
        onClose={() => setEditCourseOpen(false)}
        title="Edit Course Details"
        subtitle="Update title, metadata, and learner availability."
      >
        <form onSubmit={handleSaveCourseDetails} className="space-y-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-[#1c1d1f]">Course Title</label>
            <Input
              required
              placeholder="e.g., Distributed Systems & Architecture"
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-[#1c1d1f]">Description</label>
            <Textarea
              placeholder="Summarize what students will learn..."
              value={editDesc}
              onChange={(e) => setEditDesc(e.target.value)}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-[#1c1d1f]">Category</label>
              <Input value={editCategory} onChange={(e) => setEditCategory(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-[#1c1d1f]">Level</label>
              <Select value={editLevel} onChange={(e) => setEditLevel(e.target.value)}>
                <option value="Beginner">Beginner</option>
                <option value="Intermediate">Intermediate</option>
                <option value="Advanced">Advanced</option>
              </Select>
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-[#1c1d1f]">Language</label>
              <Input value={editLanguage} onChange={(e) => setEditLanguage(e.target.value)} />
            </div>
          </div>
          <label className="flex cursor-pointer items-center gap-2.5 text-sm text-[#2d2f31]">
            <input
              type="checkbox"
              checked={editPublished}
              onChange={(e) => setEditPublished(e.target.checked)}
              className="accent-[#6d28d2]"
            />
            Course is available to assigned students
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setEditCourseOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={savingCourse}>
              {savingCourse ? 'Saving...' : 'Save Changes'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* ADD SECTION MODAL */}
      <Modal
        open={sectionModalOpen}
        onClose={() => setSectionModalOpen(false)}
        title="Add Curriculum Section"
        subtitle="Organize course videos and resources into modules."
      >
        <form onSubmit={handleCreateSection} className="space-y-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-[#1c1d1f]">Section Title</label>
            <Input
              required
              value={newSectionTitle}
              onChange={(e) => setNewSectionTitle(e.target.value)}
              placeholder="e.g., Section 1: Introduction"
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

      {/* UPLOAD / EDIT VIDEO / RESOURCE RIGHT SLIDE-OVER DRAWER */}
      <div
        aria-hidden={!uploadOpen}
        inert={!uploadOpen || undefined}
        onClick={() => {
          setUploadOpen(false);
          setEditingMaterial(null);
        }}
        className={`fixed inset-0 !m-0 z-40 flex justify-end bg-[#101828]/40 backdrop-blur-[1px] transition-opacity duration-200 ease-out ${
          uploadOpen ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      >
        <div
          role="dialog"
          aria-modal={uploadOpen}
          aria-label={editingMaterial ? 'Edit item' : 'Upload video or resource'}
          onClick={(e) => e.stopPropagation()}
          className={`flex h-full w-full max-w-[460px] flex-col bg-white shadow-2xl transition-transform duration-300 ease-out ${
            uploadOpen ? 'translate-x-0' : 'translate-x-full'
          }`}
        >
            {/* Drawer Header */}
            <div className="flex items-center justify-between gap-3 border-b border-[#eaecf0] px-6 py-4">
              <div>
                <h2 className="text-base font-bold text-[#101828]">
                  {editingMaterial ? 'Edit item' : 'Upload video / resource'}
                </h2>
                <p className="mt-0.5 text-xs text-[#667085]">
                  {editingMaterial ? `Editing in ${course.title}` : `Adds to ${course.title}`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setUploadOpen(false);
                  setEditingMaterial(null);
                }}
                aria-label="Close upload drawer"
                className="rounded-[8px] border border-[#e4e7ec] p-1.5 text-[#667085] hover:bg-[#f9fafb] hover:text-[#101828] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleUpload} className="flex flex-1 flex-col overflow-hidden">
              <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
                {drawerError ? (
                  <div className="rounded-[8px] border border-[#fecdca] bg-[#fef3f2] px-3.5 py-2.5 text-xs font-medium text-[#b42318]">
                    {drawerError}
                  </div>
                ) : null}
                {/* Segmented Tabs: Content (Video) | Documents (Multiple attachments) */}
                <div className="grid grid-cols-2 gap-1 rounded-[10px] bg-[#f2f4f7] p-1">
                  <button
                    type="button"
                    onClick={() => setDrawerTab('content')}
                    className={`rounded-[8px] py-2 text-xs font-semibold transition cursor-pointer ${
                      drawerTab === 'content'
                        ? 'bg-white text-[#101828] shadow-xs'
                        : 'text-[#667085] hover:text-[#101828]'
                    }`}
                  >
                    Content
                  </button>
                  <button
                    type="button"
                    onClick={() => setDrawerTab('documents')}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-[8px] py-2 text-xs font-semibold transition cursor-pointer ${
                      drawerTab === 'documents'
                        ? 'bg-white text-[#101828] shadow-xs'
                        : 'text-[#667085] hover:text-[#101828]'
                    }`}
                  >
                    <span>Documents</span>
                    {(editingMaterial
                      ? getLessonResources(editingMaterial).length + resourceFiles.length
                      : resourceFiles.length) > 0 ? (
                      <span className="rounded-full bg-[#ede9fe] px-1.5 py-0.5 text-[10px] font-bold text-[#5b3df5]">
                        {editingMaterial
                          ? getLessonResources(editingMaterial).length + resourceFiles.length
                          : resourceFiles.length}
                      </span>
                    ) : null}
                  </button>
                </div>

                {drawerTab === 'content' ? (
                  <>
                    {!editingMaterial ? (
                      <label className="flex w-full min-w-0 cursor-pointer flex-col items-center justify-center overflow-hidden rounded-[12px] border border-dashed border-[#c4b5fd] bg-[#faf8ff] px-4 py-6 text-center transition hover:border-[#5b3df5]">
                        <UploadCloud className="h-6 w-6 shrink-0 text-[#5b3df5]" />
                        <p
                          title={file?.name}
                          className="mt-2 w-full max-w-full truncate text-xs font-bold text-[#101828]"
                        >
                          {file ? file.name : 'Drag a video here'}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#667085]">
                          {file
                            ? `${(file.size / (1024 * 1024)).toFixed(2)} MB selected`
                            : 'MP4 or MOV, required to publish'}
                        </p>
                        <span className="mt-3 inline-flex items-center rounded-[8px] border border-[#e4e7ec] bg-white px-3 py-1.5 text-xs font-semibold text-[#344054] shadow-2xs">
                          {file ? 'Change video' : 'Choose video'}
                        </span>
                        <input
                          type="file"
                          accept="video/*"
                          onChange={(e) => {
                            const selected = e.target.files?.[0] ?? null;
                            setFile(selected);
                            if (selected) {
                              void readVideoDurationSeconds(selected).then(
                                setDetectedDurationSeconds,
                              );
                            } else {
                              setDetectedDurationSeconds(0);
                            }
                          }}
                          className="sr-only"
                        />
                      </label>
                    ) : null}

                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-[#101828]">Title</label>
                      <Input
                        required
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="e.g., Design constraints"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-[#101828]">
                        Description (optional)
                      </label>
                      <Input
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        placeholder="Brief summary for learners"
                      />
                    </div>

                    {/* Toggle Controls */}
                    <div className="space-y-4 border-t border-[#eaecf0] pt-4">
                      {isAdmin ? (
                        <div className="flex items-center justify-between gap-3">
                          <div>
                            <p className="text-xs font-bold text-[#101828]">
                              {editingMaterial ? 'Published to learners' : 'Publish immediately'}
                            </p>
                            <p className="text-[11px] text-[#667085]">
                              {editingMaterial
                                ? 'Turn off to hide this item from enrolled learners.'
                                : 'Learners see it as soon as upload finishes.'}
                            </p>
                          </div>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={publishImmediately}
                            onClick={() => setPublishImmediately((prev) => !prev)}
                            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition cursor-pointer ${
                              publishImmediately ? 'bg-[#5b3df5]' : 'bg-[#d0d5dd]'
                            }`}
                          >
                            <span
                              className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
                                publishImmediately ? 'translate-x-6' : 'translate-x-1'
                              }`}
                            />
                          </button>
                        </div>
                      ) : null}
                    </div>
                  </>
                ) : (
                  /* DOCUMENTS TAB: Attach multiple study resources */
                  <div className="space-y-4">
                    <label className="flex w-full min-w-0 cursor-pointer flex-col items-center justify-center overflow-hidden rounded-[12px] border border-dashed border-[#c4b5fd] bg-[#faf8ff] px-4 py-6 text-center transition hover:border-[#5b3df5]">
                      <UploadCloud className="h-6 w-6 shrink-0 text-[#5b3df5]" />
                      <p className="mt-2 text-xs font-bold text-[#101828]">
                        Attach documents or PDFs
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#667085]">
                        Select one or multiple files (PDF, DOCX, notes, slides)
                      </p>
                      <span className="mt-3 inline-flex items-center rounded-[8px] border border-[#e4e7ec] bg-white px-3 py-1.5 text-xs font-semibold text-[#344054] shadow-2xs">
                        Add files
                      </span>
                      <input
                        type="file"
                        multiple
                        accept=".pdf,application/pdf,.doc,.docx,.txt,.md,.ppt,.pptx,.csv,.xlsx,.xls,.zip,image/*,audio/*"
                        onChange={(e) => {
                          const selected = Array.from(e.target.files ?? []);
                          if (selected.length > 0) {
                            setResourceFiles((prev) => [
                              ...prev,
                              ...selected.map((f) => ({
                                file: f,
                                viewEnabled: true,
                                downloadEnabled: false,
                              })),
                            ]);
                          }
                          e.target.value = '';
                        }}
                        className="sr-only"
                      />
                    </label>

                    {editingMaterial && getLessonResources(editingMaterial).length > 0 ? (
                      <div className="space-y-2">
                        <p className="text-xs font-bold text-[#101828]">
                          Existing resources ({getLessonResources(editingMaterial).length})
                        </p>
                        <div className="divide-y divide-[#eaecf0] rounded-[10px] border border-[#eaecf0] bg-white">
                          {getLessonResources(editingMaterial).map((doc) => {
                            const canView = doc.viewEnabled;
                            const canDownload = doc.downloadEnabled;
                            return (
                              <div
                                key={doc.id}
                                className="flex items-center justify-between gap-2.5 px-3 py-2.5"
                              >
                                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                                  <FileText className="h-4 w-4 shrink-0 text-[#5b3df5]" />
                                  <div className="min-w-0 flex-1">
                                    <p
                                      title={doc.title}
                                      className="truncate text-xs font-semibold text-[#101828]"
                                    >
                                      {doc.title}
                                    </p>
                                    <p className="text-[11px] text-[#667085]">
                                      {(doc.sizeBytes / 1024).toFixed(1)} KB
                                    </p>
                                  </div>
                                </div>
                                <div className="flex shrink-0 items-center gap-1.5">
                                  {canToggleDownload ? (
                                    <>
                                      <button
                                        type="button"
                                        disabled={togglingDocId === doc.id}
                                        onClick={() =>
                                          void handleToggleResourceFlag(doc, 'view')
                                        }
                                        title={canView ? 'View enabled' : 'View disabled'}
                                        aria-label={`Toggle view for ${doc.title}`}
                                        className={`inline-flex h-7 w-7 items-center justify-center rounded-[6px] border transition cursor-pointer disabled:opacity-50 ${
                                          canView
                                            ? 'border-[#5b3df5] bg-[#f5efff] text-[#5b3df5]'
                                            : 'border-[#e4e7ec] bg-white text-[#667085] hover:bg-[#f9fafb]'
                                        }`}
                                      >
                                        <Eye className="h-3.5 w-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        disabled={togglingDocId === doc.id}
                                        onClick={() =>
                                          void handleToggleResourceFlag(doc, 'download')
                                        }
                                        title={
                                          canDownload ? 'Download enabled' : 'Download disabled'
                                        }
                                        aria-label={`Toggle download for ${doc.title}`}
                                        className={`inline-flex h-7 w-7 items-center justify-center rounded-[6px] border transition cursor-pointer disabled:opacity-50 ${
                                          canDownload
                                            ? 'border-[#5b3df5] bg-[#f5efff] text-[#5b3df5]'
                                            : 'border-[#e4e7ec] bg-white text-[#667085] hover:bg-[#f9fafb]'
                                        }`}
                                      >
                                        <Download className="h-3.5 w-3.5" />
                                      </button>
                                    </>
                                  ) : null}
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteMaterial(doc)}
                                    title="Remove resource"
                                    aria-label={`Remove ${doc.title}`}
                                    className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] text-[#667085] hover:bg-[#fef3f2] hover:text-[#d92d20] cursor-pointer"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ) : null}

                    {resourceFiles.length > 0 ? (
                      <div className="space-y-2">
                        <p className="text-xs font-bold text-[#101828]">
                          Attached files ({resourceFiles.length})
                        </p>
                        <div className="divide-y divide-[#eaecf0] rounded-[10px] border border-[#eaecf0] bg-white">
                          {resourceFiles.map((item, idx) => {
                            const canView = item.viewEnabled;
                            const canDownload = item.downloadEnabled;
                            return (
                              <div
                                key={`${item.file.name}-${item.file.size}-${idx}`}
                                className="flex items-center justify-between gap-2.5 px-3 py-2.5"
                              >
                                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                                  <FileText className="h-4 w-4 shrink-0 text-[#5b3df5]" />
                                  <div className="min-w-0 flex-1">
                                    <p
                                      title={item.file.name}
                                      className="truncate text-xs font-semibold text-[#101828]"
                                    >
                                      {item.file.name}
                                    </p>
                                    <p className="text-[11px] text-[#667085]">
                                      {(item.file.size / (1024 * 1024)).toFixed(2)} MB
                                    </p>
                                  </div>
                                </div>
                                <div className="flex shrink-0 items-center gap-1.5">
                                  {canToggleDownload ? (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const next = nextAccessFlags(
                                            item.viewEnabled,
                                            item.downloadEnabled,
                                            'view',
                                          );
                                          if (!next) return;
                                          setResourceFiles((prev) =>
                                            prev.map((entry, i) =>
                                              i === idx ? { ...entry, ...next } : entry,
                                            ),
                                          );
                                        }}
                                        title={canView ? 'View enabled' : 'View disabled'}
                                        aria-label={`Toggle view for ${item.file.name}`}
                                        className={`inline-flex h-7 w-7 items-center justify-center rounded-[6px] border transition cursor-pointer ${
                                          canView
                                            ? 'border-[#5b3df5] bg-[#f5efff] text-[#5b3df5]'
                                            : 'border-[#e4e7ec] bg-white text-[#667085] hover:bg-[#f9fafb]'
                                        }`}
                                      >
                                        <Eye className="h-3.5 w-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const next = nextAccessFlags(
                                            item.viewEnabled,
                                            item.downloadEnabled,
                                            'download',
                                          );
                                          if (!next) return;
                                          setResourceFiles((prev) =>
                                            prev.map((entry, i) =>
                                              i === idx ? { ...entry, ...next } : entry,
                                            ),
                                          );
                                        }}
                                        title={
                                          canDownload ? 'Download enabled' : 'Download disabled'
                                        }
                                        aria-label={`Toggle download for ${item.file.name}`}
                                        className={`inline-flex h-7 w-7 items-center justify-center rounded-[6px] border transition cursor-pointer ${
                                          canDownload
                                            ? 'border-[#5b3df5] bg-[#f5efff] text-[#5b3df5]'
                                            : 'border-[#e4e7ec] bg-white text-[#667085] hover:bg-[#f9fafb]'
                                        }`}
                                      >
                                        <Download className="h-3.5 w-3.5" />
                                      </button>
                                    </>
                                  ) : null}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setResourceFiles((prev) => prev.filter((_, i) => i !== idx))
                                    }
                                    title="Remove file"
                                    aria-label={`Remove ${item.file.name}`}
                                    className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] text-[#667085] hover:bg-[#fef3f2] hover:text-[#d92d20] cursor-pointer"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ) : !editingMaterial || getLessonResources(editingMaterial).length === 0 ? (
                      <p className="text-center text-xs text-[#667085]">
                        No documents attached yet. Optional study resources will be added to this
                        lesson alongside your video.
                      </p>
                    ) : null}
                  </div>
                )}
              </div>

              {/* Drawer Footer */}
              <div className="flex items-center justify-end gap-2 border-t border-[#eaecf0] px-6 py-4">
                <Button
                  variant="secondary"
                  onClick={() => {
                    setUploadOpen(false);
                    setEditingMaterial(null);
                  }}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={
                    uploading ||
                    course.sections.length === 0 ||
                    !sectionId ||
                    (!editingMaterial && !file) ||
                    !title.trim()
                  }
                >
                  {uploading
                    ? editingMaterial
                      ? 'Saving...'
                      : 'Uploading...'
                    : editingMaterial
                      ? 'Save changes'
                      : 'Upload and publish'}
                </Button>
              </div>
            </form>
        </div>
      </div>

      <SecureMediaModal
        api={api}
        material={viewingMaterial}
        resources={viewingMaterial ? getLessonResources(viewingMaterial) : []}
        posterUrl={course.thumbnailUrl}
        role={currentUser.role}
        onClose={() => setViewingMaterial(null)}
      />

      <DocumentViewerModal
        api={api}
        material={previewingResource}
        onClose={() => setPreviewingResource(null)}
      />
    </div>
  );
}
