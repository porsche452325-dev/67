"""Builds dashboard.html, one self-contained page, from the bot's files."""
import csv
import importlib.util
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
SCORE = HERE.parents[1] / ".claude/skills/claude-trades-30-days/scripts/scorecard.py"


def rows(name):
    path = HERE / name
    if not path.exists():
        return []
    with open(path, newline="") as f:
        return list(csv.DictReader(f))


def luck_range(version):
    """95% range of the average result, in R, or None below 10 trades."""
    if not (HERE / "journal.csv").exists():
        return None
    spec = importlib.util.spec_from_file_location("scorecard", SCORE)
    score = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(score)
    trades, _ = score.load(HERE / "journal.csv", "paper")
    rs = [t["r"] for t in trades if t["version"] == version]
    return score.mean_range(rs) if len(rs) >= 10 else None


def build():
    cfg = json.loads((HERE / "rules.json").read_text())
    contest = HERE / "research.json"
    data = dict(cfg=cfg, state=json.loads((HERE / "state.json").read_text()),
                equity=rows("equity.csv"), trades=rows("journal.csv"),
                luck=luck_range(cfg["version"]), contest=json.loads(contest.read_text()) if contest.exists() else None)
    blob = json.dumps(data, separators=(",", ":")).replace("<", "\\u003c")
    html = (HERE / "template.html").read_text().replace("__DATA__", blob)
    (HERE / "dashboard.html").write_text(html)


if __name__ == "__main__":
    build()
