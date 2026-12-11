import { useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { store } from '../lib/store';
import { useApp } from '../context';
import { PALETTE } from '../lib/util';
import { connectSpotify, disconnectSpotify, spotifyConfigured, spotifyConnected } from '../lib/spotify';
import { Avatar, Deco, Eq, Icon, Switch } from '../components/ui';

type Section = 'account' | 'music' | 'privacy' | 'notifications' | 'display' | 'support' | 'terms' | 'privacy-policy';

const MENU: { id: Section; title: string; sub: string; icon: string; color: string }[] = [
  { id: 'account', title: 'Account', sub: 'Profile, email, password, delete account', icon: 'user', color: '#C8F45A' },
  { id: 'music', title: 'Connected music', sub: 'Spotify', icon: 'play', color: '#7CC4FF' },
  { id: 'privacy', title: 'Privacy', sub: 'Private account, who can message you', icon: 'lock', color: '#B49CFF' },
  { id: 'notifications', title: 'Notifications', sub: 'Likes, comments, follows, DMs, quiet hours', icon: 'bell', color: '#FF6FA8' },
  { id: 'display', title: 'Content & display', sub: 'Dark mode, data saver', icon: 'contrast', color: '#FF8A3D' },
  { id: 'support', title: 'Support & legal', sub: 'Help, terms, privacy, log out', icon: 'help', color: '#C8F45A' },
];

// Preferences that only affect this device for now.
type Prefs = { likes: boolean; comments: boolean; follows: boolean; dms: boolean; quiet: boolean; quietFrom: string; quietTo: string; dataSaver: boolean; autoplay: boolean; whoMessages: 'everyone' | 'following' | 'nobody' };
const DEFAULT_PREFS: Prefs = { likes: true, comments: true, follows: true, dms: true, quiet: false, quietFrom: '22:00', quietTo: '07:00', dataSaver: false, autoplay: true, whoMessages: 'everyone' };
function loadPrefs(): Prefs {
  try {
    return { ...DEFAULT_PREFS, ...JSON.parse(localStorage.getItem('loots-prefs') || '{}') };
  } catch {
    return DEFAULT_PREFS;
  }
}

export default function Settings() {
  const loc = useLocation();
  const nav = useNavigate();
  const section = (loc.hash.slice(1) || null) as Section | null;
  const title = section === 'terms' ? 'Terms of Service' : section === 'privacy-policy' ? 'Privacy Policy' : MENU.find((m) => m.id === section)?.title;

  return (
    <div className="shell">
      <Deco kind="settings" />
      <header className="topbar">
        <button className="icon-btn squish" aria-label="Back" onClick={() => (section ? nav('/settings') : nav('/me'))}>
          <Icon name="back" size={24} />
        </button>
        <span className="display" style={{ fontWeight: 700, fontSize: 20 }}>{title ?? 'Settings'}</span>
      </header>
      <div className="scroll" style={{ padding: '4px 16px 32px' }} key={section ?? 'menu'}>
        <div className={section ? 'slide' : 'enter'}>
          {!section && <Menu />}
          {section === 'account' && <Account />}
          {section === 'music' && <Music />}
          {section === 'privacy' && <Privacy />}
          {section === 'notifications' && <Notifications />}
          {section === 'display' && <Display />}
          {section === 'support' && <Support />}
          {section === 'terms' && <Terms />}
          {section === 'privacy-policy' && <PrivacyPolicy />}
        </div>
      </div>
    </div>
  );
}

function Menu() {
  const { me } = useApp();
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {me && (
        <Link to="#account" className="card squish" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 14, color: 'var(--text)', marginBottom: 6 }}>
          <Avatar p={me} size={52} />
          <span style={{ flex: 1 }}>
            <span style={{ display: 'block', fontWeight: 700 }}>{me.displayName || me.username}</span>
            <span className="muted" style={{ fontSize: 14 }}>@{me.username}</span>
          </span>
          <Icon name="chevron" size={18} />
        </Link>
      )}
      {MENU.map((m) => (
        <Link key={m.id} to={`#${m.id}`} className="card squish" style={{ display: 'flex', alignItems: 'center', gap: 14, padding: 14, color: 'var(--text)' }}>
          <span style={{ width: 42, height: 42, borderRadius: 12, background: m.color, color: '#0E0E12', display: 'grid', placeItems: 'center', border: '2px solid #0E0E12', flex: 'none' }}>
            <Icon name={m.icon} size={20} width={2.2} />
          </span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: 'block', fontWeight: 700, fontSize: 17 }}>{m.title}</span>
            <span className="muted" style={{ display: 'block', fontSize: 13 }}>{m.sub}</span>
          </span>
          <Icon name="chevron" size={18} />
        </Link>
      ))}
    </div>
  );
}

