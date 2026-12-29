#!/usr/bin/env python3
"""What could a year with this account look like? Starts it on the 1st of every month since 2016."""
import copy
import json
import time
from datetime import datetime, timezone

import bot

YEAR = 365 * bot.DAY


def main():
    cfg = json.loads((bot.HERE / "rules.json").read_text())
    bot.use_chart(cfg["strategy"]["minutes"])
    now = time.time()
    data = {s: bot.fetch(s, now) for s in cfg["markets"]}
    sigs = {s: bot.signals(cfg["strategy"], b) for s, b in data.items()}
    starts = [int(datetime(y, m, 1, tzinfo=timezone.utc).timestamp()) for y in range(2016, 2100) for m in range(1, 13)
              if datetime(y, m, 1, tzinfo=timezone.utc).timestamp() + YEAR <= now]
    print(f"${cfg['account']} after one year, {len(starts)} start months")
    for risk in (1, 2, 3, 5):
        c, ends, halted = copy.deepcopy(cfg), [], 0
        c["risk"]["risk_pct"] = risk
        for a in starts:
            e = bot.Engine(c)
            e.replay(data, sigs, a, a + YEAR)
            e.finish(a + YEAR)
            ends.append(e.equity())
            halted += bool(e.s["halted"])
        ends.sort()
        n = len(ends)
        print(f"risk {risk}%: worst ${ends[0]:.2f}  low ${ends[n // 10]:.2f}  middle ${ends[n // 2]:.2f}  "
              f"high ${ends[9 * n // 10]:.2f}  best ${ends[-1]:.2f}  lost money {100 * sum(x < cfg['account'] for x in ends) / n:.0f}%"
              f"  stopped {100 * halted / n:.0f}%{'  <- running' if risk == cfg['risk']['risk_pct'] else ''}")


if __name__ == "__main__":
    main()
