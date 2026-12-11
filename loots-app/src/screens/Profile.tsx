import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { Counts, Post, Profile } from '../lib/types';
import { store } from '../lib/store';
import { useApp } from '../context';
import { spotifyConnected, topArtists } from '../lib/spotify';
import { Avatar, Deco, Icon, PlayButton, SongArt, TabBar } from '../components/ui';
import { PostCard } from '../components/PostCard';

export default function ProfileScreen() {
  const params = useParams();
  const { me, notify } = useApp();
  const nav = useNavigate();
  const isMe = !params.username || params.username === me?.username;
  const [user, setUser] = useState<Profile | null | undefined>(undefined);
  const [counts, setCounts] = useState<Counts | null>(null);
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [following, setFollowing] = useState(false);
  const [artists, setArtists] = useState<{ name: string; image?: string }[]>([]);
  const [open, setOpen] = useState<Post | null>(null);

  useEffect(() => {
    let alive = true;
    setUser(undefined);
    setPosts(null);
    (async () => {
      const u = isMe ? me : await store.profileByUsername(params.username!);
      if (!alive) return;
      setUser(u);
      if (!u) return;
      const [c, p, f] = await Promise.all([store.counts(u.id), store.postsBy(u.id).catch(() => [] as Post[]), isMe ? Promise.resolve(false) : store.isFollowing(u.id)]);
      if (!alive) return;
      setCounts(c);
      setPosts(p);
      setFollowing(f);
    })();
    return () => { alive = false; };
  }, [isMe, me, params.username]);

  useEffect(() => {
    if (isMe && spotifyConnected()) topArtists().then(setArtists).catch(() => {});
  }, [isMe]);

  async function toggleFollow() {
    if (!user) return;
    const on = !following;
    setFollowing(on);
    setCounts((c) => (c ? { ...c, followers: c.followers + (on ? 1 : -1) } : c));
    try {
      await store.follow(user.id, on);
      if (on) notify(`You’re following ${user.username}`, undefined, user.color);
    } catch (e) {
      setFollowing(!on);
      setCounts((c) => (c ? { ...c, followers: c.followers + (on ? -1 : 1) } : c));
      notify('Couldn’t follow', (e as Error).message, '#FF8A3D');
    }
  }

  if (user === null)
    return (
      <div className="shell" style={{ alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24, textAlign: 'center' }}>
        <p style={{ fontWeight: 700, fontSize: 18 }}>This account doesn’t exist</p>
        <Link className="pop lime" to="/explore">Find people</Link>
        <TabBar />
      </div>
    );

  const hidden = !isMe && user?.isPrivate && !following;

  return (
    <div className={`shell${isMe ? '' : ' slide'}`}>
      <Deco kind="profile" />
      <header className="topbar">
        {isMe ? (
          <span className="display" style={{ fontWeight: 700, fontSize: 20 }}>{user?.username ?? ''}</span>
        ) : (
          <button className="icon-btn squish" aria-label="Back" onClick={() => (window.history.length > 1 ? nav(-1) : nav('/'))}>
            <Icon name="back" size={24} />
          </button>
        )}
        <span style={{ flex: 1 }} />
        {isMe && (
          <>
            <Link className="icon-btn squish" to="/new" aria-label="New drop"><Icon name="plus" size={24} width={2.2} /></Link>
            <Link className="icon-btn squish" to="/settings" aria-label="Settings"><Icon name="menu" size={24} /></Link>
          </>
        )}
      </header>

      <div className="scroll" style={{ padding: '4px 16px 24px' }}>
        {!user ? (
          <div aria-busy="true" style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
            <div className="skel" style={{ width: 88, height: 88, borderRadius: 999 }} />
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div className="skel" style={{ height: 16, width: '60%' }} />
              <div className="skel" style={{ height: 12, width: '80%' }} />
            </div>
          </div>
        ) : (
          <div className="enter" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <section style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
              <Avatar p={user} size={88} />
              <div style={{ flex: 1, display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', textAlign: 'center' }}>
                {(['posts', 'followers', 'following'] as const).map((k) => (
                  <div key={k}>
                    <div className="display" style={{ fontWeight: 700, fontSize: 22 }}>{counts ? counts[k] : '–'}</div>
                    <div className="muted" style={{ fontSize: 13, textTransform: 'capitalize' }}>{k}</div>
                  </div>
                ))}
              </div>
            </section>
            <section>
              <div style={{ fontWeight: 700, fontSize: 17 }}>
                {user.displayName || user.username}
                {user.isPrivate && <span className="muted" style={{ marginLeft: 6 }} aria-label="Private account"><Icon name="lock" size={14} /></span>}
              </div>
              {!isMe && <div className="muted" style={{ fontSize: 14 }}>@{user.username}</div>}
              {user.bio && <p style={{ margin: '6px 0 0', whiteSpace: 'pre-wrap' }}>{user.bio}</p>}
            </section>

            {user.nowPlaying && (
              <section className="card" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 12 }}>
                <SongArt song={user.nowPlaying} size={52} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="muted" style={{ fontSize: 12, fontWeight: 700, letterSpacing: 0.6 }}>ON REPEAT</div>
                  <div style={{ fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{user.nowPlaying.title}</div>
                  <div className="muted" style={{ fontSize: 13 }}>{user.nowPlaying.artist}</div>
                </div>
                {user.nowPlaying.previewUrl && <PlayButton song={user.nowPlaying} size={40} />}
              </section>
            )}

            {isMe ? (
              <div style={{ display: 'flex', gap: 8 }}>
                <Link className="pop plain block" to="/settings#account" style={{ flex: 1 }}>Edit profile</Link>
                <Link className="pop lime block" to="/new" style={{ flex: 1 }}>+ Drop a song</Link>
              </div>
            ) : (
              <div style={{ display: 'flex', gap: 8 }}>
                <button className={`pop block ${following ? 'plain' : 'lime'}`} style={{ flex: 1 }} onClick={toggleFollow} aria-pressed={following}>
                  {following ? 'Following' : 'Follow'}
                </button>
                <Link className="pop plain block" to={`/messages/${user.username}`} style={{ flex: 1 }}>Message</Link>
              </div>
            )}

            {artists.length > 0 && (
              <section>
                <h2 style={{ fontSize: 16, margin: '0 0 10px' }}>Your top artists this month</h2>
                <div style={{ display: 'flex', gap: 12, overflowX: 'auto', paddingBottom: 4 }}>
                  {artists.map((a, i) => (
                    <div key={a.name} style={{ width: 72, flex: 'none', textAlign: 'center' }}>
                      <div style={{ width: 72, height: 72, borderRadius: 999, background: a.image ? `center/cover url(${a.image})` : 'var(--lime)', border: '2px solid var(--text)' }} />
                      <div style={{ fontSize: 12, marginTop: 6, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{i + 1}. {a.name}</div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section>
              <h2 style={{ fontSize: 16, margin: '0 0 10px' }}>Drops</h2>
              {hidden ? (
                <div className="card" style={{ padding: 24, textAlign: 'center' }}>
                  <Icon name="lock" size={28} />
                  <p style={{ fontWeight: 700, margin: '8px 0 4px' }}>This account is private</p>
                  <p className="muted" style={{ margin: 0, fontSize: 14 }}>Follow to see their drops.</p>
                </div>
              ) : posts === null ? (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 4 }}>
                  {[0, 1, 2].map((i) => <div key={i} className="skel" style={{ aspectRatio: '4 / 5' }} />)}
                </div>
              ) : posts.length === 0 ? (
                <p className="muted" style={{ textAlign: 'center', padding: '20px 0' }}>{isMe ? 'No drops yet. Share your first song!' : 'No drops yet.'}</p>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 4 }}>
                  {posts.map((p) => (
                    <button key={p.id} className="squish" aria-label={`${p.song.title} by ${p.song.artist}`} onClick={() => setOpen(p)}
                      style={{ aspectRatio: '4 / 5', border: 0, padding: 0, borderRadius: 8, overflow: 'hidden', background: p.imageUrl ? `center/cover url(${p.imageUrl})` : p.song.artwork ? `center/cover url(${p.song.artwork})` : p.song.color || 'var(--lime)' }}>
                      {!p.imageUrl && !p.song.artwork && <span style={{ fontWeight: 700, color: '#0E0E12', padding: 6, fontSize: 13 }}>{p.song.title}</span>}
                    </button>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </div>
      {open && (
        <div className="sheet-back" onClick={() => setOpen(null)}>
          <div className="sheet" role="dialog" aria-modal="true" aria-label="Drop" onClick={(e) => e.stopPropagation()} style={{ maxHeight: '88vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button className="icon-btn" aria-label="Close" onClick={() => setOpen(null)}><Icon name="close" size={22} /></button>
            </div>
            <PostCard post={open} onChange={(np) => { setOpen(np); setPosts((l) => l?.map((x) => (x.id === np.id ? np : x)) ?? null); }} />
          </div>
        </div>
      )}
      <TabBar />
    </div>
  );
}
