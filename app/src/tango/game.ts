// The Tango board: tap cycles empty → sun → moon, rule breaks are striped after a short delay.
import { Cell, TangoPuzzle, Violation, initialGrid, isSolved, violations } from "./rules";
import { solve } from "./solver";
import { findHint } from "./hint";
import type { Board, BoardCtx } from "../shell";
import { el, icon } from "../ui";

const ERROR_DELAY = 400; // ms before a rule break is shown, so quick taps through a sun don't flash red

const MESSAGES: Record<Violation["kind"], string> = {
  triple: "Only 2 {sun} or 2 {moon} can be next to each other.",
  count: "Each row and column needs {half} {sun} and {half} {moon}.",
  equal: "Cells joined by = must be the same.",
  opposite: "Cells joined by × must be opposite.",
};

export function tangoBoard(p: TangoPuzzle, ctx: BoardCtx): Board {
  const n = p.size;
  const given = initialGrid(p).map((v) => v !== 0);
  let grid: Cell[] = initialGrid(p);
  const solution = solve(p, 1).solution!;
  const history: [number, Cell][] = [];
  let errTimer = 0, shownErr = false;

  const board = el("div", { class: "board tango", style: `--n:${n}` });
  const cells: HTMLElement[] = [];
  for (let i = 0; i < n * n; i++) {
    const c = el("button", { class: "cell" + (given[i] ? " given" : ""), "aria-label": `Row ${Math.floor(i / n) + 1}, column ${(i % n) + 1}` });
    if (given[i]) c.setAttribute("aria-disabled", "true");
    c.addEventListener("pointerdown", (e) => { e.preventDefault(); tap(i); });
    cells.push(c);
    board.append(c);
  }
  for (const [r1, c1, r2, c2, eq] of p.edges) {
    const horizontal = r1 === r2;
    const x = horizontal ? Math.max(c1, c2) / n : (c1 + 0.5) / n;
    const y = horizontal ? (r1 + 0.5) / n : Math.max(r1, r2) / n;
    board.append(el("div", { class: "sign", style: `left:${x * 100}%;top:${y * 100}%`, "aria-hidden": "true" }, eq ? "=" : "×"));
  }

  function render() {
    grid.forEach((v, i) => {
      const c = cells[i];
      const want = v === 1 ? "sun" : v === 2 ? "moon" : "";
      if (c.dataset.v !== want) {
        c.dataset.v = want;
        c.replaceChildren(...(want ? [icon(want)] : []));
      }
    });
  }

  function showErrors() {
    const vs = violations(p, grid);
    const bad = new Set(vs.flatMap((v) => v.cells));
    cells.forEach((c, i) => c.classList.toggle("err", bad.has(i)));
    if (vs.length) {
      if (!shownErr) ctx.countError();
      shownErr = true;
      ctx.setMessage(MESSAGES[vs[0].kind].replaceAll("{half}", String(n / 2)), "error");
    } else {
      if (shownErr) ctx.setMessage("");
      shownErr = false;
    }
  }

  function changed() {
    render();
    cells.forEach((c) => c.classList.remove("hint", "hint-rel"));
    if (!shownErr) ctx.setMessage("");
    clearTimeout(errTimer);
    // Clearing a rule break shows at once; a new one shows after a short delay.
    if (violations(p, grid).length === 0) showErrors();
    else errTimer = window.setTimeout(showErrors, ERROR_DELAY);
    if (isSolved(p, grid)) { clearTimeout(errTimer); ctx.solved(); }
  }

  function tap(i: number) {
    if (!ctx.active() || given[i]) return;
    const prev = grid[i];
    const v = ((prev + 1) % 3) as Cell; // empty → sun → moon → empty
    history.push([i, prev]);
    grid[i] = v;
    ctx.log(i, v);
    changed();
  }

  render();
  return {
    el: board,
    undo() {
      const h = history.pop();
      if (!h) return false;
      grid[h[0]] = h[1];
      ctx.log(h[0], h[1]);
      changed();
      return true;
    },
    clear() {
      if (!grid.some((v, i) => v && !given[i])) return false;
      grid = initialGrid(p);
      history.length = 0;
      changed();
      return true;
    },
    hint() {
      const h = findHint(p, grid, solution);
      if (!h) return false;
      clearTimeout(errTimer);
      cells.forEach((c) => c.classList.remove("hint", "hint-rel"));
      cells[h.cell].classList.add("hint");
      h.related.forEach((i) => cells[i].classList.add("hint-rel"));
      ctx.setMessage(h.text, "info");
      return true;
    },
    destroy() { clearTimeout(errTimer); },
  };
}
