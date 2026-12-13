/**
 * 👆 A PRESS IS NEVER SWALLOWED BY A PAGE SLIDE (owner 9 Dec 2026: "it is on the second click before I see them
 * respond. or sometimes, all the buttons on the screen just does not work").
 *
 * While a View Transition runs, the browser sends every press to `<html>` (measured in Chromium, and on the live event
 * dashboard: a tap on Memories 58 ms after a tap on Today hit `<html>` and was lost). `lib/press-cuts-through-a-slide.ts`
 * ends the slide at the press and gives a lost mouse click to what is under the pointer. Held here:
 *   1 · a press during a slide ends it; a press with no slide touches nothing;
 *   2 · a touch click that already found its button is left alone (the browser re-aims a tap once the slide is gone);
 *   3 · a mouse click stuck on `<html>` is stopped and handed to the element under the pointer, once the slide is gone;
 *   4 · the slide is ended through its own handle: `activeViewTransition`, else the one remembered as its owner
 *       started it. The module never starts a View Transition of its own;
 *   5 · it is mounted once, in the root layout, and listens on the window in capture (ahead of every slide owner).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  TAP_HOLD_MS,
  TAP_SLOP_PX,
  installPressCutsThroughSlides,
  isReaimedClick,
  isSkippedSlideRejection,
  retargetFor,
  skipRunningSlide,
  slideRunning,
  wasATap,
} from './press-cuts-through-a-slide';

type Listener = (e: never) => void;

/**
 * A window just big enough for the module: a document whose slides start the way the owners start them
 * (`document.startViewTransition`), and a button under (10, 10). `handle`: the browser exposes `activeViewTransition`.
 */
function fakeWindow(opts: { handle?: boolean } = {}) {
  const listeners = new Map<string, Listener>();
  const frames: Array<() => void> = [];
  const state = { running: false, skipped: 0, started: 0 };
  const body = { tag: 'BODY' };
  const received: Array<{ type: string; clientX: number }> = [];
  const events: unknown[] = [];
  const button = {
    tag: 'BUTTON',
    closest: () => null,
    dispatchEvent: (ev: { type: string; clientX: number }) => {
      received.push({ type: ev.type, clientX: ev.clientX });
      events.push(ev);
      return true;
    },
  };
  let current: { skipTransition: () => void } | null = null;
  const doc: Record<string, unknown> & { documentElement: object } = {
    documentElement: {
      matches: (sel: string) => {
        assert.equal(sel, ':active-view-transition');
        return state.running;
      },
    },
    body,
    // The slide owners' call. Its `finished` settles when the slide ends.
    startViewTransition: (cb: () => unknown) => {
      state.started += 1;
      state.running = true;
      cb();
      let end: () => void = () => undefined;
      const finished = new Promise<void>((r) => (end = r));
      const handle = {
        ready: Promise.resolve(),
        finished,
        skipTransition: () => {
          state.skipped += 1;
          state.running = false;
          end();
        },
      };
      current = handle;
      return handle;
    },
    elementFromPoint: (x: number, y: number): unknown => (x === 10 && y === 10 ? button : doc.documentElement),
  };
  if (opts.handle) {
    Object.defineProperty(doc, 'activeViewTransition', { enumerable: true, get: () => (state.running ? current : null) });
  }
  /** A slide owner starts a slide, the way NavSlideController / BarSetSlide do. */
  const startSlide = () => (doc.startViewTransition as (cb: () => unknown) => unknown)(() => undefined);
  const win = {
    document: doc,
    // Time moves a frame per read, so a slide that never ends is waited out (RETARGET_WAIT_MS), never forever.
    performance: { now: (() => { let t = 0; return () => (t += 16); })() },
    MouseEvent: class {
      type: string;
      clientX: number;
      constructor(type: string, init: { clientX: number }) {
        this.type = type;
        this.clientX = init.clientX;
      }
    },
    requestAnimationFrame: (f: () => void) => frames.push(f),
    addEventListener: (type: string, f: Listener, capture: boolean) => {
      assert.equal(capture, true, `${type} must listen in capture, ahead of the slide owners`);
      listeners.set(type, f);
    },
    removeEventListener: (type: string) => listeners.delete(type),
  };
  const fire = (type: string, ev: Record<string, unknown>) => {
    const out = { stopped: false, prevented: false };
    listeners.get(type)?.({
      ...ev,
      stopImmediatePropagation: () => (out.stopped = true),
      preventDefault: () => (out.prevented = true),
    } as never);
    return out;
  };
  const flush = () => {
    while (frames.length) frames.shift()!();
  };
  return { win, doc, state, button, received, events, fire, flush, listeners, startSlide };
}

/** The module installed, then a slide started by its owner (no `activeViewTransition`: the harder browser). */
function slidingWindow() {
  const w = fakeWindow();
  installPressCutsThroughSlides(w.win as never);
  w.startSlide();
  return w;
}

