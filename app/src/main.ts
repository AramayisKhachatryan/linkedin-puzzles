import "./styles.css";
import type { TangoPuzzle } from "./tango/rules";
import { mountGame } from "./tango/game";
import { bestTimes, fmtTime, solves, WD, WEEKDAYS } from "./store";
import { el } from "./ui";
import { renderStats } from "./stats";

const app = document.getElementById("app")!;
let cleanup: (() => void) | null = null;
let tango: TangoPuzzle[] = [];

const fmtDate = (iso: string) =>
  new Date(iso + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

async function load() {
  const res = await fetch("data/tango.json", { cache: "no-cache" });
  tango = await res.json();
}

// ---- picking puzzles
function pick(pool: TangoPuzzle[]): TangoPuzzle {
  const best = bestTimes("tango");
  const unsolved = pool.filter((p) => !best.has("a" + p.id));
  const from = unsolved.length ? unsolved : pool;
  return from[Math.floor(Math.random() * from.length)];
}

/** mode: "play" (any day), "week-N" (weekday N), "archive" */
function nextFor(mode: string): TangoPuzzle {
  if (mode.startsWith("week-")) return pick(tango.filter((p) => p.weekday === Number(mode.slice(5))));
  return pick(tango);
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
  if (a === "tango" && b === "p" && c) return playPage(Number(c), new URLSearchParams(query || "").get("mode") || "archive");
  if (a === "tango" && b === "week") return weekPage();
  if (a === "tango" && b === "archive") return archivePage();
  // "go" picks a puzzle and replaces itself in history, so Back doesn't land on it again
  if (a === "tango" && b === "go" && c) return location.replace(`#/tango/p/${nextFor(c).id}?mode=${c}`);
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
      el("div", { class: "game-name" }, el("strong", {}, "Tango"), el("span", { class: "muted" }, `${tango.length} puzzles · last 10 avg ${avg}`)),
      el("a", { class: "primary big", href: "#/tango/go/play" }, "Play"),
      el("a", { class: "secondary big", href: `#/tango/go/week-${today}` }, `Train for ${WEEKDAYS[today]}`),
      el("div", { class: "row2" },
        el("a", { class: "secondary", href: "#/tango/week" }, "Weekdays"),
        el("a", { class: "secondary", href: "#/tango/archive" }, "Archive"))),
    el("a", { class: "secondary big", href: "#/stats" }, "Statistics"),
    el("p", { class: "muted small center" }, "Queens, Zip and Patches coming later."));
}

function weekPage() {
  const all = solves().filter((s) => s.game === "tango");
  const best = bestTimes("tango");
  const list = el("div", { class: "list" });
  for (let d = 0; d < 7; d++) {
    const pool = tango.filter((p) => p.weekday === d);
    const mine = all.filter((s) => s.weekday === d);
    const avg = mine.length ? fmtTime(mine.reduce((x, s) => x + s.ms, 0) / mine.length) : "–";
    const done = pool.filter((p) => best.has("a" + p.id)).length;
    list.append(el("a", { class: "list-item", href: `#/tango/go/week-${d}` },
      el("strong", {}, WEEKDAYS[d]),
      el("span", { class: "muted" }, `${done}/${pool.length} solved · avg ${avg}`),
      el("span", { class: "chev" }, "›")));
  }
  shell("Weekday training", "#/", el("p", { class: "muted small" }, "LinkedIn puzzles get harder from Monday to Sunday. Pick a day to train on that day's puzzles."), list);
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

function playPage(id: number, mode: string) {
  const p = tango.find((x) => x.id === id);
  if (!p) return homePage();
  const back = mode.startsWith("week") ? "#/tango/week" : mode === "archive" ? "#/tango/archive" : "#/";
  cleanup = mountGame(app, p, {
    key: "a" + p.id,
    title: `Tango #${p.id}`,
    subtitle: `${WEEKDAYS[p.weekday]} · ${fmtDate(p.date)}`,
    mode: mode.startsWith("week") ? "week" : mode,
    backHref: back,
    next: () => {
      if (mode === "archive") {
        const older = tango.find((x) => x.id === p.id - 1) || tango[tango.length - 1];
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
