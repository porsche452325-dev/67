#!/usr/bin/env python3
"""Strategy contest: 8 strategies on 5 chart sizes, using all the history Yahoo offers.

The judging rule was fixed before any result was seen: rank by t-score (average result divided
by its uncertainty) on the OLDER 60% of each history, needing 30+ trades. The winner is then
checked on the NEWER 40%. Writes research.json.
"""
import json
import math
import time

import bot

ATR_EXIT, TRAIL = dict(sl=2, tp=3, short=True), dict(sl=2, trail=3)
KINDS = {
    "Average cross": dict(type="ema_cross", sl=1.5, tp=3, short=True),
    "RSI enters extreme": dict(type="rsi_dip", **ATR_EXIT),
    "RSI returns": dict(type="rsi_dip", confirm=True, **ATR_EXIT),
    "Breakout 20, buy only": dict(type="breakout", n=20, **TRAIL),
    "Breakout 55, buy only": dict(type="breakout", n=55, **TRAIL),
    "Breakout 55, buy and sell": dict(type="breakout", n=55, short=True, **TRAIL),
    "Four indicators": dict(type="combo", **ATR_EXIT),
    "All five with Elliott Wave": dict(type="combo", elliott=True, **ATR_EXIT),
}

def score(engine, cfg):
    x = bot.summary(engine, cfg)
    rs = []
    for t in engine.trades:
        d = 1 if t["side"] == "long" else -1
        rs.append(((t["exit"] - t["entry"]) * d * t["qty"] - t["fees"]) / (abs(t["entry"] - t["stop"]) * t["qty"]))
    n = len(rs)
    sd = math.sqrt(sum((r - x["avg_r"]) ** 2 for r in rs) / (n - 1)) if n > 1 else 0
    x["t"] = x["avg_r"] / (sd / math.sqrt(n)) if sd else 0
    by = {}
    for t, r in zip(engine.trades, rs):
        by.setdefault(t["symbol"], []).append(r)
    x["by_market"] = {s: [len(v), round(sum(v) / len(v), 3)] for s, v in by.items()}
    return x


def main():
    now, base = time.time(), json.loads((bot.HERE / "rules.json").read_text())
    # Same conditions for every strategy, whatever the live account uses. No safety stop, so each
    # one is judged over the whole period.
    base.update(account=10000, min_order=1)
    base["risk"].update(risk_pct=1, max_drawdown_pct=1000)
    results, holds, feeds = [], {}, {}
    for minutes, (interval, size, _) in bot.CHARTS.items():
        bot.use_chart(minutes)
        if interval not in feeds:
            feeds[interval] = {s: bot.fetch(s, now) for s in base["markets"]}
        data = feeds[interval]
        first = min(b[0][0] for b in data.values()) if size == bot.DAY else max(b[0][0] for b in data.values())
        first += 200 * max(size, minutes * 60)
        last = max(b[-1][0] for b in data.values()) + size
        split = first + int((last - first) * .6)
        split -= split % size
        parts = (("older", first, split), ("newer", split, last))
        holds[minutes] = {}
        for part, a, z in parts:
            inside = [[b for b in bars if a <= b[0] < z] for bars in data.values()]
            holds[minutes][part] = dict(start=bot.iso(a)[:10], end=bot.iso(z)[:10], hold=sum(
                100 * (b[-1][4] / b[0][1] - 1) for b in inside if b) / sum(1 for b in inside if b))
        for name, rule in KINDS.items():
            sigs = {s: bot.signals(dict(rule, minutes=minutes), b) for s, b in data.items()}
            row = dict(name=name, minutes=minutes)
            for part, a, z in parts:
                e = bot.Engine(base)
                e.replay(data, sigs, a, z)
                e.finish(z)
                row[part] = score(e, base)
            results.append(row)
    ranked = sorted(results, key=lambda r: (r["older"]["trades"] < 30, -r["older"]["t"]))
    (bot.HERE / "research.json").write_text(json.dumps(dict(periods=holds, ranked=ranked), indent=1) + "\n")
    for m, p in holds.items():
        print(m, "min", {k: (v["start"], v["end"], f"hold {v['hold']:+.0f}%") for k, v in p.items()})
    for r in ranked:
        o, n = r["older"], r["newer"]
        print(f"{r['name']:<27}{r['minutes']:>5}m | older n={o['trades']:<4} t={o['t']:+.2f} R={o['avg_r']:+.3f} ret={o['ret']:+7.1f}% dd={o['dd']:.0f}"
              f" | newer n={n['trades']:<4} t={n['t']:+.2f} R={n['avg_r']:+.3f} ret={n['ret']:+7.1f}% dd={n['dd']:.0f}")
    print("WINNER", json.dumps(ranked[0], indent=1))


if __name__ == "__main__":
    main()
