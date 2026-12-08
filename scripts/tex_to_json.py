#!/usr/bin/env python3
"""Convert the puzzle archives in tex/ to JSON for the web app.

Usage: python3 scripts/tex_to_json.py OUT_DIR

Writes OUT_DIR/<game>.json for tango, queens, zip and patches. Coordinates in the JSON use
r = row from the TOP (0 = top row) and c = column from the left, unlike the .tex files (row 0 = bottom).
Every puzzle has id, date (YYYY-MM-DD), weekday (0 = Monday ... 6 = Sunday) and size.

tango.json: [{"id": 789, "date": "2026-12-05", "weekday": 6, "size": 6,
              "givens": [[r, c, v], ...],            v: 1 = sun, 2 = moon
              "edges": [[r1, c1, r2, c2, eq], ...]}]  eq: 1 for "=", 0 for "x"

queens.json:  {..., "regions": [[region index per cell, row by row], ...]}
zip.json:     {..., "nodes": [[r, c], ...] in order 1..K,
               "walls": [[r1, c1, r2, c2], ...]}       wall between two neighbouring cells
patches.json: {..., "clues": [[r, c, shape, area], ...]}  shape: "any" | "square" | "wide" | "tall";
                                                         area: number or null when not given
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


def entries(game):
    pat = re.compile(r"^\\%spuzzle\{(.+?) \(\\#(\d+)\)\}\{(\d+)\}\{(\d+)\}\{[\d.]+\}\{(.*)\}(?:\\hfill)?$" % game)
    for line in (ROOT / "tex" / f"{game}_puzzles.tex").read_text().splitlines():
        m = pat.match(line)
        if m:
            date_s, num, cols, rows, body = m.groups()
            d = datetime.strptime(date_s, "%B %d, %Y")
            yield {"id": int(num), "date": d.strftime("%Y-%m-%d"), "weekday": d.weekday(), "size": int(rows)}, int(cols), int(rows), body


def queens():
    out = []
    for base, cols, rows, body in entries("queens"):
        assert cols == rows
        grid = [[-1] * cols for _ in range(rows)]
        for x0, x1, y, color in re.findall(r"\\qspan\{(\d+)\}\{(\d+)\}\{(\d+)\}\{(\d+)\}", body):
            for x in range(int(x0), int(x1)):
                grid[rows - 1 - int(y)][x] = int(color)
        for x, y, color in re.findall(r"\\qcell\{(\d+)\}\{(\d+)\}\{(\d+)\}", body):
            grid[rows - 1 - int(y)][int(x)] = int(color)
        assert all(v >= 0 for row in grid for v in row), base
        out.append({**base, "regions": grid})
    return out


def zip_():
    out = []
    for base, cols, rows, body in entries("zip"):
        assert cols == rows
        nodes = sorted((int(k), rows - 1 - int(y), int(x)) for x, y, k in re.findall(r"\\znode\{(\d+)\}\{(\d+)\}\{(\d+)\}", body))
        assert [k for k, _, _ in nodes] == list(range(1, len(nodes) + 1)), base
        walls = []
        for kind, x, y in re.findall(r"\\zwall(v|h)\{(\d+)\}\{(\d+)\}", body):
            c, r = int(x), rows - 1 - int(y)
            if kind == "v":   # right edge of the cell
                walls.append([r, c, r, c + 1])
            else:             # bottom edge of the cell
                walls.append([r, c, r + 1, c])
        out.append({**base, "nodes": [[r, c] for _, r, c in nodes], "walls": sorted(walls)})
    return out


def patches():
    out = []
    shapes = {"pany": "any", "psquare": "square", "pwide": "wide", "ptall": "tall"}
    for base, cols, rows, body in entries("patches"):
        assert cols == rows
        clues = []
        for kind, x, y, area in re.findall(r"\\(pany|psquare|pwide|ptall)\{(\d+)\}\{(\d+)\}\{([^}]*)\}", body):
            clues.append([rows - 1 - int(y), int(x), shapes[kind], None if area == "?" else int(area)])
        out.append({**base, "clues": sorted(clues, key=lambda c: (c[0], c[1]))})
    return out


def main():
    out_dir = Path(sys.argv[1])
    out_dir.mkdir(parents=True, exist_ok=True)
    for name, fn in (("tango", tango), ("queens", queens), ("zip", zip_), ("patches", patches)):
        data = fn()
        (out_dir / f"{name}.json").write_text(json.dumps(data, separators=(",", ":")))
        print(f"wrote {len(data)} {name} puzzles")


if __name__ == "__main__":
    main()
