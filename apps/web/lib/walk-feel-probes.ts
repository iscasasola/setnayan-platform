/**
 * 🎛 THE WALK'S FEEL KIT — checks a walk runs in the browser on what a person FEELS, not on what the page holds.
 *
 * Owner, 10 Dec 2026: *"the page animations, how the app feels to run like an app … how each element loads, reacts,
 * how buttons work, placeholders, number of texts, arrangement of text and buttons … it needs to be universally correct
 * as an app and not just correct in content. but in placement and animation and reaction too."*
 *
 * Every walk had passed the faults he found by hand that day: a "5" badge flying on its own in the Today → Guests
 * move, a group's Done pushed off the bottom of the screen, folded March headings cut in half. Each probe below is a
 * plain function with no imports and no closures, so it runs as-is in `page.evaluate` AND pasted into a walk's
 * browser tool (`WALK_FEEL_SOURCE`). None of them writes anything.
 *
 *   tapTargetsProbe()     — buttons and links smaller than 44 × 44 (placement)
 *   reachProbe()          — buttons inside a sheet or bar that sit outside the screen (placement: the hidden Done)
 *   startFeelRecorder()   — call BEFORE a tap or a page change; it watches layout jumps, things that move apart from
 *                           their page, things that arrive late, taps that show no pressed state, and a tap the
 *                           page answers slower than the house budget (0.7 s)
 *   readFeelRecorder()    — call after; returns what it saw
 *
 * Words: `lib/words-showing-probe.ts`. Proof: `tests/e2e/the-feel-kit-sees-what-a-person-feels.spec.ts`.
 */

export type FeelFault = {
  kind: 'small-target' | 'out-of-reach' | 'layout-jump' | 'moves-alone' | 'arrives-late' | 'no-press' | 'slow-answer';
  what: string;
  detail: string;
};

export function tapTargetsProbe(): FeelFault[] {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const out: FeelFault[] = [];
  const TAP = 'a[href],button,[role="button"],[role="tab"],[role="menuitem"],[role="switch"],[role="checkbox"],input:not([type="hidden"]),select,summary';
  const label = (el: Element) =>
    (el.getAttribute('aria-label') || (el.textContent ?? '').replace(/\s+/g, ' ').trim() || el.tagName.toLowerCase()).slice(0, 40);
  for (const el of Array.from(document.querySelectorAll(TAP))) {
    // Only the outermost tappable thing: an icon inside a 44 px button is fine.
    if (el.parentElement?.closest(TAP)) continue;
    const s = getComputedStyle(el);
    if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) < 0.05) continue;
    if ((el as HTMLInputElement).type === 'file') continue;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1 || r.bottom <= 0 || r.top >= vh || r.right <= 0 || r.left >= vw) continue;
    // A link inside a sentence is read, not aimed at.
    if (el.tagName === 'A' && el.parentElement && /^(p|li|span|small|label)$/i.test(el.parentElement.tagName)) {
      const own = (el.textContent ?? '').trim().length;
      const around = (el.parentElement.textContent ?? '').trim().length;
      if (around > own + 10) continue;
    }
    /* The PRESS, not the drawing: the house halos (`.sn-hit`, `.sn-hit-2d`, `.sn-dot-btn` — an invisible absolute
       `::after`) widen where a finger lands without changing what is painted (globals.css). */
    let w = r.width;
    let h = r.height;
    for (const pseudo of ['::before', '::after']) {
      const ps = getComputedStyle(el, pseudo);
      if (ps.content === 'none' || ps.position !== 'absolute') continue;
      const px = (v: string) => (v.endsWith('px') ? parseFloat(v) : NaN);
      const [l, rt, t, b] = [px(ps.left), px(ps.right), px(ps.top), px(ps.bottom)];
      const pw = px(ps.width);
      const ph = px(ps.height);
      if (!Number.isNaN(l) && !Number.isNaN(rt)) w = Math.max(w, r.width - Math.min(0, l) - Math.min(0, rt));
      else if (!Number.isNaN(pw)) w = Math.max(w, pw);
      if (!Number.isNaN(t) && !Number.isNaN(b)) h = Math.max(h, r.height - Math.min(0, t) - Math.min(0, b));
      else if (!Number.isNaN(ph)) h = Math.max(h, ph);
    }
    if (w < 43.5 || h < 43.5) {
      out.push({ kind: 'small-target', what: label(el), detail: `presses at ${Math.round(w)}×${Math.round(h)}` });
    }
  }
  return out;
}

