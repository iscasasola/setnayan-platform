/**
 * a-swap-is-not-a-second-arrival.test.ts — A PAGE ARRIVES ONCE, EVEN WHEN ITS LOADING SCREENS GIVE WAY TO IT
 * (owner 10 Dec 2026: *"the transition of today to guest has the same issue. where there seems to show a text that
 * does not follow the transition flow"* — "the same issue" is #8952, "a page arrives in one piece").
 *
 * Measured on prod (`ba16f50`, 375 px, Today → Guests): the Guests page arrived three times. Its loading screen drew
 * the host's kept copy ("Your last copy · updating…"); when the fresh list landed, `PageEnter` faded the swapped-in
 * content from opacity 0 as if it were a new page — and the long task that draws the big list held that opacity-0
 * frame, so the screen sat blank for about a second before the late fade. Today → Suppliers did the same: its
 * last-seen copy faded in from 0 again while the page was still rising.
 *
 * Held here (one rule — lib/page-arrival.ts § 3, `streamedSwap` / `settleStreamedSwap`):
 *   1. a swap while the page is still arriving (a slide in flight, or the wrapper's own rise) RIDES that entrance;
 *   2. a swap that takes out the page's own kept copy (`data-page-copy`) is the same page, updated IN PLACE;
 *   3. only a skeleton giving way on a page that has already arrived fades (house F1 "a skeleton finishes Quick 200");
 *   4. `PageEnter` answers every commit through that one function, and every kept copy carries the mark.
 *
 * 🛡 SABOTAGE (each seen RED, 10 Dec 2026, then restored): `streamedSwap` answering `fade` for a copy (2) · for an
 * arriving page (1) · `data-page-copy` dropped from `GuestsLastCopy` (4) · `PageEnter` back on its own
 * `fadeIn(n)` loop (4).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const code = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

/* A stand-in DOM: just enough Element for the swap rule (node has none). */
class FakeEl {
  attrs = new Set<string>();
  kids: FakeEl[] = [];
  anims: { playState: string }[] = [];
  constructor(attrs: string[] = [], kids: FakeEl[] = []) {
    attrs.forEach((a) => this.attrs.add(a));
    this.kids = kids;
  }
  hasAttribute(a: string) {
    return this.attrs.has(a);
  }
  querySelector(sel: string): FakeEl | null {
    const a = /^\[([\w-]+)\]$/.exec(sel)?.[1];
    for (const k of this.kids) if ((a && k.hasAttribute(a)) || k.querySelector(sel)) return k;
    return null;
  }
  getAnimations() {
    return this.anims;
  }
}
(globalThis as { Element?: unknown }).Element = FakeEl;

const COPY = 'data-page-copy';
const swapOf = (removed: FakeEl[], added: FakeEl[]) => [{ removedNodes: removed as unknown as Node[], addedNodes: added as unknown as Node[] }];

test('1–3 · the answer: ride while arriving, in place from a copy, fade only a finished skeleton', async () => {
  const { streamedSwap, PAGE_COPY_ATTR } = await import('@/lib/page-arrival');
  assert.equal(PAGE_COPY_ATTR, COPY);
  assert.equal(streamedSwap({ arriving: true, fromCopy: false }), 'ride', 'a swap mid-entrance fades the page a second time');
  assert.equal(streamedSwap({ arriving: false, fromCopy: true }), 'in-place', 'the fresh page fades in over its own copy');
  assert.equal(streamedSwap({ arriving: true, fromCopy: true }), 'in-place');
  assert.equal(streamedSwap({ arriving: false, fromCopy: false }), 'fade', 'a skeleton no longer finishes Quick 200');
});

test('1–3 · what PageEnter does with a commit — run on a stand-in wrapper', async () => {
  const { settleStreamedSwap } = await import('@/lib/page-arrival');
  const faded: FakeEl[] = [];
  const fade = (el: Element) => void faded.push(el as unknown as FakeEl);
  const wrapper = new FakeEl();
  const seen = new Set<Node>();

  // Today → Guests, measured: skeleton → the kept copy while the page is still rising → rides.
  wrapper.anims = [{ playState: 'running' }];
  const skeleton = new FakeEl();
  const copy = new FakeEl([COPY]);
  assert.equal(settleStreamedSwap(wrapper as unknown as Element, swapOf([skeleton], [copy]), seen, fade), 'ride');
  assert.deepEqual(faded, [], 'the copy faded in from 0 on top of the page’s own rise (Today → Suppliers, live)');

  // …the fresh list lands after the rise has finished → in place, never a second fade.
  wrapper.anims = [{ playState: 'finished' }];
  const fresh = new FakeEl();
  assert.equal(settleStreamedSwap(wrapper as unknown as Element, swapOf([copy], [fresh]), seen, fade), 'in-place');
  assert.deepEqual(faded, [], 'the fresh Guest list faded in over its own copy — the blank page, then the second fade');

  // The copy is found inside what was taken out, too (the last-seen view sits one box down).
  const holder = new FakeEl([], [new FakeEl([COPY])]);
  assert.equal(settleStreamedSwap(wrapper as unknown as Element, swapOf([holder], [new FakeEl()]), seen, fade), 'in-place');

  // Memories: a plain skeleton gives way after the page has arrived → the one Quick fade, once.
  const page = new FakeEl();
  assert.equal(settleStreamedSwap(wrapper as unknown as Element, swapOf([new FakeEl()], [page]), seen, fade), 'fade');
  assert.deepEqual(faded, [page]);
  settleStreamedSwap(wrapper as unknown as Element, swapOf([], [page]), seen, fade);
  assert.equal(faded.length, 1, 'an element already on screen faded again');
});

test('1 · a slide in flight is an arrival too', async () => {
  const { holdArrival, isArriving } = await import('@/lib/page-arrival');
  const wrapper = new FakeEl();
  let end!: () => void;
  holdArrival(new Promise((r) => (end = () => r(undefined))));
  assert.equal(isArriving(wrapper as unknown as Element), true, 'content swapped in mid-slide gets a fade of its own');
  end();
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(isArriving(wrapper as unknown as Element), false);
});

function files(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(join(WEB, dir))) {
    const rel = `${dir}/${name}`;
    if (name === 'node_modules' || name.startsWith('.') || rel === 'app/dev') continue;
    if (statSync(join(WEB, rel)).isDirectory()) files(rel, out);
    else if (/\.tsx$/.test(name) && !/\.test\.tsx$/.test(name)) out.push(rel);
  }
  return out;
}

test('4 · PageEnter answers every commit through the one rule, and every kept copy carries the mark', () => {
  const enter = code('components/page-enter.tsx');
  assert.match(enter, /new MutationObserver\(\(records\) => void settleStreamedSwap\(el, records, seen\)\)/, 'PageEnter decides its swaps on its own again');
  assert.doesNotMatch(enter, /fadeIn\(/, 'PageEnter fades every swapped-in child again — the copy, then the page, each a new arrival');

  // A loading screen that draws the page from the host's kept data says so (`noteLastSeenShown`) — and wears the mark.
  const copies = files('app').filter((rel) => /(?<!function )noteLastSeenShown\(/.test(code(rel)));
  assert.ok(copies.length >= 2, 'the kept-copy loading screens are gone');
  for (const rel of copies) {
    assert.match(code(rel), /data-page-copy=""/, `${rel} draws a kept copy of the page without data-page-copy — the fresh page would fade in over it again`);
  }
});
