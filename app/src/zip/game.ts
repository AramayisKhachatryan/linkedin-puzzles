// The Zip board, LinkedIn style: drag a path from 1 through the numbers in order, filling every cell.
// Dragging back over the path takes it back; pressing a cell of the path cuts the path there.
import { ZipBoard, ZipPuzzle, zipSolve, zipSolved } from "./rules";
import { Board, BoardCtx, cellAt } from "../shell";
import { el, svg } from "../ui";

export function zipBoard(p: ZipPuzzle, ctx: BoardCtx): Board {
  const b = new ZipBoard(p), n = b.n;
  let path: number[] = [b.start];
  const history: number[][] = [];
  let solution: number[] | null = null; // computed on first hint

  const board = el("div", { class: "board zip", style: `--n:${n}` });
  const cells: HTMLElement[] = [];
  for (let i = 0; i < n * n; i++) {
    const cell = el("div", { class: "cell", "aria-label": `Row ${Math.floor(i / n) + 1}, column ${(i % n) + 1}` });
    cells.push(cell);
    board.append(cell);
  }
  // path layer under the numbers
  const line = svg("polyline", { class: "zip-path", points: "" });
  const layer = svg("svg", { class: "zip-layer", viewBox: `0 0 ${n} ${n}`, preserveAspectRatio: "none", "aria-hidden": "true" }, line);
  board.append(layer);
  for (const [k, [r, c]] of p.nodes.entries()) {
    board.append(el("div", { class: "zip-node", style: `left:${((c + 0.5) / n) * 100}%;top:${((r + 0.5) / n) * 100}%` }, String(k + 1)));
  }
  for (const [r1, c1, r2, c2] of p.walls) {
    const vertical = r1 === r2; // wall between left and right cells is a vertical line
    const style = vertical
      ? `left:${(Math.max(c1, c2) / n) * 100}%;top:${(r1 / n) * 100}%;height:${100 / n}%`
      : `top:${(Math.max(r1, r2) / n) * 100}%;left:${(c1 / n) * 100}%;width:${100 / n}%`;
    board.append(el("div", { class: `zip-wall ${vertical ? "v" : "h"}`, style }));
  }

  const nextNumber = () => {
    let k = 0;
    for (const i of path) if (b.numberAt.get(i) === k + 1) k++;
    return k + 1;
  };
  const canEnter = (i: number) => {
    const end = path[path.length - 1];
    if (path.includes(i) || !b.adjacent(end, i)) return false;
    const num = b.numberAt.get(i);
    return num === undefined || num === nextNumber();
  };

  function render() {
    line.setAttribute("points", path.map((i) => `${(i % n) + 0.5},${Math.floor(i / n) + 0.5}`).join(" "));
    const on = new Set(path);
    cells.forEach((c, i) => c.classList.toggle("on", on.has(i)));
  }

  function changed() {
    render();
    cells.forEach((c) => c.classList.remove("hint"));
    ctx.setMessage("");
    if (zipSolved(b, path)) ctx.solved();
  }

  // ---- input
  let down = false, before: number[] = [], last = -1, blockedMsg = false, lastX = 0, lastY = 0;

  /** Cells from the path's end to i: one step, a straight line, or an L (fast swipes skip cells). */
  const routesTo = (i: number): number[][] => {
    const end = path[path.length - 1];
    const er = Math.floor(end / n), ec = end % n, ir = Math.floor(i / n), ic = i % n;
    const line = (r0: number, c0: number, r1: number, c1: number) => {
      const out: number[] = [], dr = Math.sign(r1 - r0), dc = Math.sign(c1 - c0);
      for (let r = r0, c = c0; r !== r1 || c !== c1; ) { r += dr; c += dc; out.push(r * n + c); }
      return out;
    };
    if (er === ir || ec === ic) return [line(er, ec, ir, ic)];
    return [[...line(er, ec, er, ic), ...line(er, ic, ir, ic)], [...line(er, ec, ir, ec), ...line(ir, ec, ir, ic)]];
  };

  const tryRoute = (route: number[]): boolean => {
    const saved = path.slice();
    for (const j of route) {
      if (!canEnter(j)) {
        if (b.numberAt.has(j) && !path.includes(j) && b.adjacent(path[path.length - 1], j)) blockedMsg = true;
        path = saved;
        return false;
      }
      path.push(j);
    }
    return true;
  };

  const step = (i: number, fromDown: boolean) => {
    if (i < 0 || i === last || !ctx.active()) return;
    last = i;
    const idx = path.indexOf(i);
    if (idx >= 0) {                       // back over the path: take it back to here
      if (idx < path.length - 1) { path = path.slice(0, idx + 1); ctx.log(-3, path.length); changed(); }
      return;
    }
    // Pressing a cell only extends the path from a neighbour; while dragging, skipped cells are filled in.
    const routes = fromDown ? (b.adjacent(path[path.length - 1], i) ? [[i]] : []) : routesTo(i);
    blockedMsg = false;
    for (const route of routes) {
      if (tryRoute(route)) {
        route.forEach((j) => ctx.log(j, path.length));
        changed();
        return;
      }
    }
    if (blockedMsg) ctx.setMessage("Connect the numbers in order.", "error");
  };

  const points = (e: PointerEvent) => (typeof e.getCoalescedEvents === "function" && e.getCoalescedEvents().length ? e.getCoalescedEvents() : [e]);
  board.addEventListener("pointerdown", (e) => {
    if (!ctx.active()) return;
    e.preventDefault();
    const i = cellAt(board, n, e.clientX, e.clientY);
    if (i < 0) return;
    board.setPointerCapture(e.pointerId);
    down = true; before = path.slice(); last = -1; lastX = e.clientX; lastY = e.clientY;
    step(i, true);
  });
  board.addEventListener("pointermove", (e) => {
    if (!down) return;
    // follow the finger's track in small steps so the cells it really crossed are used
    const stepLen = board.getBoundingClientRect().width / n / 4;
    for (const pt of points(e)) {
      const dx = pt.clientX - lastX, dy = pt.clientY - lastY, k = Math.max(1, Math.ceil(Math.hypot(dx, dy) / stepLen));
      for (let t = 1; t <= k; t++) step(cellAt(board, n, lastX + (dx * t) / k, lastY + (dy * t) / k), false);
      lastX = pt.clientX; lastY = pt.clientY;
    }
  });
  const up = () => {
    if (!down) return;
    down = false;
    if (before.join() !== path.join()) history.push(before);
  };
  board.addEventListener("pointerup", up);
  board.addEventListener("pointercancel", up);

  render();
  return {
    el: board,
    undo() {
      const prev = history.pop();
      if (!prev) return false;
      path = prev;
      ctx.log(-2, path.length);
      changed();
      return true;
    },
    clear() {
      if (path.length === 1) return false;
      history.push(path);
      path = [b.start];
      changed();
      return true;
    },
    hint() {
      if (!solution) solution = zipSolve(p, 1).solutions[0];
      if (!solution) return false;
      let k = 0;
      while (k < path.length && path[k] === solution[k]) k++;
      cells.forEach((c) => c.classList.remove("hint"));
      if (k < path.length) {
        cells[path[k - 1]].classList.add("hint");
        ctx.setMessage("The path goes wrong after the outlined cell. Take it back there.", "info");
        return true;
      }
      // show the way to the next number
      let j = k;
      while (j < solution.length) {
        cells[solution[j]].classList.add("hint");
        if (b.numberAt.has(solution[j])) break;
        j++;
      }
      ctx.setMessage(`Follow the outlined cells to ${b.numberAt.get(solution[Math.min(j, solution.length - 1)])}.`, "info");
      return true;
    },
  };
}