export function reachProbe(): FeelFault[] {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const out: FeelFault[] = [];
  for (const el of Array.from(document.querySelectorAll('button,a[href],[role="button"]'))) {
    const s = getComputedStyle(el);
    if (s.display === 'none' || s.visibility === 'hidden') continue;
    // Inside something that does not scroll with the page (a sheet, a dialog, a bar)…
    let pinned: Element | null = null;
    for (let p: Element | null = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const ps = getComputedStyle(p);
      if (ps.position === 'fixed' || p.getAttribute('role') === 'dialog' || p.tagName === 'DIALOG') {
        pinned = p;
        break;
      }
    }
    if (!pinned) continue;
    // A bar slid wholly off the screen is put away on purpose (the maker hides the bottom bar); only a sheet that is
    // ON the screen with its button off it is a fault.
    const pr0 = pinned.getBoundingClientRect();
    if (pr0.top >= vh - 1 || pr0.bottom <= 1 || pr0.left >= vw - 1 || pr0.right <= 1) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    const off = r.top >= vh - 2 || r.bottom <= 2 || r.left >= vw - 2 || r.right <= 2 || r.bottom > vh + 2;
    if (!off) continue;
    // …and nothing between it and that sheet can scroll it into view.
    let scrolls = false;
    for (let p: Element | null = el.parentElement; p && p !== pinned.parentElement; p = p.parentElement) {
      const ps = getComputedStyle(p);
      if (/(auto|scroll)/.test(ps.overflowY) && p.scrollHeight > p.clientHeight + 1) {
        const pr = p.getBoundingClientRect();
        if (pr.bottom <= vh + 1 && pr.top >= -1) scrolls = true;
      }
    }
    if (scrolls) continue;
    const what = (el.getAttribute('aria-label') || (el.textContent ?? '').replace(/\s+/g, ' ').trim()).slice(0, 40);
    out.push({ kind: 'out-of-reach', what, detail: `at ${Math.round(r.left)},${Math.round(r.top)} on a ${vw}×${vh} screen` });
  }
  return out;
}

