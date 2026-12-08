# LinkedIn Puzzles: notes for Claude

The repo archives the daily LinkedIn puzzles **Queens, Tango, Zip and Patches**.
`app/` is the app for playing and training all four games.

- `tex/<game>_puzzles.tex`: one line per puzzle; format in `docs/PUZZLE_FORMAT.md`.
- `pdf/<game>_puzzles.pdf`: compiled from the `.tex` files; always commit them together.
- `scripts/add_puzzle.py`: the only way to add puzzles (keeps layout, title page and README table in sync).
- `scripts/build_pdfs.sh`: rebuilds the PDFs.
- `app/`: the training web app (TypeScript + Vite, no framework), deployed to GitHub Pages by
  `.github/workflows/pages.yml` on every push to `main`. It reads JSON made by `scripts/tex_to_json.py`
  at build time (`app/public/data/` is generated, not committed). iPhone is the main device.
  Mechanics must match LinkedIn's, with live rule-break stripes: Tango tap cycles empty → sun → moon;
  Queens tap cycles empty → ✕ → queen, drag marks ✕; Zip drag draws the path from 1, dragging back retracts;
  Patches drag corner to corner draws a patch, tap removes it, clue tiles are shaped like the patch they ask for.
  Each game is `app/src/<game>/rules.ts` (rules + solver) and `game.ts` (board); `shell.ts` is the shared frame.
  Run `npm test` and `npm run build` in `app/` before pushing app changes.
  Difficulty rating and the puzzle generator are described in `docs/TANGO_DIFFICULTY.md`.

Every game has exactly one puzzle per day with consecutive numbers,
so the puzzle for date D is `#(last number) + (D - last date in days)`.
New puzzles appear around midnight US Pacific time.

## Daily update procedure

1. Install LaTeX if `pdflatex` is missing:
   `apt-get install -y --no-install-recommends texlive-latex-base texlive-latex-recommended texlive-pictures`
2. Run `scripts/daily_update.sh`. It finds every puzzle missing up to today (a previous run may have failed),
   downloads it from the sources below, checks it has exactly one solution equal to the published answer,
   adds it with `scripts/add_puzzle.py`, rebuilds the PDFs and runs `--check` for every game.
   Sources (both embed the full puzzle as JSON):
   - Queens, Tango, Zip: `https://wordanswer.today/linkedin-<game>-answers/<number>`
   - Patches: `https://awa.games/linkedin-games/patches/<number>/`
   Known pitfall: bloxodes.com returns the same placeholder puzzle on every date; don't use it.
3. If the script reports a puzzle it couldn't fetch or verify (for example a source changed its format or
   hasn't published yet), search the web for that puzzle and reconstruct the **puzzle as given** (clues, not just
   the answer) from another source. Convert it to the macros in `docs/PUZZLE_FORMAT.md` (row 0 is the **bottom** row),
   verify it the same way (exactly one solution, matching the published answer) and add it with
   `python3 scripts/add_puzzle.py <game> "<Month D, YYYY>" <N> <cols> <rows> '<body>'` (dates in order; no gaps).
   Never invent or guess a puzzle. If it still can't be verified, record it in `docs/MISSING.md`
   (date, game, number, reason) and leave later dates of that game for the next run. Remove the line once added.
   If a source changed format, fix the parser in `scripts/fetch_puzzles.py`.
4. Commit (`Add daily puzzles for <date>`) and push to `main`. The owner has authorised direct commits and pushes to `main`.
   Pushing to `main` also redeploys the app with the new puzzles.
