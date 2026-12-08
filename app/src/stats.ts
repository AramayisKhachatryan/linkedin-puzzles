// Statistics page: tiles, solve-time trend, average by weekday level, recent solves, export/import.
import { fmtSeconds, fmtTime, GameId, replaceAll, SolveRecord, solves, WD, WEEKDAYS } from "./store";
import { GAMES } from "./games";
import { el, svg } from "./ui";

type Range = "7" | "30" | "all";
let range: Range = "all";

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const puzzleLabel = (key: string) => (key.startsWith("g") ? "Generated" : `#${key.slice(1)}`);
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

export function renderStats(root: HTMLElement, game: GameId, onGame: (id: GameId) => void): () => void {
  const draw = () => {
    const all = solves().filter((s) => s.game === game);
    const cutoff = range === "all" ? 0 : Date.now() - Number(range) * 86400000;
    const data = all.filter((s) => Date.parse(s.at) >= cutoff);

    const games = el("div", { class: "chips", role: "group", "aria-label": "Game" });
    for (const g of GAMES) {
      const b = el("button", { class: "chip" + (g.id === game ? " on" : ""), "aria-pressed": String(g.id === game) }, g.name);
      b.addEventListener("click", () => onGame(g.id));
      games.append(b);
    }
    const filters = el("div", { class: "chips", role: "group", "aria-label": "Time range" });
    for (const [v, label] of [["7", "7 days"], ["30", "30 days"], ["all", "All time"]] as [Range, string][]) {
      const b = el("button", { class: "chip" + (range === v ? " on" : ""), "aria-pressed": String(range === v) }, label);
      b.addEventListener("click", () => { range = v; draw(); });
      filters.append(b);
    }

    if (!data.length) {
      root.replaceChildren(games, filters, el("p", { class: "muted center" }, all.length ? "No solves in this period." : "No solves yet. Play a puzzle and your times show up here."), tools());
      return;
    }

    const clean = data.filter((s) => !s.hints);
    const times = (clean.length ? clean : data).map((s) => s.ms);
    const last10 = data.slice(-10).map((s) => s.ms);
    const hero = el("section", { class: "card hero" },
      el("div", { class: "hero-label" }, "Average of your last 10 solves"),
      el("div", { class: "hero-value" }, fmtSeconds(mean(last10))));
    const tile = (label: string, value: string) => el("div", { class: "tile" }, el("div", { class: "tile-label" }, label), el("div", { class: "tile-value" }, value));
    const tiles = el("section", { class: "tiles" },
      tile("Solved", String(data.length)),
      tile("Average", fmtSeconds(mean(times))),
      tile("Median", fmtSeconds(median(times))),
      tile("Best", fmtSeconds(Math.min(...times))));

    root.replaceChildren(games, filters, hero, tiles,
      el("section", { class: "card" }, el("h2", {}, "Solve times"), trendChart(data)),
      el("section", { class: "card" }, el("h2", {}, "Average time by weekday level"),
        el("p", { class: "muted small" }, "Solves without hints, grouped by the weekday the puzzle was published."), weekdayBars(clean)),
      el("section", { class: "card" }, el("h2", {}, "Recent solves"), recentTable(data)),
      tools());
  };

  const tools = () => {
    const exp = el("button", { class: "secondary" }, "Export history");
    exp.addEventListener("click", () => {
      const blob = new Blob([JSON.stringify(solves())], { type: "application/json" });
      const a = el("a", { href: URL.createObjectURL(blob), download: `puzzle-history-${new Date().toISOString().slice(0, 10)}.json` });
      a.click();
    });
    const input = el("input", { type: "file", accept: "application/json,.json", hidden: "" });
    const imp = el("button", { class: "secondary" }, "Import history");
    imp.addEventListener("click", () => input.click());
    input.addEventListener("change", async () => {
      const f = input.files?.[0];
      if (!f) return;
      try {
        const incoming: SolveRecord[] = JSON.parse(await f.text());
        const key = (s: SolveRecord) => s.at + s.puzzle;
        const seen = new Set(solves().map(key));
        const merged = [...solves(), ...incoming.filter((s) => s && s.at && !seen.has(key(s)))].sort((a, b) => a.at.localeCompare(b.at));
        replaceAll(merged);
        draw();
      } catch {
        alert("That file isn't a puzzle history export.");
      }
    });
    return el("section", { class: "row2 tools" }, exp, imp, input);
  };

  draw();
  let w = window.innerWidth;
  const onResize = () => { if (Math.abs(window.innerWidth - w) > 20) { w = window.innerWidth; draw(); } };
  window.addEventListener("resize", onResize);
  return () => window.removeEventListener("resize", onResize);
}

