import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Notif, Post, Profile, Song } from '../lib/types';
import { store } from '../lib/store';
import { timeAgo } from '../lib/util';
import { useApp } from '../context';
import { currentlyPlaying, spotifyConnected } from '../lib/spotify';
import { Avatar, Deco, Icon, TabBar } from '../components/ui';
import { PostCard } from '../components/PostCard';
import { SongPicker } from '../components/SongPicker';

export default function Feed() {
  const { me, notify, refreshMe } = useApp();
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [friends, setFriends] = useState<Profile[]>([]);
  const [notifs, setNotifs] = useState<Notif[]>([]);
  const [panel, setPanel] = useState(false);
  const [seen, setSeen] = useState(() => localStorage.getItem('loots-notifs-seen') || '');
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const [p, f, n] = await Promise.all([store.feed(), store.friendsNowPlaying(), store.notifications()]);
      setPosts(p);
      setFriends(f);
      setNotifs(n);
    } catch (e) {
      setError((e as Error).message);
      setPosts([]);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Share what you're playing on Spotify as your note.
  useEffect(() => {
    if (!spotifyConnected()) return;
    currentlyPlaying()
      .then(async (s) => {
        if (s && s.id !== me?.nowPlaying?.id) {
          await store.setNowPlaying(s);
          refreshMe();
        }
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const unread = notifs.filter((n) => n.createdAt > seen).length;

  function openPanel() {
    setPanel(!panel);
    const latest = notifs[0]?.createdAt || new Date().toISOString();
    localStorage.setItem('loots-notifs-seen', latest);
    setSeen(latest);
  }

  async function setNote(s: Song | null) {
    setPicking(false);
    await store.setNowPlaying(s);
    await refreshMe();
    notify(s ? 'Your note is live' : 'Note cleared', s ? `${s.title} · ${s.artist}` : undefined, '#C8F45A');
  }

  return (
    <div className="shell">
      <Deco kind="home" />
      <header className="topbar" style={{ justifyContent: 'space-between', zIndex: 3 }}>
        <h1 className="logo" style={{ fontFamily: "'Rubik Vinyl', sans-serif", fontWeight: 400, fontSize: 30, display: 'flex', alignItems: 'center', gap: 6 }}>
          LOOTS<span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: '50%', background: 'var(--lime)', border: '2px solid var(--text)' }} />
        </h1>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <Link to="/new" className="pop lime" aria-label="New post" style={{ padding: '0 14px 0 10px', fontFamily: "'Space Grotesk', sans-serif", fontSize: 16 }}>
            <Icon name="plus" size={20} width={3} />
            Drop
          </Link>
          <button className="pop pink" aria-label={unread ? `Notifications, ${unread} new` : 'Notifications'} aria-expanded={panel} onClick={openPanel} style={{ width: 44, padding: 0, position: 'relative' }}>
            <Icon name="bell" size={22} width={2.2} />
            {unread > 0 && (
              <span aria-hidden="true" style={{ position: 'absolute', top: -9, right: -9, minWidth: 22, height: 22, borderRadius: 11, background: 'var(--text)', color: 'var(--bg)', fontSize: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', border: '2px solid var(--bg)', padding: '0 4px' }}>
                {unread > 9 ? '9+' : unread}
              </span>
            )}
          </button>
        </div>
        {panel && (
          <div role="dialog" aria-label="Notifications" className="page" style={{ position: 'absolute', top: 64, right: 16, width: 'min(330px, calc(100% - 32px))', maxHeight: 420, overflowY: 'auto', borderRadius: 18, background: 'var(--bg)', border: '2px solid var(--text)', boxShadow: '5px 5px 0 var(--text)', padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0 4px' }}>
              <h2 className="display" style={{ margin: 0, fontSize: 18 }}>What’s new</h2>
              <button className="icon-btn" aria-label="Close notifications" onClick={() => setPanel(false)}>
                <Icon name="close" size={18} />
              </button>
            </div>
            {notifs.length === 0 && <p className="muted" style={{ margin: 8, fontSize: 14 }}>Nothing yet. Drop a song and your friends’ reactions show up here.</p>}
            {notifs.map((n) => (
              <Link key={n.id} to={n.kind === 'message' ? `/messages/${n.actor.username}` : `/u/${n.actor.username}`} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: 8, borderRadius: 12, background: 'var(--surface)', color: 'var(--text)' }}>
                <Avatar p={n.actor} size={36} />
                <span style={{ flex: 1, fontSize: 14, lineHeight: '19px' }}>
                  <strong>{n.actor.username}</strong> {n.text} <span className="muted">{timeAgo(n.createdAt)}</span>
                </span>
              </Link>
            ))}
          </div>
        )}
      </header>

      <div className="scroll">
        <section aria-label="What friends are playing" style={{ display: 'flex', gap: 14, padding: '6px 16px 16px', overflowX: 'auto', borderBottom: '1px solid var(--surface2)', scrollbarWidth: 'none' }}>
          {me && <NoteBubble p={me} label="Your note" mine onClick={() => setPicking(true)} />}
          {friends.map((f) => (
            <NoteBubble key={f.id} p={f} label={f.username} to={`/u/${f.username}`} />
          ))}
        </section>

        {error && (
          <div role="alert" style={{ margin: 16, padding: 14, borderRadius: 14, background: 'var(--surface)' }}>
            <p style={{ margin: '0 0 10px' }}>We couldn’t load your feed. {error}</p>
            <button className="pop plain" onClick={load}>Try again</button>
          </div>
        )}

        {posts === null ? (
          <div aria-busy="true" aria-label="Loading your feed" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: 22 }}>
            {[0, 1].map((i) => (
              <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                  <div className="skel" style={{ width: 36, height: 36, borderRadius: '50%' }} />
                  <div className="skel" style={{ width: 140, height: 14 }} />
                </div>
                <div className="skel" style={{ aspectRatio: '1 / 1', borderRadius: 16 }} />
                <div className="skel" style={{ width: '60%', height: 14 }} />
              </div>
            ))}
          </div>
        ) : posts.length === 0 && !error ? (
          <div className="page" style={{ padding: '48px 24px', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
            <h2 className="display" style={{ margin: 0 }}>Your feed is quiet</h2>
            <p className="muted" style={{ margin: 0 }}>Follow people with your taste, or drop the song you can’t stop playing.</p>
            <div style={{ display: 'flex', gap: 10 }}>
              <Link to="/explore" className="pop plain">Find people</Link>
              <Link to="/new" className="pop lime">Drop a song</Link>
            </div>
          </div>
        ) : (
          <div className="enter">
            {posts.map((p) => (
              <PostCard key={p.id} post={p} />
            ))}
          </div>
        )}
        <div style={{ height: 12 }} />
      </div>
      <TabBar />
      {picking && (
        <SongPicker
          title="What are you playing?"
          onPick={setNote}
          onClose={() => setPicking(false)}
        />
      )}
      {picking && me?.nowPlaying && (
        <button className="pop plain" onClick={() => setNote(null)} style={{ position: 'fixed', zIndex: 60, bottom: 24, left: '50%', transform: 'translateX(-50%)' }}>
          Clear my note
        </button>
      )}
    </div>
  );
}

function NoteBubble({ p, label, mine, onClick, to }: { p: Profile; label: string; mine?: boolean; onClick?: () => void; to?: string }) {
  const inner = (
    <>
      <span style={{ position: 'relative', paddingTop: 30, display: 'block' }}>
        <span style={{ position: 'absolute', top: 0, left: '50%', transform: 'translateX(-50%)', width: 86, background: 'var(--surface2)', borderRadius: 12, padding: '4px 6px', fontSize: 10, lineHeight: '12px', textAlign: 'center', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: 'var(--text)' }}>
          {p.nowPlaying ? p.nowPlaying.title : mine ? 'Share a song' : ''}
        </span>
        <span style={{ width: 60, height: 60, borderRadius: '50%', border: `2px solid ${p.nowPlaying ? 'var(--lime)' : 'var(--line)'}`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          {mine && !p.nowPlaying ? (
            <span className="avatar" style={{ width: 50, height: 50, background: 'var(--lime)', fontSize: 24 }}>+</span>
          ) : (
            <Avatar p={p} size={50} />
          )}
        </span>
      </span>
      <span className="muted" style={{ fontSize: 12, maxWidth: 72, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label}</span>
    </>
  );
  const style = { width: 72, flexShrink: 0, display: 'flex', flexDirection: 'column' as const, alignItems: 'center', gap: 6, border: 0, background: 'transparent', padding: 0, color: 'var(--text)' };
  return to ? (
    <Link to={to} className="squish" style={style} aria-label={`${p.username} is playing ${p.nowPlaying?.title ?? 'nothing right now'}`}>{inner}</Link>
  ) : (
    <button className="squish" style={style} onClick={onClick} aria-label={p.nowPlaying ? `Your note: ${p.nowPlaying.title}. Change it` : 'Share what you’re playing'}>{inner}</button>
  );
}