test('1 · a press during a slide ends it; a press with no slide touches nothing', () => {
  const idle = fakeWindow();
  installPressCutsThroughSlides(idle.win as never);
  idle.fire('pointerdown', { clientX: 10, clientY: 10, timeStamp: 0 });
  assert.equal(idle.state.started + idle.state.skipped, 0, 'a press with no slide running started or skipped one');
  const out = idle.fire('click', { target: idle.button, clientX: 10, clientY: 10, timeStamp: 50, isTrusted: true, detail: 1 });
  assert.equal(out.stopped || out.prevented, false, 'an ordinary click was interfered with');

  const sliding = slidingWindow();
  assert.equal(slideRunning(sliding.doc as never), true);
  sliding.fire('pointerdown', { clientX: 10, clientY: 10, timeStamp: 0 });
  assert.equal(sliding.state.running, false, 'the press did not end the slide: every button stays dead until it ends');
});

test('2 · a touch click that already found its button is left alone', () => {
  const w = slidingWindow();
  w.fire('pointerdown', { clientX: 10, clientY: 10, timeStamp: 0 });
  const out = w.fire('click', { target: w.button, clientX: 10, clientY: 10, timeStamp: 80, isTrusted: true, detail: 1 });
  assert.equal(out.stopped, false, 'a click on the real button was stopped');
  w.flush();
  assert.deepEqual(w.received, [], 'the button was clicked twice');
});

test('3 · a mouse click stuck on <html> is stopped and handed to what is under the pointer', () => {
  const w = slidingWindow();
  w.fire('pointerdown', { clientX: 10, clientY: 10, timeStamp: 0 });
  const out = w.fire('click', { target: w.doc.documentElement, clientX: 10, clientY: 10, timeStamp: 90, isTrusted: true, detail: 1 });
  assert.equal(out.stopped, true, 'the lost click went on to <html> listeners');
  assert.equal(out.prevented, true);
  assert.deepEqual(w.received, [], 'handed over before the slide had gone');
  w.flush();
  assert.deepEqual(w.received, [{ type: 'click', clientX: 10 }], 'the button under the pointer never got the click');

  // Only the press that cut a slide, only once, and never a click long after it.
  const late = slidingWindow();
  late.fire('pointerdown', { clientX: 10, clientY: 10, timeStamp: 0 });
  late.fire('click', { target: late.doc.documentElement, clientX: 10, clientY: 10, timeStamp: 5000, isTrusted: true, detail: 1 });
  late.flush();
  assert.deepEqual(late.received, [], 'a click seconds after the press was replayed');
  // …and the re-aimed click is marked, through the one helper.
  assert.equal(w.events.length, 1);
  assert.equal(isReaimedClick(w.events[0] as Event), true, 'a re-aimed click is not marked');
});

test('3b · the page itself is never the element a lost click is given to', () => {
  const doc = { documentElement: { n: 'html' }, body: { n: 'body' } } as unknown as Document;
  assert.equal(retargetFor(null, doc), null);
  assert.equal(retargetFor(doc.documentElement, doc), null);
  assert.equal(retargetFor(doc.body, doc), null);
  const b = { n: 'button' } as unknown as Element;
  assert.equal(retargetFor(b, doc), b);
});

test('4 · the slide is ended by its own handle; the module never starts a View Transition of its own', async () => {
  // Chromium: `activeViewTransition`.
  const withHandle = fakeWindow({ handle: true });
  installPressCutsThroughSlides(withHandle.win as never);
  withHandle.startSlide();
  withHandle.fire('pointerdown', { clientX: 10, clientY: 10, timeStamp: 0 });
  assert.equal(withHandle.state.skipped, 1);
  assert.equal(withHandle.state.started, 1, 'the module started a View Transition of its own');

  // No `activeViewTransition`: the handle remembered as the owner started it.
  const without = slidingWindow();
  without.fire('pointerdown', { clientX: 10, clientY: 10, timeStamp: 0 });
  assert.equal(without.state.skipped, 1, 'the running slide was not ended');
  assert.equal(without.state.started, 1, 'the module started a View Transition of its own');
  // Once a slide has finished, its handle is let go: a later press with no slide touches nothing.
  await new Promise((r) => setTimeout(r, 0));
  without.fire('pointerdown', { clientX: 10, clientY: 10, timeStamp: 900 });
  assert.equal(without.state.skipped, 1, 'a finished slide was skipped again');

  // No handle at all: nothing is ended, nothing is started.
  const bare = fakeWindow();
  assert.equal(skipRunningSlide(bare.doc as never), false);
  assert.equal(bare.state.started, 0);

  // The undo gives the owners their own startViewTransition back.
  const own = fakeWindow();
  const original = own.doc.startViewTransition;
  const undo = installPressCutsThroughSlides(own.win as never);
  assert.notEqual(own.doc.startViewTransition, original);
  undo();
  assert.equal(own.doc.startViewTransition, original, 'the undo left the pass-through in place');
});

