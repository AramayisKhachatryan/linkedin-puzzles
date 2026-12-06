// Generates Tango puzzles off the main thread.
import { generate, Profile, profileOf } from "./generator";
import { rate } from "./rater";
import type { TangoPuzzle } from "./rules";

let templates: Profile[] = [];

self.onmessage = (e: MessageEvent) => {
  const msg = e.data;
  if (msg.type === "init") {
    const puzzles: TangoPuzzle[] = msg.puzzles;
    const ratings = puzzles.map((p) => (p.size === 6 ? rate(p) : null));
    templates = puzzles.flatMap((p, i) => (ratings[i] ? [profileOf(p, ratings[i]!)] : []));
    (self as any).postMessage({ type: "ready", scores: ratings.map((r) => (r ? r.score : null)) });
  } else if (msg.type === "generate") {
    const g = generate(msg.weekday, msg.seed, templates);
    (self as any).postMessage({ type: "generated", id: msg.id, puzzle: g.puzzle, score: g.rating.score });
  }
};
