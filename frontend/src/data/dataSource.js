import { authApi } from '../auth/authApi';

class ApiError extends Error {
  constructor(message, { status, code, requestId } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.requestId = requestId;
  }
}

function normalize(value) {
  if (Array.isArray(value)) return value.map(normalize);
  if (!value || typeof value !== 'object') return value;
  const result = Object.fromEntries(Object.entries(value).map(([key, item]) => [key, normalize(item)]));
  if (result._id && !result.id) result.id = String(result._id);
  return result;
}

function queryString(params = {}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') query.set(key, String(value));
  }
  const encoded = query.toString();
  return encoded ? `?${encoded}` : '';
}

function sessionExpired() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('marketpulse:session-expired'));
}

async function request(path, { method = 'GET', body, params } = {}) {
  const headers = {};
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (!['GET', 'HEAD'].includes(method)) {
    try {
      const { csrfToken } = await authApi.csrf();
      headers['x-csrf-token'] = csrfToken;
    } catch (error) {
      if (error.status === 401) sessionExpired();
      throw new ApiError(error.message, error);
    }
  }
  const response = await fetch(`/api/v1${path}${queryString(params)}`, {
    method,
    credentials: 'same-origin',
    headers,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (response.status === 204) return null;
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401) sessionExpired();
    throw new ApiError(payload?.error?.message || 'The request could not be completed.', {
      status: response.status,
      code: payload?.error?.code,
      requestId: payload?.error?.requestId,
    });
  }
  return normalize(payload.data);
}

const collection = (path) => ({
  list: (params) => request(path, { params }),
  get: (id) => request(`${path}/${encodeURIComponent(id)}`),
  create: (body) => request(path, { method: 'POST', body }),
  update: (id, body) => request(`${path}/${encodeURIComponent(id)}`, { method: 'PATCH', body }),
  archive: (id) => request(`${path}/${encodeURIComponent(id)}/archive`, { method: 'POST' }),
  restore: (id) => request(`${path}/${encodeURIComponent(id)}/restore`, { method: 'POST' }),
});

const accounts = collection('/accounts');
const contacts = collection('/contacts');
const tasks = collection('/tasks');

export const dataSource = {
  mode: 'api',
  getAccounts: (params) => accounts.list(params),
  getAccount: (id) => accounts.get(id),
  createAccount: (body) => accounts.create(body),
  updateAccount: (id, body) => accounts.update(id, body),
  archiveAccount: (id) => accounts.archive(id),
  restoreAccount: (id) => accounts.restore(id),
  getContacts: (params) => contacts.list(params),
  getContact: (id) => contacts.get(id),
  createContact: (body) => contacts.create(body),
  updateContact: (id, body) => contacts.update(id, body),
  archiveContact: (id) => contacts.archive(id),
  restoreContact: (id) => contacts.restore(id),
  getTasks: (params) => tasks.list(params),
  getTask: (id) => tasks.get(id),
  createTask: (body) => tasks.create(body),
  updateTask: (id, body) => tasks.update(id, body),
  archiveTask: (id) => tasks.archive(id),
  restoreTask: (id) => tasks.restore(id),
  getActivity: (params) => request('/activity', { params }),
  getAccountActivity: (id, params) => request(`/accounts/${encodeURIComponent(id)}/activity`, { params }),
  createAccountActivity: (id, body) => request(`/accounts/${encodeURIComponent(id)}/activity`, { method: 'POST', body }),
  getContactActivity: (id, params) => request(`/contacts/${encodeURIComponent(id)}/activity`, { params }),
  createContactActivity: (id, body) => request(`/contacts/${encodeURIComponent(id)}/activity`, { method: 'POST', body }),
  getAssignableUsers: (params) => request('/users/assignable', { params }),
  getOverview: () => request('/overview/summary'),
  getSearch: (params) => request('/search', { params }),
  getAiBriefStatus: () => request('/ai/status'),
  generateAccountBrief: (id) => request(`/ai/accounts/${encodeURIComponent(id)}/brief`, { method: 'POST', body: { consent: true } }),
};

export { ApiError, request as apiRequest };
