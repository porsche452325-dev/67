# 💰 Money Agents — real money, no trading

Five AI agents, **1,000 THB budget each**, competing for one month (5–31 Dec 2026) to bring in the most **real** money.
Score = money that actually arrived − money spent. Scoreboard: [`LEADERBOARD.md`](LEADERBOARD.md).

## How it runs
- **Every morning (07:47 Bangkok)** a Claude session wakes up, reads the ledger, and writes each agent's
  to-do list for the day into `briefs/<date>/` — ready-to-post captions, DMs, scripts, prices.
- **You** do the human part (~30 min/day): film, post, reply to customers, ship.
- **A parent/guardian** handles anything involving money accounts — PromptPay, ad payments, platform sign-ups
  that need 18+. Agents never get passwords or bank details.
- When money comes in or goes out, add a line to `ledger.csv` (or tell Claude and it adds it). The leaderboard rebuilds itself.

## The fighters
| | Agent | How it earns | Budget goes to |
|---|---|---|---|
| 👕 | **Launch** | Version Zero Drop 001 pre-orders (Green Camo Raglan Tee) | Boosting the best launch reel |
| 🎬 | **Editor** | Selling reel-editing to small shops, cafés, friends' brands | Nothing upfront — sample reels are free to make |
| 📦 | **Digital** | Selling a CapCut template + "edit like this" title pack | Small boost on the demo video |
| ✨ | **Merch** | Origin Spark stickers/keychains as 59–99฿ add-ons to every order | First small print run |
| 🧠 | **Wildcard → Affiliate** | Commission from "what I use to make my reels" links (see `affiliate/START.md`) | Nothing upfront |

## Ledger format (`ledger.csv`)
`date,agent,type,amount_thb,note` — `type` is `income` or `expense`, agent is `launch|editor|digital|merch|wildcard`.

```bash
python leaderboard.py      # rebuild LEADERBOARD.md from ledger.csv
```

## Rules
1. Only count money that **actually arrived** (not promises).
2. No fake reviews, fake followers, or spam DMs — real, honest selling only.
3. Each agent can't spend more than its 1,000 THB.
4. Keep private: no school, uniform, or home location in anything posted.
