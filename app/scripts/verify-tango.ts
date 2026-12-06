// Checks that every archived Tango puzzle has exactly one solution.
import { readFileSync } from "node:fs";
import { solve } from "../src/tango/solver";
import type { TangoPuzzle } from "../src/tango/rules";

const puzzles: TangoPuzzle[] = JSON.parse(readFileSync(new URL("../public/data/tango.json", import.meta.url), "utf8"));
const bad: string[] = [];
for (const p of puzzles) {
  const { count } = solve(p, 2);
  if (count !== 1) bad.push(`#${p.id} (${p.date}): ${count === 0 ? "no solution" : "several solutions"}`);
}
console.log(`${puzzles.length} puzzles checked, ${bad.length} problems`);
if (bad.length) console.log(bad.join("\n"));
process.exit(bad.length ? 1 : 0);
