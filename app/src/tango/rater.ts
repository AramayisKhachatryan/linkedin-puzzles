// Human-style Tango solver used to rate difficulty.
//
// It solves in rounds. Each round uses the easiest technique that makes progress and
// fills every cell that technique finds:
//   1 sign      a cell next to a filled cell across an = or × sign
//   2 pair      no three in a row: XX_ / _XX / X_X
//   3 count     a row or column already has n/2 of one symbol
//   4 line      looking at one whole row or column: every way to finish it agrees on a cell
//   5 probe     "if this were a sun, techniques 1-4 lead to a rule break", so it's a moon
// If none works the puzzle needs guessing (level 6), which LinkedIn puzzles never do.
import { Cell, MOON, SUN, TangoPuzzle, initialGrid } from "./rules";

export type Level = 1 | 2 | 3 | 4 | 5 | 6;
export const LEVEL_NAMES = ["", "sign", "pair", "count", "line", "probe", "guess"];

export interface Deduction { cell: number; value: Cell; level: Level }

export interface Rating {
  score: number;          // weekday-equivalent difficulty: 0 = Monday ... 6 = Sunday
  rounds: number;
  perLevel: number[];     // rounds that needed each level (index 1..6)
  maxLevel: Level;
  narrow: number;         // rounds where the easiest technique found only one cell
  probeDepth: number;     // total propagation steps the probes needed
  solvable: boolean;      // solved without guessing
}

const other = (v: Cell): Cell => (v === SUN ? MOON : SUN);

export class Board {
  n: number; half: number;
  lines: number[][];
  partners: [number, boolean][][];
  constructor(public p: TangoPuzzle) {
    const n = (this.n = p.size);
    this.half = n / 2;
    this.lines = [];
    for (let i = 0; i < n; i++) {
      this.lines.push(Array.from({ length: n }, (_, j) => i * n + j));
      this.lines.push(Array.from({ length: n }, (_, j) => j * n + i));
    }
    this.partners = Array.from({ length: n * n }, () => []);
    for (const [r1, c1, r2, c2, eq] of p.edges) {
      const a = r1 * n + c1, b = r2 * n + c2;
      this.partners[a].push([b, !!eq]);
      this.partners[b].push([a, !!eq]);
    }
  }

  /** Any rule already broken? */
  broken(g: Cell[]): boolean {
    for (const line of this.lines) {
      let s = 0, m = 0;
      for (let k = 0; k < line.length; k++) {
        const v = g[line[k]];
        if (v === SUN) s++; else if (v === MOON) m++;
        if (k >= 2 && v && v === g[line[k - 1]] && v === g[line[k - 2]]) return true;
      }
      if (s > this.half || m > this.half) return true;
    }
    for (let a = 0; a < g.length; a++) {
      if (!g[a]) continue;
      for (const [b, eq] of this.partners[a]) if (g[b] && (g[a] === g[b]) !== eq) return true;
    }
    return false;
  }

  deduce(g: Cell[], level: Level): Deduction[] {
    const out = new Map<number, Cell>();
    const add = (cell: number, value: Cell) => { if (!g[cell] && !out.has(cell)) out.set(cell, value); };
    if (level === 1) {
      for (let a = 0; a < g.length; a++) {
        if (!g[a]) continue;
        for (const [b, eq] of this.partners[a]) add(b, eq ? g[a] : other(g[a]));
      }
    } else if (level === 2) {
      for (const line of this.lines) {
        for (let k = 0; k + 2 < line.length; k++) {
          const [x, y, z] = [line[k], line[k + 1], line[k + 2]];
          if (g[x] && g[x] === g[y]) add(z, other(g[x]));
          if (g[y] && g[y] === g[z]) add(x, other(g[y]));
          if (g[x] && g[x] === g[z]) add(y, other(g[x]));
        }
      }
    } else if (level === 3) {
      for (const line of this.lines) {
        for (const v of [SUN, MOON] as Cell[]) {
          if (line.filter((i) => g[i] === v).length === this.half) for (const i of line) add(i, other(v));
        }
      }
    } else if (level === 4) {
      for (const line of this.lines) this.lineForced(g, line, add);
    } else if (level === 5) {
      for (let i = 0; i < g.length; i++) {
        if (g[i] || out.has(i)) continue;
        for (const v of [SUN, MOON] as Cell[]) {
          const t = g.slice();
          t[i] = v;
          if (this.propagate(t).contradiction) { add(i, other(v)); break; }
        }
      }
    }
    return [...out].map(([cell, value]) => ({ cell, value, level }));
  }

