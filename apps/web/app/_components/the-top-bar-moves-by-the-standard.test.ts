/**
 * the-top-bar-moves-by-the-standard.test.ts — THE BELL AND THE ACCOUNT MENU MOVE BY THE ONE TIMING TABLE, AND NOTHING
 * IN THE TOP BAR LOOPS (consolidation Phase 5, 8 Dec 2026; specs `prototypes/house_templates_2026-12-06/template-host.html`:
 * the top bar is "Where you are ▾ · bell · account", drawn still — the board's one loop is the skeleton's sheen;
 * MOTION_STANDARD_2026-11-18.md § 0 / § 2: five speeds + one loop, two easings, transform and opacity only).
 *
 *   1. The unread badge is a number, not an alarm: no endless pulse, no gold ring (it animated box-shadow, a paint, on
 *      every host page, forever). The `pulse` prop is gone, so no bar can switch it back on.
 *   2. The bell's pop-over and the account menu (its panel and its side drawer) open in Move on Settle — the table's
 *      tokens, never a typed `0.3s ease`.
 *   3. Reduced motion: the global freeze in globals.css stops them (`@media (prefers-reduced-motion: reduce)`).
 *
 * 🛡 Mutation-checked (2026-12-08), each seen RED, then restored: `pulse` put back on the (hub) bell (1); the bell's
 * pop-over back on `sn-bell-in 0.3s ease` (2); the drawer back on `0.3s ease` (2).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

const WEB = join(__dirname, '..', '..');
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));
const BELL = 'app/_components/unread-bell-badge.tsx';
const ACCOUNT = 'app/_components/account-switcher/account-switcher.tsx';
const OPEN = /animation: '(sn-[\w-]+) var\(--sn-m-move\) var\(--sn-m-settle\)'/g;

test('1 · the unread badge never loops — no pulse, no ring, and no prop to turn them back on', () => {
  const bell = read(BELL);
  assert.doesNotMatch(bell, /\binfinite\b/, 'the bell loops');
  assert.doesNotMatch(bell, /sn-pulse|sn-ring\b/, 'the badge pulses or rings again');
  assert.doesNotMatch(bell, /\bpulse\??:/, 'UnreadBellBadge takes a pulse prop again');
  for (const layout of ['app/(hub)/layout.tsx', 'app/admin/layout.tsx', 'app/_components/frontdoor/signed-in-cluster.tsx']) {
    const src = read(layout);
    const at = src.indexOf('<UnreadBellBadge');
    if (at < 0) continue;
    assert.doesNotMatch(src.slice(at, src.indexOf('/>', at)), /\bpulse\b/, `${layout}: the bell is asked to pulse`);
  }
  // The ring's keyframes (a box-shadow, a paint every frame) are gone with it.
  assert.doesNotMatch(read('app/globals.css'), /@keyframes sn-ring\s*\{/, 'the badge ring’s keyframes are back');
});

test('2 · the bell’s pop-over and the account menu open in Move on Settle — the table’s tokens, no typed speed', () => {
  const bell = read(BELL);
  assert.deepEqual([...bell.matchAll(OPEN)].map((m) => m[1]), ['sn-bell-in'], 'the bell’s pop-over keeps a speed of its own');
  const account = read(ACCOUNT);
  assert.deepEqual([...account.matchAll(OPEN)].map((m) => m[1]), ['sn-switcher-in', 'sn-switcher-drawer-in'], 'the account menu keeps a speed of its own');
  let props = 0;
  for (const [f, src] of [[BELL, bell], [ACCOUNT, account]] as const) {
    assert.doesNotMatch(src, /animation: '[^']*\d(?:\.\d+)?m?s\b/, `${f}: a typed animation speed`);
    // Transform and opacity only: every keyframe the two draw moves nothing else.
    for (const k of src.matchAll(/@keyframes [\w-]+\s*\{([\s\S]*?)\}\s*\}/g)) {
      for (const prop of k[1]!.matchAll(/([a-z-]+)\s*:/g)) {
        props++;
        assert.ok(['transform', 'opacity'].includes(prop[1]!), `${f}: a keyframe animates ${prop[1]}`);
      }
    }
  }
  assert.ok(props >= 8, `anti-vacuity: only ${props} keyframe properties were read`);
});

test('3 · reduced motion stops them: the global freeze is still in the base layer', () => {
  const css = read('app/globals.css');
  const at = css.indexOf('@media (prefers-reduced-motion: reduce)');
  assert.ok(at > 0, 'the global reduced-motion block is gone');
  assert.match(css.slice(at, at + 1500), /animation-duration:\s*0\.001ms\s*!important/, 'reduced motion no longer freezes animations');
});
