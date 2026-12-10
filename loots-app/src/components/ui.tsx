import { NavLink } from 'react-router-dom';
import { useEffect, useState, type ReactNode } from 'react';
import type { Profile, Song } from '../lib/types';
import { onPlaying, togglePreview } from '../lib/music';

const paths: Record<string, ReactNode> = {
  home: <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" />,
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </>
  ),
  chat: <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-5A8 8 0 1 1 21 12z" />,
  user: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21a8 8 0 0 1 16 0" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  bell: (
    <>
      <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
      <path d="M10 21h4" />
    </>
  ),
  send: (
    <>
      <path d="M22 2 11 13" />
      <path d="M22 2 15 22l-4-9-9-4z" />
    </>
  ),
  heart: <path d="M12 21s-7-4.35-9.5-8.5C.5 8.5 3 4.5 7 4.5c2 0 3.5 1 5 3 1.5-2 3-3 5-3 4 0 6.5 4 4.5 8C19 16.65 12 21 12 21z" />,
  bookmark: <path d="M6 3h12v18l-6-4-6 4z" />,
  back: <path d="m15 18-6-6 6-6" />,
  chevron: <path d="m9 18 6-6-6-6" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  menu: <path d="M4 6h16M4 12h16M4 18h16" />,
  play: <path d="M8 5v14l11-7z" />,
  pause: <path d="M7 5h4v14H7zM13 5h4v14h-4z" />,
  camera: (
    <>
      <rect x="3" y="5" width="18" height="15" rx="3" />
      <circle cx="12" cy="12.5" r="3.5" />
      <path d="M9 5l1.5-2h3L15 5" />
    </>
  ),
  eye: (
    <>
      <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  eyeOff: (
    <>
      <path d="M3 3l18 18" />
      <path d="M10.6 5.1A10 10 0 0 1 12 5c6 0 10 7 10 7a17 17 0 0 1-3.2 3.9M6.6 6.6C3.9 8.4 2 12 2 12s4 7 10 7a9.8 9.8 0 0 0 5.4-1.6" />
      <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
    </>
  ),
  lock: <path d="M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4" />,
  contrast: <path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 3v18" />,
  help: <path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17h.01" />,
  download: <path d="M12 3v12m0 0-5-5m5 5 5-5M4 21h16" />,
};

export function Icon({ name, size = 24, fill = 'none', width = 1.9, className }: { name: keyof typeof paths | string; size?: number; fill?: string; width?: number; className?: string }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill={fill} stroke="currentColor" strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths[name]}
    </svg>
  );
}

