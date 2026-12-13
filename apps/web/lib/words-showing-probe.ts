/**
 * 👁 EVERY WORD IS SHOWING — the check a walk runs on what a person SEES, not on what the page holds.
 *
 * Owner, 10 Dec 2026, after a screenshot of Guests › March folded (every heading but the last showed only the top
 * half of its words): *"These are the things i want detected when you conduct walkthroughs on the checkers. How come
 * you do not detect these"*. The walks read the page as text, and every cut word was still in the page — so they
 * passed. This asks the browser where each line of text is PAINTED.
 *
 * For each visible line of text in the viewport it reports two faults:
 *   · CUT — part of the line is painted over by another element and part is not (the March fold: the next
 *     heading's paper covered the lower half). A line covered WHOLE is not reported: that is a sheet or a dialog
 *     over the page, on purpose.
 *   · CLIPPED — an ancestor with `overflow: hidden | clip` shows between 15 % and 85 % of the line's height. A line
 *     hidden whole (a `line-clamp`, a folded panel) is on purpose; half a line never is.
 *
 * 🔑 ONE SOURCE, TWO USES. `wordsShowingProbe` is a plain function with no imports and no closures, so it runs
 * unchanged inside a browser:
 *   · the e2e check passes it to `page.evaluate` (`tests/e2e/every-word-is-showing.spec.ts`);
 *   · a walk or checker session pastes `WORDS_SHOWING_PROBE_SOURCE` into its browser tool and reads the result.
 * 🔒 lib/words-showing-probe.test.ts
 */

export type WordsShowingFault = {
  kind: 'cut' | 'clipped';
  /** The line's text, trimmed to 60 characters. */
  text: string;
  /** What is in front of it (cut) or what clips it (clipped): tag, classes and its own first words. */
  by: string;
  /** The line's box in the viewport. */
  box: { x: number; y: number; w: number; h: number };
};

