/**
 * 🪑💇 The seat plan's hair (Carmina 3D room): every style a role can pick is drawn.
 *   1. each hair name in every role's list has a sculpted cut (`hair-sculpt.ts`), on the figure that wears it;
 *   2. each role's default hair (Philippine wedding guides: the entourage steps down from the bride) is in its own list;
 *   3. the men's modern cuts (owner's references, 3 Dec) carry their own fringe: worn with one, the bangs pick is "None"
 *      when read back, and the figure never wears a second fringe on top.
 * The proportion rules (φ, thirds, face clear, budgets) are measured on the sculpt itself: `hair-sculpt.test.ts`.
 * SABOTAGE (3 Dec): a SEAT_HAIRS name with no cut → RED; the second-fringe skip removed from `lookHair` → RED.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { SEAT_HAIRS, SEAT_HAIR_OWN_FRINGE, SEAT_LOOK_ROLES, SEAT_ROLES, SEAT_ROLE_HAIR, defaultSeatLook, hairSetOf, sanitizeSeatLook } from '@/lib/seat-plan-look';
import { HAIR_SCULPT_CUTS } from './hair-sculpt';
import { CARMINA_HAIR_STYLE_NAMES, lookHair, lookPieces } from './figs';

const marks = { female: { headXf: new THREE.Matrix4() }, male: { headXf: new THREE.Matrix4() } } as unknown as Parameters<typeof lookPieces>[1]['marks'];
const hairPieces = (role: (typeof SEAT_LOOK_ROLES)[number], hair: string, bangs: string) =>
  lookPieces({ ...defaultSeatLook(role), hair, bangs }, { marks }).filter(([g]) => g.startsWith('hair'));

test('every hair a role can pick is sculpted, on the figure that wears it, in its own finish', () => {
  for (const role of SEAT_LOOK_ROLES)
    for (const h of SEAT_HAIRS[hairSetOf(role)]) {
      assert.ok(CARMINA_HAIR_STYLE_NAMES.includes(h), `${h} has no cut`);
      assert.equal(HAIR_SCULPT_CUTS[h]!.fig, SEAT_ROLES[role].fig, `${role} · ${h}: sculpted on the other figure`);
      const ps = hairPieces(role, h, 'None');
      assert.deepEqual(ps.map(([g]) => g.split('|')[0]), ['hair', 'hairfade'], `${role} · ${h}: the sheets and the fade`);
      assert.equal(ps[0]![1], `hair:${HAIR_SCULPT_CUTS[h]!.finish}`);
    }
});

test("each role's default hair is in its own list", () => {
  for (const role of SEAT_LOOK_ROLES) {
    assert.ok((SEAT_HAIRS[hairSetOf(role)] as readonly string[]).includes(SEAT_ROLE_HAIR[role]), `${role}: ${SEAT_ROLE_HAIR[role]}`);
    assert.equal(defaultSeatLook(role).hair, SEAT_ROLE_HAIR[role]);
  }
});

test('a cut with its own fringe never wears a second one', () => {
  for (const h of SEAT_HAIR_OWN_FRINGE) {
    assert.ok((SEAT_HAIRS.m as readonly string[]).includes(h), `${h} is a men's cut`);
    const read = sanitizeSeatLook({ outfit: 'suit', hair: h, bangs: 'Textured fringe', picked: true }, 'guestm');
    assert.equal(read.bangs, 'None', `${h}: the bangs pick reads as None`);
    assert.equal(lookHair({ ...defaultSeatLook('guestm'), hair: h, bangs: 'Curtain fringe' }).bang, 'none', `${h}: no second fringe`);
  }
  assert.equal(lookHair({ ...defaultSeatLook('guestm'), hair: 'Short crop', bangs: 'Curtain fringe' }).bang, 'curtain', 'other cuts still wear the bangs pick');
  assert.ok(hairPieces('guestw', 'Long straight', 'Blunt bangs')[0]![0].includes('|blunt|'), 'the pick reaches the piece');
});
