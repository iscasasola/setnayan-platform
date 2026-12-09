/**
 * 👆 A PRESS IS NEVER SWALLOWED BY A PAGE SLIDE. Owner, 9 Dec 2026, verbatim: *"why are there moments, buttons are
 * unresponsive and it is on the second click before I see them respond. or sometimes, all the buttons on the screen
 * just does not work."*
 *
 * THE CAUSE (measured 9 Dec 2026, Chromium, a bare page and the live event dashboard): while a View Transition runs,
 * the browser hit-tests every press to `<html>`. `pointerdown` and `click` both land on the document element, never
 * on the button under the finger, and `::view-transition { pointer-events: none }` does not change it. The app runs
 * three such slides:
 *   · the bottom bar's tab slide (`NavSlideController`): the frozen old frame is held until the route commits (up to
 *     600 ms), then the slide plays (320 ms);
 *   · the bar-set slide between account, event and shop (`BarSetSlide`): held up to 1.2 s, then 280 ms, at EVERY
 *     width (the side rail slides too);
 *   · the picture-leads slide (card → its page).
 * So for up to ~1.5 s after a press that changes page, every button on the screen is dead. On the live site, a tap
 * on Memories 58 ms after a tap on Today landed on `<html>` and was lost.
 *
 * THE RULE: a press that starts while a slide runs ends the slide (it jumps to its last frame; the navigation itself
 * goes on) and reaches what is under the finger.
 *   · Touch: skipping the slide at `pointerdown` is enough. The browser hit-tests a tap's `click` again, so the click
 *     lands on the button (measured).
 *   · Mouse: the `click` keeps the `<html>` target its `mousedown` got. It is stopped there, and the same click is
 *     given to the element under the pointer once the slide has gone.
 * A slide is skipped without its handle: starting a View Transition skips the one running (the spec), and the new,
 * empty one is skipped at once. So this module needs nothing from the three slide owners.
 *
 * WHAT IT NEVER DOES (controller's conditions, 9 Dec 2026):
 *   · activate twice. A click is handed on ONLY when the browser's own click is stuck on `<html>`/`<body>`; that one is
 *     stopped first, so exactly one click reaches the element. A click that found its element is never touched;
 *   · turn a drag or a long press into a click. A press that moved more than `TAP_SLOP_PX` or was held longer than
 *     `TAP_HOLD_MS` is not handed on. It also never replays a `pointerdown`, so a drag, a pan, a slider or a long press
 *     that began during the slide simply did not begin (as before), and the next press works;
 *   · touch the keyboard or a screen reader: their clicks carry no press (`detail` 0, no `pointerdown` here) and land
 *     on the focused element, which no slide hit-tests;
 *   · run under reduced motion: no slide starts then, so nothing here acts.
 * Every click it hands on goes through ONE helper, `reaimClick`, and is marked (`isReaimedClick`).
 *
 * Mounted once in the root layout (`PressCutsThroughSlides`). 🔒 `lib/press-cuts-through-a-slide.test.ts`.
 */

type VT = { ready: Promise<unknown>; finished: Promise<unknown>; skipTransition: () => void };
type VTDoc = Document & {
  startViewTransition?: (cb: () => unknown) => VT;
  activeViewTransition?: VT | null;
};

/** Longest a mouse click is held for the slide to go before it is given to what is under the pointer. */
export const RETARGET_WAIT_MS = 1500;
/** A press held longer than this is a long press, not a tap: its click is not handed on. */
export const TAP_HOLD_MS = 500;
/** A press that moved further than this (px) is a drag, not a tap: its click is not handed on. */
export const TAP_SLOP_PX = 10;
/** How long after a cut the slide's own "skipped" rejection is still ours to quiet. */
export const SKIP_NOISE_MS = 3000;

/**
 * The rejection a skipped slide's `ready` makes (`AbortError`, "Transition was skipped"). A slide owner that does not
 * catch it would report it as an uncaught error; when WE skipped the slide, it is expected, not a fault.
 */
export function isSkippedSlideRejection(reason: unknown): boolean {
  if (!reason || typeof reason !== 'object') return false;
  const r = reason as { name?: unknown; message?: unknown };
  return r.name === 'AbortError' && typeof r.message === 'string' && /skip/i.test(r.message);
}

/** True while a View Transition runs on `doc` (its update callback pending, or its animation playing). */
export function slideRunning(doc: VTDoc): boolean {
  if (doc.activeViewTransition) return true;
  try {
    return doc.documentElement.matches(':active-view-transition');
  } catch {
    // A browser without the selector has no View Transitions either.
    return false;
  }
}

