export const PALETTE = ['#C8F45A', '#FF6FA8', '#7CC4FF', '#B49CFF', '#FF8A3D'];

export function colorFor(seed: string): string {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return PALETTE[h % PALETTE.length];
}

export function timeAgo(iso: string): string {
  const s = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return 'now';
  const m = Math.round(s / 60);
  if (m < 60) return m + 'm';
  const h = Math.round(m / 60);
  if (h < 24) return h + 'h';
  const d = Math.round(h / 24);
  if (d < 7) return d + 'd';
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

export function uid(): string {
  return crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export function cleanUsername(raw: string): string {
  return raw.trim().replace(/^@/, '').toLowerCase();
}

export const USERNAME_RE = /^[a-z0-9._]{3,24}$/;

export function tasteMatch(a: string, b: string): number {
  return 60 + ((a + b).split('').reduce((n, c) => n + c.charCodeAt(0), 0) % 38);
}
