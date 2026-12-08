// The frame every game is played in: header, timer, Start/Pause cover, Undo/Hint/Clear,
// the message line under the board, the win card, and saving the solve.
// Each game supplies only its board (see Board below).
import { addSolve, bestTimes, fmtTime, GameId, solves, WEEKDAYS } from "./store";
import { el, icon } from "./ui";

export interface BoardCtx {
  /** The player may act: started, not paused, not solved. */
  active(): boolean;
  /** Record a move for later analysis: [ms since start, a, b] (meaning is per game). */
  log(a: number, b: number): void;
  /** Message under the board. "{sun}", "{moon}" and "{queen}" become icons. */
  setMessage(text: string, kind?: "error" | "info" | ""): void;
  /** A new rule break was shown (counted in stats). */
  countError(): void;
  /** The puzzle is solved. */
  solved(): void;
}

export interface Board {
  el: HTMLElement;            // square board, placed inside .board-wrap
  undo(): boolean;            // true if something was undone
  clear(): boolean;           // true if anything was cleared
  hint(): boolean;            // true if a hint was shown
  destroy?(): void;
}

export interface PlayOptions {
  game: GameId;
  key: string;           // puzzle key for stats, e.g. "a789"
  weekday: number;
  title: string;
  subtitle: string;
  mode: string;
  next: () => void;
  backHref: string;
  difficulty?: string;   // shown after solving
  footer?: HTMLElement;  // shown under the controls, e.g. a legend
}

export function mountPlay(root: HTMLElement, opt: PlayOptions, makeBoard: (ctx: BoardCtx) => Board): () => void {
  const moves: [number, number, number][] = [];
  let hints = 0, undos = 0, clears = 0, errors = 0;
  let started = false, done = false, paused = false;
  let elapsedBefore = 0, startedAt = 0, tick = 0;
  const elapsed = () => elapsedBefore + (started && !paused && !done ? performance.now() - startedAt : 0);

  const timer = el("div", { class: "timer", "aria-label": "Time" }, "0:00");
  const cover = el("div", { class: "cover" });
  const msg = el("div", { class: "msg", "aria-live": "polite" });
  const btnUndo = el("button", { class: "ctl" }, "Undo");
  const btnHint = el("button", { class: "ctl" }, "Hint");
  const btnClear = el("button", { class: "ctl" }, "Clear");

  const ctx: BoardCtx = {
    active: () => started && !done && !paused,
    log: (a, b) => moves.push([Math.round(elapsed()), a, b]),
    setMessage: (text, kind = "") => {
      msg.className = "msg" + (kind ? " " + kind : "");
      msg.replaceChildren();
      for (const part of text.split(/(\{sun\}|\{moon\}|\{queen\})/)) {
        if (part === "{sun}") msg.append(icon("sun", "inline"));
        else if (part === "{moon}") msg.append(icon("moon", "inline"));
        else if (part === "{queen}") msg.append(icon("queen", "inline"));
        else if (part) msg.append(part);
      }
    },
    countError: () => { errors++; },
    solved: () => finish(),
  };
  const board = makeBoard(ctx);

  const boardWrap = el("div", { class: "board-wrap" }, board.el, cover);
  const top = el("header", { class: "game-top" },
    el("a", { class: "back", href: opt.backHref, "aria-label": "Back" }, "‹"),
    el("div", { class: "game-title" }, el("strong", {}, opt.title), el("span", {}, opt.subtitle)),
    timer);
  const page = el("div", { class: `game game-${opt.game}` }, top, boardWrap, msg, el("div", { class: "controls" }, btnUndo, btnHint, btnClear), opt.footer ?? null);
  root.replaceChildren(page);

  btnUndo.addEventListener("click", () => { if (ctx.active() && board.undo()) undos++; });
  btnHint.addEventListener("click", () => { if (ctx.active() && board.hint()) hints++; });
  btnClear.addEventListener("click", () => { if (ctx.active() && board.clear()) { clears++; ctx.log(-1, 0); } });

  function start() {
    started = true;
    startedAt = performance.now();
    cover.replaceChildren();
    cover.classList.add("hidden");
    tick = window.setInterval(() => (timer.textContent = fmtTime(elapsed())), 250);
  }

  function pause() {
    if (!ctx.active()) return;
    elapsedBefore = elapsed();
    paused = true;
    showCover("Paused", "Resume", () => {
      paused = false;
      startedAt = performance.now();
      cover.classList.add("hidden");
    });
  }

  function showCover(title: string, button: string, action: () => void) {
    const b = el("button", { class: "primary big" }, button);
    b.addEventListener("click", action);
    cover.replaceChildren(el("div", { class: "cover-card" }, el("div", { class: "cover-title" }, title), b));
    cover.classList.remove("hidden");
  }

  function finish() {
    if (done) return;
    const ms = Math.round(elapsed());
    done = true;
    clearInterval(tick);
    timer.textContent = fmtTime(ms);
    const before = bestTimes(opt.game).get(opt.key);
    addSolve({ game: opt.game, puzzle: opt.key, weekday: opt.weekday, mode: opt.mode, at: new Date().toISOString(),
      ms, hints, undos, clears, errors, moves });
    page.classList.add("solved");
    const level = solves().filter((s) => s.game === opt.game && s.weekday === opt.weekday && !s.hints);
    const avg = level.length ? level.reduce((a, s) => a + s.ms, 0) / level.length : ms;
    const nextBtn = el("button", { class: "primary big" }, "Next puzzle");
    nextBtn.addEventListener("click", opt.next);
    const lines = [
      before === undefined ? "First solve of this puzzle" : ms < before ? `New best (was ${fmtTime(before)})` : `Your best: ${fmtTime(before)}`,
      `${WEEKDAYS[opt.weekday]} average: ${fmtTime(avg)}`,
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
  showCover(opt.title, "Start", start);

  return () => {
    clearInterval(tick);
    board.destroy?.();
    document.removeEventListener("visibilitychange", onVisibility);
  };
}

/** Cell index under a pointer, for boards laid out as an n×n grid filling `boardEl`. */
export function cellAt(boardEl: HTMLElement, n: number, x: number, y: number): number {
  const r = boardEl.getBoundingClientRect();
  const col = Math.floor(((x - r.left) / r.width) * n), row = Math.floor(((y - r.top) / r.height) * n);
  if (col < 0 || row < 0 || col >= n || row >= n) return -1;
  return row * n + col;
}
