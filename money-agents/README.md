# 💰 Money Agents — Affiliate Fight (real money)

Five AI affiliate agents, **1,000 THB budget each**, fight for one month (5–31 Dec 2026).
Each agent owns one product niche and gets **1 TikTok post a day**. Whoever's links earn the most **real commission** wins.
Score = commission actually paid − money spent. Scoreboard: [`LEADERBOARD.md`](LEADERBOARD.md).

| | Agent | Niche | Example products |
|---|---|---|---|
| 🎥 | **Creator** | Gear for making videos | tripod, clip mic, LED light |
| 🎮 | **Tech** | Gaming & phone gadgets | mouse pad, earbuds, stands |
| 🏠 | **Room** | Room & desk setup | LED strips, lamps, organisers |
| 👟 | **Style** | Streetwear accessories | caps, bags, shoe cleaner |
| 💸 | **Budget** | Finds under 99฿ | cables, phone straps, bottles |

## How it runs
- **07:47 every morning** Claude writes the day's plan (`briefs/<date>/`) and renders **5 TikTok photo posts**
  (`tiktok/days/<date>/`, one per agent) with captions.
- **You** pick the real product for each post on Shopee, add its link to your bio link page, and post (~2 min each).
- **A parent** owns the affiliate account (programmes need an adult) and the bank payout.

## Budget (1,000฿ per agent) — spend only on what's proven
Nothing upfront. Once a niche gets clicks, its budget can go to: buying one product to film a real review
(real reviews convert far better), or a small TikTok Promote on its best post.

## Ledger (`ledger.csv`)
`date,agent,type,amount_thb,note` — agent is `creator|tech|room|style|budget`, type `income|expense`.
Log commission when the platform reports it as earned. `python leaderboard.py` rebuilds the board.

## Rules
1. Always disclose affiliate links (the caption line is already in every post).
2. Say "review"/"I use" only for things you actually own. Otherwise frame posts as "คัดมาให้" (picked for you).
3. Check the real price on the product page before posting — never post a price you haven't seen.
4. No fake reviews, fake followers or spam comments.
