// Tango puzzle generator with difficulty matched to LinkedIn's weekdays.
//
// For a target weekday it picks a random real puzzle from that weekday as a template and
// generates new puzzles until one has the same difficulty profile (see rater.ts):
// same number of whole-line deductions, similar number of one-cell bottlenecks and rounds,
// similar numbers of givens and signs, and no trial and error needed.
// Everything is driven by a seed, so a generated puzzle can be rebuilt from (seed, weekday).
import { Cell, MOON, SUN, TangoPuzzle } from "./rules";
import { solve } from "./solver";
import { rate, Rating } from "./rater";

export interface Profile { weekday: number; score: number; line: number; narrow: number; rounds: number; givens: number; signs: number }

export function profileOf(p: TangoPuzzle, r: Rating): Profile {
  return { weekday: p.weekday, score: r.score, line: r.perLevel[4], narrow: r.narrow, rounds: r.rounds, givens: p.givens.length, signs: p.edges.length };
}

/** mulberry32 */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Rand = () => number;
const shuffle = <T,>(xs: T[], r: Rand) => {
  for (let i = xs.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [xs[i], xs[j]] = [xs[j], xs[i]];
  }
  return xs;
};

/** A random valid filled grid. */
export function randomSolution(n: number, r: Rand): Cell[] {
  const g = new Array<Cell>(n * n).fill(0), half = n / 2;
  const ok = (i: number) => {
    const row = Math.floor(i / n), col = i % n, v = g[i];
    let rc = 0, cc = 0;
    for (let k = 0; k < n; k++) { if (g[row * n + k] === v) rc++; if (g[k * n + col] === v) cc++; }
    if (rc > half || cc > half) return false;
    if (col >= 2 && g[i - 1] === v && g[i - 2] === v) return false;
    if (row >= 2 && g[i - n] === v && g[i - 2 * n] === v) return false;
    return true;
  };
  const rec = (i: number): boolean => {
    if (i === n * n) return true;
    const order: Cell[] = r() < 0.5 ? [SUN, MOON] : [MOON, SUN];
    for (const v of order) {
      g[i] = v;
      if (ok(i) && rec(i + 1)) return true;
    }
    g[i] = 0;
    return false;
  };
  rec(0);
  return g;
}

interface Clues { givens: Set<number>; edges: Set<string> } // edge key "a-b" with a < b

function toPuzzle(n: number, sol: Cell[], c: Clues, weekday: number, id: number): TangoPuzzle {
  const givens = [...c.givens].sort((a, b) => a - b).map((i) => [Math.floor(i / n), i % n, sol[i]] as [number, number, 1 | 2]);
  const edges = [...c.edges].map((k) => {
    const [a, b] = k.split("-").map(Number);
    return [Math.floor(a / n), a % n, Math.floor(b / n), b % n, sol[a] === sol[b] ? 1 : 0] as [number, number, number, number, 0 | 1];
  }).sort((x, y) => x[0] - y[0] || x[1] - y[1] || x[2] - y[2] || x[3] - y[3]);
  return { id, date: "", weekday, size: n, givens, edges };
}

function neighbours(i: number, n: number): number[] {
  const r = Math.floor(i / n), c = i % n, out: number[] = [];
  if (c > 0) out.push(i - 1);
  if (c < n - 1) out.push(i + 1);
  if (r > 0) out.push(i - n);
  if (r < n - 1) out.push(i + n);
  return out;
}
const edgeKey = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);

// Clue layout symmetries, with how often LinkedIn uses each (share of archive puzzles).
type Sym = (r: number, c: number, n: number) => [number, number];
const SYMMETRIES: [number, Sym][] = [
  [30, (r, c) => [r, c]],                     // none
  [35, (r, c, n) => [n - 1 - r, n - 1 - c]],  // 180° rotation
  [10, (r, c) => [c, r]],                     // main diagonal
  [8, (r, c, n) => [n - 1 - c, n - 1 - r]],   // anti-diagonal
  [9, (r, c, n) => [r, n - 1 - c]],           // left-right mirror
  [6, (r, c, n) => [n - 1 - r, c]],           // up-down mirror
  [2, (r, c, n) => [c, n - 1 - r]],           // 90° rotation
];

function pickSymmetry(r: Rand): Sym {
  const total = SYMMETRIES.reduce((a, [w]) => a + w, 0);
  let x = r() * total;
  for (const [w, f] of SYMMETRIES) if ((x -= w) < 0) return f;
  return SYMMETRIES[0][1];
}

/** Orbits of cells ("g<i>") and edges ("e<a>-<b>") under a symmetry. */
function orbits(n: number, f: Sym) {
  const cellOrbit = (i: number) => {
    const out = new Set<number>();
    let [r, c] = [Math.floor(i / n), i % n];
    for (let k = 0; k < 4; k++) { out.add(r * n + c); [r, c] = f(r, c, n); }
    return [...out];
  };
  const edgeOrbit = (a: number, b: number) => {
    const out = new Set<string>();
    let [r1, c1, r2, c2] = [Math.floor(a / n), a % n, Math.floor(b / n), b % n];
    for (let k = 0; k < 4; k++) {
      out.add(edgeKey(r1 * n + c1, r2 * n + c2));
      [r1, c1] = f(r1, c1, n);
      [r2, c2] = f(r2, c2, n);
    }
    return [...out];
  };
  return { cellOrbit, edgeOrbit };
}

