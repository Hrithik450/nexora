import {
  AppError,
  type ApiErrorPayload,
  type AssignUsersInput,
  type AuthResponse,
  type Course,
  type CourseDetail,
  type CourseQuestion,
  type CourseReview,
  type CourseSection,
  type CreateCourseInput,
  type CreateNoteInput,
  type CreateQuestionInput,
  type CreateSectionInput,
  type CreateUserInput,
  type HealthResponse,
  type LessonNote,
  type LessonProgress,
  type LoginInput,
  type Material,
  type MaterialKind,
  type MediaTokenResponse,
  type PlatformSettings,
  type RegisterInput,
  type UpdateCourseInput,
  type UpdateMaterialInput,
  type UpdatePlatformSettingsInput,
  type UpdateProfileInput,
  type UpdateUserInput,
  type UpsertProgressInput,
  type UpsertReviewInput,
  type UserRole,
  type UserSummary,
} from '@lms/shared';

export interface LmsClientOptions {
  baseUrl: string;
  getToken?: () => string | null | Promise<string | null>;
  onUnauthorized?: () => void;
}

export class LmsClient {
  private readonly baseUrl: string;
  private readonly getToken?: () => string | null | Promise<string | null>;
  private readonly onUnauthorized?: () => void;

  constructor(options: LmsClientOptions) {
    this.baseUrl = options.baseUrl.replace(/\/+$/, '');
    this.getToken = options.getToken;
    this.onUnauthorized = options.onUnauthorized;
  }

  resolveUrl(path: string): string {
    if (path.startsWith('http://') || path.startsWith('https://')) return path;
    return `${this.baseUrl}${path}`;
  }

  private async buildHeaders(initHeaders?: HeadersInit, isFormData = false): Promise<Headers> {
    const headers = new Headers(initHeaders);
    if (!isFormData && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    if (this.getToken) {
      const token = await this.getToken();
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
    }
    return headers;
  }

  async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const isFormData = typeof FormData !== 'undefined' && init.body instanceof FormData;
    const headers = await this.buildHeaders(init.headers, isFormData);

    const res = await fetch(this.resolveUrl(path), {
      ...init,
      headers,
      cache: 'no-store',
    });

    if (!res.ok) {
      if (res.status === 401 && this.onUnauthorized && path !== '/api/auth/login') {
        this.onUnauthorized();
      }
      let payload: ApiErrorPayload | null = null;
      try {
        payload = (await res.json()) as ApiErrorPayload;
      } catch {
        payload = null;
      }
      throw new AppError(
        payload?.error?.code ?? 'INTERNAL_ERROR',
        payload?.error?.message ?? `Request failed (${res.status})`,
        res.status,
        payload?.error?.details,
      );
    }

    return (await res.json()) as T;
  }

  health(): Promise<HealthResponse> {
    return this.request<HealthResponse>('/health');
  }

