// Tiny DOM helpers. Text is always inserted as text nodes, never as HTML.

type Child = Node | string | null | undefined | false;

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  for (const c of children) if (c) e.append(c);
  return e;
}

const SVG = "http://www.w3.org/2000/svg";

export function svg(tag: string, attrs: Record<string, string | number> = {}, ...children: Element[]): SVGElement {
  const e = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  e.append(...children);
  return e;
}

/** Sun or moon icon. The moon's crescent uses the #moon-cut mask defined in index.html. */
export function icon(kind: "sun" | "moon", cls = ""): SVGElement {
  const root = svg("svg", { viewBox: "0 0 100 100", class: `icon ${kind} ${cls}`.trim(), "aria-label": kind, role: "img" });
  if (kind === "sun") {
    root.append(svg("circle", { cx: 50, cy: 50, r: 30, class: "sun-fill" }));
  } else {
    root.append(svg("circle", { cx: 50, cy: 50, r: 32, class: "moon-fill", mask: "url(#moon-cut)" }));
  }
  return root;
}
