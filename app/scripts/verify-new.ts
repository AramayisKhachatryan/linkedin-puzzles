// Verify freshly fetched puzzles (scripts/fetch_puzzles.py fetch) before they go into the archive:
// exactly one solution, and it equals the published answer. Writes the ones that pass to OK.json,
// stopping a game at its first failure (the archive can't have gaps).
// Usage: npx tsx scripts/verify-new.ts FETCHED.json OK.json
import { readFileSync, writeFileSync } from "node:fs";
import { solve } from "../src/tango/solver";
import { qSolve } from "../src/queens/rules";
import { zipSolve } from "../src/zip/rules";
import { patchesSolve } from "../src/patches/rules";

const [, , input, output] = process.argv;
const items = JSON.parse(readFileSync(input, "utf8"));
const ok: any[] = [], failed = new Set<string>();
const rectKey = (x: any) => `${x.r},${x.c},${x.h},${x.w}`;
for (const a of items) {
  if (failed.has(a.game)) continue;
  const d = new Date(a.iso + "T12:00:00Z");
  const p = { id: a.num, date: a.iso, weekday: (d.getUTCDay() + 6) % 7, size: a.size, ...a.app };
  let count = 0, match = false;
  try {
    if (a.game === "tango") { const r = solve(p, 2); count = r.count; match = JSON.stringify(r.solution) === JSON.stringify(a.answer); }
    if (a.game === "queens") { const r = qSolve(p, 2); count = r.length; match = JSON.stringify(r[0]) === JSON.stringify(a.answer); }
    if (a.game === "zip") { const r = zipSolve(p, 2); count = r.complete ? r.solutions.length : -1; match = JSON.stringify(r.solutions[0]) === JSON.stringify(a.answer); }
    if (a.game === "patches") {
      const r = patchesSolve(p, 2); count = r.length;
      match = count > 0 && JSON.stringify(r[0].map(rectKey).sort()) === JSON.stringify(a.answer.map(rectKey).sort());
    }
  } catch (e) { count = -1; }
  const pass = count === 1 && match;
  console.log(`${pass ? "OK  " : "FAIL"} ${a.game} #${a.num} (${a.iso}): ${count} solution(s), matches published answer: ${match}`);
  if (pass) ok.push(a); else failed.add(a.game);
}
writeFileSync(output, JSON.stringify(ok));
process.exit(failed.size ? 1 : 0);
