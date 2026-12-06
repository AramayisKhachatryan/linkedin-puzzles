import "./styles.css";
import type { TangoPuzzle } from "./tango/rules";
import { mountGame } from "./tango/game";
import { bestTimes, fmtTime, solves, WD, WEEKDAYS } from "./store";
import { el } from "./ui";
import { renderStats } from "./stats";
import { cachedGenerated, Entry, generateEntry, initGenerator, nextGenerated } from "./tango/source";

const app = document.getElementById("app")!;
let cleanup: (() => void) | null = null;
let tango: TangoPuzzle[] = [];
let scores = new Map<number, number>(); // archive id -> weekday-equivalent difficulty

const fmtDate = (iso: string) =>
  new Date(iso + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

async function load() {
  const res = await fetch("data/tango.json", { cache: "no-cache" });
  tango = await res.json();
  initGenerator(tango).then((s) => {
    scores = new Map(tango.flatMap((p, i) => (s[i] === null ? [] : [[p.id, s[i] as number]])));
  });
}

// ---- puzzle source preference: real archive puzzles, generated ones, or a mix
type Source = "mixed" | "real" | "generated";
const getSource = (): Source => (localStorage.getItem("lp.source") as Source) || "mixed";
const setSource = (s: Source) => localStorage.setItem("lp.source", s);

function sourcePicker(onChange?: () => void) {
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
      onChange?.();
    });
    wrap.append(b);
  }
  return wrap;
}

// ---- picking puzzles
function unsolvedReal(pool: TangoPuzzle[]): TangoPuzzle[] {
  const best = bestTimes("tango");
  return pool.filter((p) => !best.has("a" + p.id));
}

const randomOf = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];

/** mode: "play" (any day) or "week-N" (weekday N). Opens a real or generated puzzle. */
async function openNext(mode: string) {
  const weekday = mode.startsWith("week-") ? Number(mode.slice(5)) : null;
  const pool = weekday === null ? tango : tango.filter((p) => p.weekday === weekday);
  const fresh = unsolvedReal(pool);
  const src = getSource();
  const useReal = src === "real" || (src === "mixed" && fresh.length > 0 && Math.random() < 0.5);
  if (useReal) {
    const p = randomOf(fresh.length ? fresh : pool);
    return location.replace(`#/tango/p/${p.id}?mode=${mode}`);
  }
  shell("Generating…", "#/", el("p", { class: "muted center" }, "Making a new puzzle"));
  const e = await nextGenerated(weekday ?? Math.floor(Math.random() * 7));
  location.replace(`#/tango/g/${e.key}?mode=${mode}`);
}

// ---- routing (hash based, works on GitHub Pages)
function go(hash: string) {
  if (location.hash === hash) route();
  else location.hash = hash;
}

