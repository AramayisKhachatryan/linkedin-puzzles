// Rates every archived Tango puzzle and summarises difficulty by weekday.
import { readFileSync, writeFileSync } from "node:fs";
import { rate } from "../src/tango/rater";
import { solve } from "../src/tango/solver";
import type { TangoPuzzle } from "../src/tango/rules";

const puzzles: TangoPuzzle[] = JSON.parse(readFileSync(new URL("../public/data/tango.json", import.meta.url), "utf8"));
const WD = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const rows: any[] = [];
const t0 = Date.now();
for (const p of puzzles) {
  if (p.size !== 6) continue;
  const r = rate(p, solve(p, 1).solution!);
  rows.push({ id: p.id, date: p.date, wd: p.weekday, givens: p.givens.length, eq: p.edges.filter((e) => e[4]).length,
    x: p.edges.filter((e) => !e[4]).length, ...r, l: r.perLevel });
}
console.error(`rated ${rows.length} in ${Date.now() - t0} ms`);
writeFileSync(process.argv[2] || "/dev/null", JSON.stringify(rows));
const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const q = (xs: number[], f: number) => { const s = [...xs].sort((a, b) => a - b); return s[Math.floor(f * (s.length - 1))]; };
const fmt = (x: number) => x.toFixed(2).padStart(6);
const since = process.argv[3] || "0000";
console.log(`since ${since}`);
console.log("day     n givens  signs   rnds narrow   cnt   line  probe pdepth unsolv  score   p25   p50   p75");
for (let d = 0; d < 7; d++) {
  const rs = rows.filter((r) => r.wd === d && r.date >= since);
  const col = (f: (r: any) => number) => fmt(avg(rs.map(f)));
  console.log(`${WD[d]} ${String(rs.length).padStart(5)}${col((r) => r.givens)} ${col((r) => r.eq + r.x)} ${col((r) => r.rounds)} ${col((r) => r.narrow)} ${col((r) => r.l[3])} ${col((r) => r.l[4])} ${col((r) => r.l[5])} ${col((r) => r.probeDepth)} ${col((r) => (r.solvable ? 0 : 1))} ${col((r) => r.score)} ${fmt(q(rs.map((r) => r.score), 0.25))}${fmt(q(rs.map((r) => r.score), 0.5))}${fmt(q(rs.map((r) => r.score), 0.75))}`);
}
