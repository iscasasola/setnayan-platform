/**
 * 🔗 LIVE FAULT, 30 Nov 2026 (build 1f7be94, owner: "the browser cannot jump to dashboard?"): Home → tap the event
 * card → the menu sheet → "Open Dashboard". The sheet closed, the RSC fetch came back 200, the address never moved.
 *
 * The row is a `<Link>` whose onClick closes the sheet. The sheet holds the phone's Back through `useBackCloses`, and
 * its clean-up stepped back through its own history entry one tick later, while the bar-set slide had put
 * `router.push` inside a View Transition a frame later still. The Back's popstate RESTORE cancelled the push.
 *
 * The rule now: a layer that closes because a link press is leaving the page drops its mark and never steps back.
 * Held here as the rule, then as the race itself on a model of the history stack.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { layerCloseStep, layerOpens, pressLeavesPage } from './use-back-closes';

const HOME = 'https://setnayan.com/dashboard?hub=1';
const plain = { button: 0 };

test('a press on a link to another page is leaving; a hash, a new tab, a download or a modified press is not', () => {
  assert.equal(pressLeavesPage({ href: '/dashboard/c30d4501' }, { href: HOME }, plain), true);
  assert.equal(pressLeavesPage({ href: 'https://setnayan.com/ana-ben' }, { href: HOME }, plain), true, 'a whole-page <a>');
  assert.equal(pressLeavesPage({ href: '/dashboard?hub=1#top' }, { href: HOME }, plain), false);
  assert.equal(pressLeavesPage({ href: '/dashboard/x', target: '_blank' }, { href: HOME }, plain), false);
  assert.equal(pressLeavesPage({ href: '/dashboard/x', download: true }, { href: HOME }, plain), false);
  assert.equal(pressLeavesPage({ href: '/dashboard/x' }, { href: HOME }, { button: 0, meta: true }), false);
  assert.equal(pressLeavesPage({ href: '/dashboard/x' }, { href: HOME }, { button: 1 }), false);
  assert.equal(pressLeavesPage({ href: 'mailto:a@b.c' }, { href: HOME }, plain), false);
});

test('a layer closed by a link press drops its mark; closed any other way it steps back; not its entry, nothing', () => {
  const marked = { __NA: true, snLayer: 'layer-1' };
  assert.equal(layerCloseStep(marked, 'layer-1', true), 'strip');
  assert.equal(layerCloseStep(marked, 'layer-1', false), 'back');
  assert.equal(layerCloseStep({ __NA: true }, 'layer-1', true), null);
  assert.equal(layerCloseStep(marked, 'layer-2', false), null);
});

/**
 * The race, on a model of the browser's history: a step-back queues a popstate, and when it arrives it is a RESTORE
 * that cancels any navigation still in flight (Next's router). The slide's `router.push` lands a frame after the
 * sheet's clean-up. The press must end on the dashboard.
 */
test('the race: Open Dashboard from the card sheet ends on the dashboard', () => {
  const stack: { url: string; state: Record<string, unknown> }[] = [{ url: HOME, state: { __NA: true } }];
  let at = 0;
  let inFlight: string | null = null;
  let restoreQueued = false;

  // The sheet opens: it pushes its own same-address entry.
  const open = layerOpens(stack[at]!.state, 'layer-1');
  assert.ok(open && 'push' in open);
  stack.push({ url: HOME, state: open.push });
  at = 1;

  // The tap: the press is leaving the page; the row's onClick closes the sheet.
  const leaving = pressLeavesPage({ href: '/dashboard/c30d4501' }, { href: HOME }, plain);

  // t = 0 ms · the sheet's deferred clean-up.
  const step = layerCloseStep(stack[at]!.state, 'layer-1', leaving);
  if (step === 'back') restoreQueued = true;
  else if (step === 'strip') {
    const { snLayer: _m, ...rest } = stack[at]!.state;
    stack[at] = { url: stack[at]!.url, state: rest };
  }

  // t ≈ 16 ms · the slide's View Transition callback starts the navigation.
  inFlight = 'https://setnayan.com/dashboard/c30d4501';

  // The queued Back arrives: a restore, which cancels the push in flight.
  if (restoreQueued) {
    at -= 1;
    inFlight = null;
  }

  // The RSC answer arrives: whatever is still in flight commits as a push.
  if (inFlight) {
    stack.splice(at + 1);
    stack.push({ url: inFlight, state: { __NA: true } });
    at = stack.length - 1;
  }

  assert.equal(stack[at]!.url, 'https://setnayan.com/dashboard/c30d4501', 'the tap closed the sheet and stayed on Home');
  // Back from the dashboard returns to Home, with no layer mark left behind to close anything.
  assert.equal(stack[at - 1]!.url, HOME);
  assert.equal(stack[at - 1]!.state.snLayer, undefined);
});