  // Auth
  login(input: LoginInput): Promise<AuthResponse> {
    return this.request<AuthResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  register(input: RegisterInput): Promise<AuthResponse> {
    return this.request<AuthResponse>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  googleAuthStatus(): Promise<{ configured: boolean; redirectFlowReady: boolean; clientId: string | null }> {
    return this.request<{ configured: boolean; redirectFlowReady: boolean; clientId: string | null }>(
      '/api/auth/google/status',
    );
  }

  loginWithGoogleToken(credential: string): Promise<AuthResponse> {
    return this.request<AuthResponse>('/api/auth/google', {
      method: 'POST',
      body: JSON.stringify({ credential }),
    });
  }

  getGoogleLoginUrl(returnTo?: string): string {
    const qs = returnTo ? `?returnTo=${encodeURIComponent(returnTo)}` : '';
    return this.resolveUrl(`/api/auth/google/login${qs}`);
  }

  logout(): Promise<{ ok: boolean }> {
    return this.request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
  }

  me(): Promise<{ user: UserSummary }> {
    return this.request<{ user: UserSummary }>('/api/auth/me');
  }

  updateProfile(input: UpdateProfileInput): Promise<{ user: UserSummary }> {
    return this.request<{ user: UserSummary }>('/api/auth/me', {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  }

  // Users
  listUsers(
    options?:
      | UserRole
      | {
          role?: UserRole;
          q?: string;
          activeOnly?: boolean;
          page?: number;
          pageSize?: number;
        },
  ): Promise<{
    users: UserSummary[];
    total?: number;
    page?: number;
    pageSize?: number;
    totalPages?: number;
    counts?: { all: number; admin: number; teacher: number; student: number };
  }> {
    const opts = typeof options === 'string' ? { role: options } : (options ?? {});
    const params = new URLSearchParams();
    if (opts.role) params.set('role', opts.role);
    if (opts.q) params.set('q', opts.q);
    if (opts.activeOnly) params.set('activeOnly', 'true');
    if (opts.page) params.set('page', String(opts.page));
    if (opts.pageSize) params.set('pageSize', String(opts.pageSize));
    const qs = params.toString();
    return this.request(`/api/users${qs ? `?${qs}` : ''}`);
  }

  createUser(input: CreateUserInput): Promise<{ user: UserSummary }> {
    return this.request<{ user: UserSummary }>('/api/users', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  updateUser(id: string, input: UpdateUserInput): Promise<{ user: UserSummary }> {
    return this.request<{ user: UserSummary }>(`/api/users/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  }

  deleteUser(id: string): Promise<{ ok: boolean }> {
    return this.request<{ ok: boolean }>(`/api/users/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  }

  // Courses
  resolveAssetUrl(path: string | null | undefined): string | null {
    if (!path) return null;
    if (/^https?:\/\//i.test(path)) return path;
    return `${this.baseUrl}${path.startsWith('/') ? '' : '/'}${path}`;
  }

  uploadCourseThumbnail(courseId: string, file: File): Promise<{ course: Course }> {
    const form = new FormData();
    form.set('file', file);
    return this.request<{ course: Course }>(
      `/api/courses/${encodeURIComponent(courseId)}/thumbnail`,
      {
        method: 'POST',
        body: form,
      },
    );
  }

  listPublicCourses(params?: {
    q?: string;
    category?: string;
    level?: string;
    language?: string;
    sort?: string;
    page?: number;
    pageSize?: number;
  }): Promise<{
    courses: Course[];
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
    categories?: string[];
    languages?: string[];
  }> {
    const query = new URLSearchParams();
    if (params?.q) query.set('q', params.q);
    if (params?.category) query.set('category', params.category);
    if (params?.level) query.set('level', params.level);
    if (params?.language) query.set('language', params.language);
    if (params?.sort) query.set('sort', params.sort);
    if (params?.page) query.set('page', String(params.page));
    if (params?.pageSize) query.set('pageSize', String(params.pageSize));
    const qs = query.toString();
    return this.request<{
      courses: Course[];
      total: number;
      page: number;
      pageSize: number;
      totalPages: number;
      categories?: string[];
      languages?: string[];
    }>(`/api/courses/public${qs ? `?${qs}` : ''}`);
  }

  listCourses(options?: {
    q?: string;
    page?: number;
    pageSize?: number;
  }): Promise<{
    courses: Course[];
    total?: number;
    page?: number;
    pageSize?: number;
    totalPages?: number;
  }> {
    const params = new URLSearchParams();
    if (options?.q) params.set('q', options.q);
    if (options?.page) params.set('page', String(options.page));
    if (options?.pageSize) params.set('pageSize', String(options.pageSize));
    const qs = params.toString();
    return this.request(`/api/courses${qs ? `?${qs}` : ''}`);
  }

  getCourse(id: string): Promise<{ course: CourseDetail }> {
    return this.request<{ course: CourseDetail }>(`/api/courses/${encodeURIComponent(id)}`);
  }

  createCourse(input: CreateCourseInput): Promise<{ course: Course }> {
    return this.request<{ course: Course }>('/api/courses', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  updateCourse(id: string, input: UpdateCourseInput): Promise<{ course: Course }> {
    return this.request<{ course: Course }>(`/api/courses/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  }

  deleteCourse(id: string): Promise<{ ok: boolean }> {
    return this.request<{ ok: boolean }>(`/api/courses/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  }

  enrollCourse(courseId: string): Promise<{ ok: boolean; enrolled: boolean }> {
    return this.request<{ ok: boolean; enrolled: boolean }>(
      `/api/courses/${encodeURIComponent(courseId)}/enroll`,
      { method: 'POST' },
    );
  }

  assignCourseUsers(courseId: string, input: AssignUsersInput): Promise<{ ok: boolean }> {
    return this.request<{ ok: boolean }>(
      `/api/courses/${encodeURIComponent(courseId)}/assignments`,
      {
        method: 'PUT',
        body: JSON.stringify(input),
      },
    );
  }

  // Materials
  uploadMaterial(
    courseId: string,
    input: {
      title: string;
      description?: string;
      kind: MaterialKind;
      sectionId?: string | null;
      parentMaterialId?: string | null;
      durationSeconds?: number;
      sortOrder?: number;
      viewEnabled?: boolean;
      downloadEnabled?: boolean;
      noteContent?: string;
      file?: File | null;
    },
  ): Promise<{ material: Material }> {
    const form = new FormData();
    form.set('title', input.title);
    if (input.description) form.set('description', input.description);
    form.set('kind', input.kind);
    if (input.sectionId) form.set('sectionId', input.sectionId);
    if (input.parentMaterialId) form.set('parentMaterialId', input.parentMaterialId);
    if (input.durationSeconds !== undefined) form.set('durationSeconds', String(input.durationSeconds));
    if (input.sortOrder !== undefined) form.set('sortOrder', String(input.sortOrder));
    if (input.viewEnabled !== undefined) form.set('viewEnabled', String(input.viewEnabled));
    if (input.downloadEnabled !== undefined) {
      form.set('downloadEnabled', String(input.downloadEnabled));
    }
    if (input.noteContent) form.set('noteContent', input.noteContent);
    if (input.file) form.set('file', input.file);

    return this.request<{ material: Material }>(
      `/api/courses/${encodeURIComponent(courseId)}/materials`,
      {
        method: 'POST',
        body: form,
      },
    );
  }

  createSection(courseId: string, input: CreateSectionInput): Promise<{ section: CourseSection }> {
    return this.request<{ section: CourseSection }>(
      `/api/courses/${encodeURIComponent(courseId)}/sections`,
      { method: 'POST', body: JSON.stringify(input) },
    );
  }

  deleteSection(sectionId: string): Promise<{ ok: boolean }> {
    return this.request<{ ok: boolean }>(
      `/api/courses/sections/${encodeURIComponent(sectionId)}`,
      { method: 'DELETE' },
    );
  }

  async fetchEncryptedVideoBlobUrl(materialId: string): Promise<string> {
    const headers = await this.buildHeaders(undefined, false);
    const res = await fetch(
      this.resolveUrl(`/api/materials/${encodeURIComponent(materialId)}/encrypted`),
      {
        method: 'GET',
        headers,
        cache: 'no-store',
      },
    );
    if (!res.ok) {
      if (res.status === 401 && this.onUnauthorized) {
        this.onUnauthorized();
      }
      throw new AppError('FORBIDDEN', `Failed to load encrypted video (${res.status})`, res.status);
    }

    const keyB64 = res.headers.get('X-Media-Key');
    const ivB64 = res.headers.get('X-Media-Iv');
    const mime = res.headers.get('X-Media-Mime') ?? 'video/mp4';
    if (!keyB64 || !ivB64) {
      throw new AppError('INTERNAL_ERROR', 'Missing encryption headers', 500);
    }

    const decodeB64 = (b64: string): Uint8Array => {
      const bin = atob(b64);
      const out = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
      return out;
    };

    const keyBytes = decodeB64(keyB64);
    const ivBytes = decodeB64(ivB64);
    const encryptedBuf = await res.arrayBuffer();

    const cryptoKey = await crypto.subtle.importKey(
      'raw',
      keyBytes.buffer as ArrayBuffer,
      { name: 'AES-GCM' },
      false,
      ['decrypt'],
    );
    const decryptedBuf = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: ivBytes.buffer as ArrayBuffer },
      cryptoKey,
      encryptedBuf,
    );

    return URL.createObjectURL(new Blob([decryptedBuf], { type: mime }));
  }

  upsertProgress(
    materialId: string,
    input: UpsertProgressInput,
  ): Promise<{ progress: LessonProgress }> {
    return this.request<{ progress: LessonProgress }>(
      `/api/materials/${encodeURIComponent(materialId)}/progress`,
      { method: 'PUT', body: JSON.stringify(input) },
    );
  }

  listCourseNotes(courseId: string): Promise<{ notes: LessonNote[] }> {
    return this.request<{ notes: LessonNote[] }>(
      `/api/courses/${encodeURIComponent(courseId)}/notes`,
    );
  }

  createNote(materialId: string, input: CreateNoteInput): Promise<{ note: LessonNote }> {
    return this.request<{ note: LessonNote }>(
      `/api/materials/${encodeURIComponent(materialId)}/notes`,
      { method: 'POST', body: JSON.stringify(input) },
    );
  }

  deleteNote(noteId: string): Promise<{ ok: boolean }> {
    return this.request<{ ok: boolean }>(`/api/notes/${encodeURIComponent(noteId)}`, {
      method: 'DELETE',
    });
  }

  listQuestions(courseId: string): Promise<{ questions: CourseQuestion[] }> {
    return this.request<{ questions: CourseQuestion[] }>(
      `/api/courses/${encodeURIComponent(courseId)}/questions`,
    );
  }

  createQuestion(
    courseId: string,
    input: CreateQuestionInput,
  ): Promise<{ question: CourseQuestion }> {
    return this.request<{ question: CourseQuestion }>(
      `/api/courses/${encodeURIComponent(courseId)}/questions`,
      { method: 'POST', body: JSON.stringify(input) },
    );
  }

  upsertReview(courseId: string, input: UpsertReviewInput): Promise<{ review: CourseReview }> {
    return this.request<{ review: CourseReview }>(
      `/api/courses/${encodeURIComponent(courseId)}/reviews`,
      { method: 'POST', body: JSON.stringify(input) },
    );
  }

  updateMaterial(id: string, input: UpdateMaterialInput): Promise<{ material: Material }> {
    return this.request<{ material: Material }>(`/api/materials/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  }

  deleteMaterial(id: string): Promise<{ ok: boolean }> {
    return this.request<{ ok: boolean }>(`/api/materials/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  }

  async getStreamUrl(materialId: string): Promise<MediaTokenResponse> {
    const res = await this.request<MediaTokenResponse>(
      `/api/materials/${encodeURIComponent(materialId)}/stream-token`,
      { method: 'POST' },
    );
    return {
      streamUrl: this.resolveUrl(res.streamUrl),
      expiresAt: res.expiresAt,
    };
  }

  async viewMaterialBlob(
    materialId: string,
  ): Promise<{ blob: Blob; fileName: string; mimeType: string }> {
    const headers = await this.buildHeaders(undefined, true);
    const res = await fetch(
      this.resolveUrl(`/api/materials/${encodeURIComponent(materialId)}/view`),
      { headers, cache: 'no-store' },
    );
    if (!res.ok) {
      if (res.status === 401) {
        this.onUnauthorized?.();
      }
      let payload: ApiErrorPayload | null = null;
      try {
        payload = (await res.json()) as ApiErrorPayload;
      } catch {
        payload = null;
      }
      throw new AppError(
        payload?.error?.code ?? 'INTERNAL_ERROR',
        payload?.error?.message ?? `Failed to load resource (${res.status})`,
        res.status,
      );
    }
    const disposition = res.headers.get('Content-Disposition') ?? '';
    const match = /filename="([^"]+)"/.exec(disposition);
    const fileName = match?.[1] ?? 'material';
    const mimeType = res.headers.get('Content-Type') ?? 'application/octet-stream';
    return { blob: await res.blob(), fileName, mimeType };
  }

  async downloadMaterialBlob(materialId: string): Promise<{ blob: Blob; fileName: string }> {
    const headers = await this.buildHeaders(undefined, true);
    const res = await fetch(
      this.resolveUrl(`/api/materials/${encodeURIComponent(materialId)}/download`),
      { headers, cache: 'no-store' },
    );
    if (!res.ok) {
      if (res.status === 401) {
        this.onUnauthorized?.();
      }
      let payload: ApiErrorPayload | null = null;
      try {
        payload = (await res.json()) as ApiErrorPayload;
      } catch {
        payload = null;
      }
      throw new AppError(
        payload?.error?.code ?? 'INTERNAL_ERROR',
        payload?.error?.message ?? `Download failed (${res.status})`,
        res.status,
      );
    }
    const disposition = res.headers.get('Content-Disposition') ?? '';
    const match = /filename="([^"]+)"/.exec(disposition);
    const fileName = match?.[1] ?? 'material';
    return { blob: await res.blob(), fileName };
  }

  // Settings
  getSettings(): Promise<{ settings: PlatformSettings }> {
    return this.request<{ settings: PlatformSettings }>('/api/settings');
  }

  updateSettings(input: UpdatePlatformSettingsInput): Promise<{ settings: PlatformSettings }> {
    return this.request<{ settings: PlatformSettings }>('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  }
}
