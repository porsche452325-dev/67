#!/usr/bin/env python3
"""Score a trade journal and test whether the result could be luck."""
import argparse
import csv
import math
import random
import sys
from collections import defaultdict


def num(row, key, line, default=None):
    text = (row.get(key) or "").strip()
    if not text and default is not None:
        return default
    try:
        value = float(text)
    except ValueError:
        sys.exit(f"line {line}: '{key}' is not a number: {text!r}")
    if not math.isfinite(value):
        sys.exit(f"line {line}: '{key}' must be finite")
    return value


def load(path, mode):
    trades, still_open = [], 0
    with open(path, newline="", encoding="utf-8-sig") as f:
        for line, row in enumerate(csv.DictReader(f), 2):
            row_mode = (row.get("mode") or "").strip().lower()
            if row_mode not in ("paper", "live"):
                sys.exit(f"line {line}: mode must be paper or live")
            if row_mode != mode:
                continue
            closed = (row.get("closed") or "").strip()
            has_exit = bool((row.get("exit") or "").strip())
            if not closed and not has_exit:
                still_open += 1
                continue
            if not closed or not has_exit:
                sys.exit(f"line {line}: fill in both 'closed' and 'exit', or neither")
            side = (row.get("side") or "").strip().lower()
            if side not in ("long", "short"):
                sys.exit(f"line {line}: side must be long or short")
            entry, stop, exit_, qty = (num(row, k, line) for k in ("entry", "stop", "exit", "qty"))
            point = num(row, "point_value", line, 1.0)
            fees = num(row, "fees", line, 0.0)
            sign = 1 if side == "long" else -1
            risk = (entry - stop) * sign * qty * point
            if qty <= 0 or point <= 0 or risk <= 0:
                sys.exit(f"line {line}: need qty and point_value above 0, and a stop on the losing side of entry")
            pnl = (exit_ - entry) * sign * qty * point - fees
            trades.append(dict(closed=closed, pnl=pnl, r=pnl / risk, fees=fees,
                               version=(row.get("rules_version") or "").strip() or "unversioned"))
    trades.sort(key=lambda t: t["closed"])  # ISO dates sort correctly as text
    return trades, still_open


def drawdown(trades, account):
    equity = peak = account
    worst = 0.0
    for t in trades:
        equity += t["pnl"]
        peak = max(peak, equity)
        worst = max(worst, (peak - equity) / peak)
    return worst * 100


def mean_range(rs, runs=5000):
    """95% bootstrap range for the average R. Fixed seed: same journal, same answer."""
    rng = random.Random(7)
    means = sorted(sum(rng.choices(rs, k=len(rs))) / len(rs) for _ in range(runs))
    return means[int(runs * 0.025)], means[int(runs * 0.975)]


def report(name, trades, account):
    rs = [t["r"] for t in trades]
    wins = [r for r in rs if r > 0]
    losses = [-r for r in rs if r <= 0]
    n, total = len(trades), sum(t["pnl"] for t in trades)
    print(f"\n== {name}: {n} closed trades ==")
    print(f"Net P&L          {total:+.2f} ({total / account * 100:+.2f}%), fees {sum(t['fees'] for t in trades):.2f}")
    print(f"Win rate         {len(wins) / n * 100:.1f}%")
    if wins and losses:
        w, l = sum(wins) / len(wins), sum(losses) / len(losses)
        print(f"Breakeven needs  {l / (w + l) * 100:.1f}% (avg win {w:.2f}R, avg loss {l:.2f}R)")
    print(f"Expectancy       {sum(rs) / n:+.3f}R per trade")
    low = None
    if n >= 10:
        low, high = mean_range(rs)
        print(f"95% range        {low:+.3f}R to {high:+.3f}R" + ("  <- could be luck" if low <= 0 <= high else ""))
    else:
        print("95% range        needs at least 10 trades")
    dd = drawdown(trades, account)
    print(f"Max drawdown     {dd:.2f}% (closed trades only)")
    print(f"Without best     {total - max(t['pnl'] for t in trades):+.2f}")
    return low, dd


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("journal")
    p.add_argument("--account", type=float, required=True, help="starting account size")
    p.add_argument("--mode", choices=("paper", "live"), default="paper")
    p.add_argument("--min-trades", type=int, default=50)
    p.add_argument("--max-dd", type=float, default=10.0, help="drawdown limit in percent")
    p.add_argument("--bench", nargs=2, type=float, metavar=("START", "END"), help="buy-and-hold prices")
    a = p.parse_args()
    if a.account <= 0 or (a.bench and a.bench[0] <= 0):
        p.error("account and benchmark start must be above 0")
    trades, still_open = load(a.journal, a.mode)
    print(f"Mode: {a.mode}. Open trades not counted: {still_open}")
    if not trades:
        print("No closed trades yet.")
        return
    versions = defaultdict(list)
    for t in trades:
        versions[t["version"]].append(t)
    if len(versions) > 1:
        report("ALL VERSIONS (history only)", trades, a.account)
    results = {v: report(v, ts, a.account) for v, ts in versions.items()}
    if a.bench:
        print(f"\nBuy and hold     {(a.bench[1] / a.bench[0] - 1) * 100:+.2f}%")
    current = trades[-1]["version"]
    low, dd = results[current]
    n = len(versions[current])
    why = []
    if n < a.min_trades:
        why.append(f"{n} of {a.min_trades} trades")
    if low is None or low <= 0:
        why.append("edge not separated from luck")
    if dd > a.max_dd:
        why.append(f"drawdown over {a.max_dd:g}%")
    print(f"\nScaling gate ({current}): " + ("NOT YET: " + ", ".join(why) if why else "PASS (a minimum, not proof)"))


if __name__ == "__main__":
    main()
