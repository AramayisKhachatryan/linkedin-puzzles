import "./styles.css";
import type { TangoPuzzle } from "./tango/rules";
import { bestTimes, fmtTime, GameId, solves, WD, WEEKDAYS } from "./store";
import { el } from "./ui";
import { renderStats } from "./stats";
import { mountPlay } from "./shell";
import { GAMES, GameDef, gameById, loadPuzzles, Puzzle } from "./games";
import { cachedGenerated, Entry, generateEntry, initGenerator, nextGenerated } from "./tango/source";

const app = document.getElementById("app")!;
let cleanup: (() => void) | null = null;
let tangoScores = new Map<number, number>(); // archive id -> weekday-equivalent difficulty
let tangoAll: TangoPuzzle[] = [];

const fmtDate = (iso: string) =>
  new Date(iso + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
const today = () => (new Date().getDay() + 6) % 7;
const randomOf = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];

function startTangoGenerator() {
  loadPuzzles("tango").then((all) => {
    tangoAll = all as TangoPuzzle[];
    initGenerator(tangoAll).then((s) => {
      tangoScores = new Map(tangoAll.flatMap((p, i) => (s[i] === null ? [] : [[p.id, s[i] as number]])));
    });
  });
}

// ---- puzzle source preference (Tango): real archive puzzles, generated ones, or a mix
type Source = "mixed" | "real" | "generated";
const getSource = (): Source => (localStorage.getItem("lp.source") as Source) || "mixed";
const setSource = (s: Source) => localStorage.setItem("lp.source", s);

function sourcePicker() {
  const wrap = el("div", { class: "chips", role: "group", "aria-label": "Puzzles" });
  const opts: [Source, string][] = [["mixed", "Mixed"], ["real", "Real only"], ["generated", "Generated only"]];
  for (const [v, label] of opts) {
    const b = el("button", { class: "chip" + (getSource() === v ? " on" : ""), "aria-pressed": String(getSource() === v) }, label);
    b.addEventListener("click", () => {
      setSource(v);
      wrap.querySelectorAll(".chip").forEach((c, i) => {
        c.classList.toggle("on", opts[i][0] === v);
        c.setAttribute("aria-pressed", String(opts[i][0] === v));
      });
    });
    wrap.append(b);
  }
  return wrap;
}

// ---- picking puzzles
async function openNext(g: GameDef, mode: string) {
  const all = await loadPuzzles(g.id);
  const weekday = mode.startsWith("week-") ? Number(mode.slice(5)) : null;
  const pool = weekday === null ? all : all.filter((p) => p.weekday === weekday);
  const best = bestTimes(g.id);
  const fresh = pool.filter((p) => !best.has("a" + p.id));
  const src = g.generated ? getSource() : "real";
  const useReal = src === "real" || (src === "mixed" && fresh.length > 0 && Math.random() < 0.5);
  if (useReal) {
    const p = randomOf(fresh.length ? fresh : pool);
    return location.replace(`#/${g.id}/p/${p.id}?mode=${mode}`);
  }
  const my = routeSeq;
  shell("Generating…", `#/${g.id}`, el("p", { class: "muted center" }, "Making a new puzzle"));
  const e = await nextGenerated(weekday ?? Math.floor(Math.random() * 7));
  if (my === routeSeq) location.replace(`#/${g.id}/g/${e.key}?mode=${mode}`); // unless the player went elsewhere meanwhile
}

// ---- routing (hash based, works on GitHub Pages)
function go(hash: string) {
  if (location.hash === hash) route();
  else location.hash = hash;
}

// Pages load data asynchronously; routeSeq lets a slow page notice that a newer one has replaced it.
let routeSeq = 0;

