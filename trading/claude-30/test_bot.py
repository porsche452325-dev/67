"""Offline tests: python -m unittest test_bot"""
import json
import random
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import bot
import dashboard

CFG = dict(json.loads((bot.HERE / "rules.json").read_text()), account=10000, min_order=1)
COMBO = dict(name="combo", minutes=15, type="combo", sl=2, tp=3, short=True)
H = 300


def cfg(**risk):
    c = json.loads(json.dumps(CFG))
    c["markets"] = {"X": {"name": "X", "cost_pct": 0, "always_open": True}}
    c["risk"].update({"risk_pct": 0.5, **risk})  # fixed here, so changing rules.json cannot break these
    return c


def market(seed, n):
    rng, p, out = random.Random(seed), 100.0, []
    for i in range(n):
        o = p
        p *= 1 + rng.gauss(0.0003, 0.008)
        out.append([i * H, o, max(o, p) * 1.002, min(o, p) * 0.998, p])
    return out


class Fills(unittest.TestCase):
    def setUp(self):
        bot.use_chart(5)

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

    def test_skips_orders_below_the_minimum(self):
        for minimum, opened in ((400, True), (600, False)):  # this order is worth $500
            e = bot.Engine(dict(cfg(), min_order=minimum))
            e.step(0, {"X": [0, 100, 100, 100, 100]}, {"X": {H: dict(side="long", sl=10, tp=20, trail=0)}})
            e.step(H, {"X": [H, 100, 101, 99, 100]}, {})
            self.assertEqual("X" in e.s["open"], opened)
            self.assertEqual(e.equity(), 10000)

    def test_drawdown_halt(self):
        e = self.trade([[100, 101, 99, 100], [100, 101, 91, 91.5]], risk_pct=50, max_drawdown_pct=5)
        self.assertTrue(e.s["halted"])
        self.assertFalse(e.s["open"])


class RsiSignals(unittest.TestCase):
    def setUp(self):
        bot.use_chart(5)

    def test_waits_for_rsi_to_cross_back(self):
        bars = market(5, 6000)
        rule = dict(type="rsi_dip", minutes=15, sl=2, tp=3, short=True, confirm=True, trend=False)
        blocks = bot.resample(bars, 15)
        r = dict(zip([b[0] + 900 for b in blocks], bot.rsi([b[4] for b in blocks])))
        sigs = bot.signals(rule, bars)
        self.assertEqual({s["side"] for s in sigs.values()}, {"long", "short"})
        for t, s in sigs.items():
            if s["side"] == "long":
                self.assertTrue(r[t - 900] < 30 <= r[t])
            else:
                self.assertTrue(r[t - 900] > 70 >= r[t])
        filtered = bot.signals(dict(rule, trend=True), bars)
        self.assertLess(len(filtered), len(sigs))
        self.assertLessEqual(set(filtered), set(sigs))


class ElliottWaves(unittest.TestCase):
    def setUp(self):
        bot.use_chart(5)

    def points(self, *prices, first_high=False):
        return [(bool(i % 2) != first_high, p) for i, p in enumerate(prices)]

    def test_counts(self):
        cases = {(100, 110, 105): 3,                 # wave 2 pulls back half
                 (100, 110, 99): None,               # wave 2 below the start of wave 1
                 (100, 110, 109): None,              # too shallow to be a wave 2
                 (100, 110, 105, 125, 118): 5,       # clean 1-2-3-4
                 (100, 110, 105, 125, 109): None,    # wave 4 overlaps wave 1, too deep for a wave 2
                 (100, 120, 110, 125, 121): None}    # wave 3 shorter than wave 1
        for prices, wave in cases.items():
            self.assertEqual(bot.elliott(self.points(*prices), "long"), wave, prices)
            flipped = self.points(*[300 - p for p in prices], first_high=True)
            self.assertEqual(bot.elliott(flipped, "short"), wave, prices)
            bounce = self.points(*prices, prices[-1] + 1)  # the next leg up has already begun
            self.assertEqual(bot.elliott(bounce, "long"), wave, prices)

    def test_signals_never_change_when_new_candles_arrive(self):
        bars = market(8, 6000)
        for rule in (COMBO, dict(COMBO, elliott=True), dict(CFG["strategy"], minutes=15)):
            full = bot.signals(rule, bars)
            self.assertGreater(len(full), 3)
            for n in (3500, 4201, 5000):
                seen = bars[n - 1][0] + H
                self.assertEqual(bot.signals(rule, bars[:n]),
                                 {t: v for t, v in full.items() if t <= seen})

    def test_stochastic_and_macd(self):
        flat = [[i, 10, 10, 10, 10] for i in range(60)]
        self.assertEqual(bot.stochastic(flat)[0][-1], 50)
        up = [[i, i, i + 1, i, i + 1] for i in range(60)]
        self.assertAlmostEqual(bot.stochastic(up)[0][-1], 100)
        line, sig = bot.macd([float(i) for i in range(200)])
        self.assertAlmostEqual(line[-1], 7, 3)  # a steady climb of 1 settles at (26 - 12) / 2
        self.assertAlmostEqual(sig[-1], 7, 3)