function route() {
  cleanup?.();
  cleanup = null;
  window.scrollTo(0, 0);
  const [path, query] = location.hash.replace(/^#\/?/, "").split("?");
  const [a, b, c] = path.split("/").filter(Boolean);
  const mode = new URLSearchParams(query || "").get("mode") || "archive";
  if (a === "tango" && b === "p" && c) return playArchive(Number(c), mode);
  if (a === "tango" && b === "g" && c) return playGenerated(c, mode);
  if (a === "tango" && b === "week") return weekPage();
  if (a === "tango" && b === "archive") return archivePage();
  // "go" picks a puzzle and replaces itself in history, so Back doesn't land on it again
  if (a === "tango" && b === "go" && c) return void openNext(c);
  if (a === "stats") return statsPage();
  homePage();
}

function shell(title: string, back: string | null, ...content: Node[]) {
  const head = el("header", { class: "top" },
    back ? el("a", { class: "back", href: back, "aria-label": "Back" }, "‹") : el("span", { class: "back-space" }),
    el("h1", {}, title),
    el("span", { class: "back-space" }));
  app.replaceChildren(el("div", { class: "page" }, head, ...content));
}

function homePage() {
  const all = solves().filter((s) => s.game === "tango");
  const recent = all.slice(-10);
  const avg = recent.length ? fmtTime(recent.reduce((x, s) => x + s.ms, 0) / recent.length) : "–";
  const today = (new Date().getDay() + 6) % 7;
  shell("Puzzle Trainer", null,
    el("section", { class: "card game-card" },
      el("div", { class: "game-name" }, el("strong", {}, "Tango"), el("span", { class: "muted" }, `last 10 avg ${avg}`)),
      el("a", { class: "primary big", href: "#/tango/go/play" }, "Play"),
      el("a", { class: "secondary big", href: `#/tango/go/week-${today}` }, `Train for ${WEEKDAYS[today]}`),
      el("div", { class: "row2" },
        el("a", { class: "secondary", href: "#/tango/week" }, "Weekdays"),
        el("a", { class: "secondary", href: "#/tango/archive" }, "Archive")),
      sourcePicker(),
      el("p", { class: "muted small" }, `${tango.length} real LinkedIn puzzles, plus unlimited generated ones matched to each weekday's difficulty.`)),
    el("a", { class: "secondary big", href: "#/stats" }, "Statistics"),
    el("p", { class: "muted small center" }, "Queens, Zip and Patches coming later."));
}

function weekPage() {
  const all = solves().filter((s) => s.game === "tango");
  const best = bestTimes("tango");
  const list = el("div", { class: "list" });
  for (let d = 0; d < 7; d++) {
    const pool = tango.filter((p) => p.weekday === d);
    const mine = all.filter((s) => s.weekday === d && !s.hints);
    const avg = mine.length ? fmtTime(mine.reduce((x, s) => x + s.ms, 0) / mine.length) : "–";
    const done = pool.filter((p) => best.has("a" + p.id)).length;
    const gen = all.filter((s) => s.weekday === d && s.puzzle.startsWith("g")).length;
    list.append(el("a", { class: "list-item stacked", href: `#/tango/go/week-${d}` },
      el("div", {}, el("strong", {}, WEEKDAYS[d]),
        el("div", { class: "muted small" }, `${done}/${pool.length} real solved · ${gen} generated · avg ${avg}`)),
      el("span", { class: "chev" }, "›")));
  }
  shell("Weekday training", "#/",
    el("p", { class: "muted small" }, "LinkedIn puzzles get harder from Monday to Sunday. Pick a day to train at that level. Generated puzzles copy the difficulty of a real puzzle from that day."),
    sourcePicker(), list);
}

function archivePage() {
  const best = bestTimes("tango");
  const list = el("div", { class: "list" });
  let month = "";
  for (const p of [...tango].reverse()) {
    const m = new Date(p.date + "T12:00:00").toLocaleDateString("en-US", { month: "long", year: "numeric" });
    if (m !== month) {
      month = m;
      list.append(el("div", { class: "list-head" }, m));
    }
    const t = best.get("a" + p.id);
    list.append(el("a", { class: "list-item", href: `#/tango/p/${p.id}?mode=archive` },
      el("strong", {}, `#${p.id}`),
      el("span", { class: "muted" }, `${WD[p.weekday]} ${fmtDate(p.date)}`),
      el("span", { class: t === undefined ? "muted" : "done" }, t === undefined ? "" : `✓ ${fmtTime(t)}`)));
  }
  shell("Tango archive", "#/", list);
}

function difficultyText(score: number | null | undefined, weekday: number): string | undefined {
  if (score === null || score === undefined) return undefined;
  const same = tango.filter((p) => p.weekday === weekday && scores.has(p.id)).map((p) => scores.get(p.id)!);
  if (!same.length) return `Difficulty ${score.toFixed(1)}`;
  const pct = Math.round((100 * same.filter((x) => x < score).length) / same.length);
  return `Difficulty ${score.toFixed(1)}: harder than ${pct}% of real ${WEEKDAYS[weekday]} puzzles`;
}

function backFor(mode: string) {
  return mode.startsWith("week") ? "#/tango/week" : mode === "archive" ? "#/tango/archive" : "#/";
}

function playArchive(id: number, mode: string) {
  const p = tango.find((x) => x.id === id);
  if (!p) return homePage();
  mount({ key: "a" + p.id, puzzle: p, score: scores.get(p.id) ?? null, generated: false }, mode,
    `Tango #${p.id}`, `${WEEKDAYS[p.weekday]} · ${fmtDate(p.date)}`);
}

async function playGenerated(key: string, mode: string) {
  let e = cachedGenerated(key);
  if (!e) {
    const m = /^g(\d)-(\d+)$/.exec(key);
    if (!m) return homePage();
    shell("Generating…", backFor(mode));
    e = await generateEntry(Number(m[1]), Number(m[2]));
  }
  mount(e, mode, "Tango · generated", `${WEEKDAYS[e.puzzle.weekday]} level`);
}

function mount(e: Entry, mode: string, title: string, subtitle: string) {
  cleanup = mountGame(app, e.puzzle, {
    key: e.key,
    title,
    subtitle,
    mode: mode.startsWith("week") ? "week" : mode,
    backHref: backFor(mode),
    difficulty: difficultyText(e.score, e.puzzle.weekday),
    next: () => {
      if (mode === "archive") {
        const id = e.generated ? tango[tango.length - 1].id : e.puzzle.id - 1;
        const older = tango.find((x) => x.id === id) || tango[tango.length - 1];
        go(`#/tango/p/${older.id}?mode=archive`);
      } else go(`#/tango/go/${mode}`);
    },
  });
}

function statsPage() {
  const root = el("div", {});
  shell("Statistics", "#/", root);
  cleanup = renderStats(root);
}

window.addEventListener("hashchange", route);
load().then(route, () => app.replaceChildren(el("p", { class: "center" }, "Couldn't load puzzles. Check your connection and reload.")));

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
