import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useState } from 'react';
import Icon from './Icon';
import Avatar from './Avatar';
import GlobalSearch from './GlobalSearch';
import { useAuth } from '../auth/AuthProvider';

const links = [
  { label: 'Overview', to: '/', icon: 'grid' },
  { label: 'Accounts', to: '/accounts', icon: 'building' },
  { label: 'Contacts', to: '/contacts', icon: 'users' },
  { label: 'Activity', to: '/activity', icon: 'pulse' },
  { label: 'Tasks', to: '/tasks', icon: 'check' },
];
const labels = { '/': 'Overview', '/accounts': 'Accounts', '/contacts': 'Contacts', '/activity': 'Activity', '/tasks': 'Tasks' };

export default function AppShell({ onToast }) {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const { user, logout } = useAuth();
  const title = labels[location.pathname] || (location.pathname.startsWith('/accounts/') ? 'Account details' : location.pathname.startsWith('/contacts/') ? 'Contact details' : location.pathname.startsWith('/tasks/') ? 'Task details' : 'Overview');
  const initials = (user?.name || 'User').split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase();

  async function signOut() {
    try { await logout(); }
    catch { onToast('Sign-out is temporarily unavailable. Please try again.'); }
  }

  return <div className="app-shell">
    <a className="skip-link" href="#main-content">Skip to main content</a>
    {open && <button className="mobile-scrim" aria-label="Close navigation" onClick={() => setOpen(false)} />}
    <aside className={`sidebar ${open ? 'sidebar-open' : ''}`}>
      <div className="brand"><span className="brand-mark"><span/><span/><span/></span><span>market<span className="brand-strong">pulse</span></span></div>
      <div className="workspace-switch"><span className="workspace-logo">M</span><span className="workspace-copy"><b>MarketPulse</b><small>Single-organization workspace</small></span></div>
      <div className="nav-caption">WORKSPACE</div>
      <nav aria-label="Main navigation" className="primary-nav">
        {links.map(link => <NavLink key={link.to} to={link.to} end={link.to === '/'} className={({ isActive }) => `nav-link ${isActive ? 'nav-active' : ''}`} onClick={() => setOpen(false)}><Icon name={link.icon}/><span>{link.label}</span></NavLink>)}
      </nav>
      <div className="sidebar-bottom">
        <div className="usage-card"><div className="usage-top"><span>Business workspace</span><span className="health-dot"/></div><strong>Live records</strong><small>Stored in the MarketPulse database</small></div>
        <div className="profile"><Avatar initials={initials} color="purple"/><span><b>{user?.name}</b><small>{user?.email}</small></span><button className="profile-signout" type="button" onClick={signOut}>Sign out</button></div>
      </div>
    </aside>
    <main className="main-area" id="main-content">
      <header className="topbar"><div className="topbar-left"><button className="icon-button menu-toggle" aria-label="Open navigation" aria-expanded={open} onClick={() => setOpen(true)}><Icon name="menu"/></button><div className="breadcrumb">Workspace <Icon name="chevron" size={14}/> <strong>{title}</strong></div></div><div className="topbar-actions"><GlobalSearch/><Avatar initials={initials} color="purple"/></div></header>
      <div className="demo-banner workspace-banner"><span className="demo-pulse"/> <strong>MARKETPULSE WORKSPACE</strong><span>Business records are shared with authenticated active users</span></div>
      <div className="page-content"><Outlet /></div>
    </main>
  </div>;
}
