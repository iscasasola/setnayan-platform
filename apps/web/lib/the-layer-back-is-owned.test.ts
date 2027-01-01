/**
 * 🪪 RW-146 (re-walk 14 Nov 2026, LIVE): the supplier's Offer Maker closed itself about a second after it opened.
 *
 * The Maker swaps its loading screen for the loaded one — two `RiseScreen`s, one after the other. Both hold the
 * phone's Back through `useBackCloses`, which marks ONE history entry. The new screen found the entry already marked
 * and kept it; the old screen's deferred clean-up then saw "an entry of ours" on top and stepped back — the popstate
 * closed the NEW screen, and its onClose dropped `?maker` from the address.
 *
 * The rule now: each layer marks the entry with its own id, a layer that finds another's mark takes it over, and only
 * the current holder may step back through it. Held here as the exact sequence, then as the hook's own wiring.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { knownToNext, layerHolder, layerMayStepBack, layerOpens, layerPopCloses } from './use-back-closes';
import { stripComments } from './strip-comments';

const NEXT = { __NA: true, __PRIVATE_NEXTJS_INTERNALS_TREE: 'x' };

test('RW-146 · a screen swapped for another keeps the entry; the old one’s clean-up does not step back', () => {
  // 1 · the loading screen opens: nothing marked → it pushes its own entry (Next's own state carried over).
  const loading = layerOpens(NEXT, 'layer-1');
  assert.ok(loading && 'push' in loading, 'the first layer pushes an entry');
  const afterLoading = (loading as { push: Record<string, unknown> }).push;
  assert.equal(afterLoading.__NA, true, "Next's own state is carried into the entry");
  assert.equal(layerHolder(afterLoading), 'layer-1');

  // 2 · the loaded screen replaces it: the entry is marked by another layer → it is TAKEN OVER, not stacked.
  const loaded = layerOpens(afterLoading, 'layer-2');
  assert.ok(loaded && 'replace' in loaded, 'the replacing layer takes the entry over (no second push)');
  const afterLoaded = (loaded as { replace: Record<string, unknown> }).replace;
  assert.equal(layerHolder(afterLoaded), 'layer-2');

  // 3 · the loading screen's deferred clean-up runs: it no longer holds the entry → it must NOT step back.
  assert.equal(layerMayStepBack(afterLoaded, 'layer-1'), false, 'the old layer stepped back and closed the new one');
  // …and the open screen still owns its way out.
  assert.equal(layerMayStepBack(afterLoaded, 'layer-2'), true);
});

test('a layer re-opening on its own entry (React’s dev double-effect) neither pushes nor replaces', () => {
  assert.equal(layerOpens({ ...NEXT, snLayer: 'layer-7' }, 'layer-7'), null);
});

test('a layer never steps back over an entry nobody marked (a navigation it did not make)', () => {
  assert.equal(layerMayStepBack(NEXT, 'layer-1'), false);
  assert.equal(layerMayStepBack(null, 'layer-1'), false);
});

test('the hook is wired to the rule: it opens through layerOpens and every clean-up asks layerMayStepBack', () => {
  const src = stripComments(readFileSync(join(process.cwd(), 'lib/use-back-closes.ts'), 'utf8'));
  const hook = src.slice(src.indexOf('export function useBackCloses'));
  assert.match(hook, /const step = layerOpens\(st, id\.current, over\)/);
  assert.match(hook, /window\.history\.replaceState\(step\.replace, ''\)/);
  // Every way a layer closes asks ONE rule: `closeStep` → `layerCloseStep` → `layerMayStepBack`.
  assert.match(src, /const step = layerCloseStep\(st, id, leaving\(\)\)/);
  assert.match(src, /export function layerCloseStep[\s\S]*?if \(!layerMayStepBack\(state, id\)\) return null/);
  const backs = [...src.matchAll(/window\.history\.back\(\)/g)].length;
  assert.equal(backs, 1, 'a step-back that skips `closeStep` (and so skips asking whether it still holds the entry)');
  const steps = [...hook.matchAll(/closeStep\(id\.current\)/g)].length;
  assert.equal(steps, 3, 'the hook gained or lost a way to close (2 clean-ups + the close button)');
  // No layer marks the entry with a bare `true` any more (every mark names its layer).
  assert.doesNotMatch(hook, /\[MARK\]: true/);
});

test('✋ a layer opened OVER a screen (select mode in a risen album) stacks its own entry; its Back keeps the screen', () => {
  // The risen screen holds its entry; select mode opens over it with `over` → a second entry, not a takeover.
  const screen = (layerOpens(NEXT, 'rise') as { push: Record<string, unknown> }).push;
  const select = layerOpens(screen, 'select', true);
  assert.ok(select && 'push' in select, 'select mode took the screen’s entry over — one Back would close both');
  assert.equal(layerHolder((select as { push: Record<string, unknown> }).push), 'select');
  // Back from select lands on the screen's own entry: the screen stays, select mode leaves.
  assert.equal(layerPopCloses(screen, 'rise'), false, 'the screen closed on a Back that only left select mode');
  assert.equal(layerPopCloses(screen, 'select'), true);
  // Without `over` the swap rule is unchanged.
  assert.ok('replace' in (layerOpens(screen, 'next') ?? {}));
});

test('✋ select mode opens with `over`, and a pop on a layer’s own entry never closes it', () => {
  const hook = stripComments(readFileSync(join(process.cwd(), 'lib/use-back-closes.ts'), 'utf8'));
  assert.match(hook, /layerOpens\(st, id\.current, over\)/);
  assert.match(hook, /if \(!layerPopCloses\(window\.history\.state, id\.current, openLayers\)\) return;/);
  const sel = stripComments(readFileSync(join(process.cwd(), 'app/_components/memories/use-photo-select.ts'), 'utf8'));
  assert.match(sel, /useBackCloses\(on, leave, \{ over: true \}\)/);
});

test('after a jump to a part of the page (an entry with no state) every layer’s entry is still one Next knows', () => {
  // Next reloads the whole page on a step back to an entry with a state and no `__NA`.
  const sheet = layerOpens(null, 'layer-1') as { push: Record<string, unknown> };
  assert.deepEqual(sheet.push, { __NA: true, snLayer: 'layer-1' });
  const second = layerOpens(sheet.push, 'layer-2', true) as { push: Record<string, unknown> };
  assert.deepEqual(second.push, { __NA: true, snLayer: 'layer-2' });
  const swapped = layerOpens(sheet.push, 'layer-3') as { replace: Record<string, unknown> };
  assert.equal(swapped.replace.__NA, true);
  // An entry Next marked is handed on as it is, its tree with it.
  assert.equal(knownToNext(NEXT), NEXT);
});
