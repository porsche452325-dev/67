// Settings come from public/config.js (editable after the build) or from VITE_ variables at build time.
type Cfg = { supabaseUrl?: string; supabaseAnonKey?: string; spotifyClientId?: string };
const runtime: Cfg = ((window as unknown as { LOOTS_CONFIG?: Cfg }).LOOTS_CONFIG) || {};
const pick = (a?: string, b?: string) => (a && a.trim()) || (b && b.trim()) || undefined;

export const config = {
  supabaseUrl: pick(runtime.supabaseUrl, import.meta.env.VITE_SUPABASE_URL as string | undefined),
  supabaseAnonKey: pick(runtime.supabaseAnonKey, import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined),
  spotifyClientId: pick(runtime.spotifyClientId, import.meta.env.VITE_SPOTIFY_CLIENT_ID as string | undefined),
};
