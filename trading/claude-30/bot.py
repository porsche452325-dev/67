#!/usr/bin/env python3
"""Claude Trades 30 Days: a paper-trading bot. It has no broker connection and cannot use real money.

  python bot.py backtest     compare every strategy on the last 60 days of real 5-minute prices
  python bot.py run          process every candle closed since the last run
  python bot.py start        begin a new experiment (refuses if one exists)

Standard library only. The backtest and the paper account share the Engine class.
"""
import argparse
import csv
import json
import time
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
STATE, JOURNAL, EQUITY = HERE / "state.json", HERE / "journal.csv", HERE / "equity.csv"
FIELDS = ("opened,closed,symbol,side,entry,stop,target,exit,qty,point_value,fees,"
          "rules_version,mode,note").split(",")
BAR = 300  # seconds in one base candle; longer charts are built from these
DAYS = 59   # Yahoo keeps 60 days of 5-minute candles


def iso(t):
    return datetime.fromtimestamp(t, timezone.utc).strftime("%Y-%m-%dT%H:%MZ")


# ------------------------------------------------------------------ data
def fetch(symbol, days, now=None):
    """Closed 5-minute candles from Yahoo as [time, open, high, low, close]."""
    now = now or time.time()
    url = (f"https://query1.finance.yahoo.com/v8/finance/chart/{urllib.parse.quote(symbol)}?"
           + urllib.parse.urlencode({"range": f"{days}d", "interval": "5m"}))
    for attempt in range(4):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
            with urllib.request.urlopen(req, timeout=30) as r:
                return parse(json.load(r), now)
        except Exception as e:
            error = e
            if attempt < 3:
                time.sleep(2 ** (attempt + 1))
    raise RuntimeError(f"no prices for {symbol}: {error}")


def parse(data, now):
    res = data["chart"]["result"][0]
    q = res["indicators"]["quote"][0]
    bars = []
    for row in zip(res["timestamp"], q["open"], q["high"], q["low"], q["close"]):
        t = row[0]
        # Skip gaps, the live quote Yahoo appends, and the candle still forming.
        if None in row or t % BAR or t + BAR > now:
            continue
        bars.append(list(row))
    return bars


def resample(bars, minutes):
    """Group 5-minute bars into UTC-aligned blocks. A block is stamped with its start."""
    size, out = minutes * 60, []
    for t, o, h, l, c in bars:
        b = t - t % size
        if out and out[-1][0] == b:
            x = out[-1]
            x[2], x[3], x[4] = max(x[2], h), min(x[3], l), c
        else:
            out.append([b, o, h, l, c])
    return out


# ------------------------------------------------------------- indicators
def ema(values, n):
    out, k, e = [], 2 / (n + 1), None
    for i, v in enumerate(values):
        e = v if e is None else e + k * (v - e)
        out.append(e if i >= n - 1 else None)
    return out


def wilder(values, n):
    out, a = [], None
    for i, v in enumerate(values):
        if i < n:
            a = (a or 0) + v / n
        else:
            a += (v - a) / n
        out.append(a if i >= n - 1 else None)
    return out


def atr(bars, n=14):
    tr = [b[2] - b[3] if i == 0 else
          max(b[2], bars[i - 1][4]) - min(b[3], bars[i - 1][4]) for i, b in enumerate(bars)]
    return wilder(tr, n)


def rsi(closes, n=14):
    d = [0] + [b - a for a, b in zip(closes, closes[1:])]
    up, dn = wilder([max(x, 0) for x in d], n), wilder([max(-x, 0) for x in d], n)
    return [None if u is None else 100 - 100 / (1 + u / w) if w else 100 for u, w in zip(up, dn)]


