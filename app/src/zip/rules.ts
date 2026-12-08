// Zip: draw one path through every cell, visiting the numbers in order (1, 2, ... K),
// starting at 1 and ending at K, never crossing a wall.

export interface ZipPuzzle {
  id: number;
  date: string;
  weekday: number;
  size: number;
  nodes: [number, number][];               // [r, c] of number 1, 2, ...
  walls: [number, number, number, number][]; // wall between (r1,c1) and (r2,c2)
}

export class ZipBoard {
  n: number;
  numberAt: Map<number, number>; // cell -> its number (1-based)
  blocked: Set<string>;
  constructor(public p: ZipPuzzle) {
    this.n = p.size;
    this.numberAt = new Map(p.nodes.map(([r, c], k) => [r * p.size + c, k + 1]));
    this.blocked = new Set(p.walls.map(([r1, c1, r2, c2]) => key(r1 * p.size + c1, r2 * p.size + c2)));
  }
  neighbours(i: number): number[] {
    const n = this.n, r = Math.floor(i / n), c = i % n, out: number[] = [];
    if (r > 0) out.push(i - n);
    if (r < n - 1) out.push(i + n);
    if (c > 0) out.push(i - 1);
    if (c < n - 1) out.push(i + 1);
    return out.filter((j) => !this.blocked.has(key(i, j)));
  }
  adjacent(a: number, b: number): boolean { return this.neighbours(a).includes(b); }
  get start() { const [r, c] = this.p.nodes[0]; return r * this.n + c; }
  get last() { return this.p.nodes.length; }
}

const key = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);

/** Is this path a complete, valid solution? */
export function zipSolved(b: ZipBoard, path: number[]): boolean {
  if (path.length !== b.n * b.n || path[0] !== b.start) return false;
  let next = 1;
  for (let k = 0; k < path.length; k++) {
    if (k > 0 && !b.adjacent(path[k - 1], path[k])) return false;
    const num = b.numberAt.get(path[k]);
    if (num !== undefined) { if (num !== next) return false; next++; }
  }
  return next === b.last + 1 && b.numberAt.get(path[path.length - 1]) === b.last;
}

/** Count solutions (up to limit) with pruning: numbers in order, reachability, dead ends. */
export function zipSolve(p: ZipPuzzle, limit = 2, budget = 5_000_000): { solutions: number[][]; complete: boolean } {
  const b = new ZipBoard(p), N = b.n * b.n, end = (() => { const [r, c] = p.nodes[p.nodes.length - 1]; return r * b.n + c; })();
  const nb = Array.from({ length: N }, (_, i) => b.neighbours(i));
  const used = new Uint8Array(N), path: number[] = [], sols: number[][] = [];
  let steps = 0;
  const freeDegree = (i: number) => { let d = 0; for (const j of nb[i]) if (!used[j]) d++; return d; };
  const reachableAll = (from: number, left: number) => {
    // all unused cells reachable from `from` without passing used cells
    const seen = new Uint8Array(N), stack = [from];
    seen[from] = 1;
    let count = 0;
    while (stack.length) {
      const x = stack.pop()!;
      for (const y of nb[x]) if (!used[y] && !seen[y]) { seen[y] = 1; count++; stack.push(y); }
    }
    return count === left;
  };
  const rec = (cur: number, next: number, left: number): void => {
    if (sols.length >= limit || ++steps > budget) return;
    if (left === 0) { if (cur === end) sols.push(path.slice()); return; }
    if (cur === end) return;
    // dead-end check: an unused cell (other than the end) with fewer than 2 ways in/out, away from cur
    for (const j of nb[cur]) if (!used[j] && j !== end && freeDegree(j) === 0 && left > 1) {
      // j can only be entered from cur and then is stuck
      return;
    }
    if (!reachableAll(cur, left)) return;
    let ones = 0;
    for (let i = 0; i < N; i++) {
      if (used[i] || i === end) continue;
      const d = freeDegree(i) + (nb[i].includes(cur) ? 1 : 0);
      if (d < 2) { if (d === 1 && nb[i].includes(cur)) { ones++; if (ones > 1) return; continue; } if (d < 2) return; }
    }
    for (const j of nb[cur]) {
      if (used[j]) continue;
      const num = b.numberAt.get(j);
      if (num !== undefined && num !== next) continue;
      used[j] = 1; path.push(j);
      rec(j, num !== undefined ? next + 1 : next, left - 1);
      used[j] = 0; path.pop();
    }
  };
  used[b.start] = 1; path.push(b.start);
  rec(b.start, 2, N - 1);
  return { solutions: sols, complete: steps <= budget };
}
