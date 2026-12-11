import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import type { Comment, Post } from '../lib/types';
import { store } from '../lib/store';
import { timeAgo } from '../lib/util';
import { useApp } from '../context';
import { Avatar, Icon, PlayButton, SongArt } from './ui';

export function PostCard({ post, onChange }: { post: Post; onChange?: (p: Post) => void }) {
  const { notify } = useApp();
  const [p, setP] = useState(post);
  const [beat, setBeat] = useState<'like' | 'save' | null>(null);
  const [comments, setComments] = useState(false);
  useEffect(() => setP(post), [post]);

  const update = (next: Post) => {
    setP(next);
    onChange?.(next);
  };

  async function like() {
    const on = !p.likedByMe;
    update({ ...p, likedByMe: on, likeCount: p.likeCount + (on ? 1 : -1) });
    setBeat(on ? 'like' : null);
    try {
      await store.like(p.id, on);
      if (on) notify('Added to your likes', `${p.song.title} · ${p.song.artist}`, '#FF6FA8');
    } catch (e) {
      update(p);
      notify('Couldn’t like that', (e as Error).message, '#FF8A3D');
    }
  }

  async function save() {
    const on = !p.savedByMe;
    update({ ...p, savedByMe: on });
    setBeat(on ? 'save' : null);
    try {
      await store.save(p.id, on);
      if (on) notify('Saved to your crate', p.song.title, '#C8F45A');
    } catch (e) {
      update(p);
      notify('Couldn’t save that', (e as Error).message, '#FF8A3D');
    }
  }

  return (
    <article style={{ padding: '14px 0 18px', borderBottom: '1px solid var(--surface2)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '0 16px 12px' }}>
        <Link to={`/u/${p.author.username}`} aria-label={`${p.author.username}’s profile`}>
          <Avatar p={p.author} size={36} />
        </Link>
        <div style={{ flex: 1, minWidth: 0 }}>
          <Link to={`/u/${p.author.username}`} style={{ color: 'var(--text)', fontWeight: 600, fontSize: 14 }}>
            {p.author.username}
          </Link>
          <div className="muted" style={{ fontSize: 12 }}>{timeAgo(p.createdAt)} ago</div>
        </div>
        {p.tag && <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--ink)', background: 'var(--lime)', borderRadius: 999, padding: '4px 10px' }}>{p.tag}</span>}
      </div>

      {p.imageUrl ? (
        <div style={{ margin: '0 16px', borderRadius: 16, overflow: 'hidden', background: 'var(--surface)', border: '2px solid var(--text)' }}>
          <img src={p.imageUrl} alt={`${p.author.username}’s post with ${p.song.title} by ${p.song.artist}`} style={{ width: '100%', aspectRatio: '358 / 440', objectFit: 'cover', display: 'block' }} loading="lazy" />
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: 10, borderTop: '2px solid var(--text)', background: 'var(--bg)' }}>
            <SongArt song={p.song} size={40} radius={8} />
            <div style={{ flex: 1, minWidth: 0, fontSize: 14 }}>
              <div style={{ fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.song.title}</div>
              <div className="muted" style={{ fontSize: 12 }}>{p.song.artist}</div>
            </div>
            <PlayButton song={p.song} size={40} onNoPreview={() => notify('No preview for this song', 'Open it in your music app instead', '#B49CFF')} />
          </div>
        </div>
      ) : (
        <div style={{ margin: '0 16px', aspectRatio: '1 / 1', borderRadius: 16, background: p.song.color || 'var(--lime)', position: 'relative', overflow: 'hidden', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', padding: '20px 88px 20px 20px' }}>
          {p.song.artwork ? (
            <img src={p.song.artwork} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} loading="lazy" />
          ) : (
            <>
              <span aria-hidden="true" style={{ position: 'absolute', top: -60, right: -60, width: 220, height: 220, borderRadius: '50%', background: 'var(--bg)', opacity: 0.9 }} />
              <span aria-hidden="true" style={{ position: 'absolute', top: 10, right: 10, width: 80, height: 80, borderRadius: '50%', border: `18px solid ${p.song.color}`, opacity: 0.6 }} />
            </>
          )}
          <div style={{ position: 'relative', padding: p.song.artwork ? '10px 12px' : 0, borderRadius: 12, background: p.song.artwork ? 'var(--bg)' : 'transparent', color: p.song.artwork ? 'var(--text)' : 'var(--ink)', alignSelf: 'flex-start', maxWidth: '100%' }}>
            <div className="display" style={{ fontSize: p.song.artwork ? 20 : 34, lineHeight: 1.05, fontWeight: 700 }}>{p.song.title}</div>
            <div style={{ fontSize: 15, fontWeight: 600, marginTop: 4 }}>{p.song.artist}</div>
          </div>
          <div style={{ position: 'absolute', right: 16, bottom: 16 }}>
            <PlayButton song={p.song} size={56} onNoPreview={() => notify('No preview for this song', 'Open it in your music app instead', '#B49CFF')} />
          </div>
        </div>
      )}

      <div style={{ display: 'flex', alignItems: 'center', gap: 2, padding: '8px 8px 0' }}>
        <button className="icon-btn squish" aria-label="Like" aria-pressed={p.likedByMe} onClick={like} style={{ color: p.likedByMe ? '#FF6FA8' : 'var(--text)' }}>
          <Icon name="heart" size={26} fill={p.likedByMe ? 'currentColor' : 'none'} className={beat === 'like' ? 'beat' : ''} />
        </button>
        <button className="icon-btn squish" aria-label="Comments" onClick={() => setComments(true)}>
          <Icon name="chat" size={25} />
        </button>
        <Link className="icon-btn squish" to={`/messages?share=${encodeURIComponent(JSON.stringify(p.song))}`} aria-label="Send to a friend">
          <Icon name="send" />
        </Link>
        <span style={{ flex: 1 }} />
        <button className="icon-btn squish" aria-label="Save" aria-pressed={p.savedByMe} onClick={save}>
          <Icon name="bookmark" fill={p.savedByMe ? 'currentColor' : 'none'} className={beat === 'save' ? 'beat' : ''} />
        </button>
      </div>
      <div style={{ padding: '0 16px', fontSize: 14, lineHeight: '20px' }}>
        <div style={{ fontWeight: 600 }}>{p.likeCount.toLocaleString()} {p.likeCount === 1 ? 'like' : 'likes'}</div>
        {p.caption && (
          <p style={{ margin: '4px 0 0' }}>
            <strong>{p.author.username}</strong> {p.caption}
          </p>
        )}
        <button className="muted" onClick={() => setComments(true)} style={{ border: 0, background: 'transparent', padding: '6px 0', fontSize: 14 }}>
          {p.commentCount ? `View all ${p.commentCount} comments` : 'Add a comment'}
        </button>
      </div>
      {comments && <CommentsSheet post={p} onClose={(count) => { setComments(false); if (count !== p.commentCount) update({ ...p, commentCount: count }); }} />}
    </article>
  );
}

export function CommentsSheet({ post, onClose }: { post: Post; onClose: (count: number) => void }) {
  const { notify } = useApp();
  const [list, setList] = useState<Comment[] | null>(null);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    store.comments(post.id).then(setList).catch(() => setList([]));
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose(list?.length ?? post.commentCount);
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [post.id]);

  async function send(e: FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    if (!text || busy) return;
    setBusy(true);
    try {
      await store.addComment(post.id, text);
      setList(await store.comments(post.id));
      setDraft('');
      notify('Comment posted', 'on ' + post.song.title, '#C8F45A');
    } catch (err) {
      notify('Couldn’t post that', (err as Error).message, '#FF8A3D');
    } finally {
      setBusy(false);
    }
  }

  const close = () => onClose(list?.length ?? post.commentCount);
  return (
    <div className="sheet-back" onClick={close}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={`Comments on ${post.song.title}`} onClick={(e) => e.stopPropagation()}>
        <header>
          <h2>Comments</h2>
          <button className="icon-btn" aria-label="Close comments" onClick={close}>
            <Icon name="close" size={20} />
          </button>
        </header>
        <div className="scroll" style={{ padding: '10px 16px', display: 'flex', flexDirection: 'column', gap: 14, minHeight: 160 }}>
          {list === null && [0, 1, 2].map((i) => <div key={i} className="skel" style={{ height: 36 }} />)}
          {list?.length === 0 && <p className="muted" style={{ margin: '20px 0', textAlign: 'center' }}>No comments yet. Say something nice.</p>}
          {list?.map((c) => (
            <div key={c.id} className="bubble" style={{ display: 'flex', gap: 10 }}>
              <Avatar p={c.author} size={32} />
              <div style={{ fontSize: 14, lineHeight: '20px' }}>
                <strong>{c.author.username}</strong> <span className="muted" style={{ fontSize: 12 }}>{timeAgo(c.createdAt)}</span>
                <div>{c.text}</div>
              </div>
            </div>
          ))}
        </div>
        <form onSubmit={send} style={{ display: 'flex', gap: 8, padding: '12px 16px max(16px, env(safe-area-inset-bottom))', borderTop: '1px solid var(--line)' }}>
          <label className="sr-only" htmlFor="comment-box">Add a comment</label>
          <input id="comment-box" className="field" style={{ height: 44, borderRadius: 22 }} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Add a comment…" maxLength={500} autoFocus />
          <button className="pop lime" disabled={!draft.trim() || busy} style={{ borderRadius: 22 }}>Post</button>
        </form>
      </div>
    </div>
  );
}
