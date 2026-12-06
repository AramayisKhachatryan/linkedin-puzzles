# LinkedIn Puzzles

An archive of the daily LinkedIn puzzles (**Queens, Tango, Zip, Patches**) and an app for playing and training on them.

## 🎮 [Play: Puzzle Trainer](https://aramayiskhachatryan.github.io/linkedin-puzzles/)

On iPhone: open the link in Safari → Share → **Add to Home Screen** to use it like an app (works offline too).
Tango is playable now: every archived puzzle, unlimited generated puzzles matched to each weekday's difficulty, training by weekday, and your statistics.
How difficulty is measured: [docs/TANGO_DIFFICULTY.md](docs/TANGO_DIFFICULTY.md).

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
| [`scripts/tex_to_json.py`](scripts/tex_to_json.py) | Converts the archives to JSON for the app |
| [`app/`](app/) | The web app (TypeScript + Vite), deployed to GitHub Pages on every push to `main` |

## Developing the app

```bash
cd app && npm install && npm run dev
```

`npm test` checks that every archived Tango puzzle has exactly one solution and that hints are correct.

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
