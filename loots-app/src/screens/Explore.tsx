import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Post, ProfileWithFollow, Song } from '../lib/types';
import { store } from '../lib/store';
import { searchSongs } from '../lib/music';
import { useApp } from '../context';
import { Avatar, Deco, Eq, Icon, PlayButton, SongArt, TabBar } from '../components/ui';

type Tab = 'all' | 'songs' | 'people';

export default function Explore() {
  const { notify } = useApp();
  const [tab, setTab] = useState<Tab>('all');
  const [q, setQ] = useState('');
  const [people, setPeople] = useState<ProfileWithFollow[] | null>(null);
  const [feed, setFeed] = useState<Post[]>([]);
  const [songs, setSongs] = useState<Song[]>([]);
  const [busy, setBusy] = useState(false);
  const ctrl = useRef<AbortController | null>(null);

  useEffect(() => {
    store.feed().then(setFeed).catch(() => {});
  }, []);

  useEffect(() => {
    setBusy(true);
    const t = window.setTimeout(async () => {
      ctrl.current?.abort();
      ctrl.current = new AbortController();
      try {
        const [p, s] = await Promise.all([store.searchProfiles(q), q.trim() ? searchSongs(q, ctrl.current.signal) : Promise.resolve([])]);
        setPeople(p);
        setSongs(s);
      } catch (e) {
        if ((e as Error).name !== 'AbortError') setPeople((x) => x ?? []);
      } finally {
        setBusy(false);
      }
    }, q ? 350 : 0);
    return () => window.clearTimeout(t);
  }, [q]);

  // Songs your network is dropping, most-posted first.
  const trending = useMemo(() => {
    const m = new Map<string, { song: Song; n: number }>();
    feed.forEach((p) => {
      const k = (p.song.title + p.song.artist).toLowerCase();
      const cur = m.get(k);
      m.set(k, { song: p.song, n: (cur?.n ?? 0) + 1 });
    });
    return [...m.values()].sort((a, b) => b.n - a.n).slice(0, 6);
  }, [feed]);

  async function toggleFollow(p: ProfileWithFollow) {
    const on = !p.following;
    setPeople((list) => list?.map((x) => (x.id === p.id ? { ...x, following: on } : x)) ?? null);
    try {
      await store.follow(p.id, on);
      if (on) notify(`You’re following ${p.username}`, p.match ? `${p.match}% taste match` : undefined, p.color);
    } catch (e) {
      setPeople((list) => list?.map((x) => (x.id === p.id ? { ...x, following: !on } : x)) ?? null);
      notify('Couldn’t follow', (e as Error).message, '#FF8A3D');
    }
  }

  const showSongs = tab !== 'people';
  const showPeople = tab !== 'songs';
  const songList = q.trim() ? songs.map((s) => ({ song: s, n: 0 })) : trending;

  return (
    <div className="shell">
      <Deco kind="explore" />
      <header style={{ padding: 'max(14px, env(safe-area-inset-top)) 16px 8px', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h1 className="display" style={{ margin: 0, fontSize: 28 }}>Explore</h1>
        <div style={{ position: 'relative' }}>
          <span style={{ position: 'absolute', left: 14, top: 15, color: 'var(--muted)' }}>
            <Icon name="search" size={18} width={2} />
          </span>
          <label className="sr-only" htmlFor="explore-q">Search songs, artists and people</label>
          <input id="explore-q" className="field" style={{ paddingLeft: 40, height: 48 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search songs, artists, people" autoComplete="off" />
          {busy && q && (
            <span role="status" aria-label="Searching" style={{ position: 'absolute', right: 14, top: 16 }}>
              <Eq color="var(--accent-ink)" />
            </span>
          )}
        </div>
        <div role="tablist" aria-label="Filter" style={{ display: 'flex', gap: 8 }}>
          {(['all', 'songs', 'people'] as Tab[]).map((t) => (
            <button key={t} role="tab" aria-selected={tab === t} className="chip squish" onClick={() => setTab(t)}>
              {t === 'all' ? 'All' : t === 'songs' ? 'Songs' : 'People'}
            </button>
          ))}
        </div>
      </header>

      <div className="scroll" style={{ padding: '8px 16px 24px' }}>
        {people === null ? (
          <div aria-busy="true" aria-label="Loading Explore" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                <div className="skel" style={{ width: 52, height: 52 }} />
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div className="skel" style={{ width: '70%', height: 14 }} />
                  <div className="skel" style={{ width: '45%', height: 12 }} />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="enter" style={{ display: 'flex', flexDirection: 'column', gap: 26 }}>
            {showSongs && (
              <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <h2 style={{ margin: 0, fontSize: 18 }}>{q.trim() ? 'Songs' : 'Trending with your friends'}</h2>
                {songList.length === 0 && <p className="muted" style={{ margin: 0, fontSize: 14 }}>{q.trim() ? (busy ? 'Searching…' : 'No songs found.') : 'Search for a song to drop or send to a friend.'}</p>}
                {songList.map(({ song, n }, i) => (
                  <div key={song.id + i} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    {!q.trim() && <span className="display muted" style={{ width: 18, fontWeight: 700 }}>{i + 1}</span>}
                    <SongArt song={song} size={52} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{song.title}</div>
                      <div className="muted" style={{ fontSize: 13, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {song.artist}
                        {n > 1 ? ` · ${n} drops` : ''}
                      </div>
                    </div>
                    {song.previewUrl && <PlayButton song={song} size={40} />}
                    <Link className="icon-btn squish" aria-label={`Drop ${song.title}`} to={`/new?song=${encodeURIComponent(JSON.stringify(song))}`}>
                      <Icon name="plus" size={22} width={2.4} />
                    </Link>
                  </div>
                ))}
              </section>
            )}
            {showPeople && (
              <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <h2 style={{ margin: 0, fontSize: 18 }}>{q.trim() ? 'People' : 'People to follow'}</h2>
                {people.length === 0 && <p className="muted" style={{ margin: 0, fontSize: 14 }}>{q.trim() ? 'No one found with that name.' : 'No one else is here yet. Invite your friends!'}</p>}
                {people.map((p) => (
                  <div key={p.id} className="card" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 12 }}>
                    <Link to={`/u/${p.username}`} aria-label={`${p.username}’s profile`}>
                      <Avatar p={p} size={48} />
                    </Link>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <Link to={`/u/${p.username}`} style={{ color: 'var(--text)', fontWeight: 600 }}>{p.username}</Link>
                      {p.bio && <div className="muted" style={{ fontSize: 13, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.bio}</div>}
                      {p.match && <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--accent-ink)' }}>{p.match}% taste match</div>}
                    </div>
                    <button className={`pop ${p.following ? 'plain' : 'lime'}`} onClick={() => toggleFollow(p)} style={{ minHeight: 38, boxShadow: p.following ? 'none' : undefined }} aria-pressed={p.following}>
                      {p.following ? 'Following' : 'Follow'}
                    </button>
                  </div>
                ))}
              </section>
            )}
          </div>
        )}
      </div>
      <TabBar />
    </div>
  );
}
