# Claude Trading Bot

A bot that trades Bitcoin, Ethereum, Solana and gold by itself with $10,000 of **paper money**, logs every trade, and shows whether it beats buy and hold and whether the result could be luck. It has no broker connection.

Inspired by Relick's video "I Let Claude Trade for Me for 30 Days" (https://youtu.be/gliGJxErts4). Only the video's outline was available, so the strategy is not his.

## The strategy (rules v5)

Daily chart, buy only:

- **Buy** at the next open when a day closes above the highest price of the previous 20 days, and above the 200-day EMA
- **Stop** 2 x ATR below entry, then trailing 3 x ATR below the highest price since entry. It only moves up.
- **No target**, so winners can run. Risk is 0.5% of the account per trade, with no borrowing.

## Why this one

`research.py` ran 8 strategies (moving averages, RSI, breakouts, RSI + Stochastic + MACD + EMA, and the same with Elliott Wave) on 5 chart sizes, 40 versions in all. The rule was fixed first: rank by average result divided by its uncertainty on the older 60% of prices, with 30+ trades, then check the winner on the newer 40%.

| Daily chart, 20-day breakout | Older (2015-07 to 2022-05) | Newer (2022-05 to 2026-12) |
|---|---|---|
| Return | +58.6% | +22.4% |
| Trades | 125 | 85 |
| Won | 54% | 42% |
| Average per trade | +0.75R | +0.49R |
| Biggest drop | 3.7% | 3.9% |

No 5 or 15-minute version made money in both parts, and the 5-minute ones all lost heavily to fees.

`stress.py` then tried to break it:

- **Fees x4:** still +16.8% on the newer part
- **Other settings** (window 10 to 40 days, trail 2 to 4 ATR): all 7 made money in both parts
- **Single years:** 9 of 11 made money; 2018 and 2022 lost about 1%
- **6 other coins:** +30.9% older, +7.5% newer
- **10 other markets** (stocks, bonds, metals, oil, corn, currencies): +15.3% older, +0.8% newer

## Read this before trusting it

- **The real edge is probably smaller than the table.** Bitcoin, Ethereum and Solana are known winners, and results on markets chosen without that hindsight were much weaker.
- **It makes less than buy and hold in strong markets.** Over the newer part, holding all four returned about +39%, with far bigger drops along the way.
- **It is slow.** Expect 1 or 2 trades a month and losing streaks. 30 days cannot prove anything, so the experiment runs for a year.
- Past results do not promise future profit.

## How it runs

`.github/workflows/claude-30.yml` runs it once a day at 07:35 Bangkok time **once this is merged into `main`**, then commits the results. Missed runs catch up.

```
python bot.py run         # catch up to now
python research.py        # run the contest again
python stress.py          # run the stress tests again
python -m unittest test_bot
```

- `dashboard.html`: open this to see everything
- `rules.json`: strategy, markets and risk limits. Raise `version` when you change it.
- `journal.csv`, `equity.csv`, `state.json`: written by the bot, do not edit

Ask Claude for a review with `/claude-trades-30-days review`.

## Limits

- Fills are simulated at the next daily open, with costs of 0.15% per side for crypto and 0.02% for gold.
- Yahoo can leave a finished day blank for hours. The bot then builds that day from hourly prices, or waits up to 3 days.
- Gold uses the futures price (GC=F), which can jump when the contract rolls over.
- Rules v1 to v4 were replaced within the first hour and made no trades.
