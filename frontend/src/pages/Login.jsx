import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';

export default function Login() {
  const { user, status, login, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [passwordConfirmation, setPasswordConfirmation] = useState('');
  const [isRegistering, setIsRegistering] = useState(false);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  if (status === 'loading') return <main className="auth-state" aria-live="polite"><span className="auth-spinner"/><p>Checking your session...</p></main>;
  if (status === 'error') return <main className="auth-state"><section className="auth-card"><p className="auth-eyebrow">SESSION CHECK</p><h1>Cannot connect right now</h1><p>We could not verify your session. Reload the page to try again.</p><button className="button button-primary auth-submit" onClick={() => window.location.reload()}>Retry</button></section></main>;
  if (user) return <Navigate to="/" replace />;

  async function submit(event) {
    event.preventDefault();
    setError('');
    setPending(true);
    try {
      if (isRegistering) await register(name, email, password, passwordConfirmation);
      else await login(email, password);
      navigate(location.state?.from || '/', { replace: true });
    } catch (loginError) {
      if (loginError.status === 429) setError('Too many attempts. Please wait before trying again.');
      else if (loginError.status === 503) setError('Authentication is temporarily unavailable. Try again shortly.');
      else if (isRegistering && loginError.code === 'ACCOUNT_ALREADY_EXISTS') setError('An account with that email already exists. Sign in instead.');
      else if (isRegistering && loginError.code === 'INVALID_PASSWORD') setError('Use a password with at least 15 characters.');
      else if (isRegistering && loginError.code === 'PASSWORD_MISMATCH') setError('Passwords do not match.');
      else if (isRegistering) setError('We could not create your account. Check your details and try again.');
      else setError('Email or password is incorrect.');
    } finally {
      setPending(false);
    }
  }

  return <main className="auth-page">
    <section className="auth-card" aria-labelledby="login-title">
      <div className="auth-brand"><span className="brand-mark"><span/><span/><span/></span><span>market<span className="brand-strong">pulse</span></span></div>
      <p className="auth-eyebrow">YOUR WORKSPACE</p>
      <h1 id="login-title">{isRegistering ? 'Create your account' : 'Welcome back'}</h1>
      <p className="auth-intro">{isRegistering ? 'Create an account to continue to MarketPulse.' : 'Sign in to continue to your MarketPulse workspace.'}</p>
      <form onSubmit={submit} noValidate>
        {isRegistering && <><label className="auth-label" htmlFor="register-name">Full name</label><input className="auth-input" id="register-name" name="name" type="text" autoComplete="name" required maxLength={120} value={name} onChange={event => setName(event.target.value)} /></>}
        <label className="auth-label" htmlFor="login-email">Work email</label>
        <input className="auth-input" id="login-email" name="email" type="email" autoComplete="username" autoCapitalize="none" required maxLength={254} value={email} onChange={event => setEmail(event.target.value)} />
        <label className="auth-label auth-password-label" htmlFor="login-password">Password</label>
        <input className="auth-input" id="login-password" name="password" type="password" autoComplete={isRegistering ? 'new-password' : 'current-password'} required minLength={isRegistering ? 15 : undefined} maxLength={128} value={password} onChange={event => setPassword(event.target.value)} />
        {isRegistering && <><label className="auth-label auth-password-label" htmlFor="register-confirm-password">Confirm password</label><input className="auth-input" id="register-confirm-password" name="passwordConfirmation" type="password" autoComplete="new-password" required maxLength={128} value={passwordConfirmation} onChange={event => setPasswordConfirmation(event.target.value)} /></>}
        {error && <p className="auth-error" role="alert">{error}</p>}
        <button className="button button-primary auth-submit" type="submit" disabled={pending || !email || !password || (isRegistering && (!name.trim() || !passwordConfirmation))}>
          {pending ? <><span className="auth-spinner auth-spinner-small"/> {isRegistering ? 'Creating account...' : 'Signing in...'}</> : isRegistering ? 'Create account' : 'Sign in'}
        </button>
      </form>
      <p className="auth-footnote">{isRegistering ? 'Already have an account? ' : 'New to MarketPulse? '}<button type="button" className="auth-mode-toggle" onClick={() => { setIsRegistering(value => !value); setError(''); }}>{isRegistering ? 'Sign in' : 'Create account'}</button></p>
    </section>
    <p className="auth-side-note">Clarity for every customer conversation.</p>
  </main>;
}
