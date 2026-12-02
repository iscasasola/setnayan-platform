import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { stripComments } from '@/lib/strip-comments';

/**
 * one-event-card-everywhere.test.ts
 *
 * ⚖ OWNER RULING 2026-08-23: one event card on phone and laptop. The board used
 * to render every shelf TWICE — a phone composition under `sm:hidden` (a
 * full-width dark hero for the first event, two-up chips for the rest) and a
 * glass-card grid under `hidden sm:grid`.
 *
 * This replaced two OWNER-APPROVED compositions, which is why it is an owner
 * decision and not an engineering one, and why this file exists: to make a
 * silent drift back to two compositions impossible, and to prove the collapse
 * took nothing with it.
 *
 * 🛡 Every assertion mutation-checked BY OCCURRENCE COUNT.
 */

/*
 * ⚖ RE-AIMED 2 Dec 2026 (simpler My Home, drawing `prototypes/my_home_simpler_2026-12-02/`). The board and its glass
 * card are retired ("the big photo cards: all but the soonest become rows"). The 23 Aug ruling — ONE composition at
 * every width, never a phone copy and a laptop copy — is kept on the Yours list: one row component, one photo, both
 * drawn the same at every width (the laptop draws the list as the 720 px column, frame 9). The checks below hold that
 * on Home and on the Yours view; the grid / glass-card / New-event-tile checks went with the board.
 */
const HERE = dirname(fileURLToPath(import.meta.url));
const src = () => stripComments(readFileSync(join(HERE, '..', '..', '(hub)', 'dashboard', 'page.tsx'), 'utf8'));
const view = () => stripComments(readFileSync(join(HERE, '_components', 'unihome.tsx'), 'utf8'));
const list = () => stripComments(readFileSync(join(HERE, '_components', 'yours-list.tsx'), 'utf8'));
const count = (s: string, re: RegExp) => (s.match(re) ?? []).length;

test('no shelf hides a composition at a breakpoint any more', () => {
  for (const [name, s] of [['page.tsx', src()], ['unihome.tsx', view()], ['yours-list.tsx', list()]] as const) {
    assert.equal(count(s, /sm:hidden/g), 0, `${name}: a phone-only composition is back`);
    assert.equal(count(s, /hidden (gap-3 )?sm:(grid|flex|block)/g), 0, `${name}: a desktop-only composition is back`);
  }
});

test('the one list draws ONE row component and ONE photo', () => {
  const v = view();
  assert.equal(count(v, /<EventRow\b/g), 1, 'a second row composition is mounted');
  assert.equal(count(v, /<Hero\b/g), 1, 'a second photo composition is mounted');
  assert.equal(count(v, /^function \w*(Row|Card|Hero)\b/gm) >= 2, true, 'anti-vacuity: the row and the photo are gone');
  assert.ok(!/function GlassEventCard\b|<GlassEventCard\s|<CollectionGrid\b/.test(src() + v), 'the board’s card or grid is back on Home');
});

test('the phone-only cards are deleted, not merely unmounted', () => {
  const s = src() + view();
  for (const name of ['MobileEventHero', 'MobileEventChip']) {
    assert.ok(
      !new RegExp(`function ${name}\\b|<${name}\\s`).test(s),
      `${name} is back. Dead code that looks like a shipped card is what made ` +
        'a guard pass on an unmounted component twice in this file already.',
    );
  }
});

test('nothing was lost in the collapse — the row carries every signal', () => {
  const v = view();
  const start = v.indexOf('function EventRow(');
  const end = v.indexOf('\nfunction ', start + 1);
  assert.ok(start >= 0 && end > start, 'EventRow is gone from the Yours view');
  const body = v.slice(start, end);
  assert.match(body, /You help|You’re invited/, 'the stance');
  assert.match(body, /<NeedWords n=\{card\.needYou\} \/>/, 'the count');
  assert.match(body, /data-yours-static-row=""/, 'a row with nowhere to go is drawn as a fact, not a door');
});

test('"Create an event" is offered once, not twice', () => {
  assert.equal(count(view(), /label="Create an event"/g), 1);
  assert.equal(count(src(), /<NewEventCard\b/g), 0, 'the retired "New event" tile came back');
});

test('the popover anchor alternation went with the two-up grid', () => {
  // A fixed 280px popover hung off the right of a LEFT-column chip landed
  // offscreen, so the chips alternated. At one column a card is full width and
  // the default right anchor has room — the alternation is not needed, and a
  // leftover `align` would be dead configuration nobody could explain.
  assert.equal(count(src() + view(), /align=\{i % 2 === 0 \? 'left' : 'right'\}/g), 0);
});
