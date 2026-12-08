#!/usr/bin/env python3
"""Fetch new daily LinkedIn puzzles and add them to the archive.

    python3 scripts/fetch_puzzles.py fetch OUT.json   # download every puzzle missing up to today
    (cd app && npx tsx scripts/verify-new.ts OUT.json OK.json)  # keep only uniquely solvable ones matching the published answer
    python3 scripts/fetch_puzzles.py apply OK.json    # add them with add_puzzle.py

scripts/daily_update.sh runs all three steps and rebuilds the PDFs.

Sources (both embed the full puzzle as JSON, checked against the archive):
  Queens, Tango, Zip: https://wordanswer.today/linkedin-<game>-answers/<number>
  Patches:            https://awa.games/linkedin-games/patches/<number>/
Never use bloxodes.com: it serves the same placeholder puzzle for every date.
"""
import json
import re
import subprocess
import sys
import tempfile
import urllib.request
from datetime import date, datetime, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
GAMES = ["queens", "tango", "zip", "patches"]


def payload(path):
    t = open(path, errors="ignore").read()
    s = ""
    for c in re.findall(r'self\.__next_f\.push\((\[.*?\])\)</script>', t, re.S):
        try:
            j = json.loads(c)
        except Exception:
            continue
        if len(j) > 1 and isinstance(j[1], str):
            s += j[1]
    return s

def obj_around(s, key_pat):
    """Return the JSON object (dict) that contains the first match of key_pat."""
    i = re.search(key_pat, s).start()
    depth, j = 0, i
    while j > 0:
        j -= 1
        ch = s[j]
        if ch == "}": depth += 1
        elif ch == "{":
            if depth == 0:
                try:
                    o, _ = json.JSONDecoder().raw_decode(s[j:])
                    if key_pat.strip('"').split('"')[0] in json.dumps(o) and "puzzleDate" in o:
                        return o
                except Exception:
                    pass
            else:
                depth -= 1
    raise ValueError("not found")

def wa_obj(path):
    s = payload(path)
    return obj_around(s, r'"puzzleDate"')

def queens(path):
    o = wa_obj(path); g = o["colorGrid"]; n = len(g)
    parts = []
    for r in range(n):
        y = n - 1 - r; c = 0
        while c < n:
            c2 = c
            while c2 < n and g[r][c2] == g[r][c]: c2 += 1
            parts.append(f"\\qspan{{{c}}}{{{c2}}}{{{y}}}{{{g[r][c]}}}"); c = c2
    parts.append(f"\\draw[black!35, thin] (0,0) grid ({n},{n});")
    for r in range(n):
        y = n - 1 - r
        for x in range(1, n):
            if g[r][x] != g[r][x - 1]: parts.append(f"\\qbv{{{x}}}{{{y}}}")
        if r > 0:
            for c in range(n):
                if g[r][c] != g[r - 1][c]: parts.append(f"\\qbh{{{c}}}{{{y + 1}}}")
    app = {"regions": g}
    sol = sorted(p["row"] * n + p["col"] for p in o["answerPositions"])
    return o["puzzleDate"], o["puzzleId"], n, " ".join(parts), app, sol

def tango(path):
    o = wa_obj(path); n = o["gridSize"]; parts = []; givens = []; edges = []
    for gv in o["givens"]:
        parts.append(f"\\{gv['value']}{{{gv['col']}}}{{{n - 1 - gv['row']}}}")
        givens.append([gv["row"], gv["col"], 1 if gv["value"] == "sun" else 2])
    for k in o["constraints"]:
        (a, b) = k["cells"]; eq = k["type"] == "same"
        if a["row"] == b["row"]:
            c = min(a["col"], b["col"]); r = a["row"]
            parts.append(f"\\{'heq' if eq else 'hneq'}{{{c}}}{{{n - 1 - r}}}"); edges.append([r, c, r, c + 1, int(eq)])
        else:
            r = min(a["row"], b["row"]); c = a["col"]
            parts.append(f"\\{'veq' if eq else 'vneq'}{{{c}}}{{{n - 2 - r}}}"); edges.append([r, c, r + 1, c, int(eq)])
    sol = [1 if v == "sun" else 2 for row in o["answerGrid"] for v in row]
    return o["puzzleDate"], o["puzzleId"], n, " ".join(parts), {"givens": sorted(givens), "edges": sorted(edges)}, sol