class BlankDays(unittest.TestCase):
    """Yahoo can leave a finished day blank for hours."""
    D = bot.DAY

    def setUp(self):
        bot.use_chart(1440)

    def yahoo(self, times, price):
        v = [price(t) for t in times]
        return dict(timestamp=times, indicators=dict(quote=[dict(open=v, high=v, low=v, close=v)]))

    def get(self, hours):
        D = self.D
        daily = self.yahoo([0, D, 2 * D, 3 * D], lambda t: None if t == 2 * D else 10)
        hourly = self.yahoo([2 * D + 3600 * h for h in hours], lambda t: 50 + (t % D) // 3600)
        with mock.patch.object(bot, "download", lambda s, interval, **k: daily if interval == "1d" else hourly):
            return bot.fetch("X", 3 * D + 2000)

    def test_filled_from_hourly(self):
        self.assertEqual(self.get(range(24))[-1], [2 * self.D, 50, 73, 50, 73])

    def test_not_filled_from_half_a_day(self):
        self.assertEqual(self.get(range(12))[-1][0], self.D)

    def test_run_waits_instead_of_skipping(self):
        D, conf = self.D, dict(CFG, markets={"X": {"name": "X", "cost_pct": 0, "always_open": True}})
        bars = [[i * D, 10, 11, 9, 10] for i in range(300)]
        with tempfile.TemporaryDirectory() as d, mock.patch("builtins.print"):
            state = Path(d) / "state.json"
            with mock.patch.multiple(bot, STATE=state, JOURNAL=Path(d) / "j", EQUITY=Path(d) / "e"):
                with mock.patch.object(bot, "fetch", lambda s, n: [b for b in bars if b[0] + D <= n]):
                    bot.start(conf, 295 * D)
                with mock.patch.object(bot, "fetch", lambda s, n: [b for b in bars if b[0] + D <= n and b[0] != 296 * D]):
                    bot.run(conf, 299 * D + 7200)
                self.assertEqual(json.loads(state.read_text())["next"], 296 * D)
                with mock.patch.object(bot, "fetch", lambda s, n: [b for b in bars if b[0] + D <= n]):
                    bot.run(conf, 299 * D + 7200)
                self.assertEqual(json.loads(state.read_text())["next"], 299 * D)


class LiveMatchesBacktest(unittest.TestCase):
    """Many irregular live runs must give the same trades as one replay.

    Also proves there is no look-ahead: a live run only ever sees prices up to its own time.
    """

    def check(self, strategy, warmup, length):
        bot.use_chart(strategy["minutes"])
        bar = bot.BAR
        conf = dict(CFG, strategy=strategy, days=length * bar // bot.DAY)
        data = {s: [[b[0] // H * bar] + b[1:] for b in market(i, warmup + length + 50)]
                for i, s in enumerate(CFG["markets"])}
        begin, stop = warmup * bar, (warmup + length) * bar
        whole = bot.Engine(conf)
        whole.s["last"] = {s: b[warmup - 1][4] for s, b in data.items()}
        whole.replay(data, {s: bot.signals(strategy, b) for s, b in data.items()}, begin, stop)
        whole.finish(stop)
        self.assertGreater(len(whole.trades), 5)

        def feed(symbol, now):
            return [b for b in data[symbol] if b[0] + bar <= now]

        with tempfile.TemporaryDirectory() as d:
            d = Path(d)
            (d / "rules.json").write_text(json.dumps(conf))
            (d / "template.html").write_text((bot.HERE / "template.html").read_text())
            with mock.patch.multiple(bot, HERE=d, STATE=d / "state.json", JOURNAL=d / "journal.csv",
                                     EQUITY=d / "equity.csv", fetch=feed), \
                    mock.patch.object(dashboard, "HERE", d), mock.patch("builtins.print"):
                bot.start(conf, begin)
                with self.assertRaises(SystemExit):
                    bot.start(conf, begin)
                rng, now = random.Random(3), begin
                while now < stop + 6 * bar:
                    now += int(rng.choice([.3, 12, 14, 90]) * bar)
                    bot.run(conf, now)
                dashboard.build()
                live, curve = dashboard.rows("journal.csv"), dashboard.rows("equity.csv")
        key = lambda t: (t["opened"], t["closed"], t["symbol"], round(float(t["exit"]), 6), round(float(t["qty"]), 6))
        self.assertEqual([key(t) for t in live], [key(t) for t in whole.trades])
        times = [c["time"] for c in curve]
        self.assertEqual(times, sorted(set(times)))  # no repeats, in order
        self.assertLessEqual({bot.iso(t) for t in range(begin, stop, bar) if t % 3600 == 0}, set(times))
        self.assertAlmostEqual(float(curve[-1]["equity"]), whole.equity(), 1)

    def test_running_strategy_on_daily_candles(self):
        self.check(CFG["strategy"], 300, 365)

    def test_five_tools_on_15_minutes(self):
        self.check(dict(COMBO, elliott=True), 1008, 24 * 288)


if __name__ == "__main__":
    unittest.main()
