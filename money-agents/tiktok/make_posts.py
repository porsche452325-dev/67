"""Render TikTok photo-mode posts (1080x1920 slides) from a day's posts.json.

Usage: python make_posts.py days/2026-12-05
Reads <day>/posts.json, writes <day>/post1/slide1.png ... and <day>/CAPTIONS.md.

posts.json = [{"sells": "...", "caption": "...", "slides": [
    {"type": "cover", "title": "...", "label": "...", "bg": "path relative to repo root"},
    {"type": "point", "num": "01", "title": "...", "body": "..."},
    {"type": "cta", "title": "...", "body": "...", "price": "49฿"}]}]
"""

import html
import json
import os
import subprocess
import sys

REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))

CSS = """
@font-face{font-family:Loma;src:url(file:///usr/share/fonts/opentype/tlwg/Loma.otf)}
@font-face{font-family:Loma;font-weight:700;src:url(file:///usr/share/fonts/opentype/tlwg/Loma-Bold.otf)}
*{box-sizing:border-box;margin:0}
body{width:1080px;height:1920px;font-family:Loma,sans-serif;color:#ede6d6;background:#0d0e0b;overflow:hidden}
.s{position:relative;width:1080px;height:1920px;padding:150px 90px;display:flex;flex-direction:column}
.bg{position:absolute;inset:0;background-size:cover;background-position:center;filter:brightness(.55)}
.shade{position:absolute;inset:0;background:linear-gradient(180deg,rgba(13,14,11,.85) 0%,rgba(13,14,11,.1) 40%,rgba(13,14,11,.9) 100%)}
.z{position:relative;z-index:2}
.top{font-size:30px;letter-spacing:6px;opacity:.6;display:flex;justify-content:space-between}
h1{font-size:96px;line-height:1.2;font-weight:700;margin-top:60px;text-shadow:0 4px 20px rgba(0,0,0,.6)}
.label{display:inline-block;background:#FFD400;color:#0d0e0b;font-weight:700;font-size:44px;padding:14px 30px;border-radius:18px;margin-top:40px}
.num{font-size:220px;font-weight:700;color:#FFD400;line-height:1;margin-top:380px}
.body{font-size:58px;line-height:1.55;margin-top:50px;opacity:.9}
.price{font-size:150px;font-weight:700;color:#b2c478;margin-top:60px}
.foot{position:absolute;left:90px;right:90px;bottom:120px;z-index:2;display:flex;justify-content:space-between;font-size:34px;opacity:.7}
.pill{background:#b2c478;color:#0d0e0b;font-weight:700;padding:16px 34px;border-radius:999px;opacity:1}
"""


def esc(t):
    return html.escape(t or "").replace("\n", "<br>")


BRAND_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "brand.json")
BRAND = json.load(open(BRAND_FILE)) if os.path.exists(BRAND_FILE) else {
    "left": "Version Zero · BKK", "pill": "@versionzero.official"}


def slide_html(s, idx, total, tag="V/0", accent="#FFD400"):
    bg = ""
    if s.get("bg"):
        bg = f'<div class="bg" style="background-image:url(file://{os.path.join(REPO, s["bg"])})"></div><div class="shade"></div>'
    top = f'<div class="top z"><span>{esc(tag)}</span><span>{idx}/{total}</span></div>'
    if s["type"] == "cover":
        inner = f'<h1 class="z">{esc(s["title"])}</h1>' + (f'<div class="z"><span class="label">{esc(s.get("label"))}</span></div>' if s.get("label") else "")
    elif s["type"] == "point":
        inner = f'<div class="num z">{esc(s.get("num"))}</div><h1 class="z" style="font-size:80px;margin-top:30px">{esc(s["title"])}</h1><div class="body z">{esc(s.get("body"))}</div>'
    else:
        inner = f'<h1 class="z" style="margin-top:420px">{esc(s["title"])}</h1>' + (f'<div class="price z">{esc(s["price"])}</div>' if s.get("price") else "") + f'<div class="body z">{esc(s.get("body"))}</div>'
    if s["type"] == "cover" and not s.get("bg"):
        bg = f'<div class="bg" style="filter:none;background:radial-gradient(circle at 80% 15%,{accent}55,#0d0e0b 60%)"></div>'
    foot = f'<div class="foot"><span>{esc(BRAND["left"])}</span><span class="pill">{esc(BRAND["pill"])}</span></div>'
    css = CSS.replace("#FFD400", accent)
    return f"<!DOCTYPE html><html><head><meta charset=utf-8><style>{css}</style></head><body><div class='s'>{bg}{top}{inner}</div>{foot}</body></html>"


def main(day):
    day = os.path.abspath(day)
    posts = json.load(open(os.path.join(day, "posts.json")))
    caps = [f"# TikTok posts — {os.path.basename(day)}", "",
            "Post as **Photo mode** (upload the slides in order). Suggested times: 08:00 · 12:00 · 16:00 · 19:00 · 21:00.", ""]
    jobs = []
    for i, post in enumerate(posts, 1):
        out = os.path.join(day, f"post{i}")
        os.makedirs(out, exist_ok=True)
        n = len(post["slides"])
        for j, s in enumerate(post["slides"], 1):
            tmp = os.path.join(out, f"_s{j}.html")
            open(tmp, "w").write(slide_html(s, j, n, post.get("tag", "V/0"), post.get("accent", "#FFD400")))
            jobs.append([tmp, os.path.join(out, f"slide{j}.png")])
        caps += [f"## Post {i} — sells: {post['sells']}", f"Folder: `post{i}/` ({n} slides)", "", "```", post["caption"], "```", ""]
    # Render with Node Playwright (preinstalled), one browser for all slides.
    js = ("const {chromium}=require('playwright');(async()=>{const b=await chromium.launch();"
          "const p=await b.newPage({viewport:{width:1080,height:1920}});"
          "for(const [h,o] of JSON.parse(process.argv[1])){await p.goto('file://'+h);"
          "await p.waitForTimeout(150);await p.screenshot({path:o});}await b.close()})()")
    subprocess.run(["node", "-e", js, json.dumps(jobs)], check=True)
    for h, _ in jobs:
        os.remove(h)
    open(os.path.join(day, "CAPTIONS.md"), "w").write("\n".join(caps))
    print(f"made {len(posts)} posts in {day}")


if __name__ == "__main__":
    main(sys.argv[1])
