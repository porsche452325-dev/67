# Gold bot (MetaTrader 5, demo only)

`GoldBot.mq5` is an Expert Advisor. It checks gold when each candle closes, and places its own trades with SL and TP.

**Default strategy, "three agree" on H1:**

- **Buy:** RSI(14) is above 50, Stochastic(14,3,3) %K is above %D, and MACD(12,26,9) is above its signal line, all together for the first time, with the close above EMA 200.
- **Sell:** the exact opposite, below EMA 200.
- **SL and TP:** 2 x ATR(14) each. **Time limit:** 60 candles.

The settings also offer the older 20-candle breakout (SL and TP 3 x ATR) and other timeframes. The numbers can differ slightly from the MT5 chart: this bot uses an EMA for the MACD signal line and Wilder smoothing for ATR, while MT5 draws simple averages.

## Safety built in

- Refuses to run on a real-money account, or on anything but gold.
- Stops for the day after 2 losing trades, counting your own. A day is the broker's server day.
- Skips a trade that could lose more than 2% of the balance, or when the spread is above $0.50.
- One trade at a time, and none while you have your own gold trade open. No averaging down, no bigger lots after a loss.

## Install (Windows or Mac, MetaTrader 5 desktop)

**Quick way on Windows:** open MetaTrader 5 once, put `Install-Bot.bat` and `GoldBot.mq5` in the same folder, and double-click `Install-Bot.bat`. It does steps 2 and 3. It has not been tried on a Windows PC yet.

The phone app cannot run bots, but it shows the trades if you log in to the same demo account.

1. Open a **demo** account with about $10,000: File > Open an Account.
2. File > Open Data Folder, then `MQL5` > `Experts`. Copy `GoldBot.mq5` there.
3. Double-click it to open MetaEditor and press **F7**. It should say 0 errors.
4. In MetaTrader, open a GOLD (or XAUUSD) chart. Any timeframe works, because the bot reads H1 unless you change its Timeframe setting.
5. In Navigator, right-click Expert Advisors > Refresh, then drag GoldBot onto the chart. Tick **Allow Algo Trading** and press OK.
6. Turn on the **Algo Trading** button in the toolbar. The status shows at the top left of the chart.

Keep MetaTrader open and the computer awake. To stop, turn off Algo Trading. An open trade keeps its SL and TP, but the time limit no longer runs.

## Tested so far

Gold futures, 0.01 lot, $0.40 cost per trade, 2-loss limit on. Average is profit per $1 risked.

| Strategy | Trades | Won | Average, older 60% | Average, newer 40% | Total | Worst drop |
|---|---|---|---|---|---|---|
| **Three agree, H1** | 597 | 55% | 5c | 9c | $1,370 | $518 |
| Three agree, H4 | 138 | 56% | 16c | 3c | $812 | $859 |
| Three agree, M15 (70 days only) | 120 | 55% | 15c | -2c | $97 | $254 |
| Breakout, H1 | 409 | 56% | 13c | 3c | $1,254 | $892 |

Three agree was picked from 420 combinations of RSI, Stochastic and MACD, so part of the result can be luck. The edge is small and not proven.

`python3 test/test_ea.py [candles.csv]` runs the bot's own code against a small stand-in for MetaTrader and compares each trade with a separate Python version of the rules. It does not replace compiling in MetaEditor or a run in the Strategy Tester (Ctrl+R).