# ------------------------------------------------------------- strategies
# Each returns {time the signal candle CLOSED: signal}. `sl`, `tp` and `trail`
# are distances in price. Nothing after the closing candle is used.
def signals(rule, base):
    size = rule["minutes"] * 60
    bars = resample(base, rule["minutes"])
    # The newest block may still be forming: base candles must reach its end.
    while bars and bars[-1][0] + size > base[-1][0] + BAR:
        bars.pop()
    if len(bars) < 210:
        return {}
    c, a, slow = [b[4] for b in bars], atr(bars), ema([b[4] for b in bars], 200)
    out = {}

    def add(i, side):
        out[bars[i][0] + size] = dict(
            side=side, sl=rule["sl"] * a[i], tp=rule.get("tp", 0) * a[i],
            trail=rule.get("trail", 0) * a[i])

    if rule["type"] == "ema_cross":
        f, m = ema(c, 9), ema(c, 21)
        for i in range(200, len(bars)):
            if f[i] > m[i] and f[i - 1] <= m[i - 1]:
                add(i, "long")
            elif f[i] < m[i] and f[i - 1] >= m[i - 1] and rule.get("short"):
                add(i, "short")
    elif rule["type"] == "rsi_dip":
        r, trend = rsi(c), rule.get("trend", True)
        for i in range(200, len(bars)):
            if rule.get("confirm"):  # wait for RSI to come back out of the extreme zone
                low, high = r[i - 1] < 30 <= r[i], r[i - 1] > 70 >= r[i]
            else:
                low, high = r[i] < 30 <= r[i - 1], r[i] > 70 >= r[i - 1]
            if low and (c[i] > slow[i] or not trend):
                add(i, "long")
            elif high and rule.get("short") and (c[i] < slow[i] or not trend):
                add(i, "short")
    elif rule["type"] == "breakout":
        n = rule["n"]
        for i in range(200, len(bars)):
            if c[i] > max(b[2] for b in bars[i - n:i]) and c[i] > slow[i]:
                add(i, "long")
            elif c[i] < min(b[3] for b in bars[i - n:i]) and c[i] < slow[i] and rule.get("short"):
                add(i, "short")
    else:
        raise ValueError(f"unknown strategy {rule['type']}")
    return out


# ----------------------------------------------------------------- engine
class Engine:
    """Paper account. State is plain JSON, so a run can stop and resume anywhere."""

    def __init__(self, cfg, state=None):
        self.cfg = cfg
        self.s = state or dict(cash=cfg["account"], open={}, pending={}, last={}, peak=cfg["account"],
                               max_dd=0.0, halted=None, day=None, day_start=cfg["account"])
        self.trades, self.curve = [], []

    def equity(self):
        s = self.s
        return s["cash"] + sum(p["qty"] * (s["last"][k] - p["entry"]) * p["dir"] for k, p in s["open"].items())

    def close(self, sym, t, price, why):
        s, p = self.s, self.s["open"].pop(sym)
        cost = price * p["qty"] * self.cfg["markets"][sym]["cost_pct"] / 100
        s["cash"] += (price - p["entry"]) * p["dir"] * p["qty"] - cost
        self.trades.append(dict(
            opened=p["opened"], closed=iso(t), symbol=sym, side="long" if p["dir"] > 0 else "short",
            entry=p["entry"], stop=p["first_stop"], target=p["target"] or "", exit=price, qty=p["qty"],
            point_value=1, fees=p["fee"] + cost, rules_version=p["version"], mode="paper", note=why))

    def enter(self, sym, t, price, sig):
        s, risk = self.s, self.cfg["risk"]
        if s["halted"] or sym in s["open"] or len(s["open"]) >= risk["max_open"]:
            return
        eq = self.equity()
        if eq <= s["day_start"] * (1 - risk["daily_loss_pct"] / 100):
            return
        d = 1 if sig["side"] == "long" else -1
        # Size so the stop costs risk_pct, and never borrow: total position value <= equity.
        used = sum(p["qty"] * p["entry"] for p in s["open"].values())
        qty = min(eq * risk["risk_pct"] / 100 / sig["sl"], max(0, eq - used) / price)
        if qty * price < 1:
            return
        fee = price * qty * self.cfg["markets"][sym]["cost_pct"] / 100
        s["cash"] -= fee
        stop = price - d * sig["sl"]
        s["open"][sym] = dict(
            dir=d, entry=price, qty=qty, fee=fee, opened=iso(t), stop=stop, first_stop=stop,
            target=price + d * sig["tp"] if sig["tp"] else None, trail=sig["trail"], best=price,
            version=self.cfg["version"])

    def step(self, t, bars, sigs):
        """One candle: fill the last candle's decisions at the open, check exits, then decide."""
        s = self.s
        day = iso(t)[:10]
        if s["day"] != day:
            s["day"], s["day_start"] = day, self.equity()
        for sym, (_, o, h, l, c) in bars.items():
            if sym in s["pending"]:
                sig = s["pending"].pop(sym)
                s["last"][sym] = o
                if t - sig["at"] <= 3600:  # do not chase an old signal after a market break
                    self.enter(sym, t, o, sig)
            p = s["open"].get(sym)
            if p:
                d = p["dir"]
                worst, best = (l, h) if d > 0 else (h, l)
                if (worst - p["stop"]) * d <= 0:  # stop first if both levels were touched
                    self.close(sym, t, o if (o - p["stop"]) * d < 0 else p["stop"],
                               "stop" if p["stop"] == p["first_stop"] else "trailing stop")
                elif p["target"] and (best - p["target"]) * d >= 0:
                    self.close(sym, t, p["target"], "target")
                elif p["trail"]:
                    p["best"] = max(p["best"], h) if d > 0 else min(p["best"], l)
                    new = p["best"] - d * p["trail"]
                    if (new - p["stop"]) * d > 0:
                        p["stop"] = new
            s["last"][sym] = c
        eq = self.equity()
        s["peak"] = max(s["peak"], eq)
        dd = (1 - eq / s["peak"]) * 100
        s["max_dd"] = max(s["max_dd"], dd)
        if dd >= self.cfg["risk"]["max_drawdown_pct"] and not s["halted"]:
            s["halted"] = iso(t)
            for sym in list(s["open"]):
                self.close(sym, t, s["last"][sym], "drawdown halt")
            s["pending"] = {}
        for sym in bars:
            sig = sigs.get(sym, {}).get(t + BAR)
            if sig and not s["halted"] and sym not in s["open"]:
                s["pending"][sym] = dict(sig, at=t + BAR)
        self.curve.append((t + BAR, self.equity()))

    def replay(self, data, sigs, start, end=float("inf")):
        by_time = {}
        for sym, bars in data.items():
            for b in bars:
                if start <= b[0] < end:
                    by_time.setdefault(b[0], {})[sym] = b
        for t in sorted(by_time):
            self.step(t, by_time[t], sigs)

    def finish(self, t):
        for sym in list(self.s["open"]):
            self.close(sym, t, self.s["last"][sym], "end of test")


