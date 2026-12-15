export default function Toast({ message, onClose }) {
  if (!message) return null;
  return <div className="toast" role="status"><span className="toast-check" aria-hidden="true">✓</span><span>{message}</span><button type="button" onClick={onClose} aria-label="Dismiss notification">×</button></div>;
}
