# LinkedIn Puzzles

An archive of the daily LinkedIn puzzles (**Queens, Tango, Zip, Patches**), and later an app for playing and training on them.

## 📚 Puzzle archives (PDF)

<!-- archive-table:start -->
| Game | PDF | Puzzles | From | Latest |
|---|---|---|---|---|
| **👑 Queens** | [**📄 queens_puzzles.pdf**](pdf/queens_puzzles.pdf) | 949 | May 1, 2024 | December 5, 2026 (#949) |
| **☀️🌙 Tango** | [**📄 tango_puzzles.pdf**](pdf/tango_puzzles.pdf) | 789 | October 8, 2024 | December 5, 2026 (#789) |
| **🔢 Zip** | [**📄 zip_puzzles.pdf**](pdf/zip_puzzles.pdf) | 628 | March 18, 2025 | December 5, 2026 (#628) |
| **🧩 Patches** | [**📄 patches_puzzles.pdf**](pdf/patches_puzzles.pdf) | 263 | March 18, 2026 | December 5, 2026 (#263) |
<!-- archive-table:end -->

New puzzles are added every day by a scheduled task (see [Daily updates](#daily-updates)).

## Repository layout

| Path | Contents |
|---|---|
| [`pdf/`](pdf/) | Compiled puzzle books, one per game |
| [`tex/`](tex/) | LaTeX/TikZ sources: one line per puzzle |
| [`docs/PUZZLE_FORMAT.md`](docs/PUZZLE_FORMAT.md) | How each puzzle is encoded (coordinates and macros) |
| [`scripts/add_puzzle.py`](scripts/add_puzzle.py) | Adds a puzzle, keeps the layout, title page and the table above in sync |
| [`scripts/build_pdfs.sh`](scripts/build_pdfs.sh) | Rebuilds the PDFs from `tex/` |

## Building the PDFs

```bash
sudo apt-get install -y --no-install-recommends texlive-latex-base texlive-latex-recommended texlive-pictures
```

```bash
scripts/build_pdfs.sh
```

## Daily updates

A scheduled Claude Code task runs every evening. It finds the new puzzle of each game,
adds it with `scripts/add_puzzle.py`, rebuilds the PDFs and pushes to `main`.
The steps it follows are in [`CLAUDE.md`](CLAUDE.md).