# --------------------------------------------------------------- commands
def summary(engine, cfg):
    t = engine.trades
    rs, pnl = [], []
    for x in t:
        d = 1 if x["side"] == "long" else -1
        net = (x["exit"] - x["entry"]) * d * x["qty"] - x["fees"]
        pnl.append(net)
        rs.append(net / (abs(x["entry"] - x["stop"]) * x["qty"]))
    lost = -sum(p for p in pnl if p < 0)
    return dict(trades=len(t), win=100 * sum(p > 0 for p in pnl) / len(t) if t else 0,
                avg_r=sum(rs) / len(rs) if rs else 0, pf=sum(p for p in pnl if p > 0) / lost if lost else 0,
                ret=100 * (engine.equity() / cfg["account"] - 1), dd=engine.s["max_dd"])


def backtest(cfg, data):
    """Judge on the first 60% of the data, then check on the last 40%."""
    first = max(b[0][0] for b in data.values()) + 5 * 86400  # indicator warm-up
    last = max(b[-1][0] for b in data.values()) + BAR
    split = first + int((last - first) * 0.6)
    split -= split % BAR
    results = []
    for name, rule in cfg["strategies"].items():
        sigs = {s: signals(rule, b) for s, b in data.items()}
        row = dict(name=name)
        free = {s: dict(m, cost_pct=0) for s, m in cfg["markets"].items()}
        for part, a, b, markets in (("tune", first, split, cfg["markets"]), ("unseen", split, last, cfg["markets"]),
                                    ("unseen_no_costs", split, last, free)):
            # The drawdown halt is off here so every strategy is judged on the whole period.
            c = dict(cfg, markets=markets, risk=dict(cfg["risk"], max_drawdown_pct=1000))
            e = Engine(c)
            e.replay(data, sigs, a, b)
            e.finish(b)
            row[part] = summary(e, c)
        results.append(row)
    results.sort(key=lambda r: -r["tune"]["avg_r"])
    hold = {part: sum(100 * (next(x for x in reversed(b) if x[0] < z)[4]
                             / next(x for x in b if x[0] >= a)[1] - 1) for b in data.values()) / len(data)
            for part, a, z in (("tune", first, split), ("unseen", split, last))}
    return dict(tune=[iso(first), iso(split)], unseen=[iso(split), iso(last)], hold=hold, results=results)


