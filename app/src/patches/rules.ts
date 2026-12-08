// Patches: split the grid into rectangles. Each rectangle holds exactly one clue and matches it:
// shape (square / wider than tall / taller than wide / any) and area when the clue gives one.

export type Shape = "any" | "square" | "wide" | "tall";
export interface PatchesPuzzle {
  id: number;
  date: string;
  weekday: number;
  size: number;
  clues: [number, number, Shape, number | null][]; // r, c, shape, area
}

export interface Rect { r: number; c: number; h: number; w: number }

export const rectCells = (x: Rect, n: number) => {
  const out: number[] = [];
  for (let r = x.r; r < x.r + x.h; r++) for (let c = x.c; c < x.c + x.w; c++) out.push(r * n + c);
  return out;
};

export function shapeOk(shape: Shape, h: number, w: number): boolean {
  return shape === "any" || (shape === "square" && h === w) || (shape === "wide" && w > h) || (shape === "tall" && h > w);
}

/** What's wrong with one rectangle, or null if it fits its single clue. */
export function rectProblem(p: PatchesPuzzle, x: Rect): "clues" | "shape" | "area" | null {
  const inside = p.clues.filter(([r, c]) => r >= x.r && r < x.r + x.h && c >= x.c && c < x.c + x.w);
  if (inside.length !== 1) return "clues";
  const [, , shape, area] = inside[0];
  if (!shapeOk(shape, x.h, x.w)) return "shape";
  if (area !== null && area !== x.h * x.w) return "area";
  return null;
}

/** All rectangles a clue could become. */
export function candidates(p: PatchesPuzzle, k: number): Rect[] {
  const n = p.size, [cr, cc, shape, area] = p.clues[k], out: Rect[] = [];
  for (let r = 0; r <= cr; r++) for (let c = 0; c <= cc; c++)
    for (let h = cr - r + 1; r + h <= n; h++) for (let w = cc - c + 1; c + w <= n; w++) {
      if (area !== null && h * w !== area) continue;
      if (!shapeOk(shape, h, w)) continue;
      const x = { r, c, h, w };
      if (p.clues.some(([r2, c2], j) => j !== k && r2 >= r && r2 < r + h && c2 >= c && c2 < c + w)) continue;
      out.push(x);
    }
  return out;
}

/** Solutions as one rectangle per clue (up to limit). */
export function patchesSolve(p: PatchesPuzzle, limit = 2): Rect[][] {
  const n = p.size, byTopLeft = new Map<number, [number, Rect][]>();
  p.clues.forEach((_, k) => {
    for (const x of candidates(p, k)) {
      const t = x.r * n + x.c;
      byTopLeft.set(t, [...(byTopLeft.get(t) || []), [k, x]]);
    }
  });
  const covered = new Uint8Array(n * n), usedClue = new Uint8Array(p.clues.length), chosen: Rect[] = [], sols: Rect[][] = [];
  const rec = (from: number) => {
    if (sols.length >= limit) return;
    let i = from;
    while (i < n * n && covered[i]) i++;
    if (i === n * n) {
      if (usedClue.every((u) => u)) {
        const s = new Array<Rect>(p.clues.length);
        chosen.forEach((x) => { const k = p.clues.findIndex(([r, c]) => r >= x.r && r < x.r + x.h && c >= x.c && c < x.c + x.w); s[k] = x; });
        sols.push(s);
      }
      return;
    }
    for (const [k, x] of byTopLeft.get(i) || []) {
      if (usedClue[k]) continue;
      const cells = rectCells(x, n);
      if (cells.some((j) => covered[j])) continue;
      cells.forEach((j) => (covered[j] = 1)); usedClue[k] = 1; chosen.push(x);
      rec(i + 1);
      cells.forEach((j) => (covered[j] = 0)); usedClue[k] = 0; chosen.pop();
    }
  };
  rec(0);
  return sols;
}
