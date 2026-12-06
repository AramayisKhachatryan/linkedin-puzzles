# LinkedIn Puzzles: notes for Claude

The repo archives the daily LinkedIn puzzles **Queens, Tango, Zip and Patches**.
`app/` is the app for playing and training (Tango first).

- `tex/<game>_puzzles.tex`: one line per puzzle; format in `docs/PUZZLE_FORMAT.md`.
- `pdf/<game>_puzzles.pdf`: compiled from the `.tex` files; always commit them together.
- `scripts/add_puzzle.py`: the only way to add puzzles (keeps layout, title page and README table in sync).
- `scripts/build_pdfs.sh`: rebuilds the PDFs.
- `app/`: the training web app (TypeScript + Vite, no framework), deployed to GitHub Pages by
  `.github/workflows/pages.yml` on every push to `main`. It reads JSON made by `scripts/tex_to_json.py`
  at build time (`app/public/data/` is generated, not committed). iPhone is the main device.
  Tango mechanics must match LinkedIn's (tap cycles empty → sun → moon, live rule-break stripes).
  Run `npm test` and `npm run build` in `app/` before pushing app changes.
  Difficulty rating and the puzzle generator are described in `docs/TANGO_DIFFICULTY.md`.

Every game has exactly one puzzle per day with consecutive numbers,
so the puzzle for date D is `#(last number) + (D - last date in days)`.
New puzzles appear around midnight US Pacific time.

## Daily update procedure

1. Install LaTeX if `pdflatex` is missing:
   `apt-get install -y --no-install-recommends texlive-latex-base texlive-latex-recommended texlive-pictures`
2. `python3 scripts/add_puzzle.py --last <game>` for each game to see where each archive ends.
   Collect **every** missing date up to today, not only today (a previous run may have failed).
3. For each missing puzzle, search the web (e.g. "LinkedIn Queens #950", "LinkedIn Zip answer December 6 2026")
   and reconstruct the **puzzle as given** (clues, not just the answer) from answer sites, their images or embedded data.
   Known pitfall: bloxodes.com returns the same placeholder puzzle on every date; don't use it.
4. Convert it to the macros in `docs/PUZZLE_FORMAT.md` (row 0 is the **bottom** row).
5. **Verify before adding**: write a quick solver and check that the puzzle has exactly one solution,
   and that it matches the published answer when one is available. If two sources disagree or the solver finds
   0 or several solutions, don't add it.
   Never invent or guess a puzzle.
6. Add it: `python3 scripts/add_puzzle.py <game> "<Month D, YYYY>" <N> <cols> <rows> '<body>'`
   (dates must be added in order; the script refuses gaps).
7. If a puzzle can't be found or verified, record it in `docs/MISSING.md` (date, game, number, reason)
   and leave later dates of that game for the next run, since the archive can't have gaps.
   Remove the line once the puzzle is added.
8. `scripts/build_pdfs.sh`, then `python3 scripts/add_puzzle.py --check <game>` for every game.
9. Commit (`Add daily puzzles for <date>`) and push to `main`. The owner has authorised direct commits and pushes to `main`.
