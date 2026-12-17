import {
  httpClient,
  onAuthExpired,
  refreshSession,
  setAccessToken,
} from '../../../shared';

export const MIN_PASSWORD_LENGTH = 8;

export function validateRegistration({ name, email, password, confirm }) {
  if (!String(name || '').trim()) return 'Name is required.';
  if (!String(email || '').trim().includes('@')) return 'Please enter a valid email address.';
  if (String(password || '').length < MIN_PASSWORD_LENGTH) {
    return `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
  }
  if (password !== confirm) return 'Passwords do not match.';
  return null;
}

export function validatePasswordChange({ newPassword, confirm }) {
  if (String(newPassword || '').length < MIN_PASSWORD_LENGTH) {
    return `New password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
  }
  if (newPassword !== confirm) return 'New passwords do not match.';
  return null;
}

export const authService = {
  onAuthExpired,
  restoreSession: () => refreshSession(),

  register: async (payload) => {
    const data = await httpClient.post('/api/auth/register', payload, {
      retry: false,
      skipAuth: true,
    });
    setAccessToken(data.accessToken);
    return data;
  },

  login: async (payload) => {
    const data = await httpClient.post('/api/auth/login', payload, {
      retry: false,
      skipAuth: true,
    });
    setAccessToken(data.accessToken);
    return data;
  },

  logout: async () => {
    try {
      await httpClient.post('/api/auth/logout', undefined, { retry: false, skipAuth: true });
    } finally {
      setAccessToken(null);
    }
  },

  logoutAll: async () => {
    try {
      await httpClient.post('/api/auth/logout-all', undefined, { retry: false });
    } finally {
      setAccessToken(null);
    }
  },

  me: () => httpClient.get('/api/auth/me'),

  changePassword: async (payload) => {
    const data = await httpClient.post('/api/auth/change-password', payload);
    setAccessToken(data.accessToken);
    return data;
  },

  forgotPassword: (email) =>
    httpClient.post('/api/auth/forgot-password', { email }, { retry: false, skipAuth: true }),

  resetPassword: ({ token, newPassword }) =>
    httpClient.post('/api/auth/reset-password', { token, newPassword }, { retry: false, skipAuth: true }),
};
