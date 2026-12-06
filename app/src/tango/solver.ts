// Brute-force Tango solver: counts solutions (up to a limit) and returns the first one.
import { Cell, TangoPuzzle, initialGrid } from "./rules";

interface Ctx { n: number; half: number; partners: [number, boolean][][] }

function context(p: TangoPuzzle): Ctx {
  const n = p.size, partners: [number, boolean][][] = Array.from({ length: n * n }, () => []);
  for (const [r1, c1, r2, c2, eq] of p.edges) {
    const a = r1 * n + c1, b = r2 * n + c2;
    partners[a].push([b, !!eq]);
    partners[b].push([a, !!eq]);
  }
  return { n, half: n / 2, partners };
}

/** Is placing g[i] consistent with all rules that involve cell i? */
function okAt(ctx: Ctx, g: Cell[], i: number): boolean {
  const { n, half } = ctx, v = g[i], r = Math.floor(i / n), c = i % n;
  for (const [j, eq] of ctx.partners[i]) if (g[j] && (g[j] === v) !== eq) return false;
  let rowCount = 0, colCount = 0;
  for (let k = 0; k < n; k++) {
    if (g[r * n + k] === v) rowCount++;
    if (g[k * n + c] === v) colCount++;
  }
  if (rowCount > half || colCount > half) return false;
  const at = (rr: number, cc: number) => (rr >= 0 && rr < n && cc >= 0 && cc < n ? g[rr * n + cc] : 0);
  for (let s = -2; s <= 0; s++) {
    if (at(r, c + s) === v && at(r, c + s + 1) === v && at(r, c + s + 2) === v) return false;
    if (at(r + s, c) === v && at(r + s + 1, c) === v && at(r + s + 2, c) === v) return false;
  }
  return true;
}

export interface SolveResult { count: number; solution: Cell[] | null; solutions: Cell[][] }

export function solve(p: TangoPuzzle, limit = 2, start?: Cell[]): SolveResult {
  const ctx = context(p);
  const g = start ? start.slice() : initialGrid(p);
  for (let i = 0; i < g.length; i++) if (g[i] && !okAt(ctx, g, i)) return { count: 0, solution: null, solutions: [] };
  let count = 0;
  const solutions: Cell[][] = [];
  const empties = g.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0);
  const rec = (k: number): void => {
    if (count >= limit) return;
    if (k === empties.length) {
      solutions.push(g.slice());
      count++;
      return;
    }
    const i = empties[k];
    for (const v of [1, 2] as Cell[]) {
      g[i] = v;
      if (okAt(ctx, g, i)) rec(k + 1);
    }
    g[i] = 0;
  };
  rec(0);
  return { count, solution: solutions[0] ?? null, solutions };
}