/** End whatever slide is running: it jumps to its last frame. The navigation inside it is not touched. */
export function skipRunningSlide(doc: VTDoc): void {
  const active = doc.activeViewTransition;
  if (active) {
    active.skipTransition();
    return;
  }
  if (typeof doc.startViewTransition !== 'function') return;
  // Starting one skips the running one; this empty one is then skipped too. Its `ready` rejects (AbortError), on purpose.
  const t = doc.startViewTransition(() => undefined);
  t.ready.catch(() => undefined);
  t.skipTransition();
}

/**
 * Which element a lost mouse click belongs to: the one under the pointer, never the page itself. Null: nothing to
 * give it to.
 */
export function retargetFor(hit: Element | null, doc: Pick<Document, 'documentElement' | 'body'>): Element | null {
  if (!hit || hit === doc.documentElement || hit === doc.body) return null;
  return hit;
}

/**
 * 🏷 THE ONE WAY A CLICK IS RE-AIMED. Every click this module hands on is dispatched here and nowhere else, and is
 * remembered, so any handler can tell a re-aimed click from a real one (`isReaimedClick(e)`) and a trace finds it.
 */
const REAIMED = new WeakSet<Event>();
export function isReaimedClick(e: Event): boolean {
  return REAIMED.has(e);
}
function reaimClick(win: Window & typeof globalThis, el: Element, init: MouseEventInit): void {
  // A mouse press on a field also puts the caret in it; a dispatched click does not, so do that part too.
  (el.closest('input, textarea, select, [contenteditable="true"]') as HTMLElement | null)?.focus();
  const click = new win.MouseEvent('click', init);
  REAIMED.add(click);
  el.dispatchEvent(click);
}

/** Was this press a tap (short, still), so its lost click may be handed on? Pure, for the guard. */
export function wasATap(press: { x: number; y: number; at: number }, click: { x: number; y: number; at: number }): boolean {
  return click.at - press.at <= TAP_HOLD_MS && Math.hypot(click.x - press.x, click.y - press.y) <= TAP_SLOP_PX;
}

/**
 * Install the rule on a window. Returns the undo. Capture phase on the window, so it runs before every other press
 * listener in the app (the slide owners listen on `document` / `window` in capture too, and are added later).
 */
export function installPressCutsThroughSlides(win: Window & typeof globalThis): () => void {
  const doc = win.document as VTDoc;
  if (typeof doc.startViewTransition !== 'function') return () => {};
  let cut: { x: number; y: number; at: number } | null = null;

  let skippedAt = -Infinity;
  const onPointerDown = (e: PointerEvent) => {
    if (!slideRunning(doc)) return;
    skippedAt = win.performance.now();
    skipRunningSlide(doc);
    cut = { x: e.clientX, y: e.clientY, at: e.timeStamp };
  };

  /* The slide we skipped rejects its `ready`; its owner may not catch it. Quiet only that, only just after our own skip,
     ahead of the error reporters (they are added after this, so they never see it). */
  const onRejection = (e: PromiseRejectionEvent) => {
    if (win.performance.now() - skippedAt > SKIP_NOISE_MS || !isSkippedSlideRejection(e.reason)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  };

  const onClick = (e: MouseEvent) => {
    const c = cut;
    if (!c) return;
    cut = null;
    // Only a real pointer click still stuck on the page itself is lost. A click that found its element (a touch tap,
    // re-aimed by the browser), a keyboard or screen-reader click (detail 0), or one we made, is left alone.
    if (e.target !== doc.documentElement && e.target !== doc.body) return;
    if (!e.isTrusted || e.detail === 0 || REAIMED.has(e)) return;
    // The browser's own click stops here in every case, so the element never gets two.
    e.stopImmediatePropagation();
    e.preventDefault();
    // A drag or a long press that began during the slide is not a tap: nothing is handed on.
    if (!wasATap(c, { x: e.clientX, y: e.clientY, at: e.timeStamp })) return;
    const init: MouseEventInit = {
      bubbles: true,
      cancelable: true,
      composed: true,
      view: win,
      clientX: e.clientX,
      clientY: e.clientY,
      screenX: e.screenX,
      screenY: e.screenY,
      button: 0,
      detail: e.detail,
    };
    const started = win.performance.now();
    const give = () => {
      if (slideRunning(doc) && win.performance.now() - started < RETARGET_WAIT_MS) {
        win.requestAnimationFrame(give);
        return;
      }
      const el = retargetFor(doc.elementFromPoint(c.x, c.y), doc);
      if (el) reaimClick(win, el, init);
    };
    win.requestAnimationFrame(give);
  };

  win.addEventListener('pointerdown', onPointerDown, true);
  win.addEventListener('click', onClick, true);
  win.addEventListener('unhandledrejection', onRejection, true);
  return () => {
    win.removeEventListener('pointerdown', onPointerDown, true);
    win.removeEventListener('click', onClick, true);
    win.removeEventListener('unhandledrejection', onRejection, true);
  };
}
