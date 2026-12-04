/**
 * seat-plan-look.test.ts — the Carmina 3D room's guest looks are the approved drawing's (v8, 3 Dec), and a guest is
 * never drawn empty.
 *
 * Each claim is a property: every outfit a role offers is a mesh in the baked file; the counts are the ruling's
 * (women 7 · men 8 adult styles across the roles' lists, children 5 each, guests 10); bangs are a separate pick with
 * the owner's three each; a dress code narrows and never empties; a stored look that names something unknown reads as
 * the default's part, never blank.
 * SABOTAGES (2026-12-03, each run → red → restored): `girl_ball` renamed in SEAT_ROLES → RED (not in the bake) ·
 * 'Blunt bangs' dropped from SEAT_BANGS.w → RED · `allowedOutfits` returning `[]` for an unknown kind → RED ·
 * `sanitizeSeatLook` keeping an unknown outfit key → RED.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  SEAT_LOOK_ROLES,
  SEAT_ROLES,
  SEAT_HAIRS,
  SEAT_ROLE_HAIR,
  SEAT_BANGS,
  SEAT_COLOUR_NAME,
  allowedOutfits,
  coloursFor,
  defaultSeatLook,
  isBlackCloth,
  hairSetOf,
  sanitizeSeatLook,
  seatLookRoleOf,
  seatLookWords,
  type SeatDressCode,
} from './seat-plan-look';

const HERE = dirname(fileURLToPath(import.meta.url));
const FIGS = JSON.parse(readFileSync(join(HERE, '..', 'public', 'seat-plan', 'carmina-figs.json'), 'utf8')) as Record<
  'female' | 'male',
  { outfits: Record<string, unknown>; hairCap: Record<string, unknown> }
>;

test('every outfit a role offers is a baked mesh on that role’s body', () => {
  for (const role of SEAT_LOOK_ROLES) {
    const r = SEAT_ROLES[role];
    for (const o of r.outfits) assert.ok(FIGS[r.fig].outfits[o.key], `${role}: ${o.key} is not in the bake`);
  }
});

test('the counts are the ruling’s: children 5 each, guests 10, the wedding party 5', () => {
  assert.equal(SEAT_ROLES.flowergirl.outfits.length, 5);
  assert.equal(SEAT_ROLES.ringbearer.outfits.length, 5);
  assert.equal(SEAT_ROLES.guestw.outfits.length, 10);
  assert.equal(SEAT_ROLES.guestm.outfits.length, 10);
  for (const r of ['bride', 'groom', 'ninang', 'ninong', 'bridesmaid', 'groomsman'] as const) assert.equal(SEAT_ROLES[r].outfits.length, 5, r);
  for (const role of SEAT_LOOK_ROLES) for (const o of SEAT_ROLES[role].outfits) for (const c of o.colours) assert.ok(SEAT_COLOUR_NAME[c], `${c} has no name`);
});

test('bangs are their own pick, as v8 names them, and each wears a baked cap', () => {
  assert.deepEqual(SEAT_BANGS.w.map(([n]) => n), ['None', 'Curtain bangs', 'Blunt bangs']);
  assert.deepEqual(SEAT_BANGS.m.map(([n]) => n), ['None', 'Textured fringe', 'Curtain fringe']);
  for (const [fig, set] of [['female', SEAT_BANGS.w], ['male', SEAT_BANGS.m]] as const)
    for (const [, cap] of set) if (cap) assert.ok(FIGS[fig].hairCap[cap], `${fig} bangs cap ${cap} missing`);
  for (const cut of ['Sleek low bun', 'Long layers', 'Wolf cut']) assert.ok((SEAT_HAIRS.w as readonly string[]).includes(cut), cut);
  for (const cut of ['Textured crop', 'Undercut fade', 'Side part', 'Man bun']) assert.ok((SEAT_HAIRS.m as readonly string[]).includes(cut), cut);
});

test('a dress code narrows the outfits, puts its design first, and never empties the list', () => {
  assert.deepEqual(allowedOutfits('guestm', { style: 'barong_tagalog', colours: null }).map((o) => o.kind), ['barong', 'barong', 'barong', 'barong']);
  assert.equal(allowedOutfits('bride', { style: 'mermaid', colours: null })[0]!.key, 'mermaid');
  assert.deepEqual(allowedOutfits('guestw', { style: 'long_gown', colours: null, designs: ['halter', 'cowl'] }).map((o) => o.key), ['halter', 'cowl']);
  assert.equal(allowedOutfits('guestw', { style: 'priest', colours: null }).length, 10, 'an unknown Wear keeps them all');
  assert.equal(allowedOutfits('flowergirl', { style: 'long_gown', colours: null }).length, 5, 'a child is never narrowed by an adult Wear');
  assert.deepEqual(coloursFor(SEAT_ROLES.guestw.outfits[0]!, { style: 'long_gown', colours: ['#aabbcc', 'nope'] }), ['#AABBCC']);
});

test('an unpicked guest wears their role default; a stored look never draws blank', () => {
  const d = defaultSeatLook('ninong');
  assert.equal(d.outfit, 'barong');
  assert.equal(d.skin, null, 'the plain mannequin until they pick');
  assert.equal(d.picked, false);
  assert.equal(seatLookWords(d), 'Not chosen yet');
  const bad = sanitizeSeatLook({ outfit: 'gone', colour: '#000001', skin: { u: 'Teal', d: 3 }, hair: 'Mohawk', bangs: 'Huge', picked: true }, 'guestw');
  assert.equal(bad.outfit, 'cowl');
  assert.equal(bad.colour, SEAT_ROLES.guestw.outfits[0]!.colours[0]);
  assert.equal(bad.skin, null);
  assert.equal(bad.hair, SEAT_ROLE_HAIR.guestw, 'an unknown hair reads as the role default');
  assert.equal(bad.bangs, 'None');
  const good = sanitizeSeatLook({ outfit: 'halter', colour: '#7a2e3a', skin: { u: 'Olive', d: 4 }, hair: 'Wolf cut', bangs: 'Curtain bangs', picked: true }, 'guestw');
  assert.deepEqual(good, { role: 'guestw', outfit: 'halter', colour: '#7A2E3A', skin: { u: 'Olive', d: 4 }, hair: 'Wolf cut', bangs: 'Curtain bangs', picked: true });
  assert.equal(seatLookWords(good), 'Halter chiffon · Burgundy');
});

test('the seat role follows the dress-code pick, and a man in a woman’s role sits as a man', () => {
  assert.equal(seatLookRoleOf({ role: 'mother', who: 'f' }), 'ninang');
  assert.equal(seatLookRoleOf({ role: 'best_man', who: 'm' }), 'groomsman');
  assert.equal(seatLookRoleOf({ role: 'bridesmaid', who: 'm' }), 'guestm');
  assert.equal(seatLookRoleOf({ role: null, who: 'girl' }), 'flowergirl');
  assert.equal(seatLookRoleOf(null, 'suit'), 'guestm');
});

test('🖤 a guest is never pre-picked in black (owner, 4 Dec 2026: "Keep it, not the default") — but may still pick it', () => {
  assert.ok(isBlackCloth('#1D1D1F') && isBlackCloth('#000000'), 'black is not read as black');
  assert.ok(!isBlackCloth('#3B3A3A') && !isBlackCloth('#1E2638'), 'charcoal or midnight is read as black');
  const BLACK_FIRST: SeatDressCode = { style: 'long_gown', colours: ['#000000', '#7A2E3A'] };
  for (const role of ['guestw', 'guestm'] as const) {
    for (const code of [null, BLACK_FIRST, { style: 'long_gown', colours: ['#1D1D1F', '#2F6B57'] }] as const) {
      const d = defaultSeatLook(role, code);
      assert.ok(!isBlackCloth(d.colour), `${role} starts in black (${d.colour})`);
      assert.ok(!isBlackCloth(sanitizeSeatLook({ colour: 'nope' }, role, code).colour), `${role}'s fallback is black`);
    }
  }
  // Black stays a choice: the guest palette's Black, on outfits that wear the palette (a barong keeps its piña colours).
  for (const [role, outfit] of [['guestw', 'cowl'], ['guestm', 'suit']] as const) {
    assert.equal(sanitizeSeatLook({ outfit, colour: '#1D1D1F' }, role, null).colour, '#1D1D1F', `${role} can no longer pick black`);
  }
  assert.equal(defaultSeatLook('guestw', { style: 'long_gown', colours: ['#000000'] }).colour, '#000000', 'black-only is left with no colour');
});
