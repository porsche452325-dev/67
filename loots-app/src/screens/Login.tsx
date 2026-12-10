import { useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useApp } from '../context';
import { store } from '../lib/store';
import { LogoMark, Wordmark } from '../components/Logo';
import { Deco, Eq, Icon } from '../components/ui';

export default function Login() {
  const { me, notify, refreshMe } = useApp();
  const nav = useNavigate();
  const loc = useLocation();
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [ident, setIdent] = useState('');
  const [username, setUsername] = useState('');
  const [pw, setPw] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const login = mode === 'login';
  const goTo = (loc.state as { from?: string } | null)?.from || '/';

  if (me) return <Navigate to={goTo} replace />;

  const identErr = tried && !ident.trim() ? (login ? 'Enter your email, username or phone number.' : 'Enter your email address.') : '';
  const userErr = tried && !login && !username.trim() ? 'Pick a username.' : '';
  const pwErr = tried && (login ? !pw : pw.length < 8) ? (login ? 'Enter your password.' : 'Use at least 8 characters.') : '';

  async function submit(e: FormEvent) {
    e.preventDefault();
    setTried(true);
    setError('');
    if (!ident.trim() || (login ? !pw : pw.length < 8) || (!login && !username.trim())) return;
    setBusy(true);
    try {
      if (login) await store.signIn(ident, pw);
      else await store.signUp(ident, pw, username);
      await refreshMe();
      notify(login ? 'Welcome back!' : 'You’re in!', login ? 'See what your friends are playing' : 'Let’s find your people', '#C8F45A');
      nav(goTo, { replace: true });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function forgot() {
    setError('');
    if (!ident.trim()) {
      setNote('Type your email, username or phone above, then tap Forgot password again.');
      return;
    }
    setNote(await store.resetPassword(ident));
  }

  async function provider(p: 'google' | 'apple') {
    setError('');
    try {
      await store.signInWithProvider(p);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <div className="auth-frame">
    <aside className="auth-hero" aria-hidden="true">
      <LogoMark size={200} />
      <div style={{ color: '#fff' }}><Wordmark height={64} /></div>
      <p>Share your music taste. See what your friends are playing. Tied together by the songs you love.</p>
    </aside>
    <div className="shell">
      <Deco kind="login" />
      <main className="scroll enter" style={{ padding: 'max(24px, env(safe-area-inset-top)) 24px 20px', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div>
          <div style={{ color: 'var(--text)', padding: '8px 0 4px' }}><Wordmark height={44} /></div>
          <h1 className="display" style={{ margin: '6px 0 4px', fontSize: 26 }}>{login ? 'Welcome back' : 'Create your account'}</h1>
          <p className="muted" style={{ margin: 0, fontSize: 15 }}>{login ? 'Log in to see what your friends are playing.' : 'Share your taste in under a minute.'}</p>
          {store.mode === 'demo' && (
            <p style={{ margin: '10px 0 0', fontSize: 13, padding: '8px 12px', borderRadius: 12, background: 'var(--surface)' }}>
              Demo mode: accounts are saved on this device only.
            </p>
          )}
        </div>

        <form onSubmit={submit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <label className="label" htmlFor="ident">{login ? 'Email, username or phone' : 'Email'}</label>
            <input id="ident" className="field" value={ident} onChange={(e) => { setIdent(e.target.value); setNote(''); }} autoComplete={login ? 'username' : 'email'} inputMode={login ? 'text' : 'email'} placeholder={login ? 'you@email.com, @username or +66…' : 'you@email.com'} aria-invalid={!!identErr} aria-describedby="ident-err" />
            {identErr && <div id="ident-err" className="error">{identErr}</div>}
          </div>
          {!login && (
            <div>
              <label className="label" htmlFor="username">Username</label>
              <input id="username" className="field" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="nickname" placeholder="jules.wav" aria-invalid={!!userErr} aria-describedby="user-err" />
              {userErr && <div id="user-err" className="error">{userErr}</div>}
            </div>
          )}
          <div>
            <label className="label" htmlFor="pw">Password</label>
            <div style={{ position: 'relative' }}>
              <input id="pw" className="field" type={showPw ? 'text' : 'password'} value={pw} onChange={(e) => setPw(e.target.value)} autoComplete={login ? 'current-password' : 'new-password'} placeholder={login ? 'Your password' : 'At least 8 characters'} aria-invalid={!!pwErr} aria-describedby="pw-err" style={{ paddingRight: 52 }} />
              <button type="button" className="icon-btn" aria-label={showPw ? 'Hide password' : 'Show password'} aria-pressed={showPw} onClick={() => setShowPw(!showPw)} style={{ position: 'absolute', right: 3, top: 3, color: 'var(--muted)' }}>
                <Icon name={showPw ? 'eyeOff' : 'eye'} size={22} />
              </button>
            </div>
            {pwErr && <div id="pw-err" className="error">{pwErr}</div>}
            {login && (
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button type="button" onClick={forgot} style={{ minHeight: 44, border: 0, background: 'transparent', color: 'var(--accent-ink)', fontWeight: 700, fontSize: 14, padding: '0 2px' }}>
                  Forgot password?
                </button>
              </div>
            )}
            {note && <div role="status" className="muted" style={{ fontSize: 13 }}>{note}</div>}
          </div>
          {error && <div role="alert" className="error" style={{ marginTop: 0 }}>{error}</div>}
          <button type="submit" className="pop lime big block" disabled={busy} aria-busy={busy}>
            {busy && <Eq />}
            {busy ? (login ? 'Logging in…' : 'Creating account…') : login ? 'Log In' : 'Sign Up'}
          </button>
        </form>

        <div className="muted" style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 13, fontWeight: 600 }}>
          <span aria-hidden="true" style={{ flex: 1, height: 1, background: 'var(--line)' }} />or<span aria-hidden="true" style={{ flex: 1, height: 1, background: 'var(--line)' }} />
        </div>
        <button className="pop plain block" onClick={() => provider('google')} style={{ minHeight: 50 }}>
          <span aria-hidden="true" style={{ width: 26, height: 26, borderRadius: '50%', border: '1.5px solid var(--line)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 14 }}>G</span>
          Continue with Google
        </button>
        <button className="pop inverse block" onClick={() => provider('apple')} style={{ minHeight: 50 }}>
          Continue with Apple
        </button>

        <p style={{ margin: 0, textAlign: 'center', fontSize: 15 }}>
          {login ? 'Don’t have an account?' : 'Already have an account?'}{' '}
          <button onClick={() => { setMode(login ? 'signup' : 'login'); setTried(false); setError(''); setNote(''); }} style={{ minHeight: 44, border: 0, background: 'transparent', color: 'var(--accent-ink)', fontWeight: 700, textDecoration: 'underline', padding: '0 4px' }}>
            {login ? 'Sign up' : 'Log in'}
          </button>
        </p>
        <p className="muted" style={{ margin: 'auto 0 0', textAlign: 'center', fontSize: 12, lineHeight: '17px' }}>
          By continuing, you agree to our <a href="/legal#terms" style={{ color: 'var(--text)', fontWeight: 600, textDecoration: 'underline' }}>Terms</a> &amp;{' '}
          <a href="/legal#privacy" style={{ color: 'var(--text)', fontWeight: 600, textDecoration: 'underline' }}>Privacy Policy</a>.
        </p>
      </main>
    </div>
    </div>
  );
}
