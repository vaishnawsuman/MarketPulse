export default function Avatar({ initials, color = 'blue', size = '' }) {
  return <span className={`avatar avatar-${color} ${size ? `avatar-${size}` : ''}`} aria-hidden="true">{initials}</span>;
}
