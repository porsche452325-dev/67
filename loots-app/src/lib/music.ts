import type { Song } from './types';
import { colorFor } from './util';

type ItunesTrack = {
  trackId: number;
  trackName: string;
  artistName: string;
  artworkUrl100?: string;
  previewUrl?: string;
  trackViewUrl?: string;
};

// Song search using Apple's public iTunes Search API (no account needed).
export async function searchSongs(term: string, signal?: AbortSignal): Promise<Song[]> {
  const q = term.trim();
  if (!q) return [];
  const url = 'https://itunes.apple.com/search?media=music&entity=song&limit=20&term=' + encodeURIComponent(q);
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error('Song search is not available right now.');
  const data = (await res.json()) as { results: ItunesTrack[] };
  return data.results.map((t) => ({
    id: 'itunes:' + t.trackId,
    title: t.trackName,
    artist: t.artistName,
    artwork: t.artworkUrl100 ? t.artworkUrl100.replace('100x100bb', '600x600bb') : undefined,
    previewUrl: t.previewUrl,
    url: t.trackViewUrl,
    color: colorFor(t.artistName),
    source: 'itunes' as const,
  }));
}

// One shared audio player so only one preview plays at a time.
let audio: HTMLAudioElement | null = null;
let playingId: string | null = null;
const listeners = new Set<(id: string | null) => void>();

function emit() {
  listeners.forEach((l) => l(playingId));
}

export function onPlaying(cb: (id: string | null) => void) {
  listeners.add(cb);
  cb(playingId);
  return () => { listeners.delete(cb); };
}

export function togglePreview(song: Song): boolean {
  if (!song.previewUrl) return false;
  if (!audio) {
    audio = new Audio();
    audio.addEventListener('ended', () => {
      playingId = null;
      emit();
    });
  }
  if (playingId === song.id) {
    audio.pause();
    playingId = null;
  } else {
    audio.src = song.previewUrl;
    audio.play().catch(() => {
      playingId = null;
      emit();
    });
    playingId = song.id;
  }
  emit();
  return true;
}