export function Avatar({ p, size = 40 }: { p: Pick<Profile, 'username' | 'color' | 'avatarUrl'>; size?: number }) {
  return (
    <span className="avatar" style={{ width: size, height: size, background: p.color, fontSize: size * 0.4 }} aria-hidden="true">
      {p.avatarUrl ? <img src={p.avatarUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : p.username.slice(0, 1).toUpperCase()}
    </span>
  );
}

export function usePlaying(id: string) {
  const [on, setOn] = useState(false);
  useEffect(() => onPlaying((cur) => setOn(cur === id)), [id]);
  return on;
}

export function PlayButton({ song, size = 44, onNoPreview }: { song: Song; size?: number; onNoPreview?: () => void }) {
  const playing = usePlaying(song.id);
  return (
    <button
      className="squish"
      aria-label={(playing ? 'Pause ' : 'Play preview of ') + song.title}
      onClick={(e) => {
        e.stopPropagation();
        if (!togglePreview(song)) onNoPreview?.();
      }}
      style={{ width: size, height: size, borderRadius: '50%', border: '2px solid var(--text)', background: 'var(--bg)', color: 'var(--text)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}
    >
      {playing ? <Icon name="pause" size={size * 0.42} fill="currentColor" width={0} /> : <Icon name="play" size={size * 0.42} fill="currentColor" width={0} />}
    </button>
  );
}

export function SongArt({ song, size, radius = 10 }: { song: Song; size: number; radius?: number }) {
  return song.artwork ? (
    <img src={song.artwork} alt="" width={size} height={size} style={{ width: size, height: size, borderRadius: radius, objectFit: 'cover', flexShrink: 0, background: song.color }} />
  ) : (
    <span aria-hidden="true" style={{ width: size, height: size, borderRadius: radius, background: song.color || 'var(--lime)', flexShrink: 0, display: 'inline-block' }} />
  );
}

export function Eq({ color, height = 16 }: { color?: string; height?: number }) {
  return (
    <span className="eq" aria-hidden="true" style={{ color, height }}>
      <i />
      <i />
      <i />
      <i />
    </span>
  );
}

export function TabBar() {
  const tab = (to: string, label: string, icon: string) => (
    <NavLink to={to} end aria-label={label} className={({ isActive }) => (isActive ? 'active' : '')}>
      {({ isActive }) => <Icon name={icon} size={26} fill={isActive && icon !== 'search' ? 'currentColor' : 'none'} width={isActive && icon === 'search' ? 2.6 : 1.9} />}
    </NavLink>
  );
  return (
    <nav className="tabbar" aria-label="Main">
      {tab('/', 'Home', 'home')}
      {tab('/explore', 'Explore', 'search')}
      {tab('/messages', 'Messages', 'chat')}
      {tab('/me', 'Profile', 'user')}
    </nav>
  );
}

// Faint background pattern, one per screen.
export function Deco({ kind }: { kind: 'home' | 'explore' | 'chat' | 'profile' | 'create' | 'settings' | 'login' }) {
  const rings = (cx: number, cy: number, from: number, to: number, step: number, color: string, op: number) => (
    <g stroke={color} strokeWidth={1.5} opacity={op} fill="none">
      {Array.from({ length: Math.floor((to - from) / step) }, (_, i) => (
        <circle key={i} cx={cx} cy={cy} r={from + i * step} />
      ))}
    </g>
  );
  let body: ReactNode = null;
  if (kind === 'home')
    body = (
      <svg width="100%" height="100%" viewBox="0 0 390 844" preserveAspectRatio="xMaxYMin slice">
        {rings(390, 70, 40, 300, 34, '#C8F45A', 0.18)}
        <circle cx="390" cy="70" r="16" fill="#C8F45A" opacity="0.3" />
        {rings(0, 800, 40, 200, 30, '#B49CFF', 0.16)}
      </svg>
    );
  if (kind === 'explore')
    body = (
      <svg width="100%" height="100%" viewBox="0 0 390 844" preserveAspectRatio="xMidYMax slice">
        <g fill="#B49CFF" opacity="0.18">
          {Array.from({ length: 22 }, (_, i) => {
            const h = 40 + Math.abs(Math.sin(i * 0.9) * 120) + (i % 3) * 18;
            return <rect key={i} x={4 + i * 18} y={772 - h} width="10" height={h} rx="5" />;
          })}
        </g>
      </svg>
    );
  if (kind === 'chat')
    body = (
      <svg width="100%" height="100%" viewBox="0 0 390 844" preserveAspectRatio="xMidYMid slice">
        {[0, 1, 2, 3].map((k) => {
          const y = 360 + k * 36;
          const pts = Array.from({ length: 66 }, (_, i) => `${i * 6},${(y + (20 + k * 8) * Math.sin((i * 6) / (30 + k * 6) + k)).toFixed(1)}`).join(' ');
          return <polyline key={k} points={pts} fill="none" stroke={k % 2 ? '#FF6FA8' : '#7CC4FF'} strokeWidth="2" opacity="0.18" />;
        })}
      </svg>
    );
  if (kind === 'profile')
    body = (
      <svg width="100%" height="100%" viewBox="0 0 390 844" preserveAspectRatio="xMaxYMin slice">
        <circle cx="350" cy="30" r="170" fill="#C8F45A" opacity="0.13" />
        {rings(350, 30, 190, 330, 28, '#C8F45A', 0.14)}
      </svg>
    );
  if (kind === 'login' || kind === 'settings' || kind === 'create')
    body = (
      <svg width="100%" height="100%" viewBox="0 0 390 844" preserveAspectRatio="xMaxYMin slice">
        <circle cx="330" cy="40" r="120" fill="#C8F45A" opacity={kind === 'login' ? 0.55 : 0.18} />
        {rings(330, 40, 80, 180, 20, '#121216', 0.12)}
      </svg>
    );
  return <div className="deco">{body}</div>;
}

export function Switch({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button className="row" role="switch" aria-checked={checked} onClick={() => onChange(!checked)}>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'block' }}>{label}</span>
        {hint && <span className="muted" style={{ display: 'block', fontSize: 13 }}>{hint}</span>}
      </span>
      <span className="switch" aria-hidden="true">
        <i />
      </span>
    </button>
  );
}
