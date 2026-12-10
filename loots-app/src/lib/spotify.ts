import type { Song } from './types';
import { colorFor } from './util';

// Spotify connection using the Authorization Code flow with PKCE (no secret needed in the app).
const CLIENT_ID = (import.meta.env.VITE_SPOTIFY_CLIENT_ID as string | undefined) || '';
const SCOPES = 'user-read-currently-playing user-read-recently-played user-top-read';
const TOKEN_KEY = 'loots-spotify-token';
const VERIFIER_KEY = 'loots-spotify-verifier';

type Token = { access_token: string; refresh_token?: string; expires_at: number };

export const spotifyConfigured = () => !!CLIENT_ID;
export const redirectUri = () => window.location.origin + '/callback';

function readToken(): Token | null {
  try {
    const raw = localStorage.getItem(TOKEN_KEY);
    return raw ? (JSON.parse(raw) as Token) : null;
  } catch {
    return null;
  }
}

function writeToken(t: Token | null) {
  try {
    if (t) localStorage.setItem(TOKEN_KEY, JSON.stringify(t));
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* ignore */
  }
}

export const spotifyConnected = () => !!readToken();

function base64url(bytes: ArrayBuffer | Uint8Array) {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = '';
  arr.forEach((b) => (s += String.fromCharCode(b)));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function connectSpotify() {
  if (!CLIENT_ID) throw new Error('Spotify is not set up yet. Add VITE_SPOTIFY_CLIENT_ID to the app settings.');
  const verifier = base64url(crypto.getRandomValues(new Uint8Array(64)));
  sessionStorage.setItem(VERIFIER_KEY, verifier);
  const challenge = base64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  const params = new URLSearchParams({
    client_id: CLIENT_ID,
    response_type: 'code',
    redirect_uri: redirectUri(),
    scope: SCOPES,
    code_challenge_method: 'S256',
    code_challenge: challenge,
  });
  window.location.assign('https://accounts.spotify.com/authorize?' + params.toString());
}

async function tokenRequest(body: Record<string, string>): Promise<Token> {
  const res = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: CLIENT_ID, ...body }),
  });
  if (!res.ok) throw new Error('Spotify did not accept the connection. Please try again.');
  const j = await res.json();
  return {
    access_token: j.access_token,
    refresh_token: j.refresh_token ?? body.refresh_token,
    expires_at: Date.now() + (j.expires_in - 60) * 1000,
  };
}

// Called on /callback after Spotify sends the user back.
export async function finishSpotifyLogin(code: string) {
  const verifier = sessionStorage.getItem(VERIFIER_KEY) || '';
  const t = await tokenRequest({ grant_type: 'authorization_code', code, redirect_uri: redirectUri(), code_verifier: verifier });
  sessionStorage.removeItem(VERIFIER_KEY);
  writeToken(t);
}

export function disconnectSpotify() {
  writeToken(null);
}

async function accessToken(): Promise<string | null> {
  let t = readToken();
  if (!t) return null;
  if (Date.now() > t.expires_at) {
    if (!t.refresh_token) {
      writeToken(null);
      return null;
    }
    try {
      t = await tokenRequest({ grant_type: 'refresh_token', refresh_token: t.refresh_token });
      writeToken(t);
    } catch {
      writeToken(null);
      return null;
    }
  }
  return t.access_token;
}

async function api<T>(path: string): Promise<T | null> {
  const token = await accessToken();
  if (!token) return null;
  const res = await fetch('https://api.spotify.com/v1' + path, { headers: { Authorization: 'Bearer ' + token } });
  if (res.status === 204) return null;
  if (res.status === 401) {
    writeToken(null);
    return null;
  }
  if (!res.ok) return null;
  return (await res.json()) as T;
}

type SpTrack = { id: string; name: string; artists: { name: string }[]; album: { images: { url: string }[] }; preview_url: string | null; external_urls: { spotify: string } };

function toSong(t: SpTrack): Song {
  const artist = t.artists.map((a) => a.name).join(', ');
  return {
    id: 'spotify:' + t.id,
    title: t.name,
    artist,
    artwork: t.album.images[0]?.url,
    previewUrl: t.preview_url || undefined,
    url: t.external_urls.spotify,
    color: colorFor(artist),
    source: 'spotify',
  };
}

export async function currentlyPlaying(): Promise<Song | null> {
  const r = await api<{ item: SpTrack | null; is_playing: boolean }>('/me/player/currently-playing');
  return r && r.item && r.is_playing ? toSong(r.item) : null;
}

export async function recentlyPlayed(): Promise<Song[]> {
  const r = await api<{ items: { track: SpTrack }[] }>('/me/player/recently-played?limit=20');
  return r ? r.items.map((i) => toSong(i.track)) : [];
}

export async function topArtists(): Promise<{ name: string; image?: string }[]> {
  const r = await api<{ items: { name: string; images: { url: string }[] }[] }>('/me/top/artists?limit=5&time_range=short_term');
  return r ? r.items.map((a) => ({ name: a.name, image: a.images[0]?.url })) : [];
}
