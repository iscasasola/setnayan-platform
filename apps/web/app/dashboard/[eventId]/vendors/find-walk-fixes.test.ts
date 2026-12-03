/**
 * find-walk-fixes.test.ts — the faults the controller measured walking Find at
 * 375 px on 2026-10-08, held at the source.
 *
 *  1. A verb row drew two heights: "Pay" (a link) 40 px beside "Your record"
 *     (a button) 44 px. `globals.css` floors every <button> at 44 px; the
 *     button rule is a 40 px pill whatever the element.
 *  2. A row's label showed between the app's top bar and the pinned date line
 *     while the bar slid back in. The bar, the pinned block and the pinned
 *     category head move the same distance at the same instant — so they must
 *     move for the same time on the same curve, with no reduced-motion
 *     exception the bar does not have.
 *  3. "More to compare" is not drawn for a booked category — the prototype's
 *     `bookedIn(k) ? '' : …` — which instead carries "Add your own" at its foot.
 *
 * Owner 3 Dec: retire the old bench. Faults 1 and 3 and the pinned category head of 2 lived only in the deleted
 * `shortlist-categories.tsx` (its CSS and its category rows) — retired with it. The pinned block still travels with the
 * top bar, so that half of 2 is kept.
 *
 * Measured in a browser on `/dev/suppliers-lab` (the numbers are in the PR
 * body); these keep the cause from coming back.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';

const HERE = dirname(fileURLToPath(import.meta.url));
const WEB = join(HERE, '..', '..', '..', '..');
const read = (...p: string[]) => readFileSync(join(...p), 'utf8');
const SHELL = stripComments(read(HERE, '_components', 'services-takeover.tsx'));
const GLOBALS = read(WEB, 'app', 'globals.css');
const FRONT_DOOR = read(WEB, 'app', '_components', 'frontdoor', 'front-door.css');

/** `0.3s` / `.3s` / `300ms` → milliseconds. */
function ms(v: string): number {
  const m = /^(\d*\.?\d+)(ms|s)$/.exec(v.trim());
  assert.ok(m, `not a duration: ${v}`);
  return Number(m![1]) * (m![2] === 's' ? 1000 : 1);
}

/** The `<duration> <curve>` of one property inside a `transition:` value. */
function motionOf(transition: string, property: string): { ms: number; curve: string } {
  const part = transition
    .split(',')
    .map((p) => p.trim())
    .find((p) => p.split(/\s+/)[0] === property);
  assert.ok(part, `no transition on ${property} in "${transition}"`);
  const [, duration, ...curve] = part!.split(/\s+/);
  return { ms: ms(duration!), curve: curve.join(' ') };
}

test('2 · the pinned block travels WITH the top bar', () => {
  // The bar: `.fd-topwrap`, the app variant.
  const bar = /\.fd\[data-chrome='app'\] \.fd-topwrap \{[^}]*?transition:\s*([^;]+);/.exec(FRONT_DOOR)?.[1];
  assert.ok(bar, "the app top bar's transition moved — re-anchor on .fd-topwrap");
  // 🫳 18 Nov 2026 (motion standard § 5 #37 Tuck): the bar no longer carries numbers of its own — it reads the ONE pair
  // `--sn-tuck-dur` / `--sn-tuck-ease` (back: Quick on Settle; away, under `html[data-tuck]`: Move on the Spring), and
  // "moves as one" now means every follower reads that same pair.
  const PAIR = 'var(--sn-tuck-dur) var(--sn-tuck-ease)';
  const paceOf = (transition: string, property: string) => {
    const part = transition.split(/,(?![^()]*\))/).map((x) => x.trim()).find((x) => x.split(/\s+/)[0] === property);
    assert.ok(part, `no transition on ${property} in "${transition}"`);
    return part!.split(/\s+/).slice(1).join(' ');
  };
  const barMotion = paceOf(bar!, 'transform');
  assert.equal(barMotion, PAIR, 'the top bar keeps a speed of its own — the pinned parts cannot follow it');
  assert.match(GLOBALS, /:root \{[^}]*--sn-tuck-dur: var\(--sn-m-quick\);\s*--sn-tuck-ease: var\(--sn-m-settle\);/);
  assert.match(GLOBALS, /html\[data-tuck\] \{\s*--sn-tuck-dur: var\(--sn-m-move\);\s*--sn-tuck-ease: var\(--sn-m-spring\);/);
  // It slides for everybody: no reduced-motion rule stops it.
  assert.doesNotMatch(
    FRONT_DOOR,
    /prefers-reduced-motion[^}]*\{[^}]*\.fd-topwrap/,
    'the bar now stands still under reduced motion — the block and the head must do the same',
  );

  // The pinned block (date · place, Find · Build · Booked).
  const block = /\[data-suppliers-stick\]\{transition:([^}]+)\}/.exec(SHELL)?.[1];
  assert.ok(block, 'the pinned block has no transition of its own — it will jump while the bar slides');
  assert.equal(paceOf(block!, 'top'), barMotion, 'the pinned block and the bar no longer move as one');
  const cls = /<div\s+ref=\{stickRef\}\s+data-suppliers-stick=""\s+className="([^"]*)"/.exec(SHELL)?.[1] ?? '';
  assert.ok(cls, 'the pinned block is gone — re-anchor on data-suppliers-stick');
  assert.doesNotMatch(cls, /(^| )(ease-\S+|duration-\S+|transition\S*)( |$)/, "a Tailwind curve on the block is not the bar's curve");
  assert.doesNotMatch(cls, /motion-reduce:transition-none/, 'the block stands still under reduced motion while the bar slides');

});
