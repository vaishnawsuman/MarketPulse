import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { authApi } from './authApi';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [expiresAt, setExpiresAt] = useState(null);
  const [csrfToken, setCsrfToken] = useState('');
  const [status, setStatus] = useState('loading');
  const [loadError, setLoadError] = useState('');
  const refreshPromise = useRef(null);

  const refresh = useCallback(async () => {
    if (refreshPromise.current) return refreshPromise.current;
    setStatus('loading');
    setLoadError('');
    const pending = (async () => {
      try {
        let currentUser = null;
        let sessionExpiry = null;
        try {
          ({ user: currentUser, expiresAt: sessionExpiry } = await authApi.currentUser());
        } catch (error) {
          if (error.status !== 401) throw error;
        }
        const csrf = await authApi.csrf();
        setUser(currentUser);
        setExpiresAt(sessionExpiry);
        setCsrfToken(csrf.csrfToken);
        setStatus('ready');
      } catch {
        setLoadError('We could not verify your session. Check your connection and try again.');
        setStatus('error');
      } finally {
        refreshPromise.current = null;
      }
    })();
    refreshPromise.current = pending;
    return pending;
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  useEffect(() => {
    const handleExpiredSession = () => { refresh(); };
    window.addEventListener('marketpulse:session-expired', handleExpiredSession);
    return () => window.removeEventListener('marketpulse:session-expired', handleExpiredSession);
  }, [refresh]);

  useEffect(() => {
    if (!user || !expiresAt) return undefined;
    const remaining = expiresAt - Date.now();
    if (remaining <= 0) {
      setUser(null);
      setExpiresAt(null);
      setCsrfToken('');
      return undefined;
    }
    const timer = window.setTimeout(() => {
      setUser(null);
      setExpiresAt(null);
      setCsrfToken('');
    }, remaining);
    return () => window.clearTimeout(timer);
  }, [user, expiresAt]);

  const login = useCallback(async (email, password) => {
    const token = csrfToken || (await authApi.csrf()).csrfToken;
    const result = await authApi.login(email, password, token);
    setCsrfToken(result.csrfToken);
    setUser(result.user);
    setExpiresAt(result.expiresAt);
    setStatus('ready');
    return result.user;
  }, [csrfToken]);

  const register = useCallback(async (name, email, password, passwordConfirmation) => {
    const token = csrfToken || (await authApi.csrf()).csrfToken;
    const result = await authApi.register(name, email, password, passwordConfirmation, token);
    setCsrfToken(result.csrfToken);
    setUser(result.user);
    setExpiresAt(result.expiresAt);
    setStatus('ready');
    return result.user;
  }, [csrfToken]);

  const logout = useCallback(async () => {
    try {
      await authApi.logout(csrfToken);
      setUser(null);
      setExpiresAt(null);
      setCsrfToken('');
    } catch (error) {
      if (error.status === 401) {
        setUser(null);
        setExpiresAt(null);
        setCsrfToken('');
        return;
      }
      throw error;
    }
  }, [csrfToken]);

  const value = useMemo(() => ({ user, status, loadError, login, register, logout, refresh }), [user, status, loadError, login, register, logout, refresh]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider.');
  return value;
}
