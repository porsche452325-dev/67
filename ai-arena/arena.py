"""AI Money Fight — one tick of the arena.

Run this on a schedule (GitHub Actions does it every 30 minutes). Each tick:
  1. fetch live crypto prices in THB
  2. let each of the 5 agents pick target weights
  3. execute the trades (with fees) on its paper account
  4. save state.json, append to history.csv, rewrite LEADERBOARD.md

Usage:
  python arena.py              # live tick (needs internet)
  python arena.py --simulate N # N ticks with fake random-walk prices (offline test)
  python arena.py --reset      # wipe all accounts back to the starting budget
"""

import argparse
import csv
import json
import os
import random
import time
import urllib.parse
import urllib.request
from datetime import datetime, timezone, timedelta

from agents import all_agents

HERE = os.path.dirname(os.path.abspath(__file__))
STATE = os.path.join(HERE, "state.json")
HISTORY = os.path.join(HERE, "history.csv")
BOARD = os.path.join(HERE, "LEADERBOARD.md")
BKK = timezone(timedelta(hours=7))


def load_config():
    with open(os.path.join(HERE, "config.json")) as f:
        return json.load(f)


# ---------------------------------------------------------------- prices
def fetch_prices(coins):
    url = "https://api.coingecko.com/api/v3/simple/price?" + urllib.parse.urlencode({
        "ids": ",".join(coins), "vs_currencies": "thb", "include_24hr_change": "true",
    })
    last = None
    for attempt in range(4):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "ai-arena/1.0"})
            with urllib.request.urlopen(req, timeout=30) as r:
                data = json.load(r)
            out = {}
            for c in coins:
                if c in data and data[c].get("thb"):
                    out[c] = {"price": float(data[c]["thb"]),
                              "change_24h": data[c].get("thb_24h_change")}
            if len(out) >= len(coins) // 2:
                return out
            last = RuntimeError(f"only got {len(out)} prices")
        except Exception as e:
            last = e
        time.sleep(5 * (attempt + 1))
    raise RuntimeError(f"price fetch failed: {last}")


def seed_history(st, coins):
    """First run only: preload the last 24h of 30-min prices so every agent can trade from tick one."""
    for c in coins:
        if len(st["price_history"].get(c, [])) >= 48:
            continue
        url = (f"https://api.coingecko.com/api/v3/coins/{c}/market_chart?"
               + urllib.parse.urlencode({"vs_currency": "thb", "days": "1"}))
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "ai-arena/1.0"})
            with urllib.request.urlopen(req, timeout=30) as r:
                pts = [p[1] for p in json.load(r).get("prices", [])]
            st["price_history"][c] = pts[::6][-48:]  # 5-min points -> 30-min
            print(f"seeded {c}: {len(st['price_history'][c])} points")
        except Exception as e:
            print(f"could not seed {c}: {e!r}")
        time.sleep(3)  # stay under the free API rate limit


class FakeMarket:
    """Random-walk prices for offline testing."""
    def __init__(self, coins, seed=1):
        self.rng = random.Random(seed)
        self.px = {c: self.rng.uniform(5, 3_000_000) for c in coins}
        self.hist = {c: [p] for c, p in self.px.items()}

    def tick(self):
        out = {}
        for c in self.px:
            self.px[c] *= 1 + self.rng.gauss(0.0003, 0.012)
            self.hist[c].append(self.px[c])
            ago = self.hist[c][-48] if len(self.hist[c]) >= 48 else self.hist[c][0]
            out[c] = {"price": self.px[c], "change_24h": (self.px[c] / ago - 1) * 100}
        return out


# ---------------------------------------------------------------- state
def new_state(config, agents):
    return {
        "created": datetime.now(BKK).isoformat(),
        "ticks": 0,
        "price_history": {},
        "accounts": {a.id: {"cash": float(config["budget_thb"]), "holdings": {},
                            "trades": 0, "fees_paid": 0.0, "last_note": "",
                            "peak": float(config["budget_thb"]), "max_drawdown": 0.0}
                     for a in agents},
    }


def load_state(config, agents):
    if os.path.exists(STATE):
        with open(STATE) as f:
            st = json.load(f)
        for a in agents:  # tolerate agents added later
            st["accounts"].setdefault(a.id, new_state(config, [a])["accounts"][a.id])
        return st
    return new_state(config, agents)


