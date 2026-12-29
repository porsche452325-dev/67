---
name: claude-trades-30-days
description: Runs a 30-day "let Claude trade" experiment with written rules, a full trade journal and an honest scorecard that tests whether the results are an edge or just luck. Use when Porsche wants to start, continue, review or scale an AI trading experiment, says "day N of the trading experiment", "log this trade", "is my win rate real", "review my trades", "should I add more money" or "improve my trading rules". Paper trading by default.
---

# Claude trades for 30 days

A repeatable loop: write the rules, trade them exactly, log everything, review,
change one thing at a time, and only then think about size.

## Where this comes from

Based on the published description and chapter list of Relick's video "I Let
Claude Trade for Me for 30 Days" (https://youtu.be/gliGJxErts4). The transcript
was not available when this was written. So:

- From the video's outline: the order of the phases, the full-history ending, and
  the question "high win rate, or just random?"
- Not from the video: every number, gate and formula below. They are defaults.
- Unknown: his actual strategy, market, settings and results. Never state or
  imply what they were. If the user supplies a transcript, update this section
  and offer his method as one `rules.md` version to test.

## Hard rules

1. Paper trade by default. Live needs a clear request from the user, and every
   live order needs their yes on that exact order. Silence is not a yes.
2. No trade without entry, stop, target and size written down first.
3. Never widen a stop, average down, or raise size to win back a loss.
4. Log every trade, losers and mistakes included. Never edit or drop a past row
   to improve the numbers.
5. Take prices from a data source and name it with its timestamp. If there is no
   fresh price, there is no trade. Never estimate a price or a fill.
6. Never promise profit. Report losses as plainly as wins.

## Files

Keep one folder per experiment, `trading/<name>/`:

- `rules.md`: the current rules, with a version (`v1`, `v2`...) and a changelog
- `journal.csv`: one row per trade
- `reviews.md`: dated reviews

`journal.csv` header:

```
opened,closed,symbol,side,entry,stop,target,exit,qty,point_value,fees,rules_version,mode,note
```

`side` is long or short. `mode` is paper or live. `stop` is the original stop,
never a moved one. `point_value` is the money made per 1.0 price move per unit:
1 for stocks and spot crypto, the contract's own value for futures, gold or
forex (look it up with the broker, do not guess). Fees include spread and
funding if the fills do not. Leave `closed` and `exit` empty while a trade is open.

## The built-in bot

If `trading/claude-30/` exists in the repo, it is a running experiment: use it
instead of starting another. Read its `README.md`, then:

- "How is it going" / "day N": run `python3 bot.py run` there, then report from
  `state.json`, `journal.csv` and `equity.csv`.
- "Review": run the scorecard on its `journal.csv` (with `--account` set to the
  `account` in `rules.json`), then follow phases 3 and 4.
  Test an idea by adding it to `KINDS` in `research.py`, and judge it on the newer
  part. Checking many ideas there wears it out, so say how many were tried (40 so far).
- Change rules only in `rules.json`, with a new `version`, after the user agrees.
- Never hand-edit the journal, equity or state files.

## Phase 1: Set up (day 0)

Read existing files first; if an experiment is running, continue it.
Otherwise ask only for what is missing: market, account size, timeframe, and
strategy. Then write `rules.md` with:

- Market, session hours and data source
- Entry: conditions two people would judge the same way from the same chart
- Exit: stop, target, time exit
- Risk per trade (default 0.5% of the account), max open trades (default 2),
  daily loss limit (default 2%), experiment drawdown stop (default 10%)
- Conditions for standing aside, such as major news

If the user has no strategy, offer two or three simple ones to test, and say
they are untested candidates, not recommendations. Show the rules and get a yes
before day 1. Where history is available, check the rules on past data first,
including costs, and keep the most recent part unseen until the end.

## Phase 2: Each trading day

1. Read `rules.md` and the journal. If the daily loss limit or drawdown stop has
   been hit, stop and say so.
2. Update open trades from fresh prices. If a bar touched both the stop and the
   target, record the stop.
3. Check the rules. "No trade today" is a normal answer.
4. For a valid setup, show one ticket: symbol, side, entry, stop, target, size,
   money at risk, reward-to-risk, and which rule each condition meets.
   Size = (account x risk %) / (|entry - stop| x point_value), rounded down.
5. Log it, then finish with a short day summary.

If the `trader-*` skills are installed, use them for the matching step: scanner,
news, entry, exit, budget, risk, alerts, broker. These hard rules still apply.

## Phase 3: Review (weekly)

```
python3 scripts/scorecard.py trading/<name>/journal.csv --account 10000
```

The script path is relative to this skill's folder. Add `--mode live` for live
trades and `--bench START END` to compare with buying and holding.

Read the results in this order: expectancy after fees, its 95% range, drawdown,
then win rate. Win rate alone means little: compare it with the breakeven win
rate the script prints. If the 95% range includes zero, say "this could be luck".

Then look for one weakness (by symbol, side, hour or rule broken), using losing
trades and rule breaks as evidence.

## Phase 4: Change one thing

Change one rule per version, bump the version, and write why and what result
would prove the change wrong. New trades carry the new version. Do not merge old
and new versions to reach a bigger sample, and do not tune rules until past
trades look good: that fits noise. Do not change rules in the middle of a trade.

## Phase 5: Scaling

Default is no. Consider it only if the scorecard gate says PASS for the current
version. PASS is a minimum, not proof. Then go paper to smallest live size, and
later raise risk by at most half a step at a time. Go back down after a drawdown
of half the limit.

## Day 30: Full history

Report every trade, not highlights: the scorecard per version, equity path, best
and worst trade, result without the best trade, buy-and-hold comparison, fees
and AI/tool costs, rule breaks, and a verdict of **edge likely**, **unproven** or
**losing**. With few trades, "unproven" is the usual honest answer; extending the
test is better than going live.