// ---- tooltip shared by the charts
function tooltip(host: HTMLElement) {
  const tip = el("div", { class: "tip", role: "status" });
  host.append(tip);
  return {
    show(x: number, y: number, rows: [string, string, string?][]) {
      tip.replaceChildren(...rows.map(([value, label, key]) =>
        el("div", { class: "tip-row" }, key ? el("span", { class: `key ${key}` }) : "", el("strong", {}, value), el("span", {}, label))));
      tip.style.display = "block";
      const hw = host.clientWidth, tw = tip.offsetWidth;
      tip.style.left = Math.min(Math.max(0, x - tw / 2), hw - tw) + "px";
      tip.style.top = Math.max(0, y - tip.offsetHeight - 12) + "px";
    },
    hide() { tip.style.display = "none"; },
  };
}

function niceMax(v: number) {
  const steps = [10, 15, 20, 30, 45, 60, 90, 120, 180, 300, 600, 1200];
  return steps.find((s) => s >= v) ?? Math.ceil(v / 600) * 600;
}

function trendChart(data: SolveRecord[]): HTMLElement {
  const host = el("div", { class: "chart" });
  const W = Math.max(280, Math.min(640, window.innerWidth - 56)), H = 200;
  const m = { l: 34, r: 12, t: 10, b: 22 };
  const pw = W - m.l - m.r, ph = H - m.t - m.b;
  const secs = data.map((s) => s.ms / 1000);
  const avg = secs.map((_, i) => mean(secs.slice(Math.max(0, i - 9), i + 1)));
  const ymax = niceMax(Math.max(...secs));
  const x = (i: number) => m.l + (data.length === 1 ? pw / 2 : (i / (data.length - 1)) * pw);
  const y = (v: number) => m.t + ph - (v / ymax) * ph;

  const g = svg("svg", { viewBox: `0 0 ${W} ${H}`, width: W, height: H, class: "svg-chart", role: "img",
    "aria-label": `Solve times for ${data.length} solves, latest ${secs[secs.length - 1].toFixed(1)} seconds` });
  for (const t of [0, ymax / 2, ymax]) {
    g.append(svg("line", { x1: m.l, x2: W - m.r, y1: y(t), y2: y(t), class: "grid" }));
    const label = svg("text", { x: m.l - 6, y: y(t) + 4, class: "axis", "text-anchor": "end" });
    label.textContent = t >= 60 ? fmtTime(t * 1000) : `${t}s`;
    g.append(label);
  }
  const first = svg("text", { x: m.l, y: H - 6, class: "axis" });
  first.textContent = "oldest";
  const lastL = svg("text", { x: W - m.r, y: H - 6, class: "axis", "text-anchor": "end" });
  lastL.textContent = "latest";
  g.append(first, lastL);
  g.append(svg("path", { d: avg.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(""), class: "line s1" }));
  secs.forEach((v, i) => g.append(svg("circle", { cx: x(i), cy: y(v), r: 4, class: "dot s2" })));
  const cross = svg("line", { y1: m.t, y2: m.t + ph, class: "cross" });
  cross.style.display = "none";
  g.append(cross);
  host.append(g);

  const legend = el("div", { class: "legend" },
    el("span", {}, el("span", { class: "key dot-key s2" }), "Each solve"),
    el("span", {}, el("span", { class: "key line-key s1" }), "Average of last 10"));
  const tip = tooltip(host);
  const at = (clientX: number) => {
    const r = g.getBoundingClientRect();
    const px = ((clientX - r.left) / r.width) * W;
    const i = data.length === 1 ? 0 : Math.round(((px - m.l) / pw) * (data.length - 1));
    return Math.max(0, Math.min(data.length - 1, i));
  };
  const move = (e: PointerEvent) => {
    const i = at(e.clientX);
    const r = g.getBoundingClientRect(), scale = r.width / W;
    cross.setAttribute("x1", String(x(i)));
    cross.setAttribute("x2", String(x(i)));
    cross.style.display = "";
    const s = data[i];
    tip.show(x(i) * scale, y(Math.max(secs[i], avg[i])) * scale, [
      [fmtSeconds(s.ms), `${puzzleLabel(s.puzzle)} · ${WD[s.weekday]}`, "dot-key s2"],
      [fmtSeconds(avg[i] * 1000), "average of last 10", "line-key s1"],
    ]);
  };
  g.addEventListener("pointermove", move);
  g.addEventListener("pointerdown", move);
  g.addEventListener("pointerleave", () => { cross.style.display = "none"; tip.hide(); });
  return el("div", {}, legend, host);
}