def save_state(st):
    tmp = STATE + ".tmp"
    with open(tmp, "w") as f:
        json.dump(st, f, indent=1)
    os.replace(tmp, STATE)


def equity(acct, market):
    return acct["cash"] + sum(q * market[c]["price"] for c, q in acct["holdings"].items() if c in market)


def weights(acct, market):
    eq = equity(acct, market)
    if eq <= 0:
        return {}
    return {c: q * market[c]["price"] / eq for c, q in acct["holdings"].items() if c in market and q > 0}


# ---------------------------------------------------------------- trading
def sanitize(target, market):
    t = {c: max(0.0, float(w)) for c, w in (target or {}).items() if c in market}
    s = sum(t.values())
    if s > 1.0:
        t = {c: w / s for c, w in t.items()}
    return t


def rebalance(acct, target, market, fee_rate, threshold):
    eq = equity(acct, market)
    cur = weights(acct, market)
    coins = set(cur) | set(target)
    trades = 0
    # sells first to free cash
    for c in sorted(coins, key=lambda c: target.get(c, 0) - cur.get(c, 0)):
        diff = target.get(c, 0) - cur.get(c, 0)
        full_exit = target.get(c, 0) == 0 and cur.get(c, 0) > 0
        if abs(diff) < threshold and not full_exit:
            continue
        px = market[c]["price"]
        if diff < 0:
            qty = acct["holdings"][c] if full_exit else min(acct["holdings"].get(c, 0), -diff * eq / px)
            gross = qty * px
            fee = gross * fee_rate
            acct["holdings"][c] = acct["holdings"].get(c, 0) - qty
            if acct["holdings"][c] <= 1e-12:
                acct["holdings"].pop(c)
            acct["cash"] += gross - fee
        else:
            spend = min(diff * eq, acct["cash"])
            if spend < 1:  # less than 1 THB: skip dust
                continue
            fee = spend * fee_rate
            acct["holdings"][c] = acct["holdings"].get(c, 0) + (spend - fee) / px
            acct["cash"] -= spend
        acct["fees_paid"] += fee
        trades += 1
    acct["trades"] += trades
    return trades


# ---------------------------------------------------------------- output
def leaderboard(st, agents, market, budget):
    rows = []
    for a in agents:
        acct = st["accounts"][a.id]
        eq = equity(acct, market)
        rows.append({"agent": a, "equity": eq, "pnl": eq - budget, "pct": (eq / budget - 1) * 100, "acct": acct})
    rows.sort(key=lambda r: r["equity"], reverse=True)
    return rows


def write_board(st, config, agents, market, now, finished):
    rows = leaderboard(st, agents, market, config["budget_thb"])
    medals = ["🥇", "🥈", "🥉", "4️⃣", "5️⃣"]
    end = datetime.fromisoformat(config["end"])
    lines = [
        f"# {config['competition_name']}",
        "",
        f"**5 AI agents · {config['budget_thb']:,} THB each · paper trading on live crypto prices · runs every 30 min, 24/7**",
        "",
        f"Last update: **{now.strftime('%Y-%m-%d %H:%M')} (Bangkok)** · ticks run: {st['ticks']} · "
        + ("🏁 **COMPETITION FINISHED**" if finished else f"ends {end.strftime('%Y-%m-%d %H:%M')}"),
        "",
    ]
    if finished:
        w = rows[0]
        lines += [f"## 🏆 Winner: {w['agent'].emoji} {w['agent'].name} — {w['equity']:,.2f} THB ({w['pct']:+.2f}%)", ""]
    lines += [
        "| # | Agent | Value (THB) | Profit (THB) | Return | Trades | Fees | Max drawdown | Holding now |",
        "|---|---|---:|---:|---:|---:|---:|---:|---|",
    ]
    for i, r in enumerate(rows):
        a, acct = r["agent"], r["acct"]
        w = weights(acct, market)
        hold = ", ".join(f"{c} {v*100:.0f}%" for c, v in sorted(w.items(), key=lambda x: -x[1]) if v >= 0.01)
        cash_pct = acct["cash"] / r["equity"] * 100 if r["equity"] else 100
        hold = (hold + ", " if hold else "") + f"cash {cash_pct:.0f}%"
        lines.append(
            f"| {medals[i]} | {a.emoji} **{a.name}** | {r['equity']:,.2f} | {r['pnl']:+,.2f} | {r['pct']:+.2f}% | "
            f"{acct['trades']} | {acct['fees_paid']:,.2f} | {acct['max_drawdown']*100:.1f}% | {hold} |"
        )
    lines += ["", "## The fighters", ""]
    for a in agents:
        note = st["accounts"][a.id].get("last_note")
        lines.append(f"- {a.emoji} **{a.name}** — {a.style}" + (f"  \n  _Last thought: {note}_" if note else ""))
    lines += ["", "_Paper money only: prices are real (CoinGecko, THB), trades are simulated with a "
              f"{config['fee_rate']*100:.2f}% fee per trade. Full history in `history.csv`._", ""]
    with open(BOARD, "w") as f:
        f.write("\n".join(lines))


