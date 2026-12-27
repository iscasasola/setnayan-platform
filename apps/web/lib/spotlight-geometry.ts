/**
 * 🔦 WHERE THE SPOTLIGHT'S RING AND CARD GO — the pure half of `app/_components/spotlight-tour.tsx`'s `place()`.
 * No DOM here: the engine reads the rectangles, these decide. Held by `lib/spotlight-geometry.test.ts` and, on the
 * real engine in a real browser, by `tests/e2e/the-spotlight-ring-wraps-its-target.spec.ts`.
 *
 * 🐛 Owner 2026-10-23, his own Maker on a ~1000 pt desktop window, About the Maker › "Apply when you like it": the
 * ring drew as a thin flat pill ~40 px BELOW Apply, cut at the right edge, Apply itself dimmed, and the card centred
 * at the top of the page. Three causes, one per rule below:
 *   ① `freeBand` counted the APP's sticky top bar as an obstacle — but the Maker is a full-screen sheet drawn OVER
 *     it, so that bar was nowhere on screen. The ring was clamped to start below it, and since Apply sits in the
 *     Maker's own top bar the clamp ate the ring's whole height (h went negative → a 0-high outline). A bar is an
 *     obstacle only when it is painted on top (`Bar.painted`) and the target is not drawn over it (`Bar.under`).
 *   ② The ring's padding was clamped on ONE side (x = max(8, left − 8), w cut at the right edge), so a button near
 *     the edge got 8 px on the left and none on the right, its outline off screen. Now one padding for every side,
 *     the largest that keeps the white outline on screen.
 *   ③ The card was always centred on the screen (`left:16px;right:16px;margin:auto`), which on a phone is beside
 *     everything and on a desktop is beside nothing. It now sits under (or over, or next to) its ring.
 */

export type Rect = { left: number; top: number; width: number; height: number };
export type Band = { top: number; bottom: number };
export type Box = { x: number; y: number; w: number; h: number; r: string };

/** A fixed or sticky bar (`header`, `nav`, the bottom dock, the app's top bar), as the engine measured it. */
export type Bar = {
  rect: Rect;
  /** It holds the target (a bottom tab, the Maker's Apply) — never an obstacle for that target. */
  holds: boolean;
  /** Something of it is the top-most thing on screen where it sits. False: a full-screen sheet (the Maker) covers it. */
  painted: boolean;
  /** The target overlaps it AND is the thing on top there — the bar is beneath the target, not over it. */
  under: boolean;
};

/** The ring's breathing room around its target. */
export const RING_PAD = 8;
/** The white outline sits `outline-offset: 4px` outside the ring and is 3 px thick: 7 px the ring's box never shows. */
export const RING_EDGE = 7;
/** Below this the "ring" is a line (the 2026-10-23 bug drew a 0-high one) — nothing is drawn and the step waits. */
export const RING_MIN = 12;
/** The card: never wider than this, 16 px from the screen's edges, `GAP` from its ring (past the pulse's 10 px). */
export const TIP_MAX_W = 420;
export const TIP_SIDE = 16;
export const TIP_GAP = 20;

const bottomOf = (r: Rect) => r.top + r.height;

/**
 * The band of the screen no bar covers, so a ring is never drawn under the top bar, the bottom bar or the home
 * indicator. `vh`: the screen's height; `insets`: the safe areas.
 */
export function freeBandFrom(bars: ReadonlyArray<Bar>, vw: number, vh: number, insets: Band): Band {
  let top = insets.top;
  let bottom = vh - insets.bottom;
  for (const b of bars) {
    if (b.holds || !b.painted || b.under) continue;
    const r = b.rect;
    if (r.height < 1 || r.height > vh / 2 || r.width < vw / 2) continue;
    if (r.top <= vh / 3 && bottomOf(r) > top) top = Math.min(bottomOf(r), vh / 3);
    else if (bottomOf(r) >= (vh * 2) / 3 && r.top < bottom) bottom = Math.max(r.top, (vh * 2) / 3);
  }
  return { top, bottom };
}

/**
 * The ring around a target: ONE padding on every side (the largest up to `RING_PAD` that keeps the outline on the
 * screen and out of the bars), so it is even. A side where the target itself runs past the screen or under a bar is
 * cut there (a tall card scrolled to its top). Null when what is left is a line — nothing to light, the step waits.
 */
