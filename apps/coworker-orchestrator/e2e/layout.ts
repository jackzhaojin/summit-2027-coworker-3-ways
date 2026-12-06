import type { Page } from "@playwright/test";

/**
 * A layout audit of what a person can see on the page, run in the browser:
 * - two pieces of visible text never overlap;
 * - text is not cut off: a box that hides its overflow must fit its text, unless it says so
 *   with an ellipsis, a line clamp, or a data-clamp attribute (a preview with a way to see all);
 * - text stays inside the frame (the stage canvas, or the window);
 * - no visible text is smaller than the type floor (CSS px, before the stage's scaling): `floor`
 *   for text with lower-case letters, `capsFloor` for text set in capitals, digits and marks.
 * Each finding names the text, so a failure says what to look at.
 */
export interface LayoutFinding {
  kind: "overlap" | "clipped" | "outside" | "small";
  detail: string;
}

export async function auditLayout(page: Page, opts: { root?: string; floor?: number; capsFloor?: number; ignore?: string[] } = {}): Promise<LayoutFinding[]> {
  return page.evaluate(({ root, floor, capsFloor, ignore }) => {
    const findings: Array<{ kind: "overlap" | "clipped" | "outside" | "small"; detail: string }> = [];
    const rootEl = (root ? document.querySelector(root) : document.body) as HTMLElement | null;
    if (!rootEl) return [{ kind: "outside" as const, detail: `no ${root}` }];
    const frame = rootEl.getBoundingClientRect();
    const ignored = (el: Element) => ignore.some((sel) => el.closest(sel));

    const visible = (el: Element): boolean => {
      for (let e: Element | null = el; e; e = e.parentElement) {
        const cs = getComputedStyle(e);
        if (cs.display === "none" || cs.visibility === "hidden" || Number(cs.opacity) === 0) return false;
      }
      return true;
    };
    const name = (el: Element) => {
      const cls = (el.getAttribute("class") ?? "").split(/\s+/).filter(Boolean).slice(0, 2).join(".");
      return `${el.tagName.toLowerCase()}${cls ? "." + cls : ""}`;
    };

    // Every visible run of text, as line boxes.
    type Piece = { el: Element; text: string; rects: DOMRect[] };
    const pieces: Piece[] = [];
    const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const text = (n.textContent ?? "").trim();
      const el = n.parentElement;
      if (!text || !el || ignored(el) || !visible(el)) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      // Only what a person can see: cut each line box to every ancestor that hides its overflow
      // (a line clamp, an ellipsis box, the frame), and drop what is cut away entirely.
      const clips: DOMRect[] = [];
      for (let e: Element | null = el; e && e !== document.documentElement; e = e.parentElement) {
        const s = getComputedStyle(e);
        if (s.overflowX !== "visible" || s.overflowY !== "visible") clips.push(e.getBoundingClientRect());
      }
      const rects = [...range.getClientRects()]
        .map((r) => {
          let l = r.left, t = r.top, rr = r.right, b = r.bottom;
          for (const c of clips) {
            l = Math.max(l, c.left);
            t = Math.max(t, c.top);
            rr = Math.min(rr, c.right);
            b = Math.min(b, c.bottom);
          }
          return new DOMRect(l, t, rr - l, b - t);
        })
        .filter((r) => r.width > 0.5 && r.height > 0.5);
      if (rects.length) pieces.push({ el, text, rects });
      const cs = getComputedStyle(el);
      const size = parseFloat(cs.fontSize);
      const caps = cs.textTransform === "uppercase" || !/[a-z]/.test(text);
      const min = caps ? capsFloor : floor;
      if (size < min - 0.01) findings.push({ kind: "small", detail: `"${text.slice(0, 40)}" is ${size}px, under ${min}px (${name(el)})` });
    }

    // Overlaps between different pieces (shrunk a little, so touching lines do not count).
    const shrink = (r: DOMRect) => ({ l: r.left + 1, r: r.right - 1, t: r.top + 2, b: r.bottom - 2 });
    for (let i = 0; i < pieces.length; i++) {
      for (let j = i + 1; j < pieces.length; j++) {
        const a = pieces[i]!;
        const b = pieces[j]!;
        if (a.el === b.el || a.el.contains(b.el) || b.el.contains(a.el)) continue;
        const hit = a.rects.some((ra) =>
          b.rects.some((rb) => {
            const x = shrink(ra);
            const y = shrink(rb);
            return x.l < y.r && y.l < x.r && x.t < y.b && y.t < x.b;
          }),
        );
        if (hit) findings.push({ kind: "overlap", detail: `"${a.text.slice(0, 40)}" (${name(a.el)}) overlaps "${b.text.slice(0, 40)}" (${name(b.el)})` });
      }
    }

    // Outside the frame.
    for (const p of pieces) {
      for (const r of p.rects) {
        if (r.left < frame.left - 1 || r.right > frame.right + 1 || r.top < frame.top - 1 || r.bottom > frame.bottom + 1) {
          findings.push({ kind: "outside", detail: `"${p.text.slice(0, 40)}" (${name(p.el)}) is outside the frame` });
          break;
        }
      }
    }

    // Cut off: a box that hides overflow and is too small for its text, with no ellipsis or clamp.
    const seen = new Set<Element>();
    for (const p of pieces) {
      for (let e: Element | null = p.el; e && e !== rootEl.parentElement; e = e.parentElement) {
        if (seen.has(e)) continue;
        const cs = getComputedStyle(e);
        const hides = cs.overflowX !== "visible" || cs.overflowY !== "visible";
        if (!hides) continue;
        seen.add(e);
        const h = e as HTMLElement;
        const says = cs.textOverflow === "ellipsis" || (cs.webkitLineClamp && cs.webkitLineClamp !== "none") || h.hasAttribute("data-clamp");
        const scrolls = cs.overflowX === "auto" || cs.overflowX === "scroll" || cs.overflowY === "auto" || cs.overflowY === "scroll";
        if (says || scrolls) continue;
        if (h.scrollWidth > h.clientWidth + 1 || h.scrollHeight > h.clientHeight + 1) {
          findings.push({ kind: "clipped", detail: `${name(e)} hides ${h.scrollWidth - h.clientWidth}px x ${h.scrollHeight - h.clientHeight}px of "${(h.textContent ?? "").trim().slice(0, 40)}"` });
        }
      }
    }
    return findings;
  }, { root: opts.root ?? "", floor: opts.floor ?? 16, capsFloor: opts.capsFloor ?? 14, ignore: opts.ignore ?? [] });
}
