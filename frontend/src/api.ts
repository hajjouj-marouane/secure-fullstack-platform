import type {
  ApiErrorPayload,
  AuditLog,
  Task,
  TaskPriority,
  TaskStats,
  TaskStatus,
  User,
  Role,
} from './types';

export class ApiError extends Error {
  status: number;
  code: string;
  details: Array<{ field: string; message: string }>;

  constructor(status: number, payload: ApiErrorPayload) {
    super(payload.message || 'Une erreur est survenue.');
    this.name = 'ApiError';
    this.status = status;
    this.code = payload.error || 'Error';
    this.details = payload.details || [];
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  let response: Response;
  try {
    response = await fetch(path, {
      ...options,
      headers,
      credentials: 'include',
    });
  } catch {
    throw new ApiError(0, {
      error: 'NetworkError',
      message: 'Impossible de joindre le serveur. Vérifiez votre connexion.',
    });
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const contentType = response.headers.get('content-type') || '';
  const payload = contentType.includes('application/json')
    ? ((await response.json()) as unknown)
    : undefined;

  if (!response.ok) {
    throw new ApiError(response.status, (payload as ApiErrorPayload) || {});
  }
  return payload as T;
}

export interface TaskPayload {
  title: string;
  description?: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  dueDate?: string | null;
}

export const api = {
  auth: {
    register: (data: { name: string; email: string; password: string }) =>
      request<{ user: User }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    login: (data: { email: string; password: string }) =>
      request<{ user: User }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    logout: () => request<void>('/api/auth/logout', { method: 'POST' }),
    me: () => request<{ user: User }>('/api/auth/me'),
  },
  tasks: {
    list: (filters: { status?: string; priority?: string; search?: string } = {}) => {
      const params = new URLSearchParams();
      if (filters.status) params.set('status', filters.status);
      if (filters.priority) params.set('priority', filters.priority);
      if (filters.search) params.set('search', filters.search);
      const query = params.toString();
      return request<{ tasks: Task[]; stats: TaskStats }>(
        `/api/tasks${query ? `?${query}` : ''}`
      );
    },
    create: (data: TaskPayload) =>
      request<{ task: Task }>('/api/tasks', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    update: (id: number, data: Partial<TaskPayload>) =>
      request<{ task: Task }>(`/api/tasks/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    remove: (id: number) => request<void>(`/api/tasks/${id}`, { method: 'DELETE' }),
  },
  users: {
    list: (search = '') =>
      request<{ users: User[]; total: number }>(
        `/api/users${search ? `?search=${encodeURIComponent(search)}` : ''}`
      ),
    update: (id: number, data: { role?: Role; isActive?: boolean }) =>
      request<{ user: User }>(`/api/users/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    remove: (id: number) => request<void>(`/api/users/${id}`, { method: 'DELETE' }),
  },
  audit: {
    list: (params: { limit?: number; action?: string } = {}) => {
      const query = new URLSearchParams();
      if (params.limit) query.set('limit', String(params.limit));
      if (params.action) query.set('action', params.action);
      const suffix = query.toString();
      return request<{ logs: AuditLog[]; total: number }>(
        `/api/audit-logs${suffix ? `?${suffix}` : ''}`
      );
    },
  },
};
