// Render one post from a day's posts.json as an animated 1080x1920 MP4 (30 fps, silent AAC track).
// Usage: node make_video.js <day folder> <post number 1-5>
// Output: <day>/post<N>/video.mp4   — add a trending sound inside TikTok when posting.
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const [dayArg, nArg] = process.argv.slice(2);
const day = path.resolve(dayArg);
const n = parseInt(nArg || '1', 10);
const post = JSON.parse(fs.readFileSync(path.join(day, 'posts.json'), 'utf8'))[n - 1];
const brandFile = path.join(__dirname, 'brand.json');
const brand = fs.existsSync(brandFile) ? JSON.parse(fs.readFileSync(brandFile, 'utf8')) : { left: '', pill: '' };
const accent = post.accent || '#FFD400';
const FPS = 30;
const DUR = { cover: 2.8, point: 3.0, cta: 3.2 };

const slides = post.slides.map(s => ({ ...s, d: DUR[s.type] || 3 }));
const total = slides.reduce((a, s) => a + s.d, 0);
const esc = t => (t || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\n/g, '<br>');

const page = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
@font-face{font-family:Loma;src:url(file:///usr/share/fonts/opentype/tlwg/Loma.otf)}
@font-face{font-family:Loma;font-weight:700;src:url(file:///usr/share/fonts/opentype/tlwg/Loma-Bold.otf)}
*{box-sizing:border-box;margin:0}
body{width:1080px;height:1920px;overflow:hidden;background:#0d0e0b;color:#ede6d6;font-family:Loma,'Noto Color Emoji',sans-serif}
#bg{position:absolute;inset:0;background:radial-gradient(circle at 75% 20%,${accent}66,#0d0e0b 62%)}
#bar{position:absolute;top:70px;left:90px;right:90px;height:10px;border-radius:9px;background:rgba(237,230,214,.15)}
#fill{height:100%;width:0;border-radius:9px;background:${accent}}
#tag{position:absolute;top:110px;left:90px;font-size:34px;letter-spacing:6px;opacity:.7}
.sl{position:absolute;inset:0;padding:0 90px;display:flex;flex-direction:column;justify-content:center;opacity:0}
.e{will-change:transform,opacity}
h1{font-size:110px;line-height:1.18;font-weight:700;text-shadow:0 6px 30px rgba(0,0,0,.5)}
.label{display:inline-block;background:${accent};color:#0d0e0b;font-weight:700;font-size:52px;padding:16px 34px;border-radius:20px;margin-top:50px}
.icon{font-size:260px;line-height:1;margin-bottom:30px}
.num{font-size:150px;font-weight:700;color:${accent};line-height:1}
.pt{font-size:92px;margin-top:20px}
.body{font-size:62px;line-height:1.55;margin-top:40px;opacity:.9}
.foot{position:absolute;left:90px;right:90px;bottom:130px;display:flex;justify-content:space-between;align-items:center;font-size:36px;opacity:.8}
.pill{background:${accent};color:#0d0e0b;font-weight:700;padding:18px 36px;border-radius:999px}
#flash{position:absolute;inset:0;background:${accent};opacity:0;pointer-events:none}
</style></head><body><div id="bg"></div><div id="bar"><div id="fill"></div></div><div id="tag">${esc(post.tag || '')}</div>
${slides.map((s, i) => {
  let inner;
  if (s.type === 'cover') inner = `<h1 class="e">${esc(s.title)}</h1>${s.label ? `<div><span class="label e">${esc(s.label)}</span></div>` : ''}`;
  else if (s.type === 'point') inner = `${s.icon ? `<div class="icon e">${s.icon}</div>` : ''}<div class="num e">${esc(s.num)}</div><h1 class="pt e">${esc(s.title)}</h1><div class="body e">${esc(s.body)}</div>`;
  else inner = `<h1 class="e">${esc(s.title)}</h1>${s.price ? `<div class="num e" style="margin-top:40px">${esc(s.price)}</div>` : ''}<div class="body e">${esc(s.body)}</div>`;
  return `<div class="sl" id="s${i}">${inner}</div>`;
}).join('')}
<div class="foot"><span>${esc(brand.left)}</span><span class="pill" id="pill">${esc(brand.pill)}</span></div><div id="flash"></div>
<script>
const D=${JSON.stringify(slides.map(s => s.d))},T=${total};
const easeOut=x=>1-Math.pow(1-Math.min(Math.max(x,0),1),3);
const back=x=>{x=Math.min(Math.max(x,0),1);const c=1.7;return 1+(c+1)*Math.pow(x-1,3)+c*Math.pow(x-1,2)};
window.render=t=>{
  document.getElementById('fill').style.width=(t/T*100)+'%';
  let start=0;
  D.forEach((d,i)=>{
    const el=document.getElementById('s'+i),lt=t-start;start+=d;
    if(lt<0||lt>=d){el.style.opacity=0;return}
    const out=easeOut((lt-(d-0.25))/0.25);           // last 0.25 s: slide out left
    el.style.opacity=1-out;el.style.transform='translateX('+(-120*out)+'px)';
    [...el.querySelectorAll('.e')].forEach((e,k)=>{
      const p=(lt-0.12*k)/0.45, a=easeOut(p);
      const s=e.classList.contains('icon')||e.classList.contains('num')?back(p):1;
      e.style.opacity=a;e.style.transform='translateY('+(80*(1-a))+'px) scale('+(0.6+0.4*s)+')';
    });
  });
  // flash on each cut + pulsing pill on the last slide
  let acc=0,f=0;D.forEach(d=>{acc+=d;const x=t-acc;if(x>=-0.04&&x<0.12)f=0.35*(1-Math.abs(x)/0.12)});
  document.getElementById('flash').style.opacity=f;
  const lastStart=T-D[D.length-1];
  document.getElementById('pill').style.transform='scale('+(t>lastStart?1+0.06*Math.sin((t-lastStart)*8):1)+')';
  document.getElementById('bg').style.transform='scale('+(1.08+0.04*Math.sin(t*1.3))+')';
};
</script></body></html>`;

(async () => {
  const outDir = path.join(day, `post${n}`);
  fs.mkdirSync(outDir, { recursive: true });
  const tmp = path.join(outDir, '_video.html');
  fs.writeFileSync(tmp, page);
  const out = path.join(outDir, 'video.mp4');
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-',
    '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo', '-shortest',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'medium', '-crf', '18', '-c:a', 'aac', '-movflags', '+faststart', out],
    { stdio: ['pipe', 'inherit', 'inherit'] });
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
  await p.goto('file://' + tmp);
  await p.waitForTimeout(400);
  const frames = Math.round(total * FPS);
  for (let f = 0; f < frames; f++) {
    await p.evaluate(t => window.render(t), f / FPS);
    const buf = await p.screenshot({ type: 'jpeg', quality: 92 });
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
  }
  ff.stdin.end();
  await b.close();
  await new Promise((res, rej) => ff.on('close', c => (c === 0 ? res() : rej(new Error('ffmpeg ' + c)))));
  fs.unlinkSync(tmp);
  console.log(`video: ${out} (${total.toFixed(1)} s, ${frames} frames)`);
})();
