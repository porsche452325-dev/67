import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import type { ProfileWithFollow, Song, Thread } from '../lib/types';
import { store } from '../lib/store';
import { timeAgo } from '../lib/util';
import { useApp } from '../context';
import { Avatar, Deco, Icon, SongArt, TabBar } from '../components/ui';

function parseShare(raw: string | null): Song | null {
  if (!raw) return null;
  try {
    const s = JSON.parse(raw) as Song;
    return s && typeof s.title === 'string' && typeof s.artist === 'string' ? s : null;
  } catch {
    return null;
  }
}

export default function Inbox() {
  const { me, notify } = useApp();
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const share = useMemo(() => parseShare(params.get('share')), [params]);
  const [threads, setThreads] = useState<Thread[] | null>(null);
  const [people, setPeople] = useState<ProfileWithFollow[]>([]);
  const [q, setQ] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    store.threads().then(setThreads).catch((e) => { setError((e as Error).message); setThreads([]); });
    const off = store.subscribeMessages(() => store.threads().then(setThreads).catch(() => {}));
    return off;
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => store.searchProfiles(q).then(setPeople).catch(() => {}), q ? 250 : 0);
    return () => window.clearTimeout(t);
  }, [q]);

  async function sendTo(username: string, id: string) {
    if (!share) return;
    try {
      await store.sendMessage(id, { song: share });
      notify(`Sent to ${username}`, `${share.title} · ${share.artist}`, '#7CC4FF');
      nav(`/messages/${username}`);
    } catch (e) {
      notify('Couldn’t send', (e as Error).message, '#FF8A3D');
    }
  }

  const list = (threads ?? []).filter((t) => !q || t.other.username.includes(q.toLowerCase()) || t.other.displayName.toLowerCase().includes(q.toLowerCase()));
  const newPeople = people.filter((p) => !(threads ?? []).some((t) => t.other.id === p.id)).slice(0, share || q ? 8 : 0);

  return (
    <div className="shell">
      <Deco kind="chat" />
      <header style={{ padding: 'max(14px, env(safe-area-inset-top)) 16px 8px', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h1 className="display" style={{ margin: 0, fontSize: 28 }}>{share ? 'Send to…' : 'Messages'}</h1>
        {share && (
          <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 10 }}>
            <SongArt song={share} size={44} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{share.title}</div>
              <div className="muted" style={{ fontSize: 13 }}>{share.artist}</div>
            </div>
            <button className="icon-btn squish" aria-label="Cancel sharing" onClick={() => setParams({})}>
              <Icon name="close" size={20} />
            </button>
          </div>
        )}
        <label className="sr-only" htmlFor="inbox-q">Search people</label>
        <input id="inbox-q" className="field" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search people" autoComplete="off" />
      </header>
      <div className="scroll" style={{ padding: '4px 16px 24px' }}>
        {error && <p className="error" role="alert">{error}</p>}
        {threads === null ? (
          <div aria-busy="true" aria-label="Loading messages" style={{ display: 'flex', flexDirection: 'column', gap: 16, marginTop: 8 }}>
            {[0, 1, 2, 3].map((i) => (
              <div key={i} style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                <div className="skel" style={{ width: 52, height: 52, borderRadius: 999 }} />
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div className="skel" style={{ width: '50%', height: 14 }} />
                  <div className="skel" style={{ width: '75%', height: 12 }} />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="enter" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {list.length === 0 && newPeople.length === 0 && (
              <div style={{ textAlign: 'center', padding: '40px 12px' }}>
                <p style={{ fontWeight: 700, fontSize: 18, margin: '0 0 6px' }}>No chats yet</p>
                <p className="muted" style={{ margin: 0 }}>Search for someone above, or send a song from any post.</p>
              </div>
            )}
            {list.map((t) => {
              const mine = t.last.fromId === me?.id;
              const empty = !t.last.createdAt;
              const preview = empty ? 'Say hi' : t.last.song ? `${mine ? 'You sent' : 'Sent'} ♪ ${t.last.song.title}` : `${mine ? 'You: ' : ''}${t.last.text ?? ''}`;
              const body = (
                <>
                  <Avatar p={t.other} size={52} />
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ display: 'block', fontWeight: 600 }}>{t.other.username}</span>
                    <span className="muted" style={{ display: 'block', fontSize: 14, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {empty ? preview : `${preview} · ${timeAgo(t.last.createdAt)}`}
                    </span>
                  </span>
                  {share ? <span className="pop lime" style={{ minHeight: 36 }}>Send</span> : <Icon name="chevron" size={18} />}
                </>
              );
              const style = { display: 'flex', alignItems: 'center', gap: 12, padding: '10px 4px', color: 'var(--text)', border: 0, background: 'transparent', textAlign: 'left' as const, width: '100%' };
              return share ? (
                <button key={t.other.id} className="squish" style={style} onClick={() => sendTo(t.other.username, t.other.id)}>{body}</button>
              ) : (
                <Link key={t.other.id} className="squish" style={style} to={`/messages/${t.other.username}`}>{body}</Link>
              );
            })}
            {newPeople.length > 0 && <h2 style={{ fontSize: 15, margin: '18px 4px 4px' }} className="muted">{share ? 'More people' : 'Start a chat'}</h2>}
            {newPeople.map((p) => (
              <button key={p.id} className="squish" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 4px', border: 0, background: 'transparent', textAlign: 'left', width: '100%', color: 'var(--text)' }}
                onClick={() => (share ? sendTo(p.username, p.id) : nav(`/messages/${p.username}`))}>
                <Avatar p={p} size={52} />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'block', fontWeight: 600 }}>{p.username}</span>
                  <span className="muted" style={{ display: 'block', fontSize: 14 }}>{p.displayName}</span>
                </span>
                {share ? <span className="pop lime" style={{ minHeight: 36 }}>Send</span> : <Icon name="chevron" size={18} />}
              </button>
            ))}
          </div>
        )}
      </div>
      <TabBar />
    </div>
  );
}
