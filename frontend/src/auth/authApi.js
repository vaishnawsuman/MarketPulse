async function request(path, options = {}) {
  const response = await fetch(`/api/v1/auth${path}`, {
    ...options,
    credentials: 'same-origin',
    headers: { ...(options.body ? { 'content-type': 'application/json' } : {}), ...options.headers },
  });
  if (response.status === 204) return null;
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(payload?.error?.message || 'Authentication service is unavailable.');
    error.status = response.status;
    error.code = payload?.error?.code;
    throw error;
  }
  return payload.data;
}

export const authApi = {
  currentUser: () => request('/me'),
  csrf: () => request('/csrf'),
  login: (email, password, csrfToken) => request('/login', {
    method: 'POST',
    headers: { 'x-csrf-token': csrfToken },
    body: JSON.stringify({ email, password }),
  }),
  register: (name, email, password, passwordConfirmation, csrfToken) => request('/register', {
    method: 'POST',
    headers: { 'x-csrf-token': csrfToken },
    body: JSON.stringify({ name, email, password, passwordConfirmation }),
  }),
  logout: (csrfToken) => request('/logout', { method: 'POST', headers: { 'x-csrf-token': csrfToken } }),
};
