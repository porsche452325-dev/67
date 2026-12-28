# 📱 TikTok — 5 selling posts a day

Every morning the daily run writes `days/<date>/posts.json` and renders 5 photo-mode posts
(1080×1920 slides) + `CAPTIONS.md`. You post them; each one sells something
(Title Pack, editing service, Drop 001, affiliate gear once links exist).

**Posting (2 min each):** TikTok → + → upload the slides of `postN/` in order → paste the caption from `CAPTIONS.md`.
Suggested times: 08:00 · 12:00 · 16:00 · 19:00 · 21:00 (your 14-day series video stays at 19:00).

**Before posting, check every line is true for you** — change or skip anything that isn't.

**Videos:** `node make_video.js days/<date> <1-5>` renders an animated 15–18 s MP4 (`postN/video.mp4`, silent — add a trending TikTok sound when posting).

Re-render slides by hand: `python make_posts.py days/<date>` (needs Node + Playwright).
