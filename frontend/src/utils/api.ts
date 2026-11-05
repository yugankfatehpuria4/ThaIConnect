/**
 * Same-origin API helper for the web app.
 * Auth is the httpOnly `token` cookie (never localStorage) — always send credentials.
 */
export type ApiError = Error & { status?: number; data?: unknown };

export async function apiFetch<T = unknown>(
  path: string,
  init: RequestInit = {},
  options?: { timeoutMs?: number },
): Promise<T> {
  const timeoutMs = options?.timeoutMs ?? 15000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const headers = new Headers(init.headers || {});
    if (init.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }

    if (typeof window !== 'undefined' && !headers.has('Authorization')) {
      const token = localStorage.getItem('token');
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
    }

    const res = await fetch(path, {
      ...init,
      headers,
      credentials: 'include',
      signal: init.signal ?? controller.signal,
    });

    const contentType = res.headers.get('content-type') || '';
    const data = contentType.includes('application/json')
      ? await res.json().catch(() => ({}))
      : await res.text();

    if (!res.ok) {
      const message =
        typeof data === 'object' && data && 'error' in data && typeof (data as { error: unknown }).error === 'string'
          ? (data as { error: string }).error
          : `Request failed (${res.status})`;
      const err = new Error(message) as ApiError;
      err.status = res.status;
      err.data = data;
      throw err;
    }

    return data as T;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('Server is taking too long. Make sure the backend is running and try again.');
    }
    if (err instanceof TypeError) {
      throw new Error('Cannot reach the server. Start the backend (port 5002) and refresh.');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}
