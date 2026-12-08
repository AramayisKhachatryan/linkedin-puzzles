// Solve history, kept in localStorage on this device.

export type GameId = "tango" | "queens" | "zip" | "patches";

export interface SolveRecord {
  game: GameId;
  puzzle: string;        // "a789" = archive #789, "g..." = generated (later)
  weekday: number;       // difficulty level of the puzzle: 0 = Monday ... 6 = Sunday
  mode: string;          // how it was opened: "play" | "week" | "archive"
  at: string;            // ISO time the solve finished
  ms: number;            // solve time
  hints: number;
  undos: number;
  clears: number;
  errors: number;        // how many times a rule break was shown
  moves: [number, number, number][]; // [ms since start, cell index, new value]
}

const KEY = "lp.solves.v1";
let cache: SolveRecord[] | null = null;

export function solves(): SolveRecord[] {
  if (!cache) {
    try {
      cache = JSON.parse(localStorage.getItem(KEY) || "[]");
    } catch {
      cache = [];
    }
  }
  return cache!;
}

export function addSolve(r: SolveRecord) {
  solves().push(r);
  localStorage.setItem(KEY, JSON.stringify(cache));
}

export function replaceAll(records: SolveRecord[]) {
  cache = records;
  localStorage.setItem(KEY, JSON.stringify(cache));
}

/** Best time per puzzle key. */
export function bestTimes(game: string): Map<string, number> {
  const m = new Map<string, number>();
  for (const s of solves()) {
    if (s.game !== game) continue;
    const prev = m.get(s.puzzle);
    if (prev === undefined || s.ms < prev) m.set(s.puzzle, s.ms);
  }
  return m;
}

export function fmtTime(ms: number): string {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function fmtSeconds(ms: number): string {
  return (ms / 1000).toFixed(1) + "s";
}

export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export const WD = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
