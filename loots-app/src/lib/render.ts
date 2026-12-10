// Draws a photo or Wrapped-style backdrop with a LOOTS stats sticker into an image.
export type Backdrop = 'photo' | 'groove' | 'burst' | 'stripes' | 'blocks' | 'zigzag' | 'halftone';
export type StickerStyle = 'stats' | 'big' | 'nowplaying' | 'ticket' | 'place';
export type Ink = 'white' | 'lime' | 'black';

export const BACKDROPS: { id: Backdrop; name: string; c1: string; c2: string; ink: Ink }[] = [
  { id: 'photo', name: 'Your photo', c1: '#2A2A33', c2: '#F4F4F6', ink: 'white' },
  { id: 'groove', name: 'Groove', c1: '#C8F45A', c2: '#0E0E12', ink: 'black' },
  { id: 'burst', name: 'Burst', c1: '#FF6FA8', c2: '#FF8A3D', ink: 'black' },
  { id: 'stripes', name: 'Stripes', c1: '#7CC4FF', c2: '#B49CFF', ink: 'black' },
  { id: 'blocks', name: 'Blocks', c1: '#FF8A3D', c2: '#B49CFF', ink: 'black' },
  { id: 'zigzag', name: 'Zigzag', c1: '#B49CFF', c2: '#C8F45A', ink: 'black' },
  { id: 'halftone', name: 'Halftone', c1: '#0E0E12', c2: '#C8F45A', ink: 'white' },
];

export const STICKERS: { id: StickerStyle; name: string }[] = [
  { id: 'stats', name: 'Stats' },
  { id: 'big', name: 'Big stats' },
  { id: 'nowplaying', name: 'Now playing' },
  { id: 'ticket', name: 'Ticket' },
  { id: 'place', name: 'Place' },
];

export const INKS: Record<Ink, [string, string]> = { white: ['#FFFFFF', '#C8F45A'], lime: ['#C8F45A', '#C8F45A'], black: ['#0E0E12', '#0E0E12'] };

export type RenderInput = {
  width: number;
  height: number;
  backdrop: Backdrop;
  photo?: HTMLImageElement | null;
  sticker: StickerStyle;
  ink: Ink;
  song: { title: string; artist: string };
  vibe: string;
  place: string;
};

const DISPLAY = "'Space Grotesk', Inter, sans-serif";
const LOGO = "'Rubik Vinyl', 'Space Grotesk', sans-serif";
const BODY = 'Inter, sans-serif';

export async function ensureFonts() {
  try {
    await Promise.all([document.fonts.load(`700 40px ${DISPLAY}`), document.fonts.load(`40px ${LOGO}`), document.fonts.load(`600 20px ${BODY}`)]);
  } catch {
    /* fonts optional */
  }
}