async function route() {
  const my = ++routeSeq;
  cleanup?.();
  cleanup = null;
  window.scrollTo(0, 0);
  const [path, query] = location.hash.replace(/^#\/?/, "").split("?");
  const [a, b, c] = path.split("/").filter(Boolean);
  const mode = new URLSearchParams(query || "").get("mode") || "archive";
  if (a === "stats") return statsPage(gameById(b)?.id ?? "tango");
  const g = gameById(a);
  if (!g) return homePage();
  try {
    await loadPuzzles(g.id);
    if (my !== routeSeq) return;
    if (b === "p" && c) return await playArchive(g, Number(c), mode);
    if (b === "g" && c && g.id === "tango") return await playGenerated(c, mode);
    if (b === "week") return await weekPage(g);
    if (b === "archive") return await archivePage(g);
    if (b === "go" && c) return await openNext(g, c); // replaces itself in history, so Back doesn't land on it again
    return await gamePage(g);
  } catch {
    if (my !== routeSeq) return;
    shell("Offline", "#/", el("p", { class: "muted center" }, "Couldn't load puzzles. Check your connection and try again."));
  }
}

function shell(title: string, back: string | null, ...content: Node[]) {
  const head = el("header", { class: "top" },
    back ? el("a", { class: "back", href: back, "aria-label": "Back" }, "‹") : el("span", { class: "back-space" }),
    el("h1", {}, title),
    el("span", { class: "back-space" }));
  app.replaceChildren(el("div", { class: "page" }, head, ...content));
}

const avgText = (id: GameId, n = 10) => {
  const recent = solves().filter((s) => s.game === id).slice(-n);
  return recent.length ? fmtTime(recent.reduce((x, s) => x + s.ms, 0) / recent.length) : "–";
};

function homePage() {
  const d = today();
  const cards = GAMES.map((g) =>
    el("section", { class: "card game-card" },
      el("a", { class: "game-name", href: `#/${g.id}` },
        el("span", { class: `game-dot ${g.id}`, "aria-hidden": "true" }),
        el("span", { class: "game-name-text" }, el("strong", {}, g.name), el("span", { class: "muted small" }, `last 10 avg ${avgText(g.id)}`)),
        el("span", { class: "chev" }, "›")),
      el("div", { class: "row2" },
        el("a", { class: "primary", href: `#/${g.id}/go/play` }, "Play"),
        el("a", { class: "secondary", href: `#/${g.id}/go/week-${d}` }, `Train ${WD[d]}`))));
  shell("Puzzle Trainer", null, ...cards, el("a", { class: "secondary big", href: "#/stats" }, "Statistics"));
}

async function gamePage(g: GameDef) {
  const all = await loadPuzzles(g.id);
  const d = today();
  shell(g.name, "#/",
    el("section", { class: "card game-card" },
      el("p", { class: "muted small", style: "margin:0" }, `${g.tagline}. Last 10 avg ${avgText(g.id)}.`),
      el("a", { class: "primary big", href: `#/${g.id}/go/play` }, "Play"),
      el("a", { class: "secondary big", href: `#/${g.id}/go/week-${d}` }, `Train for ${WEEKDAYS[d]}`),
      el("div", { class: "row2" },
        el("a", { class: "secondary", href: `#/${g.id}/week` }, "Weekdays"),
        el("a", { class: "secondary", href: `#/${g.id}/archive` }, "Archive")),
      g.generated ? sourcePicker() : null,
      el("p", { class: "muted small", style: "margin:0" }, g.generated
        ? `${all.length} real LinkedIn puzzles, plus unlimited generated ones matched to each weekday's difficulty.`
        : `${all.length} real LinkedIn puzzles.`)),
    el("a", { class: "secondary big", href: `#/stats/${g.id}` }, `${g.name} statistics`));
}

async function weekPage(g: GameDef) {
  const puzzles = await loadPuzzles(g.id);
  const all = solves().filter((s) => s.game === g.id);
  const best = bestTimes(g.id);
  const list = el("div", { class: "list" });
  for (let d = 0; d < 7; d++) {
    const pool = puzzles.filter((p) => p.weekday === d);
    const mine = all.filter((s) => s.weekday === d && !s.hints);
    const avg = mine.length ? fmtTime(mine.reduce((x, s) => x + s.ms, 0) / mine.length) : "–";
    const done = pool.filter((p) => best.has("a" + p.id)).length;
    const gen = all.filter((s) => s.weekday === d && s.puzzle.startsWith("g")).length;
    list.append(el("a", { class: "list-item stacked", href: `#/${g.id}/go/week-${d}` },
      el("div", {}, el("strong", {}, WEEKDAYS[d]),
        el("div", { class: "muted small" }, `${done}/${pool.length} real solved${g.generated ? ` · ${gen} generated` : ""} · avg ${avg}`)),
      el("span", { class: "chev" }, "›")));
  }
  shell(`${g.name}: weekdays`, `#/${g.id}`,
    el("p", { class: "muted small" }, "LinkedIn puzzles get harder from Monday to Sunday. Pick a day to train at that level." +
      (g.generated ? " Generated puzzles copy the difficulty of a real puzzle from that day." : "")),
    g.generated ? sourcePicker() : el("span"), list);
}

async function archivePage(g: GameDef) {
  const puzzles = await loadPuzzles(g.id);
  const best = bestTimes(g.id);
  const list = el("div", { class: "list" });
  let month = "";
  for (const p of [...puzzles].reverse()) {
    const m = new Date(p.date + "T12:00:00").toLocaleDateString("en-US", { month: "long", year: "numeric" });
    if (m !== month) {
      month = m;
      list.append(el("div", { class: "list-head" }, m));
    }
    const t = best.get("a" + p.id);
    list.append(el("a", { class: "list-item", href: `#/${g.id}/p/${p.id}?mode=archive` },
      el("strong", {}, `#${p.id}`),
      el("span", { class: "muted" }, `${WD[p.weekday]} ${fmtDate(p.date)} · ${p.size}×${p.size}`),
      el("span", { class: t === undefined ? "muted" : "done" }, t === undefined ? "" : `✓ ${fmtTime(t)}`)));
  }
  shell(`${g.name} archive`, `#/${g.id}`, list);
}

function difficultyText(score: number | null | undefined, weekday: number): string | undefined {
  if (score === null || score === undefined) return undefined;
  const same = tangoAll.filter((p) => p.weekday === weekday && tangoScores.has(p.id)).map((p) => tangoScores.get(p.id)!);
  if (!same.length) return `Difficulty ${score.toFixed(1)}`;
  const pct = Math.round((100 * same.filter((x) => x < score).length) / same.length);
  return `Difficulty ${score.toFixed(1)}: harder than ${pct}% of real ${WEEKDAYS[weekday]} puzzles`;
}

const backFor = (g: GameDef, mode: string) =>
  mode.startsWith("week") ? `#/${g.id}/week` : mode === "archive" ? `#/${g.id}/archive` : `#/${g.id}`;

async function playArchive(g: GameDef, id: number, mode: string) {
  const all = await loadPuzzles(g.id);
  const p = all.find((x) => x.id === id);
  if (!p) return gamePage(g);
  play(g, { key: "a" + p.id, puzzle: p, score: g.id === "tango" ? tangoScores.get(p.id) ?? null : null }, mode,
    `${g.name} #${p.id}`, `${WEEKDAYS[p.weekday]} · ${fmtDate(p.date)}`, all);
}

async function playGenerated(key: string, mode: string) {
  const g = gameById("tango")!;
  let e: Entry | null = cachedGenerated(key);
  if (!e) {
    const m = /^g(\d)-(\d+)$/.exec(key);
    if (!m) return gamePage(g);
    const my = routeSeq;
    shell("Generating…", backFor(g, mode));
    e = await generateEntry(Number(m[1]), Number(m[2]));
    if (my !== routeSeq) return;
  }
  play(g, e, mode, "Tango · generated", `${WEEKDAYS[e.puzzle.weekday]} level`, await loadPuzzles("tango"));
}

function play(g: GameDef, e: { key: string; puzzle: Puzzle; score: number | null }, mode: string, title: string, subtitle: string, all: Puzzle[]) {
  cleanup = mountPlay(app, {
    game: g.id,
    key: e.key,
    weekday: e.puzzle.weekday,
    title,
    subtitle,
    mode: mode.startsWith("week") ? "week" : mode,
    backHref: backFor(g, mode),
    difficulty: g.id === "tango" ? difficultyText(e.score, e.puzzle.weekday) : undefined,
    footer: g.footer?.(),
    next: () => {
      if (mode === "archive") {
        const id = e.key.startsWith("g") ? all[all.length - 1].id : e.puzzle.id - 1;
        const older = all.find((x) => x.id === id) || all[all.length - 1];
        go(`#/${g.id}/p/${older.id}?mode=archive`);
      } else go(`#/${g.id}/go/${mode}`);
    },
  }, (ctx) => g.board(e.puzzle, ctx));
}

function statsPage(game: GameId) {
  const root = el("div", {});
  shell("Statistics", "#/", root);
  cleanup = renderStats(root, game, (id) => location.replace(`#/stats/${id}`));
}

window.addEventListener("hashchange", route);
startTangoGenerator();
route();

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
