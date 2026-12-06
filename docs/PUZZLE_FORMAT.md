# Puzzle archive format

Every game has one LaTeX file in `tex/` and its compiled PDF in `pdf/`.
Each puzzle is **one line** in the `.tex` file:

```
\<game>puzzle{<Month D, YYYY> (\#<N>)}{<cols>}{<rows>}{<scale>}{<body>}
```

- `scale` = `6 / max(cols, rows)` rounded to 4 decimals, trailing zeros dropped (`1`, `0.8571`, `0.75`, `0.6667`, `0.6`, `0.5455`, `1.2`).
- Puzzles are laid out 2 per row (`\hfill` between them) and 3 rows per page
  (`\vspace{1.2em}` between rows, `\newpage` every 6 puzzles).
  The title page shows the date range and the count.
  **Don't edit the layout by hand:** use `scripts/add_puzzle.py`, which rebuilds it.

## Coordinates

All games use TikZ coordinates: `(col, row)`, **col 0 = left, row 0 = bottom**.
So on a 6×6 board the top-left cell is `(0,5)` and the bottom-right cell is `(5,0)`.
If you read the grid top-to-bottom as `r` (0 = top row), then `row = rows - 1 - r`.

## Queens (`\queenspuzzle`)

The body colours the regions, draws the grid, then draws region borders:

| Macro | Meaning |
|---|---|
| `\qspan{x0}{x1}{row}{c}` | Fill cells `x0 … x1-1` of `row` with region colour `c` (`qreg0`–`qreg11`) |
| `\qcell{col}{row}{c}` | Fill one cell with colour `c` |
| `\draw[black!35, thin] (0,0) grid (cols,rows);` | Thin grid, placed after all fills |
| `\qbv{x}{row}` | Thick border on the **left** edge of cell `(x,row)` (between columns `x-1` and `x`) |
| `\qbh{col}{y}` | Thick border on the **bottom** edge of cell `(col,y)` (between rows `y-1` and `y`) |

Each region gets its own colour index; an N×N board has N regions.
Borders are drawn wherever two neighbouring cells are in different regions (not on the outer frame).

## Tango (`\tangopuzzle`)

| Macro | Meaning |
|---|---|
| `\sun{col}{row}` / `\moon{col}{row}` | Given symbol in a cell |
| `\heq{col}{row}` / `\hneq{col}{row}` | `=` / `×` between `(col,row)` and `(col+1,row)` |
| `\veq{col}{row}` / `\vneq{col}{row}` | `=` / `×` between `(col,row)` and `(col,row+1)` |

## Zip (`\zippuzzle`)

| Macro | Meaning |
|---|---|
| `\znode{col}{row}{k}` | Numbered checkpoint `k` |
| `\zwallv{col}{row}` | Wall on the **right** edge of `(col,row)` |
| `\zwallh{col}{row}` | Wall on the **bottom** edge of `(col,row)` |

## Patches (`\patchespuzzle`)

Each clue sits in a cell and gives the shape and the area (`?` = area not given):

| Macro | Shape |
|---|---|
| `\pany{col}{row}{n}` | Any rectangle |
| `\psquare{col}{row}{n}` | Square |
| `\pwide{col}{row}{n}` | Wider than tall |
| `\ptall{col}{row}{n}` | Taller than wide |
