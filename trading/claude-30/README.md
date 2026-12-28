# Claude Trades 30 Days

A bot that trades Bitcoin, Ethereum, Solana and gold by itself for 30 days with $10,000 of **paper money**, logs every trade, and shows whether the result beats buy and hold and whether it could be luck. It has no broker connection.

Inspired by Relick's video "I Let Claude Trade for Me for 30 Days" (https://youtu.be/gliGJxErts4). Only the video's outline was available, so the strategies here are not his.

## Expect this

The bot trades the **15-minute chart** (rules v2; v1 used the 4-hour chart and closed no trades). Both 5 and 15 minutes were tested on the last 60 days, which is all the 5-minute history Yahoo keeps:

| | Older 32 days | Newer 21 days | Newer, no fees |
|---|---|---|---|
| Breakout, 15 min (running) | -4.0% | +1.2% | +6.7% |
| Breakout, 5 min | -29.6% | -22.8% | -3.4% |
| Average cross, 15 min | -14.6% | -19.5% | -5.6% |
| Average cross, 5 min | -33.7% | -33.4% | +3.3% |

**None of the 8 strategies made money in both parts**, so there is no evidence of an edge. Every 5-minute strategy lost in both parts: moves are small next to the fees. Earlier tests in `gold-bot` on 9 years of gold also found that most 15-minute rules lost money. `breakout_15m` was picked before the test was run, not because it won. Full numbers are in `backtest.json`.

## How it runs

`.github/workflows/claude-30.yml` runs the bot every hour **once this is merged into `main`**. If a run is late or missed, the next one works through every candle in between, so nothing is lost, as long as it runs at least once every 50 days. Each run commits the updated files.

```
python bot.py run         # catch up to now
python bot.py backtest    # compare the strategies again
python -m unittest test_bot
```

## Files

- `dashboard.html`: open this to see everything
- `rules.json`: strategy, markets and risk limits
- `journal.csv`, `equity.csv`, `state.json`: written by the bot, do not edit
- `backtest.json`: the strategy comparison

## Improving it

Ask Claude: `/claude-trades-30-days review`. To change strategy, edit `rules.json`, changing one thing and raising `version` (`v1` to `v2`) so results are never mixed. Open trades keep the version they started with.

## Limits

- Paper results are updated hourly, not the second a trade happens, so this is not a live signal service.
- Fills are simulated: next 5-minute candle's open, 0.15% cost per side for crypto and 0.02% for gold.
- Gold uses the futures price (GC=F), which can jump when the contract rolls over.
- If a candle touches both the stop and the target, the stop is counted.
