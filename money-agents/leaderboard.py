"""Rebuild LEADERBOARD.md from ledger.csv. Score = income - expense (real THB)."""

import csv
import os
from datetime import datetime, timezone, timedelta

HERE = os.path.dirname(os.path.abspath(__file__))
BUDGET = 1000
END = datetime(2026, 12, 31, 23, 59, tzinfo=timezone(timedelta(hours=7)))
AGENTS = {
    "launch": ("👕", "Launch", "Version Zero Drop 001 pre-orders"),
    "editor": ("🎬", "Editor", "Reel-editing service for small businesses"),
    "digital": ("📦", "Digital", "CapCut template + title pack"),
    "merch": ("✨", "Merch", "Origin Spark stickers & keychains"),
    "wildcard": ("🧠", "Affiliate", "Creator-gear affiliate links"),
}


def main():
    stats = {a: {"income": 0.0, "expense": 0.0, "sales": 0} for a in AGENTS}
    path = os.path.join(HERE, "ledger.csv")
    with open(path, newline="") as f:
        for row in csv.DictReader(f):
            a, t = row["agent"].strip(), row["type"].strip()
            if a not in stats or t not in ("income", "expense"):
                continue
            stats[a][t] += float(row["amount_thb"])
            if t == "income":
                stats[a]["sales"] += 1

    rows = sorted(stats.items(), key=lambda kv: kv[1]["income"] - kv[1]["expense"], reverse=True)
    medals = ["🥇", "🥈", "🥉", "4️⃣", "5️⃣"]
    now = datetime.now(timezone(timedelta(hours=7)))
    total = sum(s["income"] - s["expense"] for s in stats.values())
    out = [
        "# 💰 Money Agents — December 2026 (real money)",
        "",
        f"Updated {now:%Y-%m-%d %H:%M} Bangkok · "
        + ("🏁 **FINISHED**" if now >= END else f"{(END - now).days} days left")
        + f" · team total profit: **{total:+,.0f} THB**",
        "",
        "| # | Agent | Profit (THB) | Earned | Spent | Budget left | Sales |",
        "|---|---|---:|---:|---:|---:|---:|",
    ]
    for i, (a, s) in enumerate(rows):
        e, n, desc = AGENTS[a]
        out.append(f"| {medals[i]} | {e} **{n}** — {desc} | {s['income'] - s['expense']:+,.0f} | "
                   f"{s['income']:,.0f} | {s['expense']:,.0f} | {BUDGET - s['expense']:,.0f} | {s['sales']} |")
    out += ["", "_Only money that actually arrived counts. Add entries to `ledger.csv`._", ""]
    with open(os.path.join(HERE, "LEADERBOARD.md"), "w") as f:
        f.write("\n".join(out))
    print("\n".join(out))


if __name__ == "__main__":
    main()
