// The Patches board, LinkedIn style: drag from one corner to the opposite corner to draw a patch,
// tap a patch to remove it. A patch takes the colour of its clue; broken patches are striped.
import { PatchesPuzzle, Rect, Shape, patchesSolve, rectCells, rectProblem } from "./rules";
import { Board, BoardCtx, cellAt } from "../shell";
import { el } from "../ui";

export const PATCH_COLORS = ["#ffc992", "#96beff", "#b3dfa0", "#bba3e2", "#ff9d85", "#e6f388", "#a3d2d8", "#dfa0bf", "#f7d774", "#9fd8c4", "#c8b6ff", "#ffb3c7"];

const MESSAGES = {
  clues: "Each patch must hold exactly one clue.",
  shape: "This patch has the wrong shape for its clue.",
  area: "This patch has the wrong number of cells.",
};

/** Clue colours: a fixed pastel palette, then evenly spread hues for big puzzles with many clues. */
export const patchColor = (k: number) => (k < PATCH_COLORS.length ? PATCH_COLORS[k] : `hsl(${Math.round((k * 137.5) % 360)} 75% 78%)`);

export const SHAPE_NAMES: Record<Shape, string> = {
  any: "any rectangle",
  square: "square",
  wide: "wider than tall",
  tall: "taller than wide",
};

/** A clue tile shaped like the patch it asks for: circle = any, square, wide or tall rectangle. */
export function clueTile(shape: Shape, area: number | null, color: string, cls = ""): HTMLElement {
  const label = area !== null ? String(area) : shape === "any" ? "?" : "";
  return el("div", { class: `p-tile ${shape} ${cls}`.trim(), style: `--pc:${color}` }, el("span", {}, label));
}

/** Legend shown under the board. */
export function patchesLegend(): HTMLElement {
  const item = (shape: Shape, text: string) => el("span", { class: "p-legend-item" }, clueTile(shape, null, "#e4e4e4", "mini"), text);
  return el("div", { class: "p-legend", "aria-label": "Clue shapes" },
    item("any", "any shape"), item("square", "square"), item("wide", "wide"), item("tall", "tall"),
    el("span", { class: "p-legend-note" }, "The number is the patch's size in cells."));
}

