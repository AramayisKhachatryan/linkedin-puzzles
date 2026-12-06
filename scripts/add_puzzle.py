#!/usr/bin/env python3
"""Append a daily puzzle to one of the archives in tex/ and keep the layout consistent.

Usage:
    python3 scripts/add_puzzle.py GAME "Month D, YYYY" NUMBER COLS ROWS 'BODY'

    GAME   queens | tango | zip | patches
    BODY   the TikZ macro calls that draw the puzzle, e.g. '\\znode{0}{5}{1} \\znode{5}{0}{2}'
           (see docs/PUZZLE_FORMAT.md for every macro)

Other commands:
    python3 scripts/add_puzzle.py --check GAME   # rebuild the layout and report problems
    python3 scripts/add_puzzle.py --last GAME    # print the latest date and number
    python3 scripts/add_puzzle.py --readme       # refresh the archive table in README.md

The script rewrites the whole puzzle list from its entries, so the layout
(2 puzzles per row, 3 rows per page) and the title page (date range, count)
always match the entries. It refuses duplicate numbers or dates and gaps in numbering.
"""
import re
import sys
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
GAMES = {"queens": "queenspuzzle", "tango": "tangopuzzle", "zip": "zippuzzle", "patches": "patchespuzzle"}
ENTRY_RE = re.compile(r"^\\(\w+puzzle)\{(.+?) \(\\#(\d+)\)\}")


def tex_path(game):
    return ROOT / "tex" / f"{game}_puzzles.tex"


def scale_for(cols, rows):
    s = f"{6 / max(cols, rows):.4f}".rstrip("0").rstrip(".")
    return s


def split(text):
    head, sep, rest = text.partition("\\end{titlepage}\n")
    body, sep2, tail = rest.rpartition("\\end{document}")
    assert sep and sep2, "unexpected file structure"
    entries = [ln.removesuffix("\\hfill") for ln in body.split("\n") if ENTRY_RE.match(ln)]
    return head + sep, entries, sep2 + tail


def parse_date(s):
    return datetime.strptime(s, "%B %d, %Y")


def fmt_date(d):
    return f"{d.strftime('%B')} {d.day}, {d.year}"


def build(head, entries, tail, game):
    parts = ["\n"]
    for i, e in enumerate(entries):
        if i % 2 == 0:
            if i > 0:
                parts.append("\n\\newpage\n" if i % 6 == 0 else "\n\\vspace{1.2em}\n")
            parts.append("\\noindent\n")
            parts.append(e + ("\\hfill\n" if i + 1 < len(entries) else "\n"))
        else:
            parts.append(e + "\n")
    body = "".join(parts)
    first, last = ENTRY_RE.match(entries[0]), ENTRY_RE.match(entries[-1])
    n = len(entries)
    head = re.sub(r"\{\\large .*? -- .*? \(\d+ Puzzles\)\}",
                  lambda m: "{\\large %s -- %s (%d Puzzles)}" % (first.group(2), last.group(2), n), head)
    head = re.sub(r"\(\\#1--\\#\d+\)", lambda m: "(\\#1--\\#%s)" % last.group(3), head)
    return head + body + tail


def validate(entries, game):
    problems = []
    nums = [int(ENTRY_RE.match(e).group(3)) for e in entries]
    dates = [ENTRY_RE.match(e).group(2) for e in entries]
    for i, (a, b) in enumerate(zip(nums, nums[1:])):
        if b != a + 1:
            problems.append(f"numbering jumps from #{a} to #{b}")
    for a, b in zip(dates, dates[1:]):
        if parse_date(b) <= parse_date(a):
            problems.append(f"dates not increasing: {a} -> {b}")
    for e in entries:
        if ENTRY_RE.match(e).group(1) != GAMES[game]:
            problems.append(f"wrong macro in entry: {e[:60]}")
    return problems


README_START, README_END = "<!-- archive-table:start -->", "<!-- archive-table:end -->"
TITLES = {"queens": "👑 Queens", "tango": "☀️🌙 Tango", "zip": "🔢 Zip", "patches": "🧩 Patches"}


def update_readme():
    rows = ["| Game | PDF | Puzzles | From | Latest |", "|---|---|---|---|---|"]
    for game in GAMES:
        _, entries, _ = split(tex_path(game).read_text())
        first, last = ENTRY_RE.match(entries[0]), ENTRY_RE.match(entries[-1])
        rows.append(f"| **{TITLES[game]}** | [**📄 {game}_puzzles.pdf**](pdf/{game}_puzzles.pdf) "
                    f"| {len(entries)} | {first.group(2)} | {last.group(2)} (#{last.group(3)}) |")
    path = ROOT / "README.md"
    text = path.read_text()
    a, b = text.index(README_START) + len(README_START), text.index(README_END)
    path.write_text(text[:a] + "\n" + "\n".join(rows) + "\n" + text[b:])


def main(argv):
    if len(argv) == 2 and argv[1] == "--readme":
        update_readme()
        return 0
    if len(argv) == 3 and argv[1] in ("--check", "--last"):
        game = argv[2]
        text = tex_path(game).read_text()
        head, entries, tail = split(text)
        if argv[1] == "--last":
            m = ENTRY_RE.match(entries[-1])
            print(f"{game}: #{m.group(3)} on {m.group(2)} ({len(entries)} puzzles)")
            return 0
        problems = validate(entries, game)
        rebuilt = build(head, entries, tail, game)
        if rebuilt != text:
            problems.append("layout/title page differ from the canonical rebuild (run add_puzzle to fix)")
        print("\n".join(problems) or f"{game}: OK ({len(entries)} puzzles)")
        return 1 if problems else 0

    if len(argv) != 7 or argv[1] not in GAMES:
        print(__doc__)
        return 2
    game, date_s, num, cols, rows, body = argv[1:]
    num, cols, rows = int(num), int(cols), int(rows)
    date_s = fmt_date(parse_date(date_s))
    path = tex_path(game)
    head, entries, tail = split(path.read_text())
    last = ENTRY_RE.match(entries[-1])
    if num <= int(last.group(3)) or parse_date(date_s) <= parse_date(last.group(2)):
        print(f"refusing: archive already ends at #{last.group(3)} ({last.group(2)})")
        return 1
    if num != int(last.group(3)) + 1:
        print(f"refusing: next puzzle should be #{int(last.group(3)) + 1}, got #{num}")
        return 1
    body = " ".join(body.split())
    entry = "\\%s{%s (\\#%d)}{%d}{%d}{%s}{%s}" % (GAMES[game], date_s, num, cols, rows, scale_for(cols, rows), body)
    entries.append(entry)
    problems = validate(entries, game)
    if problems:
        print("\n".join(problems))
        return 1
    path.write_text(build(head, entries, tail, game))
    update_readme()
    print(f"added {game} #{num} ({date_s})")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
