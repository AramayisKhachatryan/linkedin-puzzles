// Checks that every archived puzzle of every game has exactly one solution.
import { readFileSync } from "node:fs";
import { solve as tangoSolve } from "../src/tango/solver";
import { qSolve } from "../src/queens/rules";
import { zipSolve } from "../src/zip/rules";
import { patchesSolve } from "../src/patches/rules";

const load = (g: string) => JSON.parse(readFileSync(new URL(`../public/data/${g}.json`, import.meta.url), "utf8"));
const games: [string, (p: any) => number | string][] = [
  ["tango", (p) => tangoSolve(p, 2).count],
  ["queens", (p) => qSolve(p, 2).length],
  ["zip", (p) => { const r = zipSolve(p, 2); return r.complete ? r.solutions.length : `${r.solutions.length}+ (search budget hit)`; }],
  ["patches", (p) => patchesSolve(p, 2).length],
];
let bad = 0;
for (const [g, count] of games) {
  const t0 = Date.now(), problems: string[] = [];
  for (const p of load(g)) {
    const c = count(p);
    if (c !== 1) problems.push(`#${p.id} (${p.date}, ${p.size}×${p.size}): ${c} solutions`);
  }
  console.log(`${g}: ${load(g).length} checked in ${Date.now() - t0} ms, ${problems.length} problems`);
  problems.slice(0, 15).forEach((x) => console.log("  " + x));
  bad += problems.length;
}
process.exit(bad ? 1 : 0);
