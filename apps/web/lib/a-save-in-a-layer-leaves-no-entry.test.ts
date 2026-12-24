/**
 * ← AFTER A SAVE IN AN EDITOR, ONE BACK IS ONE BACK (walk, 24 Dec 2026). A save that refreshed the page made the router
 * rewrite the entry the open layer had marked; the mark was lost, the ✕ no longer took the entry off, and Back did
 * nothing once for each. The Event Hub editor's own `?item=` rewrite dropped it too.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { keepMark, keepThroughRewrites, goOnceLayerCloses, layerCloseStep, onceStepLands, stepBack } from './use-back-closes';
import { keepAskKey, keepBackKeys } from './use-back-asks';
import { stripComments } from './strip-comments';

const code = (p: string) => stripComments(readFileSync(p, 'utf8'));

test('the router’s rewrite keeps the mark; anyone else’s, and an unmarked entry, are left alone', () => {
  assert.deepEqual(keepMark({ snLayer: 'layer-3' }, { __NA: true, t: 1 }), { __NA: true, t: 1, snLayer: 'layer-3' });
  assert.deepEqual(keepMark({ snLayer: 'layer-3' }, { __NA: true, snLayer: 'layer-4' }), { __NA: true, snLayer: 'layer-4' });
  assert.deepEqual(keepMark({ snLayer: 'layer-3' }, { mine: 1 }), { mine: 1 });
  assert.equal(keepMark({ snLayer: 'layer-3' }, null), null);
  assert.deepEqual(keepMark(null, { __NA: true }), { __NA: true });
});

test('through a refresh, the layer still takes its own entry off', () => {
  const g = globalThis as unknown as { window?: unknown };
  const had = g.window;
  const h = {
    state: { __NA: true, snLayer: 'layer-1', snLeaveAsk: 'ask-1' } as Record<string, unknown> | null,
    replaceState(s: Record<string, unknown> | null) {
      h.state = s;
    },
  };
  g.window = { history: h, location: { href: 'https://x.test/launch?item=a' } };
  try {
    const plain = h.replaceState;
    const offAsk = keepThroughRewrites(keepAskKey);
    const offMark = keepThroughRewrites(keepMark);
    const router = (url: string) => (h.replaceState as (s: unknown, t: string, u: string) => void)({ __NA: true }, '', url);
    router('/launch?item=a');
    assert.deepEqual(h.state, { __NA: true, snLayer: 'layer-1', snLeaveAsk: 'ask-1' });
    assert.equal(layerCloseStep(h.state, 'layer-1', false), 'back');
    router('/elsewhere');
    assert.deepEqual(h.state, { __NA: true }, 'a move to another address keeps neither');
    offMark();
    offAsk();
    assert.equal(h.replaceState, plain, 'the last layer to close puts the browser’s own back');
  } finally {
    g.window = had;
  }
});

test('the Event Hub editor’s own address rewrite carries both keys, and never the router’s', () => {
  assert.deepEqual(keepBackKeys({ __NA: true, snLayer: 'layer-1', snLeaveAsk: 'ask-1' }), { snLayer: 'layer-1', snLeaveAsk: 'ask-1' });
  assert.equal(keepBackKeys({ __NA: true }), null);
  assert.equal(keepBackKeys(null), null);
  assert.match(code('app/dashboard/[eventId]/launch/_components/details-workspace.tsx'), /replaceState\(keepBackKeys\(window\.history\.state\), '', url\)/);
});

test('a layer that opens while another’s step back is on its way waits for it to land', async () => {
  const g = globalThis as unknown as { window?: unknown };
  const had = g.window;
  let pop: (() => void) | null = null;
  const said: string[] = [];
  g.window = {
    setTimeout,
    clearTimeout,
    addEventListener: (_: string, f: () => void) => (pop = f),
    removeEventListener: () => undefined,
    history: { back: () => said.push('back') },
  };
  try {
    onceStepLands(() => said.push('opened at once'));
    stepBack();
    onceStepLands(() => said.push('toolbar'));
    onceStepLands(() => said.push('gone'))();
    assert.deepEqual(said, ['opened at once', 'back'], 'it took the entry that was about to go');
    pop!();
    said.push('popped');
    await new Promise((r) => setTimeout(r, 5));
    assert.deepEqual(said, ['opened at once', 'back', 'popped', 'toolbar']);
    // A question that closes and then leaves: the move waits for the question's own step back.
    said.length = 0;
    goOnceLayerCloses(() => said.push('left'));
    stepBack();
    await new Promise((r) => setTimeout(r, 60));
    assert.deepEqual(said, ['back'], 'the page moved while the step back was on its way');
    pop!();
    await new Promise((r) => setTimeout(r, 5));
    assert.deepEqual(said, ['back', 'left']);
  } finally {
    g.window = had;
  }
  assert.match(code('lib/use-back-closes.ts'), /const letWaitGo = onceStepLands\(takeEntry\);/);
});

test('a pop-up that closes and moves the page says it is leaving, or its own step back undoes the move', () => {
  for (const [file, move] of [
    ['app/_components/vendor-packages/lock-modal.tsx', /markLeaving\(\);\s*setOpen\(false\);\s*router\.push/g],
    ['app/dashboard/[eventId]/guests/_components/add-guest-sheet.tsx', /if \(key !== 'people'\) markLeaving\(\);\s*setOpen\(false\);/g],
    ['app/dashboard/[eventId]/launch/_components/studio-prints-carousel.tsx', /if \(href\) markLeaving\(\);\s*onClose\(\);/g],
    ['app/admin/directory/_components/people-show-sort.tsx', /markLeaving\(\);\s*setOpen\(false\);\s*router\.push/g],
    ['app/admin/payouts/payouts-show-sort.tsx', /markLeaving\(\);\s*setOpen\(false\);\s*router\.push/g],
  ] as const) {
    const src = code(file);
    assert.ok(src.match(move), `${file}: closes, then moves, without saying so`);
    assert.doesNotMatch(src, /(?<!markLeaving\(\);\s*)setOpen\(false\);\s*router\.push/, file);
  }
});
