"""The five fighters.

Every agent gets the same view of the market and returns *target weights*:
{coin_id: fraction_of_equity}. Whatever is not allocated stays in THB cash.
The arena turns those targets into trades (with fees) — agents never touch
cash directly, so nobody can cheat.
"""

import json
import os
import re
import urllib.request


def _ma(series, n):
    if len(series) < n:
        return None
    return sum(series[-n:]) / n


def _equal(coins, cap=1.0):
    if not coins:
        return {}
    w = cap / len(coins)
    return {c: w for c in coins}


class Agent:
    id = "base"
    name = "Base"
    emoji = "🤖"
    style = ""

    def decide(self, ctx):
        raise NotImplementedError


class Rocket(Agent):
    """Momentum: rides whatever pumped hardest in the last 24h."""
    id = "rocket"
    name = "Rocket"
    emoji = "🚀"
    style = "Momentum — buys the top 3 gainers of the last 24h, goes to cash when everything is red."

    def decide(self, ctx):
        movers = sorted(
            ((c, d["change_24h"]) for c, d in ctx["market"].items() if d["change_24h"] is not None),
            key=lambda x: x[1], reverse=True,
        )
        winners = [c for c, ch in movers[:3] if ch > 1.0]
        return _equal(winners, 0.95)


class Sniper(Agent):
    """Mean reversion: buys coins that fell well below their 1-day average."""
    id = "sniper"
    name = "Sniper"
    emoji = "🎯"
    style = "Mean reversion — buys coins >4% below their 24h average, sells when they bounce back."

    def decide(self, ctx):
        targets = []
        held = set(c for c, w in ctx["weights"].items() if w > 0.01)
        for c, hist in ctx["history"].items():
            ma = _ma(hist, 48)
            if ma is None:
                continue
            px = hist[-1]
            if px < ma * 0.96:
                targets.append((c, px / ma))
            elif c in held and px < ma * 1.01:
                targets.append((c, px / ma))  # keep holding until it recovers
        targets.sort(key=lambda x: x[1])
        return _equal([c for c, _ in targets[:3]], 0.9)


class Turtle(Agent):
    """Buy and hold the two biggest coins. Never panics."""
    id = "turtle"
    name = "Turtle"
    emoji = "🐢"
    style = "HODL — 60% Bitcoin, 40% Ethereum, holds through everything."

    def decide(self, ctx):
        return {"bitcoin": 0.6, "ethereum": 0.4}


class Surfer(Agent):
    """Trend following with a moving-average crossover."""
    id = "surfer"
    name = "Surfer"
    emoji = "🏄"
    style = "Trend following — holds coins whose 6h average is above their 24h average (max 4)."

    def decide(self, ctx):
        trending = []
        for c, hist in ctx["history"].items():
            fast, slow = _ma(hist, 12), _ma(hist, 48)
            if fast and slow and fast > slow * 1.002:
                trending.append((c, fast / slow))
        trending.sort(key=lambda x: x[1], reverse=True)
        return _equal([c for c, _ in trending[:4]], 0.95)


class ClaudeTrader(Agent):
    """An LLM portfolio manager. Reads the market, writes its own allocation."""
    id = "claude"
    name = "Claude"
    emoji = "🧠"
    style = "LLM brain — Claude reads prices, trends and its own portfolio every tick and picks the allocation."

    def __init__(self, model):
        self.model = model
        self.last_reason = ""

    def _fallback(self, ctx):
        # No API key: a blended rule so the agent still competes.
        self.last_reason = "No ANTHROPIC_API_KEY set — running fallback blend (half Turtle, half Surfer)."
        out = {}
        for part in (Turtle().decide(ctx), Surfer().decide(ctx)):
            for c, w in part.items():
                out[c] = out.get(c, 0) + w * 0.5
        return out

    def decide(self, ctx):
        key = os.environ.get("ANTHROPIC_API_KEY")
        if not key:
            return self._fallback(ctx)

        rows = []
        for c, d in ctx["market"].items():
            hist = ctx["history"].get(c, [])
            ma24 = _ma(hist, 48)
            ma6 = _ma(hist, 12)
            rows.append({
                "coin": c,
                "price_thb": d["price"],
                "change_24h_pct": d["change_24h"],
                "vs_6h_avg_pct": round((d["price"] / ma6 - 1) * 100, 2) if ma6 else None,
                "vs_24h_avg_pct": round((d["price"] / ma24 - 1) * 100, 2) if ma24 else None,
            })
        prompt = (
            "You are one of 5 AI trading agents in a month-long paper-trading competition. "
            "Each agent started with 1000 THB; highest portfolio value at month end wins. "
            "Every trade costs a 0.25% fee, so don't churn without reason.\n\n"
            f"Time: {ctx['now']}\nDays left: {ctx['days_left']:.1f}\n"
            f"Your equity: {ctx['equity']:.2f} THB\n"
            f"Your current weights: {json.dumps({k: round(v, 3) for k, v in ctx['weights'].items()})}\n"
            f"Leaderboard: {json.dumps(ctx['leaderboard'])}\n\n"
            f"Market:\n{json.dumps(rows, indent=1)}\n\n"
            "Reply with ONLY a JSON object: "
            '{"weights": {"<coin>": <fraction>, ...}, "reason": "<one short sentence>"}. '
            "Fractions must sum to <= 1; the rest stays in THB cash. Only use coins listed above."
        )
        body = json.dumps({
            "model": self.model,
            "max_tokens": 400,
            "messages": [{"role": "user", "content": prompt}],
        }).encode()
        req = urllib.request.Request(
            "https://api.anthropic.com/v1/messages", data=body,
            headers={"x-api-key": key, "anthropic-version": "2023-06-01",
                     "content-type": "application/json"},
        )
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                resp = json.load(r)
            text = "".join(b.get("text", "") for b in resp.get("content", []))
            m = re.search(r"\{.*\}", text, re.S)
            data = json.loads(m.group(0))
            weights = {c: float(w) for c, w in data.get("weights", {}).items()
                       if c in ctx["market"] and float(w) > 0}
            self.last_reason = str(data.get("reason", ""))[:200]
            return weights
        except Exception as e:  # never let an API hiccup crash the arena
            self.last_reason = f"API error ({type(e).__name__}) — holding current positions."
            return dict(ctx["weights"])


def all_agents(config):
    return [Rocket(), Sniper(), Turtle(), Surfer(), ClaudeTrader(config["claude_model"])]
