// The Tango board: LinkedIn-style play with live rule-break marking, undo, hint, clear and a timer.
import { Cell, TangoPuzzle, Violation, initialGrid, isSolved, violations } from "./rules";
import { solve } from "./solver";
import { findHint } from "./hint";
import { addSolve, bestTimes, fmtTime, solves, WEEKDAYS } from "../store";
import { el, icon } from "../ui";

export interface GameOptions {
  key: string;           // puzzle key for stats, e.g. "a789"
  title: string;         // e.g. "Tango #789"
  subtitle: string;      // e.g. "Saturday · Dec 5, 2026"
  mode: string;
  next: () => void;      // open the next puzzle in this mode
  backHref: string;
  difficulty?: string;   // shown after solving, e.g. "Difficulty 3.2: plays like a Thursday"
}

const ERROR_DELAY = 400; // ms before a rule break is shown, so quick taps through a sun don't flash red

const MESSAGES: Record<Violation["kind"], string> = {
  triple: "Only 2 {sun} or 2 {moon} can be next to each other.",
  count: "Each row and column needs 3 {sun} and 3 {moon}.",
  equal: "Cells joined by = must be the same.",
  opposite: "Cells joined by × must be opposite.",
};

export function mountGame(root: HTMLElement, p: TangoPuzzle, opt: GameOptions): () => void {
  const n = p.size;
  const given = initialGrid(p).map((v) => v !== 0);
  let grid: Cell[] = initialGrid(p);
  const solution = solve(p, 1).solution!;
  const history: [number, Cell][] = [];
  const moves: [number, number, number][] = [];
  let hints = 0, undos = 0, clears = 0, errors = 0;
  let started = false, done = false, paused = false;
  let elapsedBefore = 0, startedAt = 0;
  let errTimer = 0, tick = 0, shownErr = false;

  const elapsed = () => elapsedBefore + (started && !paused && !done ? performance.now() - startedAt : 0);

  // ---- DOM
  const timer = el("div", { class: "timer", "aria-label": "Time" }, "0:00");
  const board = el("div", { class: "board", style: `--n:${n}` });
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
    const x = horizontal ? (Math.max(c1, c2)) / n : (c1 + 0.5) / n;
    const y = horizontal ? (r1 + 0.5) / n : Math.max(r1, r2) / n;
    board.append(el("div", { class: "sign", style: `left:${x * 100}%;top:${y * 100}%`, "aria-hidden": "true" }, eq ? "=" : "×"));
  }
  const cover = el("div", { class: "cover" });
  const boardWrap = el("div", { class: "board-wrap" }, board, cover);
  const msg = el("div", { class: "msg", "aria-live": "polite" });
  const btnUndo = el("button", { class: "ctl" }, "Undo");
  const btnHint = el("button", { class: "ctl" }, "Hint");
  const btnClear = el("button", { class: "ctl" }, "Clear");
  const controls = el("div", { class: "controls" }, btnUndo, btnHint, btnClear);
  const top = el("header", { class: "game-top" },
    el("a", { class: "back", href: opt.backHref, "aria-label": "Back" }, "‹"),
    el("div", { class: "game-title" }, el("strong", {}, opt.title), el("span", {}, opt.subtitle)),
    timer);
  const page = el("div", { class: "game" }, top, boardWrap, msg, controls);
  root.replaceChildren(page);

  btnUndo.addEventListener("click", undo);
  btnHint.addEventListener("click", hint);
  btnClear.addEventListener("click", clear);

  // ---- rendering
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
      if (!shownErr) errors++;
      shownErr = true;
      setMsg(MESSAGES[vs[0].kind], "error");
    } else {
      shownErr = false;
      if (msg.classList.contains("error")) setMsg("");
    }
  }

  function setMsg(text: string, cls = "") {
    msg.className = "msg" + (cls ? " " + cls : "");
    msg.replaceChildren();
    for (const part of text.split(/(\{sun\}|\{moon\})/)) {
      if (part === "{sun}") msg.append(icon("sun", "inline"));
      else if (part === "{moon}") msg.append(icon("moon", "inline"));
      else if (part) msg.append(part);
    }
  }

  function changed() {
    render();
    cells.forEach((c) => c.classList.remove("hint", "hint-rel"));
    if (msg.classList.contains("info")) setMsg("");
    clearTimeout(errTimer);
    // Clearing a rule break shows at once; a new one shows after a short delay.
    if (violations(p, grid).length === 0) showErrors();
    else errTimer = window.setTimeout(showErrors, ERROR_DELAY);
    if (isSolved(p, grid)) finish();
  }

  // ---- actions
  function tap(i: number) {
    if (!started || done || paused || given[i]) return;
    const prev = grid[i];
    const v = ((prev + 1) % 3) as Cell; // empty → sun → moon → empty
    history.push([i, prev]);
    grid[i] = v;
    moves.push([Math.round(elapsed()), i, v]);
    changed();
  }

  function undo() {
    if (!started || done || paused) return;
    const h = history.pop();
    if (!h) return;
    undos++;
    grid[h[0]] = h[1];
    moves.push([Math.round(elapsed()), h[0], h[1]]);
    changed();
  }

  function clear() {
    if (!started || done || paused) return;
    if (!grid.some((v, i) => v && !given[i])) return;
    clears++;
    grid = initialGrid(p);
    history.length = 0;
    moves.push([Math.round(elapsed()), -1, 0]);
    changed();
  }

  function hint() {
    if (!started || done || paused) return;
    const h = findHint(p, grid, solution);
    if (!h) return;
    hints++;
    clearTimeout(errTimer);
    cells.forEach((c) => c.classList.remove("hint", "hint-rel"));
    cells[h.cell].classList.add("hint");
    h.related.forEach((i) => cells[i].classList.add("hint-rel"));
    setMsg(h.text, "info");
  }

  // ---- timer, start, pause
  function start() {
    started = true;
    startedAt = performance.now();
    cover.replaceChildren();
    cover.classList.add("hidden");
    tick = window.setInterval(() => (timer.textContent = fmtTime(elapsed())), 250);
  }

  function pause() {
    if (!started || done || paused) return;
    elapsedBefore = elapsed();
    paused = true;
    showCover("Paused", "Resume", resume);
  }

  function resume() {
    paused = false;
    startedAt = performance.now();
    cover.classList.add("hidden");
  }

  function showCover(title: string, button: string, action: () => void) {
    const b = el("button", { class: "primary big" }, button);
    b.addEventListener("click", action);
    cover.replaceChildren(el("div", { class: "cover-card" }, el("div", { class: "cover-title" }, title), b));
    cover.classList.remove("hidden");
  }

  function finish() {
    const ms = Math.round(elapsed());
    done = true;
    clearInterval(tick);
    clearTimeout(errTimer);
    timer.textContent = fmtTime(ms);
    const before = bestTimes("tango").get(opt.key);
    addSolve({ game: "tango", puzzle: opt.key, weekday: p.weekday, mode: opt.mode, at: new Date().toISOString(),
      ms, hints, undos, clears, errors, moves });
    page.classList.add("solved");
    const level = solves().filter((s) => s.game === "tango" && s.weekday === p.weekday && !s.hints);
    const avg = level.length ? level.reduce((a, s) => a + s.ms, 0) / level.length : ms;
    const nextBtn = el("button", { class: "primary big" }, "Next puzzle");
    nextBtn.addEventListener("click", opt.next);
    const lines = [
      before === undefined ? "First solve of this puzzle" : ms < before ? `New best (was ${fmtTime(before)})` : `Your best: ${fmtTime(before)}`,
      `${WEEKDAYS[p.weekday]} average: ${fmtTime(avg)}`,
    ];
    if (opt.difficulty) lines.push(opt.difficulty);
    if (hints) lines.push(`${hints} hint${hints > 1 ? "s" : ""} used`);
    setTimeout(() => {
      cover.replaceChildren(el("div", { class: "cover-card win" },
        el("div", { class: "cover-title" }, "Solved"),
        el("div", { class: "win-time" }, fmtTime(ms)),
        ...lines.map((t) => el("div", { class: "win-line" }, t)),
        nextBtn,
        el("a", { class: "link", href: opt.backHref }, "Back")));
      cover.classList.remove("hidden");
    }, 600);
  }

  const onVisibility = () => { if (document.hidden) pause(); };
  document.addEventListener("visibilitychange", onVisibility);

  render();
  showCover(opt.title, "Start", start);

  return () => {
    clearInterval(tick);
    clearTimeout(errTimer);
    document.removeEventListener("visibilitychange", onVisibility);
  };
}