def zip_(path):
    o = wa_obj(path); n = o["gridCols"]; assert o["gridRows"] == n
    nodes = sorted(o["numberedCells"], key=lambda x: x["number"])
    walls_raw = o["walls"] if "walls" in o else o["rawOfficialFields"]["walls"]
    parts = []; walls = []
    for w in walls_raw:
        c, r, side = w["col"], w["row"], w["side"]
        if side == "left": c, side = c - 1, "right"
        if side == "top": r, side = r - 1, "bottom"
        if side == "right":
            parts.append(f"\\zwallv{{{c}}}{{{n - 1 - r}}}"); walls.append([r, c, r, c + 1])
        else:
            parts.append(f"\\zwallh{{{c}}}{{{n - 1 - r}}}"); walls.append([r, c, r + 1, c])
    for x in nodes:
        parts.append(f"\\znode{{{x['col']}}}{{{n - 1 - x['row']}}}{{{x['number']}}}")
    app = {"nodes": [[x["row"], x["col"]] for x in nodes], "walls": sorted(walls)}
    return o["puzzleDate"], o["puzzleId"], n, " ".join(parts), app, o["answerCellIdxes"]

def patches(path):
    t = open(path).read()
    for m in re.finditer(r'<script[^>]*application/json[^>]*>(.*?)</script>', t, re.S):
        if '"board"' in m.group(1):
            o = json.loads(m.group(1)); break
    n = o["grid"]["cols"]; assert o["grid"]["rows"] == n
    mac = {"any": "pany", "square": "psquare", "wide": "pwide", "tall": "ptall"}
    parts = []; clues = []
    for idx, shape, area in o["board"]["clues"]:
        r, c = divmod(idx, n)
        parts.append(f"\\{mac[shape]}{{{c}}}{{{n - 1 - r}}}{{{'?' if area is None else area}}}")
        clues.append([r, c, shape, area])
    sol = [{"r": a, "c": b, "w": w, "h": h} for a, b, w, h in o["answer"]["rectangles"]]
    return o["date"], o["number"], n, " ".join(parts), {"clues": sorted(clues, key=lambda x: (x[0], x[1]))}, sol


PARSERS = {"queens": queens, "tango": tango, "zip": zip_, "patches": patches}


def url(game, num):
    if game == "patches":
        return f"https://awa.games/linkedin-games/patches/{num}/"
    return f"https://wordanswer.today/linkedin-{game}-answers/{num}"


def download(u, dest):
    req = urllib.request.Request(u, headers={"User-Agent": "Mozilla/5.0 (puzzle-archive)"})
    with urllib.request.urlopen(req, timeout=30) as r:
        dest.write_bytes(r.read())


def last_entry(game):
    out = subprocess.run([sys.executable, str(ROOT / "scripts/add_puzzle.py"), "--last", game], capture_output=True, text=True).stdout
    m = re.search(r"#(\d+) on (.+) \(", out)
    return int(m.group(1)), datetime.strptime(m.group(2), "%B %d, %Y").date()


def fetch(out_path, until=None):
    # LinkedIn publishes at midnight US Pacific; UTC-8 is close enough to know which day it is there.
    today = until or (datetime.utcnow() - timedelta(hours=8)).date()
    found, problems = [], []
    with tempfile.TemporaryDirectory() as tmp:
        for game in GAMES:
            num, day = last_entry(game)
            while day < today:
                num, day = num + 1, day + timedelta(days=1)
                f = Path(tmp) / f"{game}_{num}.html"
                try:
                    download(url(game, num), f)
                    d, n_id, size, body, app, sol = PARSERS[game](f)
                except Exception as e:  # missing page or unexpected format
                    problems.append(f"{game} #{num} ({day}): {type(e).__name__}: {e}")
                    break
                if n_id != num or d != day.isoformat():
                    problems.append(f"{game} #{num}: source says #{n_id} on {d}, expected {day}")
                    break
                found.append({"game": game, "num": num, "iso": d, "date": f"{day.strftime('%B')} {day.day}, {day.year}",
                              "size": size, "body": body, "app": app, "answer": sol, "source": url(game, num)})
    Path(out_path).write_text(json.dumps(found))
    for x in found:
        print(f"fetched {x['game']} #{x['num']} ({x['iso']})")
    for p in problems:
        print("could not fetch:", p)


def apply(ok_path):
    stopped = set()
    for x in json.loads(Path(ok_path).read_text()):
        if x["game"] in stopped:
            continue
        r = subprocess.run([sys.executable, str(ROOT / "scripts/add_puzzle.py"), x["game"], x["date"], str(x["num"]),
                            str(x["size"]), str(x["size"]), x["body"]], capture_output=True, text=True)
        print((r.stdout + r.stderr).strip())
        if r.returncode:
            stopped.add(x["game"])


if __name__ == "__main__":
    if len(sys.argv) >= 3 and sys.argv[1] == "fetch":
        fetch(sys.argv[2], date.fromisoformat(sys.argv[3]) if len(sys.argv) > 3 else None)
    elif len(sys.argv) == 3 and sys.argv[1] == "apply":
        apply(sys.argv[2])
    else:
        print(__doc__)
        sys.exit(2)