def append_history(now, rows):
    new = not os.path.exists(HISTORY)
    with open(HISTORY, "a", newline="") as f:
        w = csv.writer(f)
        if new:
            w.writerow(["time_bkk"] + [r["agent"].id for r in sorted(rows, key=lambda r: r["agent"].id)])
        w.writerow([now.strftime("%Y-%m-%d %H:%M")] +
                   [f"{r['equity']:.2f}" for r in sorted(rows, key=lambda r: r["agent"].id)])


# ---------------------------------------------------------------- tick
def tick(st, config, agents, market, now):
    start = datetime.fromisoformat(config["start"])
    end = datetime.fromisoformat(config["end"])
    finished = now >= end
    live = start <= now < end

    for c, d in market.items():
        h = st["price_history"].setdefault(c, [])
        h.append(d["price"])
        del h[:-config["history_keep"]]

    board = [{"agent": r["agent"].name, "value_thb": round(r["equity"], 2)}
             for r in leaderboard(st, agents, market, config["budget_thb"])]

    if live:
        for a in agents:
            acct = st["accounts"][a.id]
            eq = equity(acct, market)
            ctx = {
                "now": now.isoformat(), "days_left": (end - now).total_seconds() / 86400,
                "market": market, "history": {c: st["price_history"].get(c, []) for c in market},
                "equity": eq, "weights": weights(acct, market), "leaderboard": board,
            }
            try:
                target = sanitize(a.decide(ctx), market)
            except Exception as e:
                print(f"[{a.name}] decide() crashed: {e!r} — holding")
                target = weights(acct, market)
            n = rebalance(acct, target, market, config["fee_rate"], config["rebalance_threshold"])
            if hasattr(a, "last_reason") and a.last_reason:
                acct["last_note"] = a.last_reason

    for a in agents:
        acct = st["accounts"][a.id]
        eq = equity(acct, market)
        acct["peak"] = max(acct["peak"], eq)
        acct["max_drawdown"] = max(acct["max_drawdown"], 1 - eq / acct["peak"])

    st["ticks"] += 1
    rows = leaderboard(st, agents, market, config["budget_thb"])
    return rows, finished


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--simulate", type=int, default=0)
    ap.add_argument("--reset", action="store_true")
    args = ap.parse_args()

    config = load_config()
    agents = all_agents(config)

    if args.reset:
        for p in (STATE, HISTORY, BOARD):
            if os.path.exists(p):
                os.remove(p)
        print("Arena reset.")
        return

    if args.simulate:
        st = new_state(config, agents)
        fake = FakeMarket(config["coins"])
        now = datetime.fromisoformat(config["start"])
        for _ in range(args.simulate):
            market = fake.tick()
            rows, _ = tick(st, config, agents, market, now)
            now += timedelta(minutes=30)
        for r in rows:
            print(f"{r['agent'].emoji} {r['agent'].name:8s} {r['equity']:10.2f} THB  {r['pct']:+7.2f}%  "
                  f"trades={r['acct']['trades']:4d} fees={r['acct']['fees_paid']:.2f}")
        return

    st = load_state(config, agents)
    now = datetime.now(BKK)
    if st["ticks"] == 0:
        seed_history(st, config["coins"])
    market = fetch_prices(config["coins"])
    rows, finished = tick(st, config, agents, market, now)
    save_state(st)
    append_history(now, rows)
    write_board(st, config, agents, market, now, finished)
    for r in rows:
        print(f"{r['agent'].emoji} {r['agent'].name:8s} {r['equity']:10.2f} THB  {r['pct']:+7.2f}%")


if __name__ == "__main__":
    main()
