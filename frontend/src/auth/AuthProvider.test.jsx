// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './AuthProvider';
import ProtectedRoute from './ProtectedRoute';
import Login from '../pages/Login';

function response(status, data, error) {
  return { status, ok: status >= 200 && status < 300, json: async () => error ? { error } : { data } };
}

function SignOutButton() {
  const { logout } = useAuth();
  return <button onClick={logout}>Sign out</button>;
}

function TestRoutes() {
  return <Routes>
    <Route path="/login" element={<Login/>}/>
    <Route element={<ProtectedRoute/>}>
      <Route path="/" element={<><h1>Accounts workspace</h1><SignOutButton/></>}/>
      <Route path="/accounts" element={<><h1>Accounts workspace</h1><SignOutButton/></>}/>
    </Route>
  </Routes>;
}

function renderAt(path = '/accounts') {
  return render(<AuthProvider><MemoryRouter initialEntries={[path]}><TestRoutes/></MemoryRouter></AuthProvider>);
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('authentication-aware routing', () => {
  it('redirects unauthenticated users, signs in, protects the page, and logs out', async () => {
    const user = { id: 'user-1', name: 'Ada Lovelace', email: 'ada@example.com' };
    const calls = [];
    vi.stubGlobal('fetch', vi.fn(async (url, options = {}) => {
      calls.push({ url, options });
      if (url.endsWith('/me') && !calls.some(call => call.url.endsWith('/login'))) return response(401, null, { message: 'Authentication is required.' });
      if (url.endsWith('/me')) return response(200, { user });
      if (url.endsWith('/csrf')) return response(200, { csrfToken: 'csrf-initial' });
      if (url.endsWith('/login')) return response(200, { user, csrfToken: 'csrf-authenticated' });
      if (url.endsWith('/logout')) return response(204);
      throw new Error(`Unexpected request ${url}`);
    }));

    renderAt();
    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Work email'), { target: { value: user.email } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'a sufficiently long passphrase' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('heading', { name: 'Accounts workspace' })).toBeTruthy();
    const loginCall = calls.find(call => call.url.endsWith('/login'));
    expect(loginCall.options.headers['x-csrf-token']).toBe('csrf-initial');
    expect(loginCall.options.credentials).toBe('same-origin');

    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeTruthy();
    const logoutCall = calls.find(call => call.url.endsWith('/logout'));
    expect(logoutCall.options.headers['x-csrf-token']).toBe('csrf-authenticated');
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Accounts workspace' })).toBeNull());
  });

  it('shows generic credential feedback without exposing account lookup detail', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url) => {
      if (url.endsWith('/me')) return response(401, null, { message: 'Authentication is required.' });
      if (url.endsWith('/csrf')) return response(200, { csrfToken: 'csrf-initial' });
      if (url.endsWith('/login')) return response(401, null, { message: 'Email or password is incorrect.' });
      throw new Error(`Unexpected request ${url}`);
    }));
    renderAt('/login');
    await screen.findByRole('heading', { name: 'Welcome back' });
    fireEvent.change(screen.getByLabelText('Work email'), { target: { value: 'unknown@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'a sufficiently long passphrase' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect((await screen.findByRole('alert')).textContent).toBe('Email or password is incorrect.');
  });

  it('registers through the existing CSRF session and opens the protected workspace', async () => {
    const user = { id: 'new-user', name: 'New User', email: 'new@example.com' };
    const calls = [];
    vi.stubGlobal('fetch', vi.fn(async (url, options = {}) => {
      calls.push({ url, options });
      if (url.endsWith('/me')) return response(401, null, { message: 'Authentication is required.' });
      if (url.endsWith('/csrf')) return response(200, { csrfToken: 'csrf-initial' });
      if (url.endsWith('/register')) return response(201, { user, csrfToken: 'csrf-new', expiresAt: Date.now() + 60_000 });
      throw new Error(`Unexpected request ${url}`);
    }));

    renderAt('/login');
    await screen.findByRole('heading', { name: 'Welcome back' });
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
    fireEvent.change(screen.getByLabelText('Full name'), { target: { value: user.name } });
    fireEvent.change(screen.getByLabelText('Work email'), { target: { value: user.email } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'a sufficiently long passphrase' } });
    fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'a sufficiently long passphrase' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByRole('heading', { name: 'Accounts workspace' })).toBeTruthy();
    const registerCall = calls.find(call => call.url.endsWith('/register'));
    expect(registerCall.options.headers['x-csrf-token']).toBe('csrf-initial');
    expect(registerCall.options.credentials).toBe('same-origin');
    expect(JSON.parse(registerCall.options.body)).toMatchObject({ name: user.name, email: user.email });
  });
});
