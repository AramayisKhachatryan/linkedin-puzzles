# Tango difficulty: how it's measured and how generated puzzles match it

## Rating a puzzle

`app/src/tango/rater.ts` solves a puzzle the way a person does, in rounds. Each round uses the
**easiest technique that makes progress** and fills every cell that technique finds:

| Level | Technique | Example |
|---|---|---|
| 1 sign | A filled cell decides its neighbour across `=` / `×` | ☀ = ? → ☀ |
| 2 pair | No three in a row | ☀☀? → ☾, ☀?☀ → ☾ |
| 3 count | A row or column already has 3 of one symbol | the rest are the other symbol |
| 4 line | Every valid way to finish one row/column agrees on a cell | needs looking at the whole line, signs included |
| 5 probe | "If this were ☀, levels 1–4 lead to a rule break" | trial and error |

Features recorded: rounds, rounds per level, and "narrow" rounds where the easiest technique found
only one cell (bottlenecks where you have to search the board).

The **difficulty score** is a least-squares fit of the publication weekday (Mon = 0 … Sun = 6) on
these features over all 788 archived 6×6 puzzles:

```
score = 0.34 + 0.10·rounds − 0.01·narrow + 1.25·line   (+2 per probe, +5 per guess)
```

So a score of 3 means "about as hard as a typical Thursday".
The number of **line** deductions is what separates the days most.

## What the archive shows (788 puzzles, Oct 2024 – Dec 2026)

| Day | Puzzles | Givens | Signs | Rounds | Narrow | Line | Score (mean) | Score p25–p75 |
|---|---|---|---|---|---|---|---|---|
| Mon | 112 | 9.2 | 6.6 | 10.2 | 3.9 | 0.41 | 1.84 | 1.2–2.4 |
| Tue | 113 | 8.3 | 6.9 | 11.3 | 4.5 | 0.70 | 2.30 | 1.6–2.8 |
| Wed | 113 | 8.1 | 6.1 | 12.2 | 5.2 | 0.81 | 2.52 | 1.8–2.9 |
| Thu | 113 | 7.6 | 6.6 | 11.8 | 4.9 | 1.12 | 2.89 | 2.4–3.2 |
| Fri | 113 | 7.5 | 6.7 | 12.3 | 5.6 | 1.42 | 3.31 | 2.6–4.0 |
| Sat | 113 | 6.8 | 7.1 | 13.7 | 6.7 | 1.74 | 3.82 | 2.9–4.4 |
| Sun | 111 | 6.7 | 6.8 | 13.8 | 6.7 | 2.14 | 4.34 | 3.2–5.3 |

- Difficulty rises every single day from Monday to Sunday: fewer givens, more bottlenecks and more whole-line reasoning.
- **No LinkedIn Tango ever needs trial and error** (level 5): everything is solvable with levels 1–4.
- The days overlap a lot: an easy Sunday can be easier than a hard Wednesday.
- 70% of puzzles have a symmetric clue layout (most often 180° rotation).

Regenerate the numbers with `cd app && npm run data && npx tsx scripts/analyze-tango.ts`.

## Generating puzzles at a weekday's level

`app/src/tango/generator.ts`, run in a Web Worker in the app:

1. Pick a **template**: a random real puzzle of the target weekday from the middle 60% of that day's difficulty.
2. Make a random valid filled grid.
3. Pick a clue symmetry with LinkedIn's frequencies (none, 180°, diagonal, mirror, …).
4. Place about the template's numbers of givens and signs (in symmetric groups), add clues where two
   solutions differ until the solution is unique, then remove clue groups while it stays unique.
5. Rate it. Keep it if it needs no trial and error and matches the template: same number of line
   deductions, score within 0.3, bottlenecks within 1. Otherwise try again (and keep the closest).

Test run, 30 puzzles per day (`npx tsx scripts/gen-test.ts 30`):

| Day | Avg time | Score (template) | Line (template) | Unique |
|---|---|---|---|---|
| Mon | 16 ms | 1.68 (1.67) | 0.20 (0.20) | 30/30 |
| Tue | 18 ms | 2.22 (2.21) | 0.63 (0.63) | 30/30 |
| Wed | 14 ms | 2.36 (2.38) | 0.73 (0.73) | 30/30 |
| Thu | 12 ms | 2.81 (2.83) | 1.10 (1.13) | 30/30 |
| Fri | 17 ms | 3.18 (3.22) | 1.33 (1.33) | 30/30 |
| Sat | 65 ms | 3.80 (3.78) | 1.70 (1.70) | 30/30 |
| Sun | 62 ms | 4.33 (4.33) | 2.17 (2.17) | 30/30 |

Generated puzzles are seeded: key `g<weekday>-<seed>` rebuilds the same puzzle (as long as the archive templates are unchanged;
the app also caches each generated puzzle on the device).

## Limits and next steps

- The score explains the weekday only partly (correlation 0.64): the rater measures logical depth, not
  visual search time, which also matters at 20-second speeds.
- Next: personal difficulty. Use your own solve times to rate each puzzle for *you*
  (an Elo-style rating for you and for puzzles), and pick training puzzles where you're slowest.
