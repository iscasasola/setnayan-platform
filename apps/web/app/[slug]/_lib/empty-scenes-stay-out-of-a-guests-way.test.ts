/**
 * 🫥 AN EMPTY SECTION IS LEFT OUT FOR GUESTS, KEPT IN THE MAKER (owner 2026-09-26).
 *
 * cale-ice's live invitation printed "Your hosts haven't shared the dress code
 * yet" and "will share their photo guidance closer to the wedding" to every
 * guest. Guests now see nothing for a section with nothing in it; the couple's
 * Maker canvas still shows the placeholder so they know what to fill. The
 * INC / Muslim modest-dress guidance is real guidance and still shows.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

// The components compile with the classic JSX runtime under tsx: React must be global.
(globalThis as { React?: unknown }).React = React;
const { createElement } = React;
const { PhotoMomentsWidget } = require('../_components/photo-moments-widget') as typeof import('../_components/photo-moments-widget');
const { DressCodeWidget } = require('../_components/dress-code-widget') as typeof import('../_components/dress-code-widget');

const words = { eventWord: 'wedding', solemn: false, twoPeople: true } as never;
const render = (el: unknown) => renderToStaticMarkup(el as never);

test('photo moments: empty → nothing for a guest, the placeholder in the Maker', () => {
  assert.equal(render(createElement(PhotoMomentsWidget, { config: null, words, hideWhenEmpty: true })), '');
  assert.match(render(createElement(PhotoMomentsWidget, { config: null, words })), /photo guidance/);
});

test('dress code: nothing authored → nothing for a guest, the placeholder in the Maker', () => {
  assert.equal(render(createElement(DressCodeWidget, { config: null, words, hideWhenEmpty: true })), '');
  assert.match(render(createElement(DressCodeWidget, { config: null, words })), /dress code yet/);
});

test('dress code: INC and Muslim modest-dress guidance still shows to guests', () => {
  assert.match(render(createElement(DressCodeWidget, { config: null, words, ceremonyType: 'inc', hideWhenEmpty: true })), /Modest/);
  assert.notEqual(render(createElement(DressCodeWidget, { config: null, words, ceremonyType: 'muslim', hideWhenEmpty: true })), '');
});

test('both doors pass the guest view, and only the Maker canvas keeps the placeholders', () => {
  const body = readFileSync(join(__dirname, '..', '_components', 'site-body.tsx'), 'utf8');
  const passes = body.match(/guestView=\{!isMakerCanvas\}/g) ?? [];
  // Each door passes it three times: its Details scenes, its Reminders on the
  // Invitation's Welcome page (owner 2026-09-30 — `lib/invitation-welcome.ts`),
  // and its Reminders on the Day's Welcome (📱 "THE DAY'S MENU HAS FIVE",
  // `welcomePartsOnTheDay`). No other value is ever passed.
  assert.equal(passes.length, 6, `the guest door and the stranger door both pass it, Details and both Welcomes (found ${passes.length})`);
  assert.equal((body.match(/guestView=\{/g) ?? []).length, passes.length, 'every scene the page draws is told whether a guest is looking');
  for (const door of ['hideable-widget-render.tsx', 'public-hideable-widget.tsx']) {
    const src = readFileSync(join(__dirname, '..', '_components', door), 'utf8');
    assert.equal((src.match(/hideWhenEmpty=\{guestView\}/g) ?? []).length, 2, `${door}: dress code + photo moments`);
  }
});

// L1 (walk #8925, 9 Dec): the day's "What to wear" door pointed at #site-dress-code
// while the guide drew nothing, so the door landed nowhere. The door now asks the
// same question the guide does, and every branch that draws carries the anchor.
const { dressCodeGuideDraws, DRESS_CODE_ANCHOR } = require('../_components/dress-code-widget') as typeof import('../_components/dress-code-widget');

test('L1: the "What to wear" door shows only when the guide draws, and lands on its anchor', () => {
  const none = { config: null, rolePalette: null, ceremonyType: null, roleNames: undefined } as never;
  assert.equal(dressCodeGuideDraws(none), false);
  assert.equal(dressCodeGuideDraws({ ...(none as object), ceremonyType: 'inc' } as never), true);
  assert.equal(dressCodeGuideDraws({ ...(none as object), config: { title: 'Filipiniana' } } as never), true);

  const anchor = new RegExp(`id="${DRESS_CODE_ANCHOR}"`);
  assert.match(render(createElement(DressCodeWidget, { config: { title: 'Filipiniana' } as never, words, hideWhenEmpty: true })), anchor);
  assert.match(render(createElement(DressCodeWidget, { config: null, words, ceremonyType: 'inc', hideWhenEmpty: true })), anchor);

  const body = readFileSync(join(__dirname, '../_components/site-body.tsx'), 'utf8');
  assert.match(body, /wear: dayTemplate && dayDressDoor \?/);
});