function drawBackdrop(ctx: CanvasRenderingContext2D, b: Backdrop, w: number, h: number, photo?: HTMLImageElement | null) {
  const s = Math.max(w / 358, h / 440);
  ctx.save();
  if (b === 'photo') {
    ctx.fillStyle = '#2A2A33';
    ctx.fillRect(0, 0, w, h);
    if (photo) {
      const r = Math.max(w / photo.naturalWidth, h / photo.naturalHeight);
      const pw = photo.naturalWidth * r;
      const ph = photo.naturalHeight * r;
      ctx.drawImage(photo, (w - pw) / 2, (h - ph) / 2, pw, ph);
    }
    const g = ctx.createLinearGradient(0, h * 0.4, 0, h);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
    return;
  }
  ctx.translate(w / 2, h / 2);
  ctx.scale(s, s);
  ctx.translate(-179, -220);
  const rect = (c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(-400, -400, 1200, 1300);
  };
  const circle = (x: number, y: number, r: number, c: string) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  };
  if (b === 'groove') {
    rect('#C8F45A');
    ctx.strokeStyle = '#0E0E12';
    ctx.lineWidth = 10;
    for (let r = 34; r < 300; r += 30) {
      ctx.beginPath();
      ctx.arc(290, 110, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    circle(290, 110, 14, '#0E0E12');
  } else if (b === 'burst') {
    rect('#FF6FA8');
    ctx.fillStyle = '#FF8A3D';
    ctx.beginPath();
    for (let k = 0; k < 24; k++) {
      const r = k % 2 ? 105 : 175;
      const a = (Math.PI * 2 * k) / 24;
      ctx.lineTo(179 + r * Math.cos(a), 170 + r * Math.sin(a));
    }
    ctx.closePath();
    ctx.fill();
    circle(179, 170, 62, '#0E0E12');
    circle(179, 170, 10, '#FF6FA8');
  } else if (b === 'stripes') {
    rect('#7CC4FF');
    ctx.save();
    ctx.translate(179, 220);
    ctx.rotate((-30 * Math.PI) / 180);
    ctx.fillStyle = '#B49CFF';
    for (let y = -520; y < 760; y += 62) ctx.fillRect(-600, y, 1200, 28);
    ctx.restore();
    circle(72, 72, 48, '#0E0E12');
  } else if (b === 'blocks') {
    rect('#FF8A3D');
    circle(0, 440, 230, '#B49CFF');
    circle(358, 0, 150, '#0E0E12');
    circle(270, 250, 46, '#F4F4F6');
    ctx.fillStyle = '#C8F45A';
    ctx.beginPath();
    ctx.roundRect(40, 60, 120, 40, 20);
    ctx.fill();
  } else if (b === 'zigzag') {
    rect('#B49CFF');
    ctx.strokeStyle = '#C8F45A';
    ctx.lineWidth = 22;
    ctx.lineJoin = 'miter';
    for (let y = -60; y < 560; y += 100) {
      ctx.beginPath();
      for (let x = -200; x < 600; x += 40) ctx.lineTo(x, Math.floor((x + 200) / 40) % 2 === 0 ? y : y + 40);
      ctx.stroke();
    }
  } else if (b === 'halftone') {
    rect('#0E0E12');
    for (let r = -4; r < 16; r++)
      for (let c = -4; c < 14; c++) {
        const rad = Math.max(1.5, 15 - Math.max(0, r) * 1.2 - Math.abs(c - 4.5) * 0.6);
        circle(18 + c * 36, 18 + r * 36, rad, '#C8F45A');
      }
  }
  ctx.restore();
}

function wave(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string, lw: number) {
  const pts = [40, 40, 20, 58, 12, 50, 30, 44, 8, 62, 26, 46, 18, 52, 34, 40, 14, 56, 22, 48, 30, 42, 16, 54, 32, 40, 40];
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  pts.forEach((p, i) => ctx.lineTo(x + (i / (pts.length - 1)) * w, y + (p / 70) * h));
  ctx.stroke();
}

function fit(ctx: CanvasRenderingContext2D, text: string, max: number) {
  if (ctx.measureText(text).width <= max) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(t + '…').width > max) t = t.slice(0, -1);
  return t + '…';
}

