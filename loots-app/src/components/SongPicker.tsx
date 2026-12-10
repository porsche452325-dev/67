import { useEffect, useRef, useState } from 'react';
import type { Song } from '../lib/types';
import { searchSongs } from '../lib/music';
import { recentlyPlayed, spotifyConnected } from '../lib/spotify';
import { Eq, Icon, PlayButton, SongArt } from './ui';

export function SongPicker({ title = 'Pick a song', onPick, onClose }: { title?: string; onPick: (s: Song) => void; onClose: () => void }) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState<Song[]>([]);
  const [recent, setRecent] = useState<Song[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const ctrl = useRef<AbortController | null>(null);

  useEffect(() => {
    if (spotifyConnected()) recentlyPlayed().then((r) => setRecent(dedupe(r).slice(0, 8))).catch(() => {});
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);

  useEffect(() => {
    if (!q.trim()) {
      setResults([]);
      setBusy(false);
      return;
    }
    setBusy(true);
    setError('');
    const t = window.setTimeout(async () => {
      ctrl.current?.abort();
      ctrl.current = new AbortController();
      try {
        setResults(await searchSongs(q, ctrl.current.signal));
      } catch (e) {
        if ((e as Error).name !== 'AbortError') setError('Song search isn’t working right now. Check your connection and try again.');
      } finally {
        setBusy(false);
      }
    }, 350);
    return () => window.clearTimeout(t);
  }, [q]);

  const row = (s: Song) => (
    <div key={s.id} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
      <button onClick={() => onPick(s)} style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 12, border: 0, background: 'transparent', textAlign: 'left', padding: '4px 0' }}>
        <SongArt song={s} size={52} />
        <span style={{ minWidth: 0 }}>
          <span style={{ display: 'block', fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{s.title}</span>
          <span className="muted" style={{ display: 'block', fontSize: 13, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{s.artist}</span>
        </span>
      </button>
      {s.previewUrl && <PlayButton song={s} size={40} />}
    </div>
  );

  return (
    <div className="sheet-back" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()} style={{ height: '80vh' }}>
        <header>
          <h2>{title}</h2>
          <button className="icon-btn" aria-label="Close" onClick={onClose}>
            <Icon name="close" size={20} />
          </button>
        </header>
        <div style={{ padding: '12px 16px 4px', position: 'relative' }}>
          <label className="sr-only" htmlFor="song-q">Search songs or artists</label>
          <input id="song-q" className="field" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search songs or artists" autoFocus autoComplete="off" />
          {busy && (
            <span role="status" aria-label="Searching" style={{ position: 'absolute', right: 30, top: 29 }}>
              <Eq color="var(--accent-ink)" />
            </span>
          )}
        </div>
        <div className="scroll" style={{ padding: '8px 16px 20px', display: 'flex', flexDirection: 'column', gap: 10 }}>
          {error && <p className="error">{error}</p>}
          {!q && recent.length > 0 && (
            <>
              <h3 style={{ margin: '4px 0', fontSize: 14 }}>Recently played on Spotify</h3>
              {recent.map(row)}
            </>
          )}
          {!q && !recent.length && <p className="muted" style={{ fontSize: 14 }}>Search any song. Previews play for 30 seconds where available.</p>}
          {results.map(row)}
          {q && !busy && !results.length && !error && <p className="muted" style={{ textAlign: 'center' }}>No songs found for “{q}”.</p>}
          <p className="muted" style={{ fontSize: 11, marginTop: 'auto' }}>Song search and previews provided by Apple.</p>
        </div>
      </div>
    </div>
  );
}

function dedupe(list: Song[]) {
  const seen = new Set<string>();
  return list.filter((s) => (seen.has(s.id) ? false : (seen.add(s.id), true)));
}