def append(path, header, rows):
    new = not path.exists()
    with open(path, "a", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        if new:
            w.writerow(header)
        w.writerows(rows)


def start(cfg, now):
    if STATE.exists():
        raise SystemExit("An experiment is already running (state.json). Its history is never overwritten.")
    t = int(now) - int(now) % BAR
    data = {s: fetch(s, 5, now) for s in cfg["markets"]}
    e = Engine(cfg)
    e.s["last"] = {s: b[-1][4] for s, b in data.items()}
    save(dict(started=t, ends=t + cfg["days"] * 86400, next=t, first_prices=dict(e.s["last"]),
              first_version=cfg["version"], account=cfg["account"], engine=e.s))
    append(EQUITY, ["time", "equity", "hold"], [[iso(t), cfg["account"], cfg["account"]]])
    print(f"Started {iso(t)} with ${cfg['account']:,} of paper money, strategy {cfg['active']}")


def save(state):
    tmp = STATE.with_suffix(".tmp")
    tmp.write_text(json.dumps(state, indent=1) + "\n")
    tmp.replace(STATE)


def run(cfg, now):
    if not STATE.exists():
        raise SystemExit("Nothing to run yet. Use: python bot.py start")
    st = json.loads(STATE.read_text())
    if st["next"] >= st["ends"]:
        print("The 30 days are over. See dashboard.html")
        return
    now -= 20 * 60  # gold prices arrive about 10 minutes late, so wait until each candle is settled
    data = {s: fetch(s, DAYS, now) for s in cfg["markets"]}
    # Stop at the last candle that every market has had time to publish.
    end = min(st["ends"], int(now) - int(now) % BAR)
    e = Engine(dict(cfg, account=st["account"]), st["engine"])
    sigs = {s: signals(cfg["strategies"][cfg["active"]], b) for s, b in data.items()}
    # Only step through time whose crypto candles (24/7) have arrived; the rest wait for the next run.
    always = [b for s, b in data.items() if cfg["markets"][s].get("always_open")]
    if always:
        end = min(end, min(b[-1][0] for b in always) + BAR)
        if max(b[0][0] for b in always) > st["next"]:
            raise SystemExit("Stopped for too long: Yahoo no longer has the candles since the last run.")
    if end <= st["next"]:
        print("No new closed candle yet.")
        return
    e.replay(data, sigs, st["next"], end)
    if end >= st["ends"]:
        e.finish(end)
    closes = {s: {b[0] + BAR: b[4] for b in bars} for s, bars in data.items()}
    hold_last, rows = dict(st.get("hold_last") or st["first_prices"]), []
    for i, (t, eq) in enumerate(e.curve):
        hold_last.update({s: c[t] for s, c in closes.items() if t in c})
        hold = st["account"] * sum(hold_last[s] / p for s, p in st["first_prices"].items()) / len(st["first_prices"])
        if i == len(e.curve) - 1:
            eq = e.equity()
        elif t % 3600:  # one point an hour is enough for the chart
            continue
        rows.append([iso(t), round(eq, 2), round(hold, 2)])
    append(EQUITY, ["time", "equity", "hold"], rows)
    append(JOURNAL, FIELDS, [[x[k] for k in FIELDS] for x in e.trades])
    st.update(next=end, hold_last=hold_last, engine=e.s)
    save(st)
    print(f"{iso(end)}: equity ${e.equity():,.2f}, {len(e.trades)} closed, open: {', '.join(e.s['open']) or 'none'}")


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("command", choices=("backtest", "start", "run"))
    a = p.parse_args()
    cfg, now = json.loads((HERE / "rules.json").read_text()), time.time()
    if a.command == "backtest":
        bt = backtest(cfg, {s: fetch(s, DAYS, now) for s in cfg["markets"]})
        (HERE / "backtest.json").write_text(json.dumps(bt, indent=1) + "\n")
        for part in ("tune", "unseen"):
            print(f"\n{part}: {bt[part][0]} to {bt[part][1]}, buy and hold {bt['hold'][part]:+.1f}%")
            for r in bt["results"]:
                x = r[part]
                print(f"  {r['name']:<22}{x['trades']:>5} trades  win {x['win']:5.1f}%  avg {x['avg_r']:+.3f}R"
                      f"  PF {x['pf']:.2f}  return {x['ret']:+6.1f}%  drawdown {x['dd']:.1f}%"
                      + (f"  without costs {r['unseen_no_costs']['ret']:+.1f}%" if part == "unseen" else ""))
        return
    (start if a.command == "start" else run)(cfg, now)
    import dashboard
    dashboard.build()


if __name__ == "__main__":
    main()
