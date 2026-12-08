// The games the app knows, and how to load and play each.
import type { GameId } from "./store";
import type { Board, BoardCtx } from "./shell";
import { tangoBoard } from "./tango/game";
import { queensBoard } from "./queens/game";
import { zipBoard } from "./zip/game";
import { patchesBoard, patchesLegend } from "./patches/game";

export interface Puzzle { id: number; date: string; weekday: number; size: number }

export interface GameDef {
  id: GameId;
  name: string;
  tagline: string;
  board: (p: any, ctx: BoardCtx) => Board;
  generated: boolean; // has a puzzle generator (Real / Generated / Mixed)
  footer?: () => HTMLElement;
}

export const GAMES: GameDef[] = [
  { id: "tango", name: "Tango", tagline: "Suns and moons", board: tangoBoard, generated: true },
  { id: "queens", name: "Queens", tagline: "One crown per row, column and color", board: queensBoard, generated: false },
  { id: "zip", name: "Zip", tagline: "One path through every cell", board: zipBoard, generated: false },
  { id: "patches", name: "Patches", tagline: "Split the grid into patches", board: patchesBoard, generated: false, footer: patchesLegend },
];

export const gameById = (id: string) => GAMES.find((g) => g.id === id);

const cache = new Map<GameId, Promise<Puzzle[]>>();
export function loadPuzzles(id: GameId): Promise<Puzzle[]> {
  if (!cache.has(id)) {
    const pr = fetch(`data/${id}.json`, { cache: "no-cache" }).then((r) => {
      if (!r.ok) throw new Error(`Couldn't load ${id}`);
      return r.json();
    });
    pr.catch(() => cache.delete(id)); // try again next time instead of remembering the failure
    cache.set(id, pr);
  }
  return cache.get(id)!;
}