export function renderPost(canvas: HTMLCanvasElement, p: RenderInput) {
  const { width: w, height: h } = p;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  drawBackdrop(ctx, p.backdrop, w, h, p.photo);
  const [ink, ink2] = INKS[p.ink];
  const u = w / 358;
  const date = new Date();
  const day = date.toLocaleDateString('en-US', { weekday: 'long' });
  const dateStr = date.toLocaleDateString('en-US', { day: 'numeric', month: 'short' });
  const rows: [string, string][] = [
    ['Song', p.song.title],
    ['Artist', p.song.artist],
    ['Vibe', p.vibe || 'On repeat'],
    ['Date', `${day}, ${dateStr}`],
  ];
  if (p.place) rows.push(['Place', p.place]);
  ctx.fillStyle = ink;
  ctx.textBaseline = 'alphabetic';

  if (p.sticker === 'stats') {
    const left = 22 * u;
    const right = w - 22 * u;
    let y = h - 26 * u - rows.length * 18 * u;
    ctx.font = `${15 * u}px ${LOGO}`;
    ctx.fillText('LOOTS', left, y - 8 * u);
    wave(ctx, left, y - 100 * u, right - left, 70 * u, ink2, 3 * u);
    rows.forEach(([k, v]) => {
      y += 18 * u;
      ctx.font = `${12 * u}px ${BODY}`;
      ctx.textAlign = 'left';
      ctx.fillText(k, left, y);
      ctx.font = `600 ${12 * u}px ${BODY}`;
      ctx.textAlign = 'right';
      const val = fit(ctx, v, (right - left) * 0.6);
      ctx.fillText(val, right, y);
      const kw = ctx.measureText(val).width;
      ctx.font = `${12 * u}px ${BODY}`;
      const lw = ctx.measureText(k).width;
      ctx.save();
      ctx.globalAlpha = 0.6;
      ctx.setLineDash([1.5 * u, 3 * u]);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1 * u;
      ctx.beginPath();
      ctx.moveTo(left + lw + 6 * u, y - 2 * u);
      ctx.lineTo(right - kw - 6 * u, y - 2 * u);
      ctx.stroke();
      ctx.restore();
    });
    ctx.textAlign = 'left';
  } else if (p.sticker === 'big') {
    ctx.textAlign = 'center';
    const total = 34 + rows.length * 50;
    let y = h / 2 - (total * u) / 2 + 20 * u;
    ctx.font = `${22 * u}px ${LOGO}`;
    ctx.fillText('LOOTS', w / 2, y);
    rows.forEach(([k, v]) => {
      y += 22 * u;
      ctx.font = `600 ${11 * u}px ${BODY}`;
      ctx.fillText(k, w / 2, y);
      y += 28 * u;
      ctx.font = `700 ${24 * u}px ${DISPLAY}`;
      ctx.fillText(fit(ctx, v, w - 40 * u), w / 2, y);
    });
    ctx.textAlign = 'left';
  } else if (p.sticker === 'nowplaying') {
    ctx.textAlign = 'center';
    ctx.font = `600 ${12 * u}px ${BODY}`;
    ctx.fillText('NOW PLAYING', w / 2, 56 * u);
    ctx.font = `700 ${22 * u}px ${DISPLAY}`;
    const title = fit(ctx, p.song.title, w - 120 * u);
    const tw = Math.max(ctx.measureText(title).width, 120 * u);
    const pillW = tw + 76 * u;
    const px = (w - pillW) / 2;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2 * u;
    ctx.beginPath();
    ctx.roundRect(px, 68 * u, pillW, 58 * u, 29 * u);
    ctx.stroke();
    ctx.strokeStyle = ink2;
    ctx.beginPath();
    ctx.arc(px + 28 * u, 97 * u, 13 * u, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(px + 28 * u, 97 * u, 4 * u, 0, Math.PI * 2);
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.fillText(title, px + 52 * u, 96 * u);
    ctx.font = `600 ${13 * u}px ${BODY}`;
    ctx.fillText(fit(ctx, p.song.artist, tw), px + 52 * u, 114 * u);
    ctx.textAlign = 'center';
    ctx.font = `${13 * u}px ${LOGO}`;
    ctx.fillText('LOOTS', w / 2, 150 * u);
    ctx.textAlign = 'left';
  } else if (p.sticker === 'ticket') {
    const tw = 210 * u;
    const th = 190 * u;
    const x = (w - tw) / 2;
    const y = (h - th) / 2;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.5 * u;
    ctx.strokeRect(x, y, tw, th);
    ctx.textAlign = 'center';
    ctx.font = `${17 * u}px ${LOGO}`;
    ctx.fillText('LOOTS', w / 2, y + 36 * u);
    ctx.strokeStyle = ink2;
    ctx.lineWidth = 2 * u;
    ctx.beginPath();
    ctx.arc(w / 2, y + 74 * u, 16 * u, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(w / 2, y + 74 * u, 4 * u, 0, Math.PI * 2);
    ctx.stroke();
    ctx.font = `700 ${26 * u}px ${DISPLAY}`;
    ctx.fillText(day, w / 2, y + 130 * u);
    ctx.font = `${12 * u}px ${BODY}`;
    ctx.fillText(fit(ctx, `${dateStr} · ${p.song.title}`, tw - 20 * u), w / 2, y + 152 * u);
    ctx.textAlign = 'left';
  } else if (p.sticker === 'place') {
    const left = 22 * u;
    ctx.strokeStyle = ink2;
    ctx.lineWidth = 2 * u;
    ctx.beginPath();
    ctx.arc(left + 12 * u, 44 * u, 7 * u, 0, Math.PI * 2);
    ctx.stroke();
    ctx.font = `700 ${22 * u}px ${DISPLAY}`;
    ctx.fillText('Listening in', left + 32 * u, 50 * u);
    ctx.fillText(fit(ctx, p.place || 'my room', w - 140 * u), left + 32 * u, 74 * u);
    ctx.font = `600 ${12 * u}px ${BODY}`;
    ctx.fillText(fit(ctx, `${p.song.title} · ${p.song.artist}`, w - 140 * u), left + 32 * u, 96 * u);
    ctx.textAlign = 'right';
    ctx.font = `${13 * u}px ${LOGO}`;
    ctx.fillText('LOOTS', w - 22 * u, 50 * u);
    ctx.textAlign = 'left';
  }
}

export function canvasToBlob(c: HTMLCanvasElement, quality = 0.85): Promise<Blob> {
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Could not create the image.'))), 'image/jpeg', quality));
}

export function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => rej(new Error('That file isn’t a picture we can open.'));
    img.src = URL.createObjectURL(file);
  });
}
