import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  Edit3,
  Plus,
  Search,
  Settings2,
  Trash2,
  UserPlus,
} from 'lucide-react';
import type { LmsClient } from '@lms/sdk';
import type { Course, PlatformSettings, UserRole, UserSummary } from '@lms/shared';
import { Button } from '../components/button.js';
import { ConfirmDeleteModal } from '../components/confirm-delete-modal.js';
import { Input, Select } from '../components/form-controls.js';
import { Modal } from '../components/modal.js';
import { Skeleton } from '../components/skeleton.js';
import { toast } from '../components/toast.js';
import { AdminOverview } from './admin-overview.js';

export type AdminSection = 'dashboard' | 'users' | 'courses';
type RoleFilter = 'all' | UserRole;

export interface AdminDashboardProps {
  api: LmsClient;
  currentUser: UserSummary;
  settings?: PlatformSettings;
  activeSection?: AdminSection;
  onNavigateSection?: (section: 'users' | 'courses') => void;
  onCreateCourse: () => void;
  onOpenCourse: (courseId: string) => void;
}

const ROLE_LABELS: Record<UserRole, string> = {
  student: 'Student',
  teacher: 'Instructor',
  admin: 'Admin',
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

function UserAvatar({ user }: { user: UserSummary }) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [user.avatarUrl]);

  if (user.avatarUrl && !imgFailed) {
    return (
      <img
        src={user.avatarUrl}
        alt={user.name}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className="h-10 w-10 shrink-0 rounded-full border border-[#d1d7dc] object-cover"
      />
    );
  }

  return (
    <span
      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
        user.role === 'admin'
          ? 'bg-[#f5efff] text-[#5022c3]'
          : user.role === 'teacher'
            ? 'bg-[#e6f7f4] text-[#1e6055]'
            : 'bg-[#eef1f4] text-[#2d2f31]'
      }`}
    >
      {getInitials(user.name)}
    </span>
  );
}

export function AdminDashboard({
  api,
  currentUser,
  settings,
  activeSection,
  onNavigateSection,
  onCreateCourse,
  onOpenCourse,
}: AdminDashboardProps) {
  const section: AdminSection = activeSection ?? 'dashboard';
  const [courses, setCourses] = useState<Course[]>([]);
  const [users, setUsers] = useState<UserSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [userFormError, setUserFormError] = useState<string | null>(null);
  const [savingUser, setSavingUser] = useState(false);

  // Filters & Pagination (backend-driven)
  const [userSearch, setUserSearch] = useState('');
  const [debouncedUserSearch, setDebouncedUserSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');
  const [userPage, setUserPage] = useState(1);
  const [userTotal, setUserTotal] = useState(0);
  const [userTotalPages, setUserTotalPages] = useState(1);
  const [userCounts, setUserCounts] = useState({ all: 0, admin: 0, teacher: 0, student: 0 });

  const [courseSearch, setCourseSearch] = useState('');
  const [debouncedCourseSearch, setDebouncedCourseSearch] = useState('');
  const [coursePage, setCoursePage] = useState(1);
  const [courseTotal, setCourseTotal] = useState(0);
  const [courseTotalPages, setCourseTotalPages] = useState(1);

  // Confirm states
  const [deleteTargetUser, setDeleteTargetUser] = useState<UserSummary | null>(null);
  const [deletingUser, setDeletingUser] = useState(false);

  // User modal
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserSummary | null>(null);
  const [userName, setUserName] = useState('');
  const [userEmail, setUserEmail] = useState('');
  const [userPassword, setUserPassword] = useState('');
  const [userRole, setUserRole] = useState<UserRole>('student');
  const [userCanManage, setUserCanManage] = useState(false);
  const [userActive, setUserActive] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedUserSearch(userSearch.trim());
      setUserPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [userSearch]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedCourseSearch(courseSearch.trim());
      setCoursePage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [courseSearch]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [cRes, uRes] = await Promise.all([
        api.listCourses({
          q: section === 'courses' ? debouncedCourseSearch : undefined,
          page: section === 'courses' ? coursePage : 1,
          pageSize: section === 'courses' ? 12 : 100,
        }),
        api.listUsers({
          role: section === 'users' && roleFilter !== 'all' ? roleFilter : undefined,
          q: section === 'users' ? debouncedUserSearch : undefined,
          page: section === 'users' ? userPage : 1,
          pageSize: section === 'users' ? 20 : 100,
        }),
      ]);
      setCourses(cRes.courses);
      setCourseTotal(cRes.total ?? cRes.courses.length);
      setCourseTotalPages(cRes.totalPages ?? 1);
      setUsers(uRes.users);
      setUserTotal(uRes.total ?? uRes.users.length);
      setUserTotalPages(uRes.totalPages ?? 1);
      if (uRes.counts) {
        setUserCounts(uRes.counts);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load admin data');
    } finally {
      setLoading(false);
    }
  }, [api, section, debouncedCourseSearch, coursePage, roleFilter, debouncedUserSearch, userPage]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const openNewUser = () => {
    setEditingUser(null);
    setUserFormError(null);
    setUserName('');
    setUserEmail('');
    setUserPassword('');
    setUserRole('student');
    setUserCanManage(false);
    setUserActive(true);
    setUserModalOpen(true);
  };

  const openEditUser = (u: UserSummary) => {
    setEditingUser(u);
    setUserFormError(null);
    setUserName(u.name);
    setUserEmail(u.email);
    setUserPassword('');
    setUserRole(u.role);
    setUserCanManage(u.canManageUsers);
    setUserActive(u.isActive);
    setUserModalOpen(true);
  };

  const saveUser = async (e: FormEvent) => {
    e.preventDefault();
    setUserFormError(null);
    setSavingUser(true);
    try {
      if (editingUser) {
        const isEditingSelf = editingUser.id === currentUser.id;
        await api.updateUser(editingUser.id, {
          name: userName,
          email: userEmail,
          ...(userPassword ? { password: userPassword } : {}),
          ...(isEditingSelf
            ? {}
            : {
                role: userRole,
                canManageUsers: userCanManage,
                isActive: userActive,
              }),
        });
      } else {
        await api.createUser({
          name: userName,
          email: userEmail,
          password: userPassword,
          role: userRole,
          canManageUsers: userCanManage,
          isActive: userActive,
        });
      }
      setUserModalOpen(false);
      await loadAll();
      toast.success(editingUser ? 'User updated' : 'User added');
    } catch (err: unknown) {
      setUserFormError(err instanceof Error ? err.message : 'Failed to save user');
    } finally {
      setSavingUser(false);
    }
  };

  const deleteUser = async (id: string) => {
    setError(null);
    setDeletingUser(true);
    try {
      await api.deleteUser(id);
      setDeleteTargetUser(null);
      await loadAll();
      toast.success('User removed');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete user');
      setError(err instanceof Error ? err.message : 'Failed to delete user');
    } finally {
      setDeletingUser(false);
    }
  };

  return (
    <div className="flex flex-1 flex-col gap-6">
      {/* Top Dashboard Heading + Action */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-[-0.02em] text-[#1c1d1f] sm:text-3xl">
            {section === 'dashboard'
              ? 'Platform Overview'
              : section === 'users'
                ? 'Users & Role Access'
                : 'Courses & Enrollments'}
          </h1>
          <p className="mt-0.5 text-xs text-[#6a6f73] sm:text-sm">
            {section === 'dashboard'
              ? 'Key enrollment metrics, content readiness, and security posture across Nexora.'
              : section === 'users'
                ? 'Manage user accounts, assign roles, and control access permissions.'
                : 'Create courses, assign instructors and students, and control material permissions.'}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {section === 'users' ? (
            <Button size="sm" onClick={openNewUser}>
              <UserPlus className="h-4 w-4" /> Add User
            </Button>
          ) : null}
        </div>
      </div>

        {error ? (
          <div className="rounded-[6px] border border-[#f5c2b8] bg-[#fff5f5] p-3.5 text-xs font-medium text-[#b32d0f]">
            {error}
          </div>
        ) : null}

        {/* SECTION: DASHBOARD OVERVIEW */}
        {section === 'dashboard' ? (
          <AdminOverview
            users={users}
            courses={courses}
            settings={settings}
            onCreateCourse={onCreateCourse}
            onOpenCourse={onOpenCourse}
            onNavigateSection={(target) => onNavigateSection?.(target)}
          />
        ) : null}

        {/* SECTION: USERS & ROLES (ERP/SaaS Standard Table) */}
        {section === 'users' ? (
          <div className="flex flex-1 flex-col gap-4">
            {/* Table Toolbar */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-1 rounded-[8px] border border-[#e4e7ec] bg-white p-1">
                {(['all', 'admin', 'teacher', 'student'] as const).map((r) => {
                  const count = userCounts[r];
                  return (
                    <button
                      key={r}
                      type="button"
                      onClick={() => {
                        setRoleFilter(r);
                        setUserPage(1);
                      }}
                      className={`rounded-[6px] px-3 py-1.5 text-xs font-semibold capitalize transition cursor-pointer ${
                        roleFilter === r
                          ? 'bg-[#f2f4f7] text-[#1c1d1f]'
                          : 'text-[#667085] hover:text-[#1c1d1f]'
                      }`}
                    >
                      {r === 'all' ? 'All' : `${ROLE_LABELS[r]}s`}{' '}
                      <span className="ml-0.5 text-[11px] tabular-nums text-[#667085]">
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="relative w-full sm:w-72">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#667085]" />
                <input
                  type="search"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Search name or email..."
                  className="h-9 w-full rounded-[8px] border border-[#e4e7ec] bg-white pl-9 pr-3 text-xs text-[#1c1d1f] placeholder:text-[#667085] focus:border-[#6d28d2] focus:outline-none"
                />
              </div>
            </div>

            {/* Responsive Semantic Data Table */}
            <div
              tabIndex={0}
              role="region"
              aria-label="Users directory"
              className="overflow-x-auto rounded-[12px] border border-[#e4e7ec] bg-white [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
            >
              <table className="w-full min-w-[740px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#eaecf0] bg-[#f9fafb] text-[11px] font-semibold uppercase tracking-[0.06em] text-[#667085]">
                    <th className="px-4 py-3">User</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">Auth</th>
                    <th className="px-4 py-3">Permissions</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-left">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eaecf0] text-sm">
                  {loading && users.length === 0 ? (
                    Array.from({ length: 5 }).map((_, idx) => (
                      <tr key={idx}>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <Skeleton className="h-9 w-9 rounded-full" />
                            <div className="space-y-1.5">
                              <Skeleton className="h-3.5 w-32" />
                              <Skeleton className="h-3 w-44" />
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3"><Skeleton className="h-3.5 w-16" /></td>
                        <td className="px-4 py-3"><Skeleton className="h-3.5 w-16" /></td>
                        <td className="px-4 py-3"><Skeleton className="h-3.5 w-24" /></td>
                        <td className="px-4 py-3"><Skeleton className="h-3.5 w-14" /></td>
                        <td className="px-4 py-3"><Skeleton className="h-7 w-20" /></td>
                      </tr>
                    ))
                  ) : users.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-sm text-[#667085]">
                        No matching users found.
                      </td>
                    </tr>
                  ) : (
                    users.map((u) => {
                      const isSelf = u.id === currentUser.id;

                      return (
                        <tr key={u.id} className="transition hover:bg-[#f9fafb]">
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-3">
                              <UserAvatar user={u} />
                              <div className="min-w-0">
                                <p className="truncate text-sm font-semibold text-[#1c1d1f]">
                                  {u.name}
                                  {isSelf ? (
                                    <span className="ml-1.5 text-xs font-normal text-[#667085]">
                                      (You)
                                    </span>
                                  ) : null}
                                </p>
                                <p className="truncate text-xs text-[#667085]">{u.email}</p>
                              </div>
                            </div>
                          </td>

                          <td className="px-4 py-3">
                            <span
                              className={`text-xs font-semibold ${
                                u.role === 'admin'
                                  ? 'text-[#5022c3]'
                                  : u.role === 'teacher'
                                    ? 'text-[#1e6055]'
                                    : 'text-[#1c1d1f]'
                              }`}
                            >
                              {ROLE_LABELS[u.role]}
                            </span>
                          </td>

                          <td className="px-4 py-3 text-xs text-[#667085]">
                            {u.googleLinked ? 'Google' : 'Password'}
                          </td>

                          <td className="px-4 py-3 text-xs text-[#667085]">
                            {u.role === 'admin'
                              ? 'Full Access'
                              : u.role === 'teacher'
                                ? u.canManageUsers
                                  ? 'Course & User Admin'
                                  : 'Course Manager'
                                : 'Learner'}
                          </td>

                          <td className="px-4 py-3">
                            <span className="inline-flex items-center gap-2 text-xs font-medium text-[#344054]">
                              <span
                                className={`h-2 w-2 rounded-full ${
                                  u.isActive ? 'bg-[#12b76a]' : 'bg-[#f04438]'
                                }`}
                              />
                              <span>{u.isActive ? 'Active' : 'Suspended'}</span>
                            </span>
                          </td>

                          <td className="px-4 py-3 text-left">
                            <div className="inline-flex items-center justify-start gap-1">
                              <button
                                type="button"
                                onClick={() => openEditUser(u)}
                                title="Edit user details or password"
                                className="rounded-[6px] p-1.5 text-[#667085] transition hover:bg-[#f2f4f7] hover:text-[#1c1d1f] cursor-pointer"
                              >
                                <Edit3 className="h-4 w-4" />
                              </button>

                              {!isSelf ? (
                                <button
                                  type="button"
                                  onClick={() => setDeleteTargetUser(u)}
                                  title="Remove user"
                                  className="rounded-[6px] p-1.5 text-[#667085] transition hover:bg-[#fef3f2] hover:text-[#d92d20] cursor-pointer"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              ) : null}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {userTotalPages > 1 || userTotal > 0 ? (
              <div className="mt-auto flex items-center justify-end gap-2 border-t border-[#eaecf0] pt-3 text-xs text-[#667085]">
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={userPage <= 1}
                  onClick={() => setUserPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <span className="font-medium tabular-nums text-[#344054]">
                  Page {userPage} of {userTotalPages}
                </span>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={userPage >= userTotalPages}
                  onClick={() => setUserPage((p) => Math.min(userTotalPages, p + 1))}
                >
                  Next
                </Button>
              </div>
            ) : null}
          </div>
        ) : null}

        {/* SECTION: COURSES (Row-based ERP/SaaS Table matching Users) */}
        {section === 'courses' ? (
          <div className="flex flex-1 flex-col gap-4">
            {/* Table Toolbar */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative w-full sm:w-80">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#667085]" />
                <input
                  type="search"
                  value={courseSearch}
                  onChange={(e) => setCourseSearch(e.target.value)}
                  placeholder="Search courses..."
                  className="h-9 w-full rounded-[8px] border border-[#e4e7ec] bg-white pl-9 pr-3 text-xs text-[#1c1d1f] placeholder:text-[#667085] focus:border-[#6d28d2] focus:outline-none"
                />
              </div>
              <Button size="sm" onClick={onCreateCourse}>
                <Plus className="h-4 w-4" /> Create Course
              </Button>
            </div>

            {/* Responsive Horizontally Scrollable Data Table */}
            <div
              tabIndex={0}
              role="region"
              aria-label="Courses directory"
              className="overflow-x-auto rounded-[12px] border border-[#e4e7ec] bg-white [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
            >
              <table className="w-full min-w-[880px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#eaecf0] bg-[#f9fafb] text-[11px] font-semibold uppercase tracking-[0.06em] text-[#667085]">
                      <th className="px-4 py-3">Course</th>
                      <th className="px-4 py-3 whitespace-nowrap">Category</th>
                      <th className="px-4 py-3 whitespace-nowrap">Level</th>
                      <th className="px-4 py-3 whitespace-nowrap">Instructors</th>
                      <th className="px-4 py-3 whitespace-nowrap">Students</th>
                      <th className="px-4 py-3 whitespace-nowrap">Resources</th>
                      <th className="px-4 py-3 whitespace-nowrap">Status</th>
                      <th className="px-4 py-3 text-left whitespace-nowrap">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eaecf0] text-sm">
                    {loading && courses.length === 0 ? (
                      Array.from({ length: 4 }).map((_, idx) => (
                        <tr key={idx}>
                          <td className="px-4 py-3">
                            <div className="space-y-1.5">
                              <Skeleton className="h-3.5 w-48" />
                              <Skeleton className="h-3 w-64" />
                            </div>
                          </td>
                          <td className="px-4 py-3"><Skeleton className="h-3.5 w-20" /></td>
                          <td className="px-4 py-3"><Skeleton className="h-3.5 w-20" /></td>
                          <td className="px-4 py-3"><Skeleton className="h-3.5 w-8" /></td>
                          <td className="px-4 py-3"><Skeleton className="h-3.5 w-8" /></td>
                          <td className="px-4 py-3"><Skeleton className="h-3.5 w-8" /></td>
                          <td className="px-4 py-3"><Skeleton className="h-3.5 w-14" /></td>
                          <td className="px-4 py-3"><Skeleton className="h-7 w-20" /></td>
                        </tr>
                      ))
                    ) : courses.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="px-4 py-8 text-center text-sm text-[#667085]">
                          No courses match your filter. Create a course to assign instructors,
                          students, and media.
                        </td>
                      </tr>
                    ) : (
                      courses.map((c) => (
                        <tr key={c.id} className="transition hover:bg-[#f9fafb]">
                          <td className="px-4 py-3 max-w-md">
                            <p className="truncate text-sm font-semibold text-[#1c1d1f]">{c.title}</p>
                            <p className="truncate text-xs text-[#667085]">
                              {c.description || 'No description'}
                            </p>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-xs text-[#667085]">
                            {c.category}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-xs text-[#667085]">
                            {c.level}
                          </td>
                          <td className="px-4 py-3 text-xs font-medium tabular-nums text-[#344054]">
                            {c.teacherCount ?? 0}
                          </td>
                          <td className="px-4 py-3 text-xs font-medium tabular-nums text-[#344054]">
                            {c.studentCount ?? 0}
                          </td>
                          <td className="px-4 py-3 text-xs font-medium tabular-nums text-[#344054]">
                            {c.materialCount ?? 0}
                          </td>
                          <td className="px-4 py-3">
                            <span className="inline-flex items-center gap-2 text-xs font-medium text-[#344054]">
                              <span
                                className={`h-2 w-2 rounded-full ${
                                  c.isPublished ? 'bg-[#12b76a]' : 'bg-[#f59e0b]'
                                }`}
                              />
                              <span>{c.isPublished ? 'Active' : 'Hidden'}</span>
                            </span>
                          </td>
                          <td className="px-4 py-3 text-left">
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => onOpenCourse(c.id)}
                            >
                              <Settings2 className="h-3.5 w-3.5" /> Manage
                            </Button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

            {courseTotalPages > 1 || courseTotal > 0 ? (
              <div className="mt-auto flex items-center justify-end gap-2 border-t border-[#eaecf0] pt-3 text-xs text-[#667085]">
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={coursePage <= 1}
                  onClick={() => setCoursePage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <span className="font-medium tabular-nums text-[#344054]">
                  Page {coursePage} of {courseTotalPages}
                </span>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={coursePage >= courseTotalPages}
                  onClick={() => setCoursePage((p) => Math.min(courseTotalPages, p + 1))}
                >
                  Next
                </Button>
              </div>
            ) : null}
          </div>
        ) : null}

      <Modal
        open={userModalOpen}
        onClose={() => setUserModalOpen(false)}
        title={editingUser ? 'Edit User Account' : 'Create User Account'}
      >
        <form onSubmit={saveUser} className="space-y-4">
          {userFormError ? (
            <div className="rounded-[6px] border border-[#f5c2b8] bg-[#fff5f5] p-3 text-xs font-medium text-[#b32d0f]">
              {userFormError}
            </div>
          ) : null}
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-[#1c1d1f]">Full Name</label>
            <Input
              required
              placeholder="e.g., Aarav Sharma"
              value={userName}
              onChange={(e) => setUserName(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-[#1c1d1f]">Email Address</label>
            <Input
              type="email"
              required
              placeholder="user@nexora.edu"
              value={userEmail}
              onChange={(e) => setUserEmail(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-[#1c1d1f]">
              {editingUser ? 'New Password (optional)' : 'Password'}
            </label>
            <Input
              type="password"
              required={!editingUser}
              minLength={6}
              placeholder={
                editingUser ? 'Leave blank to keep current password' : 'Minimum 6 characters'
              }
              value={userPassword}
              onChange={(e) => setUserPassword(e.target.value)}
            />
          </div>
          {editingUser?.id !== currentUser.id ? (
            <>
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-[#1c1d1f]">Role</label>
                <Select
                  value={userRole}
                  onChange={(e) => setUserRole(e.target.value as UserRole)}
                >
                  <option value="student">Student</option>
                  <option value="teacher">Instructor</option>
                  <option value="admin">Admin</option>
                </Select>
              </div>
              <div className="space-y-2.5 pt-1">
                <label className="flex cursor-pointer items-center gap-2.5 text-sm text-[#2d2f31]">
                  <input
                    type="checkbox"
                    checked={userActive}
                    onChange={(e) => setUserActive(e.target.checked)}
                    className="accent-[#6d28d2]"
                  />
                  Account Active
                </label>
                {userRole === 'teacher' ? (
                  <label className="flex cursor-pointer items-center gap-2.5 text-sm text-[#2d2f31]">
                    <input
                      type="checkbox"
                      checked={userCanManage}
                      onChange={(e) => setUserCanManage(e.target.checked)}
                      className="accent-[#6d28d2]"
                    />
                    Authorise this instructor to manage users
                  </label>
                ) : null}
              </div>
            </>
          ) : null}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setUserModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={savingUser}>
              {savingUser ? 'Saving...' : 'Save User'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDeleteModal
        open={Boolean(deleteTargetUser)}
        onClose={() => setDeleteTargetUser(null)}
        onConfirm={() => {
          if (!deleteTargetUser) return;
          return deleteUser(deleteTargetUser.id);
        }}
        title="Remove User"
        description={
          <p>
            Are you sure you want to permanently remove{' '}
            <span className="font-semibold text-[#101828]">
              {deleteTargetUser?.name}
            </span>{' '}
            ({deleteTargetUser?.email})? All course assignments and sessions for this account will
            be revoked.
          </p>
        }
        confirmLabel="Remove User"
        loading={deletingUser}
      />
    </div>
  );
}