function Group({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section style={{ marginBottom: 20 }}>
      {title && <h2 className="label" style={{ margin: '0 4px 8px' }}>{title}</h2>}
      <div className="group">{children}</div>
    </section>
  );
}

function usePrefs() {
  const [prefs, setPrefs] = useState(loadPrefs);
  const set = <K extends keyof Prefs>(k: K, v: Prefs[K]) => {
    const next = { ...prefs, [k]: v };
    setPrefs(next);
    localStorage.setItem('loots-prefs', JSON.stringify(next));
  };
  return [prefs, set] as const;
}

function Account() {
  const { me, refreshMe, notify } = useApp();
  const nav = useNavigate();
  const [displayName, setDisplayName] = useState(me?.displayName ?? '');
  const [bio, setBio] = useState(me?.bio ?? '');
  const [color, setColor] = useState(me?.color ?? PALETTE[0]);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState('');
  const [error, setError] = useState('');

  async function save() {
    setBusy(true);
    setError('');
    try {
      await store.updateProfile({ displayName: displayName.trim(), bio: bio.trim(), color });
      await refreshMe();
      notify('Profile saved', undefined, color);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function reset() {
    if (!me) return;
    try {
      const msg = await store.resetPassword(me.username);
      notify('Check your inbox', msg);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function del() {
    setError('');
    try {
      await store.deleteAccount();
      await refreshMe();
      nav('/login', { replace: true });
    } catch (e) {
      setError((e as Error).message);
    }
  }

  if (!me) return null;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <Group title="Profile">
        <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <Avatar p={{ ...me, color }} size={64} />
            <div role="radiogroup" aria-label="Profile colour" style={{ display: 'flex', gap: 8 }}>
              {PALETTE.map((c) => (
                <button key={c} role="radio" aria-checked={color === c} aria-label={`Colour ${c}`} className="squish" onClick={() => setColor(c)}
                  style={{ width: 32, height: 32, borderRadius: 999, background: c, border: color === c ? '3px solid var(--text)' : '2px solid var(--line)' }} />
              ))}
            </div>
          </div>
          <label>
            <span className="label">Username</span>
            <input className="field" value={me.username} disabled />
          </label>
          <label>
            <span className="label">Name</span>
            <input className="field" value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={40} />
          </label>
          <label>
            <span className="label">Bio</span>
            <textarea className="field" value={bio} onChange={(e) => setBio(e.target.value)} maxLength={160} rows={3} style={{ height: 'auto', paddingTop: 12, resize: 'none' }} />
          </label>
          <button className="pop lime block" onClick={save} disabled={busy}>{busy ? <Eq color="#0E0E12" /> : 'Save profile'}</button>
        </div>
      </Group>
      <Group title="Sign-in">
        <button className="row" onClick={reset}>
          <span style={{ flex: 1 }}>Change password</span>
          <span className="muted" style={{ fontSize: 13 }}>Send reset link</span>
        </button>
        <div className="row"><span style={{ flex: 1 }}>Two-factor authentication</span><span className="muted" style={{ fontSize: 13 }}>Coming soon</span></div>
        <div className="row"><span style={{ flex: 1 }}>Active devices</span><span className="muted" style={{ fontSize: 13 }}>This device</span></div>
      </Group>
      {error && <p className="error" role="alert">{error}</p>}
      <Group title="Danger zone">
        <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <p className="muted" style={{ margin: 0, fontSize: 14 }}>Deleting your account removes your profile, drops, comments and messages. This can’t be undone. Type <b>{me.username}</b> to confirm.</p>
          <input className="field" value={confirmDelete} onChange={(e) => setConfirmDelete(e.target.value)} aria-label="Type your username to confirm" autoComplete="off" />
          <button className="pop block" style={{ background: 'var(--danger)', color: '#fff' }} disabled={confirmDelete !== me.username} onClick={del}>Delete account</button>
        </div>
      </Group>
    </div>
  );
}

function Music() {
  const { notify } = useApp();
  const [connected, setConnected] = useState(spotifyConnected());
  const [busy, setBusy] = useState(false);
  return (
    <div>
      <Group>
        <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span style={{ width: 44, height: 44, borderRadius: 999, background: '#1ED760', display: 'grid', placeItems: 'center', color: '#0E0E12' }}><Icon name="play" size={20} fill="currentColor" /></span>
            <span style={{ flex: 1 }}>
              <span style={{ display: 'block', fontWeight: 700 }}>Spotify</span>
              <span className="muted" style={{ fontSize: 13 }}>{connected ? 'Connected' : 'Not connected'}</span>
            </span>
          </div>
          <p className="muted" style={{ margin: 0, fontSize: 14 }}>
            Connect to share what you’re playing as your note, pick from recently played songs, and see your top artists on your profile. LOOTS never posts anything without you.
          </p>
          {!spotifyConfigured() ? (
            <p className="muted" style={{ margin: 0, fontSize: 14 }}>Spotify isn’t set up on this server yet. Add your Spotify Client ID to <code>config.js</code> to turn it on.</p>
          ) : connected ? (
            <button className="pop plain block" onClick={() => { disconnectSpotify(); setConnected(false); notify('Spotify disconnected'); }}>Disconnect</button>
          ) : (
            <button className="pop block" style={{ background: '#1ED760', color: '#0E0E12' }} disabled={busy}
              onClick={async () => { setBusy(true); try { await connectSpotify(); } catch (e) { notify('Couldn’t connect', (e as Error).message, '#FF8A3D'); setBusy(false); } }}>
              {busy ? <Eq color="#0E0E12" /> : 'Connect Spotify'}
            </button>
          )}
        </div>
      </Group>
      <p className="muted" style={{ fontSize: 13, padding: '0 4px' }}>Song search and 30-second previews come from Apple’s iTunes catalogue, so they work without connecting anything.</p>
    </div>
  );
}

function Privacy() {
  const { me, refreshMe, notify } = useApp();
  const [prefs, set] = usePrefs();
  const [priv, setPriv] = useState(!!me?.isPrivate);
  async function togglePrivate(v: boolean) {
    setPriv(v);
    try {
      await store.updateProfile({ isPrivate: v });
      await refreshMe();
      notify(v ? 'Your account is private' : 'Your account is public', v ? 'Only followers see your drops' : 'Anyone can see your drops');
    } catch (e) {
      setPriv(!v);
      notify('Couldn’t update', (e as Error).message, '#FF8A3D');
    }
  }
  return (
    <div>
      <Group title="Account privacy">
        <Switch label="Private account" hint="Only people who follow you see your drops" checked={priv} onChange={togglePrivate} />
      </Group>
      <Group title="Who can message you">
        {(['everyone', 'following', 'nobody'] as const).map((v) => (
          <button key={v} className="row" role="radio" aria-checked={prefs.whoMessages === v} onClick={() => set('whoMessages', v)}>
            <span style={{ flex: 1 }}>{v === 'everyone' ? 'Everyone' : v === 'following' ? 'People you follow' : 'No one'}</span>
            <span aria-hidden="true" style={{ width: 20, height: 20, borderRadius: 999, border: '2px solid var(--text)', background: prefs.whoMessages === v ? 'var(--lime)' : 'transparent' }} />
          </button>
        ))}
      </Group>
      <p className="muted" style={{ fontSize: 13, padding: '0 4px' }}>Message limits, blocked and muted lists are saved on this device for now and will sync once they’re enforced on the server.</p>
    </div>
  );
}

function Notifications() {
  const [prefs, set] = usePrefs();
  return (
    <div>
      <Group title="Push me about">
        <Switch label="Likes" checked={prefs.likes} onChange={(v) => set('likes', v)} />
        <Switch label="Comments" checked={prefs.comments} onChange={(v) => set('comments', v)} />
        <Switch label="New followers" checked={prefs.follows} onChange={(v) => set('follows', v)} />
        <Switch label="Messages" checked={prefs.dms} onChange={(v) => set('dms', v)} />
      </Group>
      <Group title="Quiet hours">
        <Switch label="Do not disturb" hint={`${prefs.quietFrom} – ${prefs.quietTo}`} checked={prefs.quiet} onChange={(v) => set('quiet', v)} />
        {prefs.quiet && (
          <div className="row" style={{ gap: 10 }}>
            <label style={{ flex: 1 }}><span className="label">From</span><input className="field" type="time" value={prefs.quietFrom} onChange={(e) => set('quietFrom', e.target.value)} /></label>
            <label style={{ flex: 1 }}><span className="label">To</span><input className="field" type="time" value={prefs.quietTo} onChange={(e) => set('quietTo', e.target.value)} /></label>
          </div>
        )}
      </Group>
    </div>
  );
}

function Display() {
  const { theme, setTheme } = useApp();
  const [prefs, set] = usePrefs();
  return (
    <div>
      <Group title="Appearance">
        <Switch label="Dark mode" hint="Easier on the eyes at night" checked={theme === 'dark'} onChange={(v) => setTheme(v ? 'dark' : 'light')} />
      </Group>
      <Group title="Playback & data">
        <Switch label="Autoplay previews" checked={prefs.autoplay} onChange={(v) => set('autoplay', v)} />
        <Switch label="Data saver" hint="Load smaller images" checked={prefs.dataSaver} onChange={(v) => set('dataSaver', v)} />
      </Group>
      <Group title="Language">
        <div className="row"><span style={{ flex: 1 }}>App language</span><span className="muted">English</span></div>
      </Group>
    </div>
  );
}

function Support() {
  const { refreshMe } = useApp();
  const nav = useNavigate();
  const [busy, setBusy] = useState(false);
  return (
    <div>
      <Group title="Help">
        <a className="row" href="mailto:support@loots.app?subject=LOOTS%20problem"><span style={{ flex: 1 }}>Report a problem</span><Icon name="chevron" size={18} /></a>
      </Group>
      <Group title="Legal">
        <Link className="row" to="#terms"><span style={{ flex: 1 }}>Terms of Service</span><Icon name="chevron" size={18} /></Link>
        <Link className="row" to="#privacy-policy"><span style={{ flex: 1 }}>Privacy Policy</span><Icon name="chevron" size={18} /></Link>
      </Group>
      <button className="pop plain block" disabled={busy} onClick={async () => { setBusy(true); await store.signOut(); await refreshMe(); nav('/login', { replace: true }); }}>
        {busy ? <Eq /> : 'Log out'}
      </button>
      <p className="muted" style={{ textAlign: 'center', fontSize: 12, marginTop: 16 }}>LOOTS · {store.mode === 'demo' ? 'Demo mode (data stays on this device)' : 'Live'}</p>
    </div>
  );
}

export function Terms() {
  return (
    <article style={{ lineHeight: 1.55 }}>
      <p className="muted"><b>Draft.</b> This is a placeholder until LOOTS publishes reviewed terms.</p>
      <h3>Using LOOTS</h3>
      <p>You must be 13 or older. Keep your login private and don’t pretend to be someone else.</p>
      <h3>Your content</h3>
      <p>You own the photos and words you post. You give LOOTS permission to show them to the people your settings allow. Only post photos you have the right to share.</p>
      <h3>Be decent</h3>
      <p>No harassment, hate, spam or illegal content. We can remove content or accounts that break these rules.</p>
      <h3>Music</h3>
      <p>Song previews and artwork belong to their owners and are shown through Apple and Spotify’s services under their terms.</p>
    </article>
  );
}

export function PrivacyPolicy() {
  return (
    <article style={{ lineHeight: 1.55 }}>
      <p className="muted"><b>Draft.</b> This is a placeholder until LOOTS publishes a reviewed policy.</p>
      <h3>What we keep</h3>
      <p>Your username, email, profile, drops, comments, likes, follows and messages.</p>
      <h3>Spotify</h3>
      <p>If you connect Spotify, LOOTS reads what you’re playing, your recently played songs and your top artists. The access token stays on your device and you can disconnect at any time.</p>
      <h3>Who sees what</h3>
      <p>Public drops can be seen by anyone on LOOTS. Private accounts are visible only to approved followers. Messages are seen only by you and the person you message.</p>
      <h3>Your choices</h3>
      <p>You can edit or delete your account in Settings.</p>
    </article>
  );
}

// Public page so people can read the terms before signing up.
export function Legal() {
  const loc = useLocation();
  const which = loc.hash === '#privacy' ? 'privacy' : 'terms';
  useEffect(() => window.scrollTo(0, 0), [which]);
  return (
    <div className="shell">
      <Deco kind="settings" />
      <header className="topbar">
        <Link className="icon-btn squish" aria-label="Back" to="/login"><Icon name="back" size={24} /></Link>
        <span className="display" style={{ fontWeight: 700, fontSize: 20 }}>{which === 'privacy' ? 'Privacy Policy' : 'Terms of Service'}</span>
      </header>
      <div className="scroll" style={{ padding: '4px 16px 32px' }}>
        {which === 'privacy' ? <PrivacyPolicy /> : <Terms />}
      </div>
    </div>
  );
}
