/**
 * 📱 THE COUPLE'S SCREENS AT 360 px (couple walk, 24 Dec 2026). Each line was seen broken on that phone width: an empty
 * round button, a word outside its switch, a label cut by its own pill, a Venue pill over the word "Venue", a date
 * running into the next column, a button with no reason, a card with no name. And the codes a couple was shown.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FORM_PILL_WIDTH } from '../app/_components/form-row';
import { compareColumnOf } from './category-compare';
import { stripComments } from './strip-comments';
import { starterDraftHint } from './seat-plan-details';

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
const EV = 'app/dashboard/[eventId]';

test('1 · a resting search shows its magnifier, whatever the width', () => {
  assert.match(read('components/thumb-row.module.css'), /\.row\[data-search-force='rest'\] > \[data-thumb-seat='field'\]:has\(input\[type='search'\]\) > \.glyph \{ display: block; \}/);
});

test('2 · the seat plan at 360: the switch, the start buttons, one warning', () => {
  assert.match(read(`${EV}/seating/_components/seat-plan-steps.tsx`), /max-\[380px\]:\[&_button\]:px-1/);
  const start = read(`${EV}/seating/_components/seat-floor-start.tsx`);
  assert.match(start, /className="flex flex-wrap gap-2"/);
  assert.match(start, /\{seatOff \? \(\s*<p className="text-xs text-ink\/70" data-floor-start-note=""/, 'an off button says why');
  assert.match(read(`${EV}/seating/_components/seating-editor.tsx`), /if \(seatShortfall > 0 && tables\.length > 0\)/);
});

test('3 · with only the two hosts on the list, the reason is not "add guests" under "2 guests to seat"', () => {
  const couple = new Set(['bride', 'groom']);
  const two = [{ rsvp_status: 'attending', role: 'bride', seated_table_id: null }, { rsvp_status: 'attending', role: 'groom', seated_table_id: null }];
  assert.match(starterDraftHint({ guests: two, coupleRoles: couple }).hint, /everyone but the hosts/);
  assert.equal(starterDraftHint({ guests: [], coupleRoles: couple }).hint, 'Add guests first');
});

test('4 · a pill of its own width leaves its row’s name some room', () => {
  // `!`: the pill's own button says `max-w-full`, which won.
  assert.match(FORM_PILL_WIDTH.auto, /!max-w-\[72%\]/);
});

test('5 · a gallery card’s button goes under its words on a phone', () => {
  assert.match(read(`${EV}/galleries/page.tsx`), /basis-full items-start gap-3 sm:basis-auto/);
});

test('6 · an unnamed +1 is named by who brings them on the invitation page', () => {
  const src = read(`${EV}/invitation/page.tsx`);
  assert.match(src, /plusOneOfWords\(g, host/);
  assert.doesNotMatch(src.slice(src.indexOf('{guests.map((guest) => {')), /\{guestDisplayName\(guest\)\}/);
});

test('7 · no code or lab word on a couple’s page', () => {
  const said: [string, RegExp][] = [
    ['event-qr/page.tsx', /Token prefix|device slots/],
    ['live/page.tsx', /Projector URL|≤|kill any/],
    ['documents/page.tsx', /paperwork rows|seeds your|YOUR PLAN section on Today|auto-issue/],
    ['paperwork/page.tsx', /Anchored to|document rows/],
    ['disputes/page.tsx', /Existing flags`|'Existing flags'|goes\s+sideways/],
  ];
  for (const [f, bad] of said) assert.doesNotMatch(stripComments(read(`${EV}/${f}`)), bad, f);
});

test('8 · at 1440: a supplier waiting for a chapter keeps its name, and the home facts are whole', () => {
  assert.match(read(`${EV}/schedule/_components/schedule-people.tsx`), /flex-wrap[^"]*">\s*<Face name=\{s\.name\} dashed \/>/);
  assert.match(read(`${EV}/_components/today-website.css`), /grid-template-columns: minmax\(0, 1fr\) minmax\(0, 1fr\); \/\* 3 : 2 cut/);
});

test('9 · Compare: the presses stay in their column, and "Open chat" opens the chat', () => {
  assert.match(read(`${EV}/vendors/_components/category-compare.tsx`), /flex flex-col items-start gap-1 border-t border-ink\/10 pt-2 sm:flex-row/);
  const booked = { vendorId: 'v1', name: 'Shop', photoUrl: null, state: 'booked', threadId: 't1', href: '/pay', chatHref: '/chat', marketplaceVendorId: 'm1', planGroupId: null } as unknown as Parameters<typeof compareColumnOf>[0];
  assert.deepEqual(compareColumnOf(booked, null, {}, 0).action, { kind: 'chat', href: '/chat' });
});