test('5 · mounted once in the root layout, installed from an effect', () => {
  const web = process.cwd();
  const layout = readFileSync(join(web, 'app/layout.tsx'), 'utf8');
  assert.equal(layout.match(/<PressCutsThroughSlides \/>/g)?.length, 1, 'the root layout must mount PressCutsThroughSlides exactly once');
  const mount = readFileSync(join(web, 'app/_components/press-cuts-through-slides.tsx'), 'utf8');
  assert.match(mount, /useEffect\(\(\) => installPressCutsThroughSlides\(window\), \[\]\)/);
});

test("6 · the sheet handle's swallow-one-click after a drag starts clean at every press", () => {
  // A drag whose finger lifts off the handle sends no click, so a flag left set swallowed the NEXT tap on the handle.
  const sheet = readFileSync(join(process.cwd(), 'app/_components/sheet.tsx'), 'utf8');
  const down = sheet.slice(sheet.indexOf('onPointerDown={(e) => {'), sheet.indexOf('onPointerUp={(e) => {'));
  assert.ok(down.length > 0, 'the handle lost its onPointerDown');
  assert.match(down, /dragged\.current = false;/, 'a press on the handle must clear the last drag, or its first tap is swallowed');
});

test("7 · the slide WE skipped does not report its expected rejection as a crash; nothing else is quieted", () => {
  const skipped = Object.assign(new Error('Transition was skipped'), { name: 'AbortError' });
  assert.equal(isSkippedSlideRejection(skipped), true);
  assert.equal(isSkippedSlideRejection(Object.assign(new Error('The operation was aborted'), { name: 'AbortError' })), false);
  assert.equal(isSkippedSlideRejection(new Error('Transition was skipped')), false);
  assert.equal(isSkippedSlideRejection('Transition was skipped'), false);

  const w = slidingWindow();
  const before = w.fire('unhandledrejection', { reason: skipped });
  assert.equal(before.stopped, false, 'a skip nobody here made was quieted');
  w.fire('pointerdown', { clientX: 10, clientY: 10, timeStamp: 0 });
  const after = w.fire('unhandledrejection', { reason: skipped });
  assert.equal(after.stopped && after.prevented, true, 'our own skip reached the error reporters as a crash');
  const other = w.fire('unhandledrejection', { reason: new Error('real fault') });
  assert.equal(other.stopped, false, 'a real fault was quieted');
});

test('8 · a drag or a long press that began during a slide never becomes a click', () => {
  assert.equal(wasATap({ x: 0, y: 0, at: 0 }, { x: 3, y: 4, at: 120 }), true);
  assert.equal(wasATap({ x: 0, y: 0, at: 0 }, { x: TAP_SLOP_PX + 1, y: 0, at: 120 }), false, 'a drag counted as a tap');
  assert.equal(wasATap({ x: 0, y: 0, at: 0 }, { x: 0, y: 0, at: TAP_HOLD_MS + 1 }), false, 'a long press counted as a tap');

  for (const [what, click] of [
    ['drag', { clientX: 90, clientY: 10, timeStamp: 150 }],
    ['long press', { clientX: 10, clientY: 10, timeStamp: 900 }],
  ] as const) {
    const w = slidingWindow();
    w.fire('pointerdown', { clientX: 10, clientY: 10, timeStamp: 0 });
    const out = w.fire('click', { target: w.doc.documentElement, isTrusted: true, detail: 1, ...click });
    w.flush();
    assert.equal(out.stopped, true, `the ${what}'s stray click on <html> went on`);
    assert.deepEqual(w.received, [], `a ${what} was turned into a click`);
  }
});

test('9 · keyboard and screen-reader clicks (detail 0, or no press here) are never touched', () => {
  const w = slidingWindow();
  // A keyboard click during a slide: no pointerdown came first.
  const key = w.fire('click', { target: w.button, clientX: 0, clientY: 0, timeStamp: 10, isTrusted: true, detail: 0 });
  assert.equal(key.stopped || key.prevented, false);
  // Even after a press cut the slide, a detail-0 click on the page is not re-aimed.
  w.fire('pointerdown', { clientX: 10, clientY: 10, timeStamp: 20 });
  const sr = w.fire('click', { target: w.doc.documentElement, clientX: 10, clientY: 10, timeStamp: 40, isTrusted: true, detail: 0 });
  w.flush();
  assert.equal(sr.stopped, false, 'a keyboard / screen-reader click was stopped');
  assert.deepEqual(w.received, [], 'a keyboard / screen-reader click was re-aimed');
});
