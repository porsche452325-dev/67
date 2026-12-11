import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import type { Song } from '../lib/types';
import { store } from '../lib/store';
import { useApp } from '../context';
import { BACKDROPS, STICKERS, canvasToBlob, ensureFonts, loadImage, renderPost, type Backdrop, type Ink, type StickerStyle } from '../lib/render';
import { Deco, Eq, Icon, SongArt } from '../components/ui';
import { SongPicker } from '../components/SongPicker';

const VIBES = ['On repeat', 'Main character', 'Late night', 'Gym mode', 'Road trip', 'In my feels', 'Early fan'];
const W = 1080;
const H = Math.round((W * 440) / 358);

function parseSong(raw: string | null): Song | null {
  if (!raw) return null;
  try {
    const s = JSON.parse(raw) as Song;
    return s && typeof s.title === 'string' ? s : null;
  } catch {
    return null;
  }
}

export default function Create() {
  const { notify } = useApp();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const [song, setSong] = useState<Song | null>(() => parseSong(params.get('song')));
  const [picking, setPicking] = useState(false);
  const [photo, setPhoto] = useState<HTMLImageElement | null>(null);
  const [backdrop, setBackdrop] = useState<Backdrop>('groove');
  const [sticker, setSticker] = useState<StickerStyle>('stats');
  const [ink, setInk] = useState<Ink>('black');
  const [vibe, setVibe] = useState(VIBES[0]);
  const [place, setPlace] = useState('');
  const [caption, setCaption] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const canvas = useRef<HTMLCanvasElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const [fontsReady, setFontsReady] = useState(false);

  useEffect(() => { ensureFonts().then(() => setFontsReady(true)); }, []);

  const input = useMemo(
    () => ({ width: W, height: H, backdrop, photo, sticker, ink, song: song ?? { title: 'Pick a song', artist: '—' }, vibe, place }),
    [backdrop, photo, sticker, ink, song, vibe, place],
  );

  useEffect(() => {
    if (canvas.current) renderPost(canvas.current, input);
  }, [input, fontsReady]);

  async function choosePhoto(f: File | undefined) {
    if (!f) return;
    setError('');
    try {
      const img = await loadImage(f);
      setPhoto(img);
      setBackdrop('photo');
      setInk('white');
    } catch (e) {
      setError((e as Error).message);
    }
  }

  function pickBackdrop(id: Backdrop) {
    if (id === 'photo' && !photo) {
      file.current?.click();
      return;
    }
    setBackdrop(id);
    setInk(BACKDROPS.find((b) => b.id === id)!.ink);
  }

  async function blob() {
    if (!canvas.current) throw new Error('Preview isn’t ready yet.');
    renderPost(canvas.current, input);
    return canvasToBlob(canvas.current);
  }

  async function share() {
    if (!song) return setError('Pick a song first.');
    try {
      const b = await blob();
      const f = new File([b], 'loots.jpg', { type: 'image/jpeg' });
      if (navigator.canShare?.({ files: [f] })) {
        await navigator.share({ files: [f], title: `${song.title} · ${song.artist}` });
      } else {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(b);
        a.download = `loots-${song.title.replace(/\W+/g, '-').toLowerCase()}.jpg`;
        a.click();
        URL.revokeObjectURL(a.href);
        notify('Saved to your device', 'Post it to your story from your photos');
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setError((e as Error).message);
    }
  }

  async function post() {
    if (!song) return setError('Pick a song first.');
    setBusy(true);
    setError('');
    try {
      const image = await blob();
      await store.createPost({ song, caption: caption.trim(), image, tag: vibe });
      notify('Dropped!', `${song.title} is on your friends’ feeds`, '#C8F45A');
      nav('/');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="shell slide wide">
      <Deco kind="create" />
      <header className="topbar">
        <button className="icon-btn squish" aria-label="Close" onClick={() => nav(-1)}><Icon name="close" size={24} /></button>
        <span className="display" style={{ fontWeight: 700, fontSize: 18, flex: 1, textAlign: 'center' }}>New drop</span>
        <button className="icon-btn squish" aria-label="Save or share image" onClick={share} disabled={!song}><Icon name="download" size={22} /></button>
      </header>
      <div className="scroll create-grid" style={{ padding: '4px 16px 24px' }}>
        <div className="create-preview">
        <canvas ref={canvas} aria-label="Preview of your drop" style={{ width: '100%', aspectRatio: `${W} / ${H}`, borderRadius: 18, border: '2px solid var(--text)', boxShadow: '4px 4px 0 var(--text)', display: 'block' }} />
        </div>
        <div className="create-controls">

        <button className="card squish" onClick={() => setPicking(true)} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 12, textAlign: 'left', color: 'var(--text)', width: '100%' }}>
          {song ? <SongArt song={song} size={48} /> : <span className="pop lime" style={{ width: 48, height: 48, padding: 0 }}><Icon name="plus" size={22} width={2.4} /></span>}
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: 'block', fontWeight: 700 }}>{song ? song.title : 'Pick a song'}</span>
            <span className="muted" style={{ display: 'block', fontSize: 13 }}>{song ? song.artist : 'Search any song or pick from Spotify'}</span>
          </span>
          <Icon name="chevron" size={18} />
        </button>

        <section>
          <div className="label">Background</div>
          <input ref={file} type="file" accept="image/*" hidden onChange={(e) => choosePhoto(e.target.files?.[0])} />
          <div style={{ display: 'flex', gap: 10, overflowX: 'auto', paddingBottom: 6 }}>
            <button className="squish" onClick={() => file.current?.click()} aria-label="Upload a photo"
              style={{ flex: 'none', width: 64, height: 80, borderRadius: 12, border: '2px dashed var(--text)', background: 'var(--surface)', color: 'var(--text)', display: 'grid', placeItems: 'center' }}>
              <Icon name="camera" size={24} />
            </button>
            {BACKDROPS.filter((b) => b.id !== 'photo' || photo).map((b) => (
              <button key={b.id} className="squish" onClick={() => pickBackdrop(b.id)} aria-pressed={backdrop === b.id} aria-label={b.name}
                style={{ flex: 'none', width: 64, height: 80, borderRadius: 12, border: backdrop === b.id ? '3px solid var(--text)' : '2px solid var(--line)',
                  background: b.id === 'photo' && photo ? `center/cover url(${photo.src})` : `linear-gradient(135deg, ${b.c1} 0 50%, ${b.c2} 50%)` }} />
            ))}
          </div>
        </section>

        <section>
          <div className="label">Sticker</div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {STICKERS.map((s) => (
              <button key={s.id} className="chip squish" aria-pressed={sticker === s.id} onClick={() => setSticker(s.id)}>{s.name}</button>
            ))}
          </div>
        </section>

        <section>
          <div className="label">Text colour</div>
          <div style={{ display: 'flex', gap: 10 }}>
            {(['white', 'lime', 'black'] as Ink[]).map((k) => (
              <button key={k} className="squish" aria-label={k} aria-pressed={ink === k} onClick={() => setInk(k)}
                style={{ width: 40, height: 40, borderRadius: 999, background: k === 'white' ? '#fff' : k === 'lime' ? '#C8F45A' : '#0E0E12', border: ink === k ? '3px solid var(--text)' : '2px solid var(--line)', outline: ink === k ? '2px solid var(--bg)' : 'none', outlineOffset: -5 }} />
            ))}
          </div>
        </section>

        <section>
          <div className="label">Vibe</div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {VIBES.map((v) => (
              <button key={v} className="chip squish" aria-pressed={vibe === v} onClick={() => setVibe(v)}>{v}</button>
            ))}
          </div>
        </section>

        <label>
          <span className="label">Place (optional)</span>
          <input className="field" value={place} onChange={(e) => setPlace(e.target.value)} placeholder="e.g. Brixton Academy" maxLength={40} />
        </label>
        <label>
          <span className="label">Caption</span>
          <textarea className="field" value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="Why this song, why now?" maxLength={500} rows={3} style={{ height: 'auto', paddingTop: 12, resize: 'none' }} />
        </label>

        {error && <p className="error" role="alert">{error}</p>}
        <button className="pop lime big block" onClick={post} disabled={busy || !song}>
          {busy ? <Eq color="#0E0E12" /> : 'Drop it'}
        </button>
        </div>
      </div>
      {picking && <SongPicker onClose={() => setPicking(false)} onPick={(s) => { setSong(s); setPicking(false); }} />}
    </div>
  );
}
