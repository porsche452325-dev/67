"""Offline tests: python -m unittest test_bot"""
import json
import random
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import bot
import dashboard

H = bot.BAR
CFG = dict(json.loads((bot.HERE / "rules.json").read_text()), days=6)


def cfg(**risk):
    c = json.loads(json.dumps(CFG))
    c["markets"] = {"X": {"name": "X", "cost_pct": 0, "always_open": True}}
    c["risk"].update(risk)
    return c


def market(seed, n):
    rng, p, out = random.Random(seed), 100.0, []
    for i in range(n):
        o = p
        p *= 1 + rng.gauss(0.0003, 0.008)
        out.append([i * H, o, max(o, p) * 1.002, min(o, p) * 0.998, p])
    return out


class Fills(unittest.TestCase):
    def trade(self, bars, side="long", tp=20, trail=0, **risk):
        e = bot.Engine(cfg(**risk))
        e.step(0, {"X": [0, 100, 100, 100, 100]}, {"X": {H: dict(side=side, sl=10, tp=tp, trail=trail)}})
        for i, b in enumerate(bars, 1):
            e.step(i * H, {"X": [i * H] + b}, {})
        return e

    def test_enters_next_open_and_risks_half_percent(self):
        e = self.trade([[101, 102, 100, 101], [101, 102, 80, 85]])
        t = e.trades[0]
        self.assertEqual((t["entry"], t["exit"], t["note"]), (101, 91, "stop"))
        self.assertAlmostEqual(e.equity(), 9950)

    def test_stop_wins_when_both_touched(self):
        self.assertEqual(self.trade([[100, 130, 80, 100]]).trades[0]["note"], "stop")

    def test_gap_through_stop_fills_at_open(self):
        self.assertEqual(self.trade([[100, 101, 99, 100], [70, 75, 60, 72]]).trades[0]["exit"], 70)

    def test_short_target(self):
        e = self.trade([[100, 101, 79, 85]], side="short")
        self.assertEqual((e.trades[0]["exit"], e.trades[0]["note"]), (80, "target"))
        self.assertAlmostEqual(e.equity(), 10100)

    def test_trailing_stop_only_moves_up(self):
        e = self.trade([[100, 130, 99, 128], [128, 129, 120, 121], [121, 122, 110, 111]], tp=0, trail=15)
        self.assertEqual((e.trades[0]["exit"], e.trades[0]["note"]), (115, "trailing stop"))

    def test_no_borrowing(self):
        e = self.trade([[100, 101, 99, 100]], risk_pct=50)
        self.assertLessEqual(e.s["open"]["X"]["qty"] * 100, 10000)

    def test_drawdown_halt(self):
        e = self.trade([[100, 101, 99, 100], [100, 101, 91, 91.5]], risk_pct=50, max_drawdown_pct=5)
        self.assertTrue(e.s["halted"])
        self.assertFalse(e.s["open"])


class LiveMatchesBacktest(unittest.TestCase):
    def test_many_small_runs_equal_one_replay(self):
        """Also proves there is no look-ahead: a live run only ever sees prices up to its own time."""
        data = {s: market(i, 3000) for i, s in enumerate(CFG["markets"])}
        begin, stop = 1008 * H, (1008 + 6 * 288) * H
        whole = bot.Engine(CFG)
        whole.s["last"] = {s: b[1007][4] for s, b in data.items()}
        whole.replay(data, {s: bot.signals(CFG["strategies"][CFG["active"]], b) for s, b in data.items()}, begin, stop)
        whole.finish(stop)
        self.assertGreater(len(whole.trades), 5)

        def feed(symbol, days, now):
            return [b for b in data[symbol] if b[0] + H <= now]

        with tempfile.TemporaryDirectory() as d:
            d = Path(d)
            for f in ("rules.json", "template.html"):
                (d / f).write_text((bot.HERE / f).read_text())
            with mock.patch.multiple(bot, HERE=d, STATE=d / "state.json", JOURNAL=d / "journal.csv",
                                     EQUITY=d / "equity.csv", fetch=feed), \
                    mock.patch.object(dashboard, "HERE", d), mock.patch("builtins.print"):
                bot.start(CFG, begin)
                with self.assertRaises(SystemExit):
                    bot.start(CFG, begin)
                rng, now = random.Random(3), begin
                while now < stop + 6 * H:
                    now += rng.choice([100, 12 * H, 14 * H, 90 * H])
                    bot.run(CFG, now)
                dashboard.build()
                live = dashboard.rows("journal.csv")
                curve = dashboard.rows("equity.csv")
        key = lambda t: (t["opened"], t["closed"], t["symbol"], round(float(t["exit"]), 6), round(float(t["qty"]), 6))
        self.assertEqual([key(t) for t in live], [key(t) for t in whole.trades])
        times = [c["time"] for c in curve]
        self.assertEqual(times, sorted(set(times)))  # no repeats, in order
        self.assertLessEqual({bot.iso(begin + 3600 * i) for i in range(1, 144)
                              if (begin + 3600 * i) % 3600 == 0}, set(times))
        self.assertAlmostEqual(float(curve[-1]["equity"]), whole.equity(), 1)


if __name__ == "__main__":
    unittest.main()