/** One attempt: a uniquely solvable puzzle with about the template's numbers of givens and signs. */
function attempt(n: number, t: Profile, r: Rand): { sol: Cell[]; clues: Clues } | null {
  const sol = randomSolution(n, r);
  const { cellOrbit, edgeOrbit } = orbits(n, pickSymmetry(r));
  const clues: Clues = { givens: new Set(), edges: new Set() };
  const addCell = (i: number) => cellOrbit(i).forEach((x) => clues.givens.add(x));
  const addEdge = (a: number, b: number) => edgeOrbit(a, b).forEach((x) => clues.edges.add(x));
  const cells = shuffle([...Array(n * n).keys()], r);
  for (const i of cells) { if (clues.givens.size >= t.givens) break; addCell(i); }
  for (const i of cells) {
    if (clues.edges.size >= t.signs) break;
    const nb = neighbours(i, n);
    addEdge(i, nb[Math.floor(r() * nb.length)]);
  }
  const count = () => solve(toPuzzle(n, sol, clues, t.weekday, 0), 2);
  // Add clues where two solutions differ until the solution is unique.
  for (let guard = 0; ; guard++) {
    const res = count();
    if (res.count === 1) break;
    if (guard === 40) return null;
    const [s1, s2] = res.solutions;
    const diff = [...Array(n * n).keys()].filter((i) => s1[i] !== s2[i]);
    const i = diff[Math.floor(r() * diff.length)];
    const wantSign = clues.edges.size - t.signs < clues.givens.size - t.givens || r() < 0.5;
    if (wantSign) {
      const nb = neighbours(i, n);
      addEdge(i, nb[Math.floor(r() * nb.length)]);
    } else addCell(i);
  }
  // Remove whole orbits while the solution stays unique, down to the template's counts.
  const seen = new Set<string>();
  const groups: { kind: "g" | "e"; items: (number | string)[] }[] = [];
  for (const g of clues.givens) {
    const o = cellOrbit(g), k = "g" + Math.min(...o);
    if (!seen.has(k)) { seen.add(k); groups.push({ kind: "g", items: o }); }
  }
  for (const e of clues.edges) {
    const [a, b] = e.split("-").map(Number), o = edgeOrbit(a, b), k = "e" + o.sort()[0];
    if (!seen.has(k)) { seen.add(k); groups.push({ kind: "e", items: o }); }
  }
  for (const grp of shuffle(groups, r)) {
    const set = (grp.kind === "g" ? clues.givens : clues.edges) as Set<number | string>;
    const target = grp.kind === "g" ? t.givens : t.signs;
    if (set.size - grp.items.length < target - 1) continue;
    grp.items.forEach((x) => set.delete(x));
    if (count().count !== 1) grp.items.forEach((x) => set.add(x));
  }
  return { sol, clues };
}

export interface Generated { puzzle: TangoPuzzle; rating: Rating; template: Profile; tries: number }

/**
 * Generate a puzzle whose difficulty matches a real puzzle of the given weekday.
 * templates: profiles of real puzzles (all weekdays); the seed picks one of the target weekday.
 */
export function generate(weekday: number, seed: number, templates: Profile[], maxTries = 400): Generated {
  const r = rng(seed);
  // Templates come from the typical middle 60% of that weekday's real puzzles (by difficulty).
  const day = templates.filter((t) => t.weekday === weekday).sort((a, b) => a.score - b.score);
  const pool = day.slice(Math.floor(day.length * 0.2), Math.ceil(day.length * 0.8));
  const t = pool[Math.floor(r() * pool.length)];
  const n = 6;
  let best: Generated | null = null, bestDist = Infinity;
  for (let tries = 1; tries <= maxTries; tries++) {
    const a = attempt(n, t, r);
    if (!a) continue;
    const puzzle = toPuzzle(n, a.sol, a.clues, weekday, seed);
    const rating = rate(puzzle);
    if (!rating.solvable || rating.perLevel[5] > 0) continue; // LinkedIn puzzles never need trial and error
    const dist = 3 * Math.abs(rating.perLevel[4] - t.line) + 4 * Math.abs(rating.score - t.score) + Math.abs(rating.narrow - t.narrow) + 0.5 * Math.abs(rating.rounds - t.rounds)
      + 0.5 * Math.abs(puzzle.givens.length - t.givens) + 0.3 * Math.abs(puzzle.edges.length - t.signs);
    if (dist < bestDist) { best = { puzzle, rating, template: t, tries }; bestDist = dist; }
    if (rating.perLevel[4] === t.line && Math.abs(rating.score - t.score) <= 0.3 && Math.abs(rating.narrow - t.narrow) <= 1) break;
  }
  return best!;
}
