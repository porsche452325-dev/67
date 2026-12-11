import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { Message, Profile } from '../lib/types';
import { store } from '../lib/store';
import { useApp } from '../context';
import { Avatar, Deco, Eq, Icon, PlayButton, SongArt } from '../components/ui';
import { SongPicker } from '../components/SongPicker';

export default function Thread() {
  const { username = '' } = useParams();
  const { me, notify } = useApp();
  const nav = useNavigate();
  const [other, setOther] = useState<Profile | null | undefined>(undefined);
  const [msgs, setMsgs] = useState<Message[] | null>(null);
  const [text, setText] = useState('');
  const [picking, setPicking] = useState(false);
  const [typing, setTyping] = useState(false);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    store.profileByUsername(username).then(async (p) => {
      if (!alive) return;
      setOther(p);
      if (p) setMsgs(await store.messages(p.id));
    });
    return () => { alive = false; };
  }, [username]);

  useEffect(() => {
    if (!other) return;
    return store.subscribeMessages((m) => {
      if (m.fromId !== other.id && m.toId !== other.id) return;
      if (m.fromId === other.id) setTyping(false);
      setMsgs((list) => (list && !list.some((x) => x.id === m.id) ? [...list, m] : list));
    });
  }, [other]);

  useEffect(() => {
    end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [msgs, typing]);

  async function send(body: { text?: string; song?: import('../lib/types').Song }) {
    if (!other) return;
    try {
      await store.sendMessage(other.id, body);
      setMsgs(await store.messages(other.id));
      if (store.mode === 'demo') {
        setTyping(true);
        window.setTimeout(() => setTyping(false), 4000);
      }
    } catch (e) {
      notify('Couldn’t send', (e as Error).message, '#FF8A3D');
    }
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const t = text.trim();
    if (!t) return;
    setText('');
    send({ text: t });
  }

  if (other === null)
    return (
      <div className="shell" style={{ alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24, textAlign: 'center' }}>
        <p style={{ fontWeight: 700, fontSize: 18 }}>We couldn’t find @{username}</p>
        <Link className="pop lime" to="/messages">Back to messages</Link>
      </div>
    );

  return (
    <div className="shell slide">
      <Deco kind="chat" />
      <header className="topbar" style={{ gap: 10 }}>
        <button className="icon-btn squish" aria-label="Back" onClick={() => nav('/messages')}>
          <Icon name="back" size={24} />
        </button>
        {other ? (
          <Link to={`/u/${other.username}`} style={{ display: 'flex', alignItems: 'center', gap: 10, color: 'var(--text)', flex: 1, minWidth: 0 }}>
            <Avatar p={other} size={38} />
            <span style={{ minWidth: 0 }}>
              <span style={{ display: 'block', fontWeight: 700 }}>{other.username}</span>
              {other.nowPlaying && (
                <span className="muted" style={{ display: 'block', fontSize: 12, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  ♪ {other.nowPlaying.title}
                </span>
              )}
            </span>
          </Link>
        ) : (
          <div className="skel" style={{ width: 140, height: 18 }} />
        )}
      </header>

      <div className="scroll" style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 8 }} aria-live="polite">
        {msgs === null && <div style={{ margin: 'auto' }}><Eq color="var(--accent-ink)" height={22} /></div>}
        {msgs && msgs.length === 0 && other && (
          <div style={{ margin: 'auto', textAlign: 'center' }}>
            <Avatar p={other} size={72} />
            <p style={{ fontWeight: 700, margin: '10px 0 4px' }}>Say hi to {other.displayName || other.username}</p>
            <p className="muted" style={{ margin: 0, fontSize: 14 }}>Send a message or a song you can’t stop playing.</p>
          </div>
        )}
        {msgs?.map((m) => {
          const mine = m.fromId === me?.id;
          return (
            <div key={m.id} className="bubble" style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '80%' }}>
              {m.song ? (
                <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 10, padding: 8, background: mine ? 'var(--lime)' : 'var(--surface)', color: mine ? '#0E0E12' : 'var(--text)' }}>
                  <SongArt song={m.song} size={52} radius={8} />
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{m.song.title}</div>
                    <div style={{ fontSize: 13, opacity: 0.75 }}>{m.song.artist}</div>
                  </div>
                  {m.song.previewUrl && <PlayButton song={m.song} size={36} />}
                </div>
              ) : (
                <div style={{ padding: '10px 14px', borderRadius: 20, background: mine ? 'var(--lime)' : 'var(--surface)', color: mine ? '#0E0E12' : 'var(--text)', border: mine ? 0 : '1px solid var(--line)', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                  {m.text}
                </div>
              )}
            </div>
          );
        })}
        {typing && (
          <div className="bubble" style={{ alignSelf: 'flex-start', padding: '12px 14px', borderRadius: 20, background: 'var(--surface)', border: '1px solid var(--line)' }} aria-label={`${other?.username} is typing`}>
            <Eq color="var(--muted)" height={12} />
          </div>
        )}
        <div ref={end} />
      </div>

      <form onSubmit={submit} style={{ display: 'flex', gap: 8, padding: '10px 12px max(10px, env(safe-area-inset-bottom))', borderTop: '1px solid var(--line)', background: 'var(--bg)', position: 'relative' }}>
        <button type="button" className="icon-btn squish" aria-label="Send a song" onClick={() => setPicking(true)} disabled={!other}>
          <Icon name="play" size={22} />
        </button>
        <label className="sr-only" htmlFor="msg">Message</label>
        <input id="msg" className="field" style={{ flex: 1, height: 44 }} value={text} onChange={(e) => setText(e.target.value)} placeholder="Message…" autoComplete="off" maxLength={2000} />
        <button type="submit" className="pop lime" aria-label="Send" disabled={!text.trim() || !other} style={{ minWidth: 48, padding: 0 }}>
          <Icon name="send" size={20} width={2.2} />
        </button>
      </form>
      {picking && (
        <SongPicker title="Send a song" onClose={() => setPicking(false)} onPick={(s) => { setPicking(false); send({ song: s }); }} />
      )}
    </div>
  );
}
