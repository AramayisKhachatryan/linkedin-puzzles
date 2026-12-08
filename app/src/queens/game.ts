// The Queens board, LinkedIn style: tap cycles empty → ✕ → queen → empty, drag across cells to mark ✕,
// clashes stripe the row / column / region involved and turn the queens red.
import { QCell, Q_EMPTY, Q_QUEEN, Q_X, QueensPuzzle, QViolation, qSolve, qSolved, qViolations, regionOf } from "./rules";
import { Board, BoardCtx, cellAt } from "../shell";
import { el, icon } from "../ui";

// Pastel region colours close to LinkedIn's palette.
export const REGION_COLORS = ["#bba3e2", "#ffc992", "#96beff", "#b3dfa0", "#dfdfdf", "#ff7b60", "#e6f388", "#b9b29e", "#dfa0bf", "#a3d2d8", "#62efea", "#ff93f3"];

const MESSAGES: Record<QViolation["kind"], string> = {
  row: "Only one {queen} per row.",
  col: "Only one {queen} per column.",
  region: "Only one {queen} per color region.",
  touch: "{queen}s can't touch each other, not even diagonally.",
};

export function queensBoard(p: QueensPuzzle, ctx: BoardCtx): Board {
  const n = p.size;
  let grid: QCell[] = new Array(n * n).fill(Q_EMPTY);
  const solution = new Set(qSolve(p, 1)[0]);
  const history: [number, QCell][][] = [];
  let shownErr = false;

  const board = el("div", { class: "board queens", style: `--n:${n}` });
  const cells: HTMLElement[] = [];
  for (let i = 0; i < n * n; i++) {
    const r = Math.floor(i / n), c = i % n, reg = regionOf(p, i);
    const edge = (rr: number, cc: number) => rr < 0 || cc < 0 || rr >= n || cc >= n || p.regions[rr][cc] !== reg;
    const shadows: string[] = [];
    if (r > 0 && edge(r - 1, c)) shadows.push("inset 0 2px 0 var(--q-border)");
    if (r < n - 1 && edge(r + 1, c)) shadows.push("inset 0 -2px 0 var(--q-border)");
    if (c > 0 && edge(r, c - 1)) shadows.push("inset 2px 0 0 var(--q-border)");
    if (c < n - 1 && edge(r, c + 1)) shadows.push("inset -2px 0 0 var(--q-border)");
    const cell = el("div", { class: "cell", role: "button", "aria-label": `Row ${r + 1}, column ${c + 1}`,
      style: `background:${REGION_COLORS[reg % REGION_COLORS.length]};box-shadow:${shadows.join(",") || "none"}` });
    cells.push(cell);
    board.append(cell);
  }

  // ---- input: tap cycles, drag marks ✕ on empty cells
  let down = -1, dragging = false, batch: [number, QCell][] = [], lastX = 0, lastY = 0;
  const set = (i: number, v: QCell) => {
    batch.push([i, grid[i]]);
    grid[i] = v;
    ctx.log(i, v);
  };
  board.addEventListener("pointerdown", (e) => {
    if (!ctx.active()) return;
    e.preventDefault();
    const i = cellAt(board, n, e.clientX, e.clientY);
    if (i < 0) return;
    board.setPointerCapture(e.pointerId);
    down = i; dragging = false; batch = []; lastX = e.clientX; lastY = e.clientY;
  });
  const markAt = (x: number, y: number) => {
    const i = cellAt(board, n, x, y);
    if (i < 0 || (!dragging && i === down)) return;
    if (!dragging) {
      dragging = true;
      if (grid[down] === Q_EMPTY) set(down, Q_X);
    }
    if (grid[i] === Q_EMPTY) { set(i, Q_X); changed(); }
  };
  board.addEventListener("pointermove", (e) => {
    if (down < 0) return;
    if (!ctx.active()) { down = -1; return; }
    const pts = typeof e.getCoalescedEvents === "function" && e.getCoalescedEvents().length ? e.getCoalescedEvents() : [e];
    // walk the segment from the last point so a fast swipe doesn't skip cells
    const step = board.getBoundingClientRect().width / n / 3;
    for (const pt of pts) {
      const dx = pt.clientX - lastX, dy = pt.clientY - lastY, k = Math.max(1, Math.ceil(Math.hypot(dx, dy) / step));
      for (let t = 1; t <= k; t++) markAt(lastX + (dx * t) / k, lastY + (dy * t) / k);
      lastX = pt.clientX; lastY = pt.clientY;
    }
  });
  const up = () => {
    if (down < 0) return;
    if (!ctx.active()) { down = -1; return; }
    if (!dragging) set(down, ((grid[down] + 1) % 3) as QCell); // empty → ✕ → queen → empty
    if (batch.length) history.push(batch);
    down = -1; batch = [];
    changed();
  };
  board.addEventListener("pointerup", up);
  board.addEventListener("pointercancel", () => {   // the browser took the touch: keep ✕s already marked, don't toggle
    if (down < 0) return;
    if (batch.length) history.push(batch);
    down = -1; batch = [];
    changed();
  });

  function render() {
    grid.forEach((v, i) => {
      const want = v === Q_QUEEN ? "queen" : v === Q_X ? "x" : "";
      const c = cells[i];
      if (c.dataset.v === want) return;
      c.dataset.v = want;
      c.replaceChildren(...(want === "queen" ? [icon("queen")] : want === "x" ? [el("span", { class: "qx" }, "×")] : []));
    });
  }

  function changed() {
    render();
    cells.forEach((c) => c.classList.remove("hint", "hint-rel"));
    const vs = qViolations(p, grid);
    const bad = new Set(vs.flatMap((v) => v.cells)), clash = new Set(vs.flatMap((v) => v.queens));
    cells.forEach((c, i) => { c.classList.toggle("err", bad.has(i)); c.classList.toggle("clash", clash.has(i)); });
    if (vs.length) {
      if (!shownErr) ctx.countError();
      shownErr = true;
      ctx.setMessage(MESSAGES[vs[0].kind], "error");
    } else {
      shownErr = false;
      ctx.setMessage("");
    }
    if (qSolved(p, grid)) ctx.solved();
  }

  function hint(): boolean {
    cells.forEach((c) => c.classList.remove("hint", "hint-rel"));
    const wrong = grid.findIndex((v, i) => v === Q_QUEEN && !solution.has(i));
    if (wrong >= 0) {
      cells[wrong].classList.add("hint");
      ctx.setMessage("This {queen} is in the wrong place.", "info");
      return true;
    }
    const wrongX = [...solution].find((i) => grid[i] === Q_X);
    if (wrongX !== undefined) {
      cells[wrongX].classList.add("hint");
      ctx.setMessage("This cell is marked ✕ but needs a {queen}.", "info");
      return true;
    }
    // The region with the fewest cells still possible for its queen.
    const queens = grid.flatMap((v, i) => (v === Q_QUEEN ? [i] : []));
    const blocked = (i: number) => queens.some((q) => {
      const dr = Math.abs(Math.floor(q / n) - Math.floor(i / n)), dc = Math.abs((q % n) - (i % n));
      return dr === 0 || dc === 0 || regionOf(p, q) === regionOf(p, i) || (dr <= 1 && dc <= 1);
    });
    let best: number[] | null = null;
    const regions = new Set(p.regions.flat());
    for (const reg of regions) {
      if (queens.some((q) => regionOf(p, q) === reg)) continue;
      const free = [...Array(n * n).keys()].filter((i) => regionOf(p, i) === reg && !blocked(i));
      if (!best || free.length < best.length) best = free;
    }
    if (!best) return false;
    if (best.length === 1) {
      cells[best[0]].classList.add("hint");
      ctx.setMessage("This is the only place left for this region's {queen}.", "info");
    } else {
      best.forEach((i) => cells[i].classList.add("hint-rel"));
      const target = best.find((i) => solution.has(i))!;
      cells[target].classList.add("hint");
      ctx.setMessage(`This region has only ${best.length} cells left. Its {queen} goes on the outlined one.`, "info");
    }
    return true;
  }

  render();
  return {
    el: board,
    undo() {
      const b = history.pop();
      if (!b) return false;
      for (const [i, v] of b.reverse()) { grid[i] = v; ctx.log(i, v); }
      changed();
      return true;
    },
    clear() {
      if (!grid.some((v) => v)) return false;
      grid = new Array(n * n).fill(Q_EMPTY);
      history.length = 0;
      changed();
      return true;
    },
    hint,
  };
}
