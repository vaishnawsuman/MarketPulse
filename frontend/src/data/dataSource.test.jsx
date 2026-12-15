// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { dataSource } from './dataSource';

function response(status, data, error) {
  return { status, ok: status >= 200 && status < 300, json: async () => error ? { error } : { data } };
}

afterEach(() => vi.unstubAllGlobals());

describe('business API client', () => {
  it('sends same-origin requests and session-bound CSRF on mutations', async () => {
    const calls = [];
    vi.stubGlobal('fetch', vi.fn(async (url, options = {}) => {
      calls.push({ url, options });
      if (url === '/api/v1/auth/csrf') return response(200, { csrfToken: 'session-csrf' });
      return response(201, { account: { _id: 'account-1', name: 'Northstar' }, possibleDuplicates: [] });
    }));
    const result = await dataSource.createAccount({ name: 'Northstar', status: 'prospect' });
    expect(calls).toHaveLength(2);
    expect(calls[1].url).toBe('/api/v1/accounts');
    expect(calls[1].options.credentials).toBe('same-origin');
    expect(calls[1].options.headers['x-csrf-token']).toBe('session-csrf');
    expect(JSON.parse(calls[1].options.body)).toEqual({ name: 'Northstar', status: 'prospect' });
    expect(result.account.id).toBe('account-1');
  });

  it('signals the auth provider when a business request finds an expired session', async () => {
    const expired = vi.fn();
    window.addEventListener('marketpulse:session-expired', expired);
    vi.stubGlobal('fetch', vi.fn(async () => response(401, null, { message: 'Authentication is required.', code: 'AUTHENTICATION_REQUIRED' })));
    try {
      await expect(dataSource.getAccounts()).rejects.toMatchObject({ status: 401, code: 'AUTHENTICATION_REQUIRED' });
      expect(expired).toHaveBeenCalledOnce();
    } finally {
      window.removeEventListener('marketpulse:session-expired', expired);
    }
  });

  it('sends cross-entity search through the same-origin API without a write token', async () => {
    const calls = [];
    vi.stubGlobal('fetch', vi.fn(async (url, options = {}) => {
      calls.push({ url, options });
      return response(200, { items: [], total: 0 });
    }));
    await dataSource.getSearch({ q: 'Northstar' });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('/api/v1/search?q=Northstar');
    expect(calls[0].options.credentials).toBe('same-origin');
    expect(calls[0].options.method).toBe('GET');
  });

  it('sends account brief requests through same-origin session and CSRF protections', async () => {
    const calls = [];
    vi.stubGlobal('fetch', vi.fn(async (url, options = {}) => {
      calls.push({ url, options });
      if (url === '/api/v1/auth/csrf') return response(200, { csrfToken: 'session-csrf' });
      return response(200, { summary: 'Generated' });
    }));
    await dataSource.generateAccountBrief('account-1');
    expect(calls.map(call => call.url)).toEqual(['/api/v1/auth/csrf', '/api/v1/ai/accounts/account-1/brief']);
    expect(calls[1].options.credentials).toBe('same-origin');
    expect(calls[1].options.headers['x-csrf-token']).toBe('session-csrf');
    expect(JSON.parse(calls[1].options.body)).toEqual({ consent: true });
  });
});
