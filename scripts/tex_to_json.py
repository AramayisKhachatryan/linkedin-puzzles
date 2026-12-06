#!/usr/bin/env python3
"""Convert the puzzle archives in tex/ to JSON for the web app.

Usage: python3 scripts/tex_to_json.py OUT_DIR

Writes OUT_DIR/tango.json. Coordinates in the JSON use r = row from the TOP
(0 = top row) and c = column from the left, unlike the .tex files (row 0 = bottom).

tango.json: [{"id": 789, "date": "2026-12-05", "weekday": 6, "size": 6,
              "givens": [[r, c, v], ...],            v: 1 = sun, 2 = moon
              "edges": [[r1, c1, r2, c2, eq], ...]}]  eq: 1 for "=", 0 for "x"
weekday: 0 = Monday ... 6 = Sunday.
"""
import json
import re
import sys
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENTRY = re.compile(r"^\\tangopuzzle\{(.+?) \(\\#(\d+)\)\}\{(\d+)\}\{(\d+)\}\{[\d.]+\}\{(.*)\}(?:\\hfill)?$")
MACRO = re.compile(r"\\(sun|moon|heq|hneq|veq|vneq)\{(\d+)\}\{(\d+)\}")


def tango():
    out = []
    for line in (ROOT / "tex" / "tango_puzzles.tex").read_text().splitlines():
        m = ENTRY.match(line)
        if not m:
            continue
        date_s, num, cols, rows, body = m.groups()
        cols, rows = int(cols), int(rows)
        assert cols == rows, line[:80]
        d = datetime.strptime(date_s, "%B %d, %Y")
        givens, edges = [], []
        for kind, x, y in MACRO.findall(body):
            c, row = int(x), int(y)
            r = rows - 1 - row
            if kind in ("sun", "moon"):
                givens.append([r, c, 1 if kind == "sun" else 2])
            elif kind in ("heq", "hneq"):
                edges.append([r, c, r, c + 1, int(kind == "heq")])
            else:  # vertical: between (c,row) and (c,row+1); row+1 is the cell above
                edges.append([r - 1, c, r, c, int(kind == "veq")])
        givens.sort()
        edges.sort()
        out.append({"id": int(num), "date": d.strftime("%Y-%m-%d"), "weekday": d.weekday(),
                    "size": rows, "givens": givens, "edges": edges})
    return out


def main():
    out_dir = Path(sys.argv[1])
    out_dir.mkdir(parents=True, exist_ok=True)
    data = tango()
    (out_dir / "tango.json").write_text(json.dumps(data, separators=(",", ":")))
    print(f"wrote {len(data)} tango puzzles to {out_dir / 'tango.json'}")


if __name__ == "__main__":
    main()