export function wordsShowingProbe(): WordsShowingFault[] {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const out: WordsShowingFault[] = [];
  const seen = new Set<string>();

  const describe = (el: Element): string => {
    const cls = typeof (el as HTMLElement).className === 'string' ? (el as HTMLElement).className.trim().split(/\s+/).slice(0, 4).join('.') : '';
    const words = (el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 30);
    return `${el.tagName.toLowerCase()}${cls ? `.${cls}` : ''}${words ? ` “${words}”` : ''}`;
  };

  const shown = (el: Element): boolean => {
    for (let p: Element | null = el; p && p !== document.documentElement; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) < 0.05) return false;
    }
    return true;
  };

  /** Does this element paint something that hides what is behind it? */
  const paints = (el: Element): boolean => {
    const tag = el.tagName.toLowerCase();
    if (tag === 'img' || tag === 'video' || tag === 'canvas' || tag === 'iframe') return true;
    const s = getComputedStyle(el);
    if (Number(s.opacity) < 0.3) return false;
    if (s.backgroundImage && s.backgroundImage !== 'none') return true;
    const m = /rgba?\(([^)]+)\)/.exec(s.backgroundColor);
    if (!m) return false;
    const parts = m[1]!.split(/[ ,/]+/).filter(Boolean);
    const alpha = parts.length >= 4 ? Number(parts[3]) : 1;
    return alpha > 0.35;
  };

  /** A sticky element that is STUCK covers what scrolls under it on purpose. */
  const stuck = (el: Element): boolean => {
    for (let p: Element | null = el; p && p !== document.body; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (s.position === 'fixed') return true;
      if (s.position === 'sticky') {
        const top = parseFloat(s.top);
        const bottom = parseFloat(s.bottom);
        const r = p.getBoundingClientRect();
        if (!Number.isNaN(top) && Math.abs(r.top - top) < 1.5) return true;
        if (!Number.isNaN(bottom) && Math.abs(vh - r.bottom - bottom) < 1.5) return true;
      }
    }
    return false;
  };

  /** Has this text scrolled from where it rests (the page, or a box it scrolls in)? */
  const scrolled = (el: Element): boolean => {
    if (window.scrollY > 0) return true;
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) if (p.scrollTop > 0) return true;
    return false;
  };

  /* A pinned bar over words is on purpose only where scrolling can bring the words out from under it: a bar in the
     BOTTOM half (scroll down and they rise above it), or a bar at the TOP once the words have scrolled under it. At
     rest, a top bar or notice over words hides them for good (live, 10 Dec: "Updated just now" over the event's
     date line on Today). */
  const excused = (cover: Element, owner: Element): boolean => {
    if (!stuck(cover)) return false;
    const c = cover.getBoundingClientRect();
    if (c.top + c.height / 2 > vh / 2) return true;
    return scrolled(owner);
  };

  /** Is the point painted by this text's own element (or nothing that paints sits above it)? */
  const visibleAt = (owner: Element, x: number, y: number): { ok: boolean; by: Element | null } => {
    const stack = document.elementsFromPoint(x, y);
    for (const hit of stack) {
      if (hit === owner || owner.contains(hit) || hit.contains(owner)) return { ok: true, by: null };
      if (paints(hit) || ((hit.textContent ?? '').trim().length > 0 && hit.children.length === 0)) {
        return { ok: false, by: hit };
      }
    }
    return { ok: true, by: null };
  };

  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const text = (n.nodeValue ?? '').replace(/\s+/g, ' ').trim();
    if (text.length < 2) continue;
    const owner = n.parentElement;
    if (!owner || !shown(owner)) continue;
    const tag = owner.tagName.toLowerCase();
    if (tag === 'script' || tag === 'style' || tag === 'noscript' || tag === 'title') continue;
    const range = document.createRange();
    range.selectNodeContents(n);
    for (const r of Array.from(range.getClientRects())) {
      if (r.width < 4 || r.height < 6) continue;
      if (r.bottom <= 0 || r.top >= vh || r.right <= 0 || r.left >= vw) continue;
      const box = { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) };
      const key = `${text.slice(0, 40)}@${box.x},${box.y}`;
      if (seen.has(key)) continue;

      // CLIPPED — an ancestor that hides its overflow shows part of this line's height.
      let clipped: Element | null = null;
      for (let p: Element | null = owner; p && p !== document.body; p = p.parentElement) {
        const s = getComputedStyle(p);
        const hides = /hidden|clip/.test(s.overflowY) || /hidden|clip/.test(s.overflow);
        // A line-clamp hides whole lines on purpose; it never shows half of one.
        if (!hides || (s.webkitLineClamp && s.webkitLineClamp !== 'none')) continue;
        const c = p.getBoundingClientRect();
        const shownH = Math.max(0, Math.min(r.bottom, c.bottom) - Math.max(r.top, c.top));
        const share = shownH / r.height;
        if (share > 0.15 && share < 0.85) {
          clipped = p;
          break;
        }
      }
      if (clipped) {
        seen.add(key);
        out.push({ kind: 'clipped', text: text.slice(0, 60), by: describe(clipped), box });
        continue;
      }

      /* CUT — sample the line at seven points across and three down; some visible and some covered is a cut. Seven,
         not three: live, 10 Dec, "Updated just now" covered only the last two letters of "Suppliers", between the
         samples. */
      const xs = [0.04, 0.2, 0.35, 0.5, 0.65, 0.8, 0.96].map((f) => Math.min(vw - 1, Math.max(0, r.left + r.width * f)));
      const ys = [0.25, 0.5, 0.8].map((f) => Math.min(vh - 1, Math.max(0, r.top + r.height * f)));
      let ok = 0;
      let covered = 0;
      let by: Element | null = null;
      for (const x of xs) {
        for (const y of ys) {
          const v = visibleAt(owner, x, y);
          if (v.ok) ok++;
          else if (v.by && !excused(v.by, owner)) {
            covered++;
            by = by ?? v.by;
          } else ok++;
        }
      }
      if (ok > 0 && covered > 0 && by) {
        seen.add(key);
        out.push({ kind: 'cut', text: text.slice(0, 60), by: describe(by), box });
      }
    }
  }
  return out;
}

/** The probe as a self-running script, for a walk's browser tool: paste it, and the last value is the list. */
/* A build tool may wrap inner functions in a `__name(…)` helper that a bare page does not have; the source brings its own. */
export const WORDS_SHOWING_PROBE_SOURCE = `(function (__name) { return (${wordsShowingProbe.toString()})(); })(function (f) { return f; })`;
