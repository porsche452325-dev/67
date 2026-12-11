import { Link, NavLink } from 'react-router-dom';
import { useApp } from '../context';
import { Avatar, Icon } from './ui';
import { LogoMark, Wordmark } from './Logo';

// Left-hand menu shown on computers and tablets (hidden on phones, which use the bottom tab bar).
export function Sidebar() {
  const { me } = useApp();
  const item = (to: string, label: string, icon: string) => (
    <NavLink to={to} end className={({ isActive }) => `side-link${isActive ? ' active' : ''}`}>
      {({ isActive }) => (
        <>
          <Icon name={icon} size={24} fill={isActive && icon !== 'search' ? 'currentColor' : 'none'} width={isActive && icon === 'search' ? 2.6 : 1.9} />
          <span>{label}</span>
        </>
      )}
    </NavLink>
  );
  return (
    <aside className="sidebar" aria-label="Main">
      <Link to="/" className="side-logo" aria-label="LOOTS home">
        <span className="side-logo-full"><Wordmark height={32} /></span>
        <span className="side-logo-mark"><LogoMark size={40} /></span>
      </Link>
      <nav>
        {item('/', 'Home', 'home')}
        {item('/explore', 'Explore', 'search')}
        {item('/messages', 'Messages', 'chat')}
        {item('/me', 'Profile', 'user')}
        {item('/settings', 'Settings', 'menu')}
      </nav>
      <Link to="/new" className="pop lime big block side-drop">
        <Icon name="plus" size={22} width={3} />
        <span>New drop</span>
      </Link>
      {me && (
        <Link to="/me" className="side-me">
          <Avatar p={me} size={40} />
          <span>
            <b>{me.displayName || me.username}</b>
            <span className="muted">@{me.username}</span>
          </span>
        </Link>
      )}
    </aside>
  );
}
