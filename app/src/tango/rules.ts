// Tango rules, shared by the player, the solver and scripts.
// Cells: 0 = empty, 1 = sun, 2 = moon. Grid is row-major, r = 0 is the top row.

export const EMPTY = 0, SUN = 1, MOON = 2;
export type Cell = 0 | 1 | 2;

export interface TangoPuzzle {
  id: number;            // LinkedIn number for archive puzzles
  date: string;          // YYYY-MM-DD
  weekday: number;       // 0 = Monday ... 6 = Sunday
  size: number;
  givens: [number, number, 1 | 2][];
  edges: [number, number, number, number, 0 | 1][]; // r1, c1, r2, c2, eq (1 "=", 0 "×")
}

export type ViolationKind = "triple" | "count" | "equal" | "opposite";

export interface Violation {
  kind: ViolationKind;
  cells: number[]; // indexes r * size + c
}

export function initialGrid(p: TangoPuzzle): Cell[] {
  const g = new Array<Cell>(p.size * p.size).fill(0);
  for (const [r, c, v] of p.givens) g[r * p.size + c] = v;
  return g;
}

/** Every rule break in a (partial) grid, the way LinkedIn flags them. */
export function violations(p: TangoPuzzle, g: Cell[]): Violation[] {
  const n = p.size, half = n / 2, out: Violation[] = [];
  const lines: number[][] = [];
  for (let i = 0; i < n; i++) {
    lines.push(Array.from({ length: n }, (_, j) => i * n + j)); // row i
    lines.push(Array.from({ length: n }, (_, j) => j * n + i)); // column i
  }
  for (const line of lines) {
    // More than 2 of the same next to each other
    for (let k = 0; k + 2 < n; k++) {
      const [a, b, c] = [line[k], line[k + 1], line[k + 2]];
      if (g[a] && g[a] === g[b] && g[b] === g[c]) out.push({ kind: "triple", cells: [a, b, c] });
    }
    // More than n/2 of one symbol in a row or column
    for (const v of [SUN, MOON]) {
      const cells = line.filter((i) => g[i] === v);
      if (cells.length > half) out.push({ kind: "count", cells: line });
    }
  }
  for (const [r1, c1, r2, c2, eq] of p.edges) {
    const a = r1 * n + c1, b = r2 * n + c2;
    if (!g[a] || !g[b]) continue;
    if (eq && g[a] !== g[b]) out.push({ kind: "equal", cells: [a, b] });
    if (!eq && g[a] === g[b]) out.push({ kind: "opposite", cells: [a, b] });
  }
  return out;
}

export function isSolved(p: TangoPuzzle, g: Cell[]): boolean {
  return g.every((v) => v !== 0) && violations(p, g).length === 0;
}
