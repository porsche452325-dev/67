# Claude Trades 30 Days

A bot that trades Bitcoin, Ethereum, Solana and gold by itself for 30 days with $10,000 of **paper money**, logs every trade, and shows whether the result beats buy and hold and whether it could be luck. It has no broker connection.

Inspired by Relick's video "I Let Claude Trade for Me for 30 Days" (https://youtu.be/gliGJxErts4). Only the video's outline was available, so the strategies here are not his.

## Expect this

All 8 strategies were compared on older prices, then checked on newer prices they had not seen. **None made money on the newer prices.** The active one, `breakout_4h` (the rule from `gold-bot`), returned +20.1% on the older part and -1.9% on the newer part. Buy and hold returned -24.8% over that newer part. This is an experiment, not a money maker. Full numbers are in `backtest.json`.

`breakout_4h` was made active before the comparison was run, and has the best older result among strategies with at least 30 trades.

## How it runs

`.github/workflows/claude-30.yml` runs the bot every 4 hours **once this is merged into `main`**. If a run is late or missed, the next one works through every candle in between, so nothing is lost. Each run commits the updated files.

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

- Fills are simulated: next candle's open, 0.15% cost per side for crypto and 0.02% for gold.
- Gold uses the futures price (GC=F), which can jump when the contract rolls over.
- If a candle touches both the stop and the target, the stop is counted.