function weekdayBars(clean: SolveRecord[]): HTMLElement {
  const host = el("div", { class: "chart bars" });
  const rows = WEEKDAYS.map((name, d) => {
    const xs = clean.filter((s) => s.weekday === d).map((s) => s.ms);
    return { d, name, n: xs.length, avg: xs.length ? mean(xs) : 0, best: xs.length ? Math.min(...xs) : 0 };
  });
  const max = Math.max(1, ...rows.map((r) => r.avg));
  const tip = tooltip(host);
  for (const r of rows) {
    const bar = el("div", { class: "bar s1", style: `width:${(r.avg / max) * 100}%` });
    const row = el("div", { class: "bar-row", tabindex: "0" },
      el("span", { class: "bar-label" }, WD[r.d]),
      el("div", { class: "bar-track" }, bar, el("span", { class: "bar-value" }, r.n ? fmtSeconds(r.avg) : "–")));
    const show = () => {
      const rr = row.getBoundingClientRect(), hr = host.getBoundingClientRect();
      tip.show(rr.left - hr.left + rr.width / 2, rr.top - hr.top, r.n
        ? [[fmtSeconds(r.avg), `${r.name} average`], [fmtSeconds(r.best), "best"], [String(r.n), r.n === 1 ? "solve" : "solves"]]
        : [["–", `no ${r.name} solves yet`]]);
    };
    row.addEventListener("pointerenter", show);
    row.addEventListener("pointerdown", show);
    row.addEventListener("focus", show);
    row.addEventListener("pointerleave", tip.hide);
    row.addEventListener("blur", tip.hide);
    host.append(row);
  }
  return host;
}

function recentTable(data: SolveRecord[]): HTMLElement {
  const body = el("tbody", {});
  for (const s of [...data].reverse().slice(0, 30)) {
    const d = new Date(s.at);
    body.append(el("tr", {},
      el("td", {}, d.toLocaleDateString("en-US", { month: "short", day: "numeric" })),
      el("td", {}, puzzleLabel(s.puzzle)),
      el("td", {}, WD[s.weekday]),
      el("td", { class: "num" }, fmtSeconds(s.ms)),
      el("td", { class: "num" }, s.hints ? String(s.hints) : ""),
      el("td", { class: "num" }, s.errors ? String(s.errors) : "")));
  }
  return el("div", { class: "table-wrap" }, el("table", {},
    el("thead", {}, el("tr", {}, el("th", {}, "Date"), el("th", {}, "Puzzle"), el("th", {}, "Level"),
      el("th", { class: "num" }, "Time"), el("th", { class: "num" }, "Hints"), el("th", { class: "num" }, "Errors"))),
    body));
}
