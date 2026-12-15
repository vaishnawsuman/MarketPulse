import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from './AuthProvider';

export default function ProtectedRoute() {
  const { user, status, loadError, refresh } = useAuth();
  const location = useLocation();

  if (status === 'loading') return <main className="auth-state" aria-live="polite"><span className="auth-spinner"/><p>Checking your session...</p></main>;
  if (status === 'error') return <main className="auth-state"><section className="auth-card"><p className="auth-eyebrow">SESSION CHECK</p><h1>Cannot connect right now</h1><p>{loadError}</p><button className="button button-primary auth-submit" onClick={refresh}>Try again</button></section></main>;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return <Outlet />;
}
