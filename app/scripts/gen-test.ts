import { readFileSync } from "node:fs";
import { rate } from "../src/tango/rater";
import { generate, profileOf } from "../src/tango/generator";
import { solve } from "../src/tango/solver";
import type { TangoPuzzle } from "../src/tango/rules";
const puzzles: TangoPuzzle[] = JSON.parse(readFileSync(new URL("../public/data/tango.json", import.meta.url), "utf8")).filter((p: TangoPuzzle) => p.size === 6);
const templates = puzzles.map((p) => profileOf(p, rate(p)));
const N = Number(process.argv[2] || 20);
for (let d = 0; d < 7; d++) {
  const sc: number[] = []; const tsc: number[] = []; let ms = 0, tries = 0, exact = 0, line = 0, narrow = 0, givens = 0, signs = 0, tl = 0, uniq = 0;
  for (let s = 0; s < N; s++) {
    const t0 = performance.now();
    const g = generate(d, 1000 * d + s + 1, templates);
    ms += performance.now() - t0;
    tries += g.tries;
    const r = g.rating;
    sc.push(r.score); tsc.push(g.template.score);
    if (r.perLevel[4] === g.template.line && Math.abs(r.narrow - g.template.narrow) <= 1) exact++;
    line += r.perLevel[4]; tl += g.template.line; narrow += r.narrow; givens += g.puzzle.givens.length; signs += g.puzzle.edges.length;
    if (solve(g.puzzle, 2).count === 1) uniq++;
  }
  console.log(`day ${d}: avg ${(ms / N).toFixed(0)} ms, tries ${(tries / N).toFixed(1)}, matched ${exact}/${N}, unique ${uniq}/${N}, line ${(line / N).toFixed(2)} (template ${(tl / N).toFixed(2)}), narrow ${(narrow / N).toFixed(1)}, givens ${(givens / N).toFixed(1)}, signs ${(signs / N).toFixed(1)}, score ${(sc.reduce((a, b) => a + b, 0) / N).toFixed(2)} (template ${(tsc.reduce((a, b) => a + b, 0) / N).toFixed(2)}), score range ${Math.min(...sc).toFixed(1)}-${Math.max(...sc).toFixed(1)}`);
}
