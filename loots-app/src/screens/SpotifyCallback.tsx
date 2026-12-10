import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { finishSpotifyLogin } from '../lib/spotify';
import { useApp } from '../context';
import { Eq } from '../components/ui';
import { LogoMark } from '../components/Logo';

export default function SpotifyCallback() {
  const nav = useNavigate();
  const { notify } = useApp();
  const [error, setError] = useState('');
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    const q = new URLSearchParams(window.location.search);
    const code = q.get('code');
    if (!code) {
      setError(q.get('error') === 'access_denied' ? 'You cancelled connecting Spotify.' : 'Spotify didn’t send a login code.');
      return;
    }
    finishSpotifyLogin(code)
      .then(() => {
        notify('Spotify connected', 'Your now playing can show as your note', '#1ED760');
        nav('/settings#music', { replace: true });
      })
      .catch((e) => setError((e as Error).message));
  }, [nav, notify]);

  return (
    <div className="shell" style={{ alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24, textAlign: 'center' }}>
      {error ? (
        <>
          <p style={{ fontWeight: 700, fontSize: 18, margin: 0 }}>{error}</p>
          <Link className="pop lime" to="/settings#music">Back to settings</Link>
        </>
      ) : (
        <>
          <LogoMark size={64} />
          <Eq color="var(--accent-ink)" height={22} />
          <p className="muted" role="status">Connecting Spotify…</p>
        </>
      )}
    </div>
  );
}
