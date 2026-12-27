/**
 * 📶 The saved copy on screen, and the line is back: it loads the latest by itself ONCE, never over something the guest is
 * doing, and "Update now" is there meanwhile and after. (No signal: `a-saved-page-never-reloads-itself.test.ts`.)
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { FRESH_AGAIN_MS, claimFresh, freshWhenSignalBack, ticketOnScreen } from './fresh-when-signal-back';
import { stripComments } from './strip-comments';

const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};
/** A page on the saved copy; `answer()` is our server really answering. */
function page(o: { store?: ReturnType<typeof memory> | null; busy?: () => boolean; now?: () => number; path?: string } = {}) {
  let waiting: (() => void) | null = null;
  let reloads = 0;
  let asked = 0;
  const stop = freshWhenSignalBack({
    store: o.store === undefined ? memory() : o.store,
    path: o.path ?? '/ana-ben/find-seat',
    busy: o.busy ?? (() => false),
    now: o.now,
    reload: () => void (reloads += 1),
    back: (go) => {
      asked += 1;
      waiting = go;
      return () => void (waiting = null);
    },
  });
  const answer = () => {
    const go = waiting;
    waiting = null;
    go?.();
  };
  return { stop, answer, reloads: () => reloads, asked: () => asked };
}

test('nothing before the answer; then once — and the copy that comes back on a poor line does not go round', () => {
  const store = memory();
  let clock = 1_000_000;
  const first = page({ store, now: () => clock });
  assert.equal(first.reloads(), 0);
  first.answer();
  first.answer();
  assert.equal(first.reloads(), 1);
  for (let i = 0; i < 5; i += 1) {
    clock += 60_000;
    const again = page({ store, now: () => clock });
    again.answer();
    assert.deepEqual([again.reloads(), again.asked()], [0, 1], 'used up: nothing more is asked either');
  }
  const elsewhere = page({ store, now: () => clock, path: '/ana-ben' });
  elsewhere.answer();
  assert.equal(elsewhere.reloads(), 1, 'another page has its own');
  assert.equal(claimFresh(store, '/ana-ben/find-seat', 1_000_000 + FRESH_AGAIN_MS), true);
});

test('never over something she is doing: it waits for the next answer', () => {
  let busy = true;
  const p = page({ busy: () => busy });
  p.answer();
  p.answer();
  assert.equal(p.reloads(), 0);
  busy = false;
  p.answer();
  assert.equal(p.reloads(), 1);
});

test('the ticket held up at the door is something she is doing; scrolled away it is not', () => {
  const doc = (top: number, height: number, img = true) => ({
    getElementById: (id: string) =>
      id === 'site-pass'
        ? ({ querySelector: () => (img ? { getBoundingClientRect: () => ({ top, bottom: top + height, height }) } : null), getBoundingClientRect: () => ({ top, bottom: top + height, height }) } as unknown as HTMLElement)
        : null,
  });
  assert.equal(ticketOnScreen(doc(90, 400), 844), true);
  assert.equal(ticketOnScreen(doc(90, 400, false), 844), true, 'a ticket whose picture did not come still shows its code');
  assert.equal(ticketOnScreen(doc(700, 400), 844), true);
  assert.equal(ticketOnScreen(doc(800, 400), 844), false);
  assert.equal(ticketOnScreen(doc(-380, 400), 844), false);
  assert.equal(ticketOnScreen(doc(0, 0), 844), false, 'a ticket on a hidden tab');
  assert.equal(ticketOnScreen({ getElementById: () => null }, 844), false);
});

test('a page that was left does nothing, and a storage that cannot remember gives no reload', () => {
  const left = page();
  left.stop();
  left.answer();
  assert.equal(left.reloads(), 0);
  const none = page({ store: null });
  none.answer();
  assert.equal(none.reloads(), 0);
});

test('the wiring: only on the saved copy, and its "Update now" shows whenever the phone has a line', () => {
  const mark = stripComments(readFileSync(join(import.meta.dirname, '../app/_components/offline-ready/hub-saved-mark.tsx'), 'utf8'));
  assert.match(mark, /useEffect\(\(\) => \(onCopy \? freshThisPage\(\) : undefined\), \[onCopy\]\);/);
  assert.match(mark, /const retry = mark !== null && copy\.online && \(onCopy \|\| copy\.phase === 'failed'\);/);
  const src = stripComments(readFileSync(join(import.meta.dirname, 'fresh-when-signal-back.ts'), 'utf8'));
  assert.match(src, /busy: \(\) => typed \|\| inUse\(document\)/);
  assert.match(src, /\[role="dialog"\]/, 'an open ticket is taken away');
  assert.match(src, /pageIsKept\(doc\) \|\| hasUnsavedTyping\(doc\) \|\| ticketOnScreen\(doc, window\.innerHeight\)/);
});