export function patchesBoard(p: PatchesPuzzle, ctx: BoardCtx): Board {
  const n = p.size;
  let rects: Rect[] = [];
  const history: Rect[][] = [];
  let solution: Rect[] | null = null;
  let shownErr = false;

  const board = el("div", { class: "board patches", style: `--n:${n}` });
  const cells: HTMLElement[] = [];
  for (let i = 0; i < n * n; i++) {
    const cell = el("div", { class: "cell", "aria-label": `Row ${Math.floor(i / n) + 1}, column ${(i % n) + 1}` });
    cells.push(cell);
    board.append(cell);
  }
  const rectLayer = el("div", { class: "p-layer" });
  const preview = el("div", { class: "p-rect preview hidden" });
  board.append(rectLayer, preview);
  p.clues.forEach(([r, c, shape, area], k) => {
    const clue = el("div", { class: "p-clue", style: `left:${(c / n) * 100}%;top:${(r / n) * 100}%;width:${100 / n}%;height:${100 / n}%`,
      "aria-label": `Clue: ${SHAPE_NAMES[shape]}${area !== null ? `, ${area} cells` : ""}` },
      clueTile(shape, area, patchColor(k)));
    board.append(clue);
  });

  const place = (x: Rect, node: HTMLElement) => {
    node.style.left = `${(x.c / n) * 100}%`;
    node.style.top = `${(x.r / n) * 100}%`;
    node.style.width = `${(x.w / n) * 100}%`;
    node.style.height = `${(x.h / n) * 100}%`;
  };
  const clueOf = (x: Rect) => p.clues.findIndex(([r, c]) => r >= x.r && r < x.r + x.h && c >= x.c && c < x.c + x.w);
  const overlaps = (a: Rect, b: Rect) => a.r < b.r + b.h && b.r < a.r + a.h && a.c < b.c + b.w && b.c < a.c + a.w;
  const rectFrom = (a: number, b: number): Rect => {
    const r1 = Math.floor(a / n), c1 = a % n, r2 = Math.floor(b / n), c2 = b % n;
    return { r: Math.min(r1, r2), c: Math.min(c1, c2), h: Math.abs(r1 - r2) + 1, w: Math.abs(c1 - c2) + 1 };
  };

  function render() {
    rectLayer.replaceChildren(...rects.map((x) => {
      const k = clueOf(x), bad = rectProblem(p, x) !== null;
      const multi = p.clues.filter(([r, c]) => r >= x.r && r < x.r + x.h && c >= x.c && c < x.c + x.w).length !== 1;
      const node = el("div", { class: "p-rect" + (bad ? " err" : ""), style: `--pc:${multi ? "var(--p-neutral)" : patchColor(k)}` });
      place(x, node);
      return node;
    }));
    const covered = new Set(rects.flatMap((x) => rectCells(x, n)));
    cells.forEach((c, i) => c.classList.toggle("covered", covered.has(i)));
  }

  function changed() {
    render();
    cells.forEach((c) => c.classList.remove("hint"));
    const problems = rects.map((x) => rectProblem(p, x)).filter((x) => x !== null);
    if (problems.length) {
      if (!shownErr) ctx.countError();
      shownErr = true;
      ctx.setMessage(MESSAGES[problems[0]!], "error");
    } else {
      shownErr = false;
      ctx.setMessage("");
    }
    const covered = rects.reduce((a, x) => a + x.h * x.w, 0);
    if (!problems.length && covered === n * n && rects.length === p.clues.length) ctx.solved();
  }

  // ---- input
  let start = -1, cur = -1;
  board.addEventListener("pointerdown", (e) => {
    if (!ctx.active()) return;
    e.preventDefault();
    const i = cellAt(board, n, e.clientX, e.clientY);
    if (i < 0) return;
    board.setPointerCapture(e.pointerId);
    start = cur = i;
    place(rectFrom(i, i), preview);
    preview.classList.remove("hidden");
  });
  board.addEventListener("pointermove", (e) => {
    if (start < 0) return;
    const i = cellAt(board, n, e.clientX, e.clientY);
    if (i < 0 || i === cur) return;
    cur = i;
    place(rectFrom(start, cur), preview);
  });
  const up = () => {
    if (start < 0) return;
    preview.classList.add("hidden");
    if (!ctx.active()) { start = cur = -1; return; }
    const x = rectFrom(start, cur);
    history.push(rects.slice());
    const tapped = start === cur ? rects.find((y) => overlaps(y, x)) : undefined;
    if (tapped) rects = rects.filter((y) => y !== tapped);           // tap on a patch removes it
    else rects = [...rects.filter((y) => !overlaps(y, x)), x];        // new patch replaces what it covers
    ctx.log(start, cur);
    start = cur = -1;
    changed();
  };
  board.addEventListener("pointerup", up);
  board.addEventListener("pointercancel", () => { start = -1; preview.classList.add("hidden"); });

  render();
  return {
    el: board,
    undo() {
      const prev = history.pop();
      if (!prev) return false;
      rects = prev;
      changed();
      return true;
    },
    clear() {
      if (!rects.length) return false;
      history.push(rects);
      rects = [];
      changed();
      return true;
    },
    hint() {
      if (!solution) solution = patchesSolve(p, 1)[0];
      if (!solution) return false;
      const same = (a: Rect, b: Rect) => a.r === b.r && a.c === b.c && a.h === b.h && a.w === b.w;
      const wrong = rects.find((x) => !solution!.some((s) => same(s, x)));
      cells.forEach((c) => c.classList.remove("hint"));
      if (wrong) {
        rectCells(wrong, n).forEach((i) => cells[i].classList.add("hint"));
        ctx.setMessage("This patch isn't right. Remove it or redraw it.", "info");
        return true;
      }
      // the missing patch with the fewest possibilities first: smallest area
      const missing = solution.filter((s) => !rects.some((x) => same(s, x))).sort((a, b) => a.h * a.w - b.h * b.w);
      if (!missing.length) return false;
      const s = missing[0];
      rectCells(s, n).forEach((i) => cells[i].classList.add("hint"));
      ctx.setMessage(`Draw this ${s.w}×${s.h} patch.`, "info");
      return true;
    },
  };
}
