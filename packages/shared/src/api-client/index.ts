import type { Availability, BloodGroup, SessionInfo, SessionUser } from '../types';

// One API client for every app. The only difference between platforms is how
// a request is signed in: the web uses its cookie, the phone app sends a
// Bearer token, and the desktop app lets its main process add the token.

export class ApiError extends Error {
  constructor(message: string, public readonly status: number, public readonly code?: string) {
    super(message);
    this.name = 'ApiError';
  }
}

export interface ApiClientOptions {
  baseUrl: string; // '' means same origin
  getToken?: () => string | null | Promise<string | null>;
  clientType?: 'web' | 'mobile' | 'desktop';
  credentials?: 'include' | 'omit' | 'same-origin';
  onUnauthorized?: () => void;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export const NETWORK_ERROR_MESSAGE = 'Could not reach the server. Check your connection and try again.';
export const TIMEOUT_ERROR_MESSAGE = 'The server took too long to respond. Please try again.';

export function createApiClient(options: ApiClientOptions) {
  const fetchImpl = options.fetchImpl ?? fetch;
  const baseUrl = options.baseUrl.replace(/\/$/, '');
  const timeoutMs = options.timeoutMs ?? 15000;

  async function request<T>(path: string, init: { method?: Method; body?: unknown } = {}): Promise<T> {
    const token = options.getToken ? await options.getToken() : null;
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    };
    if (options.clientType && options.clientType !== 'web') headers['X-Client-Type'] = options.clientType;
    if (token) headers.Authorization = `Bearer ${token}`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let res: Response;
    try {
      res = await fetchImpl(`${baseUrl}/api${path}`, {
        method: init.method ?? 'GET',
        credentials: options.credentials,
        headers,
        body: init.body === undefined ? undefined : JSON.stringify(init.body),
        signal: controller.signal,
      });
    } catch (err) {
      const timedOut = (err as { name?: string })?.name === 'AbortError';
      if (timedOut) throw new ApiError(TIMEOUT_ERROR_MESSAGE, 0, 'timeout');
      throw new ApiError(NETWORK_ERROR_MESSAGE, 0, 'network');
    } finally {
      clearTimeout(timer);
    }

    const data = (await res.json().catch(() => ({}))) as { error?: string };
    const wasSignedIn = Boolean(token) || options.credentials === 'include';
    if (res.status === 401 && wasSignedIn) options.onUnauthorized?.();
    if (!res.ok) throw new ApiError(data?.error || `Request failed (${res.status})`, res.status);
    return data as T;
  }

  return {
    request,
    auth: {
      login: (email: string, password: string) =>
        request<{ user: SessionUser; token?: string }>('/auth/login', { method: 'POST', body: { email, password } }),
      register: (input: { name: string; email: string; password: string; role: 'patient' | 'donor'; phone?: string; bloodGroup?: BloodGroup }) =>
        request<{ user: SessionUser; token?: string }>('/auth/register', { method: 'POST', body: input }),
      logout: () => request<{ message: string }>('/auth/logout', { method: 'POST' }),
      me: () => request<{ user: SessionUser }>('/auth/me'),
      socketTicket: () => request<{ ticket: string }>('/auth/socket-ticket'),
      changePassword: (currentPassword: string, newPassword: string) =>
        request<{ message: string; otherSessionsSignedOut: number }>('/auth/password', {
          method: 'POST',
          body: { currentPassword, newPassword },
        }),
      sessions: () => request<{ sessions: SessionInfo[] }>('/auth/sessions'),
      revokeSession: (sid: string) =>
        request<{ message: string; current: boolean }>(`/auth/sessions/${encodeURIComponent(sid)}`, { method: 'DELETE' }),
    },
    me: {
      setLocation: (lat: number, lng: number) =>
        request<{ success: boolean }>('/me/location', { method: 'POST', body: { lat, lng } }),
      updateProfile: (patch: { bloodGroup?: BloodGroup; avail?: Availability; phone?: string }) =>
        request<{ user: SessionUser }>('/me/profile', { method: 'PATCH', body: patch }),
      registerPushToken: (token: string, platform: 'ios' | 'android') =>
        request<{ success: boolean }>('/me/push-token', { method: 'POST', body: { token, platform } }),
      unregisterPushToken: (token: string) =>
        request<{ success: boolean }>('/me/push-token', { method: 'DELETE', body: { token } }),
    },
    sos: {
      create: (input: { bloodGroup?: BloodGroup; hospital?: string }) =>
        request<{ alert: { _id: string }; message: string }>('/sos', { method: 'POST', body: input }),
      respond: (sosId: string, response: 'accepted' | 'rejected') =>
        request<{ message: string }>('/sos/respond', { method: 'POST', body: { sosId, response } }),
      listMine: () => request<unknown[]>('/sos'),
    },
    donor: {
      dashboard: () =>
        request<{ totalDonations: number; daysUntilEligible: number; responseRate: string; impactPoints: number }>('/donor/dashboard'),
      history: () => request<unknown[]>('/donor/history'),
      sosAlerts: () => request<unknown[]>('/donor/sos-alerts'),
      achievements: () => request<{ badges: string[] }>('/donor/achievements'),
      leaderboard: () => request<{ rank: number; name: string; points: number; userId: string }[]>('/donor/leaderboard'),
    },
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
