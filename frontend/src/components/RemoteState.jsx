export function LoadingState({ label = 'Loading records…' }) {
  return <div className="remote-state" role="status"><span className="auth-spinner auth-spinner-small"/><span>{label}</span></div>;
}

export function ErrorState({ message, onRetry }) {
  return <div className="remote-state remote-error" role="alert"><strong>We couldn’t load this information.</strong><span>{message}</span><button type="button" className="button button-secondary" onClick={onRetry}>Try again</button></div>;
}
