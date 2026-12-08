// Queens: one queen per row, column and colour region; queens may not touch, not even diagonally.
// Cells: 0 = empty, 1 = X (player's mark), 2 = queen. Grid is row-major, r = 0 is the top row.

export interface QueensPuzzle {
  id: number;
  date: string;
  weekday: number;
  size: number;
  regions: number[][]; // region index per cell
}

export type QCell = 0 | 1 | 2;
export const Q_EMPTY = 0, Q_X = 1, Q_QUEEN = 2;

export type QViolationKind = "row" | "col" | "region" | "touch";
export interface QViolation { kind: QViolationKind; cells: number[]; queens: number[] }

export function regionOf(p: QueensPuzzle, i: number): number {
  return p.regions[Math.floor(i / p.size)][i % p.size];
}

/** Rule breaks between queens. cells = the row/column/region to stripe; queens = the clashing queens. */
export function qViolations(p: QueensPuzzle, g: QCell[]): QViolation[] {
  const n = p.size, out: QViolation[] = [];
  const queens = g.flatMap((v, i) => (v === Q_QUEEN ? [i] : []));
  const group = (kind: QViolationKind, key: (i: number) => number, cellsOf: (k: number) => number[]) => {
    const m = new Map<number, number[]>();
    for (const q of queens) m.set(key(q), [...(m.get(key(q)) || []), q]);
    for (const [k, qs] of m) if (qs.length > 1) out.push({ kind, cells: cellsOf(k), queens: qs });
  };
  const all = [...Array(n * n).keys()];
  group("row", (i) => Math.floor(i / n), (r) => all.filter((i) => Math.floor(i / n) === r));
  group("col", (i) => i % n, (c) => all.filter((i) => i % n === c));
  group("region", (i) => regionOf(p, i), (k) => all.filter((i) => regionOf(p, i) === k));
  for (let a = 0; a < queens.length; a++) {
    for (let b = a + 1; b < queens.length; b++) {
      const x = queens[a], y = queens[b];
      const dr = Math.abs(Math.floor(x / n) - Math.floor(y / n)), dc = Math.abs((x % n) - (y % n));
      if (dr <= 1 && dc <= 1) out.push({ kind: "touch", cells: [x, y], queens: [x, y] });
    }
  }
  return out;
}

export function qSolved(p: QueensPuzzle, g: QCell[]): boolean {
  return g.filter((v) => v === Q_QUEEN).length === p.size && qViolations(p, g).length === 0;
}

/** Solutions as lists of queen cells, one per row (up to limit). */
export function qSolve(p: QueensPuzzle, limit = 2): number[][] {
  const n = p.size, sols: number[][] = [], cols = new Array(n).fill(false), regs = new Map<number, boolean>();
  const pos: number[] = [];
  const rec = (r: number) => {
    if (sols.length >= limit) return;
    if (r === n) { sols.push(pos.map((c, rr) => rr * n + c)); return; }
    for (let c = 0; c < n; c++) {
      const reg = p.regions[r][c];
      if (cols[c] || regs.get(reg)) continue;
      if (r > 0 && Math.abs(pos[r - 1] - c) <= 1) continue;
      cols[c] = true; regs.set(reg, true); pos[r] = c;
      rec(r + 1);
      cols[c] = false; regs.set(reg, false);
    }
  };
  rec(0);
  return sols;
}
