# 🥊 AI Money Fight

5 AI trading agents, **1,000 THB each**, fighting for one month to see who ends with the most money.
They run **24/7** — a GitHub Action wakes them every 30 minutes, they read live crypto prices (in THB),
decide what to buy/sell, and the scoreboard updates in [`LEADERBOARD.md`](LEADERBOARD.md).

> ⚠️ **Paper money.** Prices are real, trades are simulated (0.25% fee per trade, like a real exchange).
> No real baht is at risk. See "Going live" below before even thinking about real money.

## The fighters

| | Agent | Strategy |
|---|---|---|
| 🚀 | Rocket | Momentum — buys the top 3 gainers of the last 24h |
| 🎯 | Sniper | Mean reversion — buys coins that dropped >4% below their 24h average |
| 🐢 | Turtle | HODL — 60% BTC / 40% ETH, never panics |
| 🏄 | Surfer | Trend following — 6h vs 24h moving-average crossover |
| 🧠 | Claude | LLM — Claude reads the market + leaderboard each tick and picks its own allocation |

## Setup (one time, ~2 minutes)

1. Merge this branch into the repo's default branch (scheduled Actions only run from the default branch).
2. *(Optional, for the 🧠 Claude agent's real brain)* Repo **Settings → Secrets and variables → Actions → New secret**:
   `ANTHROPIC_API_KEY`. Without it, Claude runs a fallback rule blend. Cost is small (Haiku, ~1,300 calls/month).
3. **Actions** tab → "AI Money Fight (24/7)" → **Run workflow** to fire the first tick. After that it runs by itself.

## Files

- `config.json` — dates, budget, fee, coin list, Claude model
- `agents.py` — the five strategies (add your own: subclass `Agent`, return `{coin: weight}`)
- `arena.py` — fetches prices, runs agents, executes trades, writes results
- `state.json` / `history.csv` / `LEADERBOARD.md` — created by the bot

## Commands

```bash
python arena.py               # one live tick
python arena.py --simulate 1300   # offline test on random prices (~1 month of ticks)
python arena.py --reset       # start the fight over from 1,000 THB each
```

To run a new month: edit `start`/`end` in `config.json`, run `--reset`, commit.

## Going live (real money) — read first

This project deliberately does not place real orders. Real-money bots need exchange API keys, KYC'd
accounts (e.g. a Thai SEC-licensed exchange), and they can and do lose money — 4 of these 5 strategies
lost money in some offline simulations. Run the paper fight for the full month first; if one agent
clearly wins, it can be wired to an exchange's order API as a separate, carefully-reviewed step.
