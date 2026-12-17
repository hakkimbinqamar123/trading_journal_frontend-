let accessToken = null;
let refreshPromise = null;
let authExpiredHandler = null;

export function setAccessToken(token) {
  accessToken = token || null;
}

export function getAccessToken() {
  return accessToken;
}

export function onAuthExpired(handler) {
  authExpiredHandler = handler;
}

export function buildQuery(params = {}) {
  const q = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '' && v !== 'all') q.set(k, v);
  });
  const qs = q.toString();
  return qs ? `?${qs}` : '';
}

export async function refreshSession() {
  if (!refreshPromise) {
    refreshPromise = fetch('/api/auth/refresh', {
      method: 'POST',
      credentials: 'include',
    })
      .then(async (res) => {
        if (!res.ok) throw new Error('Session expired');
        const data = await res.json();
        accessToken = data.accessToken;
        return data;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

export async function requestRaw(url, options = {}, { retry = true, skipAuth = false } = {}) {
  const headers = new Headers(options.headers || {});
  if (!skipAuth && accessToken) {
    headers.set('Authorization', `Bearer ${accessToken}`);
  }

  const res = await fetch(url, {
    ...options,
    headers,
    credentials: 'include',
  });

  if (res.status === 401 && retry && !skipAuth) {
    try {
      await refreshSession();
      return requestRaw(url, options, { retry: false, skipAuth });
    } catch {
      accessToken = null;
      authExpiredHandler?.();
      throw new Error('Session expired. Please log in again.');
    }
  }

  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return res;
}

export async function request(url, options = {}, { retry = true, skipAuth = false } = {}) {
  const headers = new Headers(options.headers || {});
  if (!skipAuth && accessToken) {
    headers.set('Authorization', `Bearer ${accessToken}`);
  }

  const res = await fetch(url, {
    ...options,
    headers,
    credentials: 'include',
  });

  if (res.status === 401 && retry && !skipAuth) {
    try {
      await refreshSession();
      return request(url, options, { retry: false, skipAuth });
    } catch {
      accessToken = null;
      authExpiredHandler?.();
      throw new Error('Session expired. Please log in again.');
    }
  }

  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

export const httpClient = {
  get: (url, opts) => request(url, { method: 'GET' }, opts),
  post: (url, body, opts) =>
    body instanceof FormData
      ? request(url, { method: 'POST', body }, opts)
      : request(
          url,
          {
            method: 'POST',
            headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
            body: body !== undefined ? JSON.stringify(body) : undefined,
          },
          opts
        ),
  put: (url, body, opts) =>
    body instanceof FormData
      ? request(url, { method: 'PUT', body }, opts)
      : request(
          url,
          {
            method: 'PUT',
            headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
            body: body !== undefined ? JSON.stringify(body) : undefined,
          },
          opts
        ),
  del: (url, opts) => request(url, { method: 'DELETE' }, opts),
};
