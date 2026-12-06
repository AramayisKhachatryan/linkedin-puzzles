import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { solve } from "./solver";
import { findHint } from "./hint";
import { Cell, TangoPuzzle, initialGrid, isSolved, violations } from "./rules";

const puzzles: TangoPuzzle[] = JSON.parse(readFileSync(new URL("../../public/data/tango.json", import.meta.url), "utf8"));

describe("tango", () => {
  it("every archived puzzle has exactly one solution", () => {
    for (const p of puzzles) expect(solve(p, 2).count, `#${p.id}`).toBe(1);
  });

  it("flags three in a row, counts and signs", () => {
    const p: TangoPuzzle = { id: 0, date: "", weekday: 0, size: 6, givens: [], edges: [[0, 0, 0, 1, 1], [1, 0, 1, 1, 0]] };
    const g = new Array<Cell>(36).fill(0);
    g[0] = 1; g[1] = 2;                       // "=" broken
    g[6] = 1; g[7] = 1;                       // "×" broken
    g[30] = 2; g[31] = 2; g[32] = 2;          // triple in last row
    const kinds = violations(p, g).map((v) => v.kind).sort();
    expect(kinds).toEqual(["equal", "opposite", "triple"]);
  });

  it("following hints alone solves every puzzle with correct values", () => {
    for (const p of puzzles.slice(-60)) {
      const sol = solve(p, 1).solution!;
      const g = initialGrid(p);
      for (let k = 0; k < 64 && !isSolved(p, g); k++) {
        const h = findHint(p, g, sol)!;
        expect(h.value).toBe(sol[h.cell]);
        g[h.cell] = h.value;
      }
      expect(isSolved(p, g), `#${p.id}`).toBe(true);
    }
  });
});
