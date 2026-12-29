# Gold H1 breakout bot (MetaTrader 5, demo only)

`GoldH1Breakout.mq5` is an Expert Advisor. It checks gold once an hour, when an H1 candle closes, and places its own trades with SL and TP.

- **Buy:** the candle closes above the highest high of the 20 candles before it, and above EMA 200.
- **Sell:** the candle closes below the lowest low of the 20 candles before it, and below EMA 200.
- **SL and TP:** 3 x ATR(14) each. **Time limit:** 60 candles.

## Safety built in

- Refuses to run on a real-money account, or on anything but gold.
- Stops for the day after 2 losing trades, counting your own. A day is the broker's server day.
- Skips a trade that could lose more than 2% of the balance, or when the spread is above $0.50.
- One trade at a time, and none while you have your own gold trade open. No averaging down, no bigger lots after a loss.

## Install (Windows or Mac, MetaTrader 5 desktop)

**Quick way on Windows:** open MetaTrader 5 once, put `Install-Bot.bat` and `GoldH1Breakout.mq5` in the same folder, and double-click `Install-Bot.bat`. It does steps 2 and 3. It has not been tried on a Windows PC yet.

The phone app cannot run bots, but it shows the trades if you log in to the same demo account.

1. Open a **demo** account with about $10,000: File > Open an Account.
2. File > Open Data Folder, then `MQL5` > `Experts`. Copy `GoldH1Breakout.mq5` there.
3. Double-click it to open MetaEditor and press **F7**. It should say 0 errors.
4. In MetaTrader, open a GOLD (or XAUUSD) chart. Any timeframe works, because the bot always reads H1.
5. In Navigator, right-click Expert Advisors > Refresh, then drag GoldH1Breakout onto the chart. Tick **Allow Algo Trading** and press OK.
6. Turn on the **Algo Trading** button in the toolbar. The status shows at the top left of the chart.

Keep MetaTrader open and the computer awake. To stop, turn off Algo Trading. An open trade keeps its SL and TP, but the time limit no longer runs.

## Tested so far

Hourly gold futures, about 2 years, 0.01 lot, $0.40 cost per trade, 2-loss limit on: 409 trades, 56% won, about 9 cents average profit per $1 risked. That average was 13 cents in the older 60% of trades and only 3 cents in the newer 40%, which could be luck. The worst drop was about $890, so a small account would not survive it.

`python3 test/test_ea.py [candles.csv]` runs the bot's own code against a small stand-in for MetaTrader and compares each trade with a separate Python version of the rules. It does not replace compiling in MetaEditor or a run in the Strategy Tester (Ctrl+R).
