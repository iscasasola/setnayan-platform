/**
 * ✕ LEAVES /open-shop (live, Admin › Problems, Dec 2026: "Close button on /open-shop — tapped again and again", came
 * back once). A refused form is a new /open-shop entry (`redirect('/open-shop?step=1&error=…')`); one step back landed
 * on another /open-shop entry, the layer stayed up with its close already played, and ✕ did nothing after that.
 * `stepOutOfOpenShop` walks back until the address leaves /open-shop, and goes Home when it cannot.
 * Sabotage: make it step back once only → (1) red.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { MAX_STEPS, inOpenShop, stepOutOfOpenShop, type StepEnv } from './_components/step-out-of-open-shop';

/** A tab's history: the entries, and where it stands. Back fires popstate later (a task), as a browser does. */
function tab(entries: string[], at = entries.length - 1) {
  let i = at;
  const listeners = new Set<() => void>();
  const timers: Array<() => void> = [];
  const pending: Array<() => void> = [];
  const env: StepEnv = {
    history: {
      length: entries.length,
      back: () => {
        if (i === 0) return; // the first entry: nothing happens, no popstate
        i -= 1;
        pending.push(() => [...listeners].forEach((l) => l()));
      },
    },
    location: {
      get pathname() {
        return entries[i]!.split('?')[0]!;
      },
    },
    addEventListener: (_t, fn) => listeners.add(fn),
    removeEventListener: (_t, fn) => listeners.delete(fn),
    setTimeout: (fn) => (timers.push(fn), timers.length),
    clearTimeout: () => {},
  };
  /** Run until quiet: pops first (they land fast), then the oldest wait. */
  const settle = () => {
    for (let n = 0; n < 50; n++) {
      const pop = pending.shift();
      if (pop) {
        pop();
        continue;
      }
      const t = timers.shift();
      if (!t) return;
      t();
    }
  };
  return { env, settle, at: () => entries[i] };
}

test('1 · after refusals, ✕ steps back past every /open-shop entry to the page the person came from', () => {
  // for-suppliers → open-shop → the layer's Back entry (already stepped off by the close) → two refusals
  const t = tab(['/for-suppliers', '/open-shop', '/open-shop', '/open-shop?step=1&error=a', '/open-shop?step=1&error=b']);
  let home = 0;
  stepOutOfOpenShop(t.env, () => home++);
  t.settle();
  assert.equal(t.at(), '/for-suppliers');
  assert.equal(home, 0);
});

test('2 · a direct visit (only the door in the tab) goes Home at once', () => {
  const t = tab(['/open-shop', '/open-shop'], 0);
  let home = 0;
  stepOutOfOpenShop(t.env, () => home++);
  assert.equal(home, 1);
});

test('3 · a direct visit with a refusal: the walk reaches the first entry, finds nowhere to go, and goes Home', () => {
  const t = tab(['/open-shop', '/open-shop', '/open-shop?error=x'], 1);
  let home = 0;
  stepOutOfOpenShop(t.env, () => home++);
  t.settle();
  assert.equal(home, 1, '✕ is never left dead');
});

test('4 · the walk is bounded', () => {
  const t = tab(['/x', ...Array.from({ length: MAX_STEPS + 4 }, (_, n) => `/open-shop?e=${n}`)]);
  let home = 0;
  stepOutOfOpenShop(t.env, () => home++);
  t.settle();
  assert.equal(home, 1);
  assert.ok(inOpenShop('/open-shop/logo') && !inOpenShop('/open-shopping'));
});

test('5 · the layer uses the walk, and ✕ says "Closing…" while it leaves', () => {
  const layer = stripComments(readFileSync(join(process.cwd(), 'app/open-shop/_components/open-shop-layer.tsx'), 'utf8'));
  assert.match(layer, /else stepOutOfOpenShop\(window, \(\) => router\.replace\(HOME\)\);/);
  assert.doesNotMatch(layer, /router\.back\(\)/, 'one step back can land on another /open-shop entry');
  assert.match(layer, /closing=\{leaving\}/);
  const rise = stripComments(readFileSync(join(process.cwd(), 'app/_components/rise/rise-screen.tsx'), 'utf8'));
  assert.match(rise, /label="Close" busy=\{closing \? 'Closing…' : undefined\} onClick=\{close\}/);
});