export function startFeelRecorder(ms?: number): void {
  const w = window as unknown as { __feel?: { faults: FeelFault[]; done: boolean } };
  const span = ms ?? 1500;
  const state = { faults: [] as FeelFault[], done: false };
  w.__feel = state;
  const vh = window.innerHeight;
  const vw = window.innerWidth;
  const name = (el: Element) => {
    const t = (el.getAttribute('aria-label') || (el.textContent ?? '').replace(/\s+/g, ' ').trim()).slice(0, 30);
    const cls = typeof (el as HTMLElement).className === 'string' ? (el as HTMLElement).className.trim().split(/\s+/)[0] : '';
    return `${el.tagName.toLowerCase()}${cls ? `.${cls}` : ''}${t ? ` “${t}”` : ''}`;
  };

  // 1 · LAYOUT JUMPS — the browser's own measure of things shifting under a person's eye.
  try {
    const po = new PerformanceObserver((list) => {
      for (const e of list.getEntries() as unknown as { value: number; hadRecentInput: boolean; sources?: { node?: Node }[] }[]) {
        if (e.hadRecentInput || e.value < 0.01) continue;
        const node = e.sources?.find((s) => s.node instanceof Element)?.node as Element | undefined;
        state.faults.push({ kind: 'layout-jump', what: node ? name(node) : 'the page', detail: `shift ${e.value.toFixed(3)}` });
      }
    });
    po.observe({ type: 'layout-shift', buffered: false });
    setTimeout(() => po.disconnect(), span);
  } catch {
    /* not every browser measures layout shift */
  }

  const t0 = performance.now();

  // 2 · NO PRESS — a tap must look pressed at once (≤ 100 ms), before anything else answers.
  const TAP = 'a[href],button,[role="button"],[role="tab"],[role="menuitem"]';
  const look = (el: Element) => {
    const s = getComputedStyle(el);
    return [s.backgroundColor, s.transform, s.opacity, s.boxShadow, s.color, s.scale, s.filter].join('|');
  };
  /* The resting look is taken when the recorder starts: the browser applies :active BEFORE pointerdown reaches a
     listener, so a look read at the press is already the pressed one. */
  const rest = new Map<Element, string>();
  for (const el of Array.from(document.querySelectorAll(TAP))) rest.set(el, look(el));
  let tapAt: number | null = null;
  const onDown = (ev: Event) => {
    const el = ev.target instanceof Element ? ev.target.closest(TAP) : null;
    if (!el) return;
    tapAt = performance.now() - t0;
    const before = rest.get(el) ?? look(el);
    const pressAt = performance.now();
    let changed = false;
    const mo = new MutationObserver(() => {
      changed = true;
    });
    mo.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
    const tick = () => {
      if (changed || look(el) !== before) {
        mo.disconnect();
        return;
      }
      if (performance.now() - pressAt > 100) {
        mo.disconnect();
        state.faults.push({ kind: 'no-press', what: name(el), detail: 'nothing on screen changed within 100 ms of the press' });
        return;
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };
  document.addEventListener('pointerdown', onDown, true);

  // 3 · MOVES ALONE / ARRIVES LATE / SLOW ANSWER — sample every small visible thing each frame.
  const seenAt = new Map<Element, number>();
  const path = new Map<Element, { x: number; y: number }[]>();
  const parentPath = new Map<Element, { x: number; y: number }[]>();
  const sample = () => {
    const now = performance.now() - t0;
    for (const el of Array.from(document.body.querySelectorAll('*'))) {
      if (el.children.length > 0 && !(el.textContent ?? '').trim()) continue;
      if (el.children.length > 3) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 4 || r.height < 4 || r.bottom <= 0 || r.top >= vh) continue;
      if (r.width > vw * 0.9 && el.children.length > 0) continue;
      const s = getComputedStyle(el);
      if (s.visibility === 'hidden' || Number(s.opacity) < 0.1) continue;
      if (!seenAt.has(el)) seenAt.set(el, now);
      const parent = el.parentElement;
      if (!parent) continue;
      const pr = parent.getBoundingClientRect();
      (path.get(el) ?? path.set(el, []).get(el)!).push({ x: r.left, y: r.top });
      (parentPath.get(el) ?? parentPath.set(el, []).get(el)!).push({ x: pr.left, y: pr.top });
    }
    if (now < span) requestAnimationFrame(sample);
    else finish();
  };
  const finish = () => {
    document.removeEventListener('pointerdown', onDown, true);
    /* Arrival is timed from the TAP when there was one (a walk's own tool delay before it must not count), and
       from the first thing that answered it; with no tap, from the first frame. */
    const after = tapAt === null ? Array.from(seenAt.values()) : Array.from(seenAt.values()).filter((t) => t > tapAt!);
    const firstSeen = Math.min(...after, Infinity);
    if (tapAt !== null && firstSeen !== Infinity && firstSeen - tapAt > 700) {
      state.faults.push({ kind: 'slow-answer', what: 'the page', detail: `first answered ${Math.round(firstSeen - tapAt)} ms after the tap (budget 700 ms)` });
    }
    const reported = new Set<Element>();
    for (const [el, p] of path) {
      const pp = parentPath.get(el)!;
      let worst = 0;
      let steps = 0;
      let last = 0;
      for (let i = 1; i < p.length; i++) {
        const dx = p[i]!.x - p[0]!.x - (pp[i]!.x - pp[0]!.x);
        const dy = p[i]!.y - p[0]!.y - (pp[i]!.y - pp[0]!.y);
        const d = Math.hypot(dx, dy);
        if (Math.abs(d - last) > 0.5) steps++;
        last = d;
        worst = Math.max(worst, d);
      }
      // Travels more than 12 px apart from its own box, over several frames (an animation; one reflow is a jump).
      if (worst > 12 && steps >= 3 && !Array.from(reported).some((r) => r.contains(el))) {
        reported.add(el);
        state.faults.push({ kind: 'moves-alone', what: name(el), detail: `travels ${Math.round(worst)} px apart from its box` });
      }
    }
    for (const [el, at] of seenAt) {
      if (tapAt !== null && at <= tapAt) continue;
      if (at - firstSeen > 400 && !Array.from(reported).some((r) => r.contains(el) || el.contains(r))) {
        if (!(el.textContent ?? '').trim()) continue;
        reported.add(el);
        state.faults.push({ kind: 'arrives-late', what: name(el), detail: `shows ${Math.round(at - firstSeen)} ms after the rest` });
      }
    }
    state.done = true;
  };
  requestAnimationFrame(sample);
}

export function readFeelRecorder(): { done: boolean; faults: FeelFault[] } {
  const f = (window as unknown as { __feel?: { faults: FeelFault[]; done: boolean } }).__feel;
  return f ? { done: f.done, faults: f.faults } : { done: false, faults: [] };
}

/* A build tool may wrap inner functions in a `__name(…)` helper a bare page does not have; the source brings its own.
   Pasted into a walk's browser tool, this defines window.feel = { taps, reach, start, read }. */
export const WALK_FEEL_SOURCE = `(function (__name) {
  window.feel = {
    taps: ${tapTargetsProbe.toString()},
    reach: ${reachProbe.toString()},
    start: ${startFeelRecorder.toString()},
    read: ${readFeelRecorder.toString()},
  };
  return 'feel kit ready: feel.taps(), feel.reach(), feel.start(1500) then act, then feel.read()';
})(function (f) { return f; })`;
