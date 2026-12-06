// Hints: point at one cell that can be filled now and say why.
import { Cell, MOON, SUN, TangoPuzzle, violations } from "./rules";

export interface Hint {
  cell: number;
  value: Cell;
  related: number[]; // cells that justify it
  text: string;
}

const NAME = { 1: "sun", 2: "moon" } as const;
const other = (v: Cell): Cell => (v === SUN ? MOON : SUN);

export function findHint(p: TangoPuzzle, g: Cell[], solution: Cell[]): Hint | null {
  const direct = simpleHint(p, g, solution);
  if (direct) return direct;
  // Try each value in each empty cell and follow the simple rules: if one value breaks a rule, the other is forced.
  for (let i = 0; i < g.length; i++) {
    if (g[i]) continue;
    for (const v of [SUN, MOON] as Cell[]) {
      const t = g.slice();
      t[i] = v;
      if (!propagates(p, t, solution)) {
        const w = other(v);
        return { cell: i, value: w, related: [],
          text: `If this were a ${NAME[v as 1 | 2]}, following the rules would lead to a break. So it's a ${NAME[w as 1 | 2]}.` };
      }
    }
  }
  const i = g.findIndex((v) => v === 0);
  if (i < 0) return null;
  return { cell: i, value: solution[i], related: [], text: `This needs deeper logic. This cell is a ${NAME[solution[i] as 1 | 2]}.` };
}

/** Apply simple deductions until stuck. Returns false if the grid hits a contradiction. */
function propagates(p: TangoPuzzle, t: Cell[], solution: Cell[]): boolean {
  for (let guard = 0; guard < t.length; guard++) {
    if (violations(p, t).length) return false;
    const h = simpleHint(p, t, solution, false);
    if (!h) return true;
    t[h.cell] = h.value;
  }
  return violations(p, t).length === 0;
}

function simpleHint(p: TangoPuzzle, g: Cell[], solution: Cell[], checkWrong = true): Hint | null {
  const n = p.size;
  // 1. A wrong cell comes first.
  if (checkWrong) for (let i = 0; i < g.length; i++) {
    if (g[i] && g[i] !== solution[i]) {
      return { cell: i, value: solution[i], related: [], text: `This cell should be a ${NAME[solution[i] as 1 | 2]}.` };
    }
  }
  const empty = (i: number) => g[i] === 0;
  // 2. Signs next to a filled cell.
  for (const [r1, c1, r2, c2, eq] of p.edges) {
    const a = r1 * n + c1, b = r2 * n + c2;
    for (const [x, y] of [[a, b], [b, a]]) {
      if (g[x] && empty(y)) {
        const v = eq ? g[x] : other(g[x]);
        return {
          cell: y, value: v, related: [x],
          text: eq ? `Cells joined by = are the same: this is a ${NAME[v as 1 | 2]}.`
                   : `Cells joined by × are opposite: this is a ${NAME[v as 1 | 2]}.`,
        };
      }
    }
  }
  // 3. No three in a row: pairs and gaps.
  const lines: number[][] = [];
  for (let i = 0; i < n; i++) {
    lines.push(Array.from({ length: n }, (_, j) => i * n + j));
    lines.push(Array.from({ length: n }, (_, j) => j * n + i));
  }
  for (const line of lines) {
    for (let k = 0; k + 2 < n; k++) {
      const t = [line[k], line[k + 1], line[k + 2]];
      const filled = t.filter((i) => g[i]);
      if (filled.length === 2 && g[filled[0]] === g[filled[1]]) {
        const target = t.find(empty)!;
        const v = other(g[filled[0]]);
        return {
          cell: target, value: v, related: filled,
          text: `No more than 2 ${NAME[g[filled[0]] as 1 | 2]}s next to each other: this is a ${NAME[v as 1 | 2]}.`,
        };
      }
    }
  }
  // 4. Row/column already has its share of one symbol.
  for (const line of lines) {
    for (const v of [SUN, MOON] as Cell[]) {
      const have = line.filter((i) => g[i] === v);
      const target = line.find(empty);
      if (have.length === n / 2 && target !== undefined) {
        const w = other(v);
        const isRow = line[1] - line[0] === 1;
        return {
          cell: target, value: w, related: have,
          text: `This ${isRow ? "row" : "column"} already has ${n / 2} ${NAME[v as 1 | 2]}s: the rest are ${NAME[w as 1 | 2]}s.`,
        };
      }
    }
  }
  return null;
}
