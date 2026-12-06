// Where puzzles come from: the archive, or the generator (in a Web Worker).
// Generated puzzles are cached by key ("g<weekday>-<seed>") so a reload or replay shows the same board.
import type { TangoPuzzle } from "./rules";

export interface Entry { key: string; puzzle: TangoPuzzle; score: number | null; generated: boolean }

let worker: Worker | null = null;
let ready: Promise<(number | null)[]> | null = null;
let nextId = 1;
const pending = new Map<number, (v: { puzzle: TangoPuzzle; score: number }) => void>();
const prefetched = new Map<number, Promise<Entry>>(); // weekday -> next generated puzzle

const CACHE_KEY = "lp.generated.v1";
const MAX_CACHE = 300;

function cache(): Record<string, { puzzle: TangoPuzzle; score: number }> {
  try { return JSON.parse(localStorage.getItem(CACHE_KEY) || "{}"); } catch { return {}; }
}

function remember(key: string, puzzle: TangoPuzzle, score: number) {
  const c = cache();
  c[key] = { puzzle, score };
  const keys = Object.keys(c);
  for (const k of keys.slice(0, Math.max(0, keys.length - MAX_CACHE))) delete c[k];
  localStorage.setItem(CACHE_KEY, JSON.stringify(c));
}

/** Start the worker; resolves with the difficulty score of every archive puzzle. */
export function initGenerator(archive: TangoPuzzle[]): Promise<(number | null)[]> {
  if (ready) return ready;
  worker = new Worker(new URL("./gen.worker.ts", import.meta.url), { type: "module" });
  ready = new Promise((resolve) => {
    worker!.onmessage = (e) => {
      const m = e.data;
      if (m.type === "ready") resolve(m.scores);
      else if (m.type === "generated") { pending.get(m.id)?.(m); pending.delete(m.id); }
    };
  });
  worker.postMessage({ type: "init", puzzles: archive });
  return ready;
}

export function generatedKey(weekday: number, seed: number) { return `g${weekday}-${seed}`; }

export function cachedGenerated(key: string): Entry | null {
  const c = cache()[key];
  return c ? { key, puzzle: c.puzzle, score: c.score, generated: true } : null;
}

export async function generateEntry(weekday: number, seed: number): Promise<Entry> {
  const key = generatedKey(weekday, seed);
  const hit = cachedGenerated(key);
  if (hit) return hit;
  await ready;
  const id = nextId++;
  const res = await new Promise<{ puzzle: TangoPuzzle; score: number }>((resolve) => {
    pending.set(id, resolve);
    worker!.postMessage({ type: "generate", id, weekday, seed });
  });
  remember(key, res.puzzle, res.score);
  return { key, puzzle: res.puzzle, score: res.score, generated: true };
}

export const newSeed = () => Math.floor(Math.random() * 2 ** 31);

/** A fresh generated puzzle for a weekday; one is kept ready in advance so "Next" is instant. */
export function nextGenerated(weekday: number): Promise<Entry> {
  const p = prefetched.get(weekday) ?? generateEntry(weekday, newSeed());
  prefetched.set(weekday, p.then(() => generateEntry(weekday, newSeed())));
  return p;
}
