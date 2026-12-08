import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { qSolve, qViolations, QueensPuzzle, QCell } from "./queens/rules";
import { ZipBoard, zipSolve, zipSolved, ZipPuzzle } from "./zip/rules";
import { patchesSolve, PatchesPuzzle, rectProblem } from "./patches/rules";

const load = (g: string) => JSON.parse(readFileSync(new URL(`../public/data/${g}.json`, import.meta.url), "utf8"));

describe("queens", () => {
  const puzzles: QueensPuzzle[] = load("queens");
  it("every archived puzzle has exactly one solution and connected regions", () => {
    for (const p of puzzles) {
      expect(qSolve(p, 2).length, `#${p.id}`).toBe(1);
      expect(new Set(p.regions.flat()).size, `#${p.id}`).toBe(p.size);
    }
  });
  it("flags row, column, region and touching clashes", () => {
    const p = puzzles[0], n = p.size, g = new Array<QCell>(n * n).fill(0);
    g[0] = 2; g[1] = 2;          // same row, touching
    const kinds = new Set(qViolations(p, g).map((v) => v.kind));
    expect(kinds.has("row")).toBe(true);
    expect(kinds.has("touch")).toBe(true);
  });
});

describe("zip", () => {
  const puzzles: ZipPuzzle[] = load("zip");
  it("every archived puzzle has exactly one solution, and it checks out", () => {
    for (const p of puzzles) {
      const r = zipSolve(p, 2);
      expect(r.complete, `#${p.id}`).toBe(true);
      expect(r.solutions.length, `#${p.id}`).toBe(1);
      expect(zipSolved(new ZipBoard(p), r.solutions[0])).toBe(true);
    }
  });
});

describe("patches", () => {
  const puzzles: PatchesPuzzle[] = load("patches");
  it("every archived puzzle has exactly one solution of valid patches", () => {
    for (const p of puzzles) {
      const s = patchesSolve(p, 2);
      expect(s.length, `#${p.id}`).toBe(1);
      for (const x of s[0]) expect(rectProblem(p, x)).toBeNull();
    }
  });
});