export function ringFor(t: Rect, vw: number, band: Band): Box | null {
  const right = t.left + t.width;
  const bottom = bottomOf(t);
  const room: number[] = [RING_PAD];
  if (t.left >= 0) room.push(t.left - RING_EDGE);
  if (right <= vw) room.push(vw - RING_EDGE - right);
  if (t.top >= band.top) room.push(t.top - band.top - RING_EDGE);
  if (bottom <= band.bottom) room.push(band.bottom - RING_EDGE - bottom);
  const pad = Math.max(0, Math.floor(Math.min(...room)));
  const x0 = Math.max(0, t.left - pad);
  const x1 = Math.min(vw, right + pad);
  const y0 = Math.max(band.top, t.top - pad);
  const y1 = Math.min(band.bottom, bottom + pad);
  const w = x1 - x0;
  const h = y1 - y0;
  if (w < RING_MIN || h < RING_MIN) return null;
  return { x: x0, y: y0, w, h, r: h > 70 ? 'var(--m-r-lg,22px)' : 'var(--m-r-full,999px)' };
}

/**
 * The card beside its ring: under it when it fits, over it when that fits, else next to it (a desktop's tall
 * target), else — a phone with a tall target — as low as the screen allows. Horizontally it is centred on the ring
 * and kept on the screen: on a phone it is the full width either way; on a desktop it sits by its button.
 */
export function tipFor(ring: Box, tip: { h: number }, vw: number, vh: number, band: Band, insets: Band): { left: number; top: number; width: number } {
  const width = Math.max(0, Math.min(TIP_MAX_W, vw - TIP_SIDE * 2));
  const clampX = (x: number) => Math.min(Math.max(TIP_SIDE, x), Math.max(TIP_SIDE, vw - TIP_SIDE - width));
  const centred = clampX(ring.x + ring.w / 2 - width / 2);
  const below = ring.y + ring.h + TIP_GAP;
  if (below + tip.h <= band.bottom - 12) return { left: centred, top: below, width };
  const above = ring.y - TIP_GAP - tip.h;
  if (above >= band.top + 12) return { left: centred, top: above, width };
  const sideTop = Math.min(Math.max(band.top + 12, ring.y), Math.max(band.top + 12, band.bottom - 12 - tip.h));
  if (vw - (ring.x + ring.w) - TIP_GAP - TIP_SIDE >= width) return { left: ring.x + ring.w + TIP_GAP, top: sideTop, width };
  if (ring.x - TIP_GAP - TIP_SIDE >= width) return { left: ring.x - TIP_GAP - width, top: sideTop, width };
  return { left: centred, top: Math.max(insets.top + 12, Math.min(below, vh - insets.bottom - tip.h - 12)), width };
}

/**
 * 🔦 A STALE RING IS NEVER HELD OVER AN EMPTY SPOT (walkthrough 3, 30 Nov 2026 — Guests at 820 × 1180: step 1's ring
 * sat on the empty place the List ▾ row had just left, while the row itself had moved up into its pinned bar).
 *
 * When the current step's target cannot be lit this tick, the old ring HOLDS through the grace only when the target is
 * NOT on the page at all — the next page is still arriving, and the ring glides on from there when it lands. A target
 * that IS on the page but somewhere else (moved, mid-glide, under a sheet) clears the ring at once: holding it would
 * light a spot the target no longer is.
 */
export function ringWhileUnlit(targetOnPage: boolean, missingForMs: number, graceMs: number): 'hold' | 'clear' {
  if (targetOnPage) return 'clear';
  return missingForMs > graceMs ? 'clear' : 'hold';
}

/**
 * ✕ WHERE SKIP ENDS (walkthrough 4, 1 Dec 2026): the tour simply closes — never the "You’re set 🎉 · Done" card, which
 * congratulated a person for a tour they had just declined. The tick-box card ("shows until ticked", owner 12 Nov) is
 * the one exception: it is the only place that tour can be ticked away, so Skip still leads to it.
 */
export function skipEnds(untilTicked: boolean): 'close' | 'card' {
  return untilTicked ? 'card' : 'close';
}

/** The tour's own smooth scroll, being watched: where the target last was, since when, and when the scroll began. */
export type Settling = { top: number; since: number; start: number };
/** The target has stopped once it has stood still this long… */
export const SETTLE_STILL_MS = 120;
/** …and a target that never stands still is lit anyway after this long. */
export const SETTLE_MAX_MS = 1500;

/**
 * 🃏 IS THE TOUR'S OWN SCROLL STILL MOVING THE TARGET? (26 Dec 2026, /pricing.) The next state to keep watching with, or
 * null once the target has stopped (or moved for too long) — only then is the card shown, in the one place it belongs.
 */
export function settleStep(s: Settling, top: number, now: number): Settling | null {
  if (now - s.start >= SETTLE_MAX_MS) return null;
  if (Math.abs(top - s.top) >= 1) return { ...s, top, since: now };
  return now - s.since >= SETTLE_STILL_MS ? null : s;
}
