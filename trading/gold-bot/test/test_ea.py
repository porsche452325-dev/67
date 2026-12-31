"""Runs the bot's real code on candles and compares every trade with a separate Python version of the rules.

python3 test_ea.py [candles.csv]     columns: unix time, open, high, low, close (no header)
Without a file it uses made-up candles. Needs g++. This does not replace compiling in MetaEditor.
"""
import math, random, re, subprocess, sys, tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(HERE.parent.parent / "claude-30"))
import bot  # indicators written separately from the EA


def fake(n=9000):
    r, p, out = random.Random(7), 2500.0, []
    for i in range(n):
        o = p + (r.gauss(0, 6) if i % 115 == 0 else 0)
        c = max(200, o + r.gauss(3 * math.sin(i / 90) / 3, 4))
        out.append([1.7e9 // 3600 * 3600 + i * 3600, o, max(o, c) + abs(r.gauss(0, 2)), min(o, c) - abs(r.gauss(0, 2)), c])
        p = c
    return [[int(b[0])] + [round(x, 2) for x in b[1:]] for b in out]


def three_agree(b):
    """1 or -1 on the first candle where RSI, Stochastic and MACD agree with each other and with EMA 200."""
    c = [x[4] for x in b]
    r, (k, d), (m, g), e = bot.rsi(c), bot.stochastic(b, 14), bot.macd(c), bot.ema(c, 200)
    def agree(i):
        v = (r[i] - 50, k[i] - d[i], m[i] - g[i])
        return 1 if min(v) > 0 else -1 if max(v) < 0 else 0
    out = [0] * len(b)
    for i in range(250, len(b)):
        s = agree(i)
        out[i] = s if s and s != agree(i - 1) and (c[i] - e[i]) * s > 0 else 0
    return out


def reference(b, limit, breakout=False):
    n, ema, atr, e, a = len(b), [], [], b[0][4], 0.0
    for i in range(n):
        e += (b[i][4] - e) * 2 / 201
        if i:
            tr = max(b[i][2], b[i - 1][4]) - min(b[i][3], b[i - 1][4])
            a += (tr - a) / min(i, 14)
        ema.append(e), atr.append(a)
    out, pos, losses, sig, mult = [], None, {}, three_agree(b), 3 if breakout else 2
    def close(i, x, why):
        r = (x - pos[2]) * pos[1]
        if r < 0:
            losses[b[i][0] // 86400] = losses.get(b[i][0] // 86400, 0) + 1
        out.append((*pos[:5], b[i][0], round(x, 2), why))
    for i in range(1001, n):
        o, h, l = b[i][1:4]
        if pos and i - pos[5] >= 60:
            close(i, o, "time"); pos = None
        if not pos:
            j = i - 1; c = b[j][4]; w = b[j - 20:j]
            s = sig[j] if not breakout else 1 if c > max(x[2] for x in w) and c > ema[j] else -1 if c < min(x[3] for x in w) and c < ema[j] else 0
            if s and losses.get(b[i][0] // 86400, 0) < limit:
                pos = (b[i][0], s, o, round(o - s * mult * atr[j], 2), round(o + s * mult * atr[j], 2), i)  # MT5 prices have 2 decimals
        if pos:
            _, s, _, sl, tp, _ = pos
            x = (o, "gap") if (o - sl) * s <= 0 else (sl, "sl") if (l <= sl if s > 0 else h >= sl) else (tp, "tp") if (h >= tp if s > 0 else l <= tp) else None
            if x:
                close(i, *x); pos = None
    return out


def build(tmp):
    src = (HERE.parent / "GoldBot.mq5").read_text()
    src = re.sub(r"(?m)^#(property|include).*$", "", src)
    src = src.replace("MqlRates r[];", "Arr<MqlRates> r;").replace("const MqlRates &r[]", "const Arr<MqlRates> &r")
    (tmp / "bot.inc").write_text(src)
    subprocess.run(["g++", "-std=c++17", "-O1", "-Wall", "-Wno-unused", "-I", str(tmp), "-I", str(HERE), str(HERE / "run.cpp"), "-o", str(tmp / "ea")], check=True)


def main():
    with tempfile.TemporaryDirectory() as d:
        tmp = Path(d); build(tmp); csv = tmp / "b.csv"
        bars = [[float(x) for x in l.split(",")] for l in open(sys.argv[1])] if len(sys.argv) > 1 else fake()
        for b in bars: b[0] = int(b[0])
        csv.write_text("\n".join(",".join(map(str, b)) for b in bars))
        def run(*a):
            p = subprocess.run([str(tmp / "ea"), str(csv), *a], capture_output=True, text=True, check=True)
            return [(int(t), int(s), float(e), float(sl), float(tp), int(x), float(px), w) for t, s, e, sl, tp, x, px, w in (l.split(",") for l in p.stdout.split())], p.stderr
        big = ["bal=10000000", "risk=100"]
        for limit, extra in ((999, []), (2, []), (1, []), (2, ["breakout=1"])):
            got, want = run(f"loss={limit}", *big, *extra)[0], reference(bars, limit, bool(extra))
            assert len(got) == len(want) > 30, (len(got), len(want))
            for g, w in zip(got, want):
                assert g[:2] == w[:2] and g[5] == w[5] and g[7] == w[7] and all(abs(g[k] - w[k]) < .03 for k in (2, 3, 4, 6)), (g, w)
            print(f"ok: {len(got)} trades match with a limit of {limit} losses a day", *extra)
        for name, args, stop in (("real account", ["real=1"], "init=1"), ("not gold", ["symbol=EURUSD"], "init=1"), ("$50 account", ["bal=50", "risk=2"], "init=0"),
                                 ("wide spread", ["spread=0.9", *big], "init=0"), ("own gold trade open", ["manual=1", *big], "init=0"), ("broker refuses", ["reject=1", *big], "init=0")):
            t, err = run(*args); assert not t and stop in err, (name, len(t), err); print("ok: no trades,", name)
        assert run("symbol=XAUUSDm", *big)[0]; print("ok: runs on XAUUSD names")


main()