  /** Cells of one line that have the same value in every valid way to finish the line. */
  private lineForced(g: Cell[], line: number[], add: (c: number, v: Cell) => void) {
    const empties = line.filter((i) => !g[i]);
    if (empties.length === 0 || empties.length > 12) return;
    const inLine = new Set(line);
    let common: Cell[] | null = null;
    const t = g.slice();
    for (let mask = 0; mask < 1 << empties.length; mask++) {
      empties.forEach((i, k) => (t[i] = mask & (1 << k) ? SUN : MOON));
      if (!this.lineOk(t, line, inLine)) continue;
      const vals = empties.map((i) => t[i]);
      if (!common) common = vals;
      else for (let k = 0; k < vals.length; k++) if (common[k] !== vals[k]) common[k] = 0;
      if (common.every((v) => v === 0)) return;
    }
    if (common) empties.forEach((i, k) => { if (common![k]) add(i, common![k]); });
  }

  private lineOk(t: Cell[], line: number[], inLine: Set<number>): boolean {
    let s = 0;
    for (let k = 0; k < line.length; k++) {
      const v = t[line[k]];
      if (v === SUN) s++;
      if (k >= 2 && v === t[line[k - 1]] && v === t[line[k - 2]]) return false;
      for (const [b, eq] of this.partners[line[k]]) {
        // signs inside the line, and signs to already-filled cells outside it
        if (t[b] && (v === t[b]) !== eq) return false;
      }
    }
    return s === this.half;
  }

  /** Apply levels 1-4 until stuck. */
  propagate(t: Cell[]): { contradiction: boolean; steps: number } {
    let steps = 0;
    for (;;) {
      if (this.broken(t)) return { contradiction: true, steps };
      let found: Deduction[] = [];
      for (const lv of [1, 2, 3, 4] as Level[]) {
        found = this.deduce(t, lv);
        if (found.length) break;
      }
      if (!found.length) return { contradiction: false, steps };
      for (const d of found) t[d.cell] = d.value;
      steps++;
    }
  }
}

/** The easiest deductions available now (all cells found by the easiest technique that works). */
export function easiestDeductions(p: TangoPuzzle, g: Cell[], board = new Board(p)): Deduction[] {
  for (const lv of [1, 2, 3, 4, 5] as Level[]) {
    const d = board.deduce(g, lv);
    if (d.length) return d;
  }
  return [];
}

export function rate(p: TangoPuzzle, solution?: Cell[]): Rating {
  const board = new Board(p);
  const g = initialGrid(p);
  const perLevel = [0, 0, 0, 0, 0, 0, 0];
  let rounds = 0, narrow = 0, probeDepth = 0, maxLevel: Level = 1;
  for (let guard = 0; guard < 200 && g.some((v) => v === 0); guard++) {
    let found = easiestDeductions(p, g, board);
    let level: Level;
    if (found.length) {
      level = found[0].level;
      if (level === 5) {
        // depth of the cheapest probe that worked
        let best = Infinity;
        for (const d of found) {
          const t = g.slice();
          t[d.cell] = other(d.value);
          best = Math.min(best, board.propagate(t).steps);
        }
        probeDepth += best;
        found = found.slice(0, 1); // humans make one probe at a time
      }
    } else {
      level = 6;
      if (!solution) break;
      const i = g.findIndex((v) => v === 0);
      found = [{ cell: i, value: solution[i], level: 6 }];
    }
    rounds++;
    perLevel[level]++;
    if (found.length === 1) narrow++;
    if (level > maxLevel) maxLevel = level;
    for (const d of found) g[d.cell] = d.value;
  }
  const solvable = perLevel[6] === 0 && g.every((v) => v !== 0);
  const score = difficultyScore(perLevel, narrow, probeDepth, rounds);
  return { score, rounds, perLevel, maxLevel, narrow, probeDepth, solvable };
}

/**
 * Weekday-equivalent difficulty: 0 = a typical Monday ... 6 = a typical Sunday.
 * Least-squares fit of the weekday on the rater's features over the 788 archived 6×6 puzzles
 * (see docs/TANGO_DIFFICULTY.md). Probes and guesses never occur in LinkedIn puzzles; they push the score past 6.
 */
export function difficultyScore(perLevel: number[], narrow: number, _probeDepth: number, rounds: number): number {
  const s = 0.34 + 0.1 * rounds - 0.01 * narrow + 1.25 * perLevel[4] + 2 * perLevel[5] + 5 * perLevel[6];
  return Math.round(Math.max(0, s) * 10) / 10;
}
