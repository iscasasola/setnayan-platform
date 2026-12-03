/**
 * 🪑💇 The seat plan's hair (Carmina 3D room): every style a role can pick is drawn, from caps that are really baked.
 *   1. each hair name in every role's list has a shape, and every baked cap a shape names is in the figure file;
 *   2. each role's default hair (Philippine wedding guides: the entourage steps down from the bride) is in its own list;
 *   3. the men's modern cuts (owner's references, 3 Dec) carry their own fringe: worn with one, the bangs pick is "None"
 *      when read back, and the figure never wears a second fringe on top.
 * SABOTAGE (3 Dec): 'French crop' pointing at an unbaked cap → RED; the second-fringe skip removed → RED.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import { SEAT_HAIRS, SEAT_HAIR_OWN_FRINGE, SEAT_LOOK_ROLES, SEAT_ROLE_HAIR, defaultSeatLook, hairSetOf, sanitizeSeatLook } from '@/lib/seat-plan-look';
import { CARMINA_HAIR_STYLE_NAMES, lookPieces } from './figs';

const FIGS = JSON.parse(readFileSync(join(process.cwd(), 'public', 'seat-plan', 'carmina-figs.json'), 'utf8')) as Record<'female' | 'male', { hairCap: Record<string, { p: string; i: string; t?: string }> }>;
const marks = { female: { headXf: new THREE.Matrix4() }, male: { headXf: new THREE.Matrix4() } } as unknown as Parameters<typeof lookPieces>[1]['marks'];
const hairCaps = (role: (typeof SEAT_LOOK_ROLES)[number], hair: string, bangs: string) =>
  lookPieces({ ...defaultSeatLook(role), hair, bangs }, { marks }).filter(([, mk, , ]) => mk === 'hair' || mk === 'stubble').map(([g]) => g);

test('every hair a role can pick is drawn, from caps in the bake', () => {
  for (const set of Object.values(SEAT_HAIRS)) for (const h of set) assert.ok(CARMINA_HAIR_STYLE_NAMES.includes(h), `${h} has no shape`);
  for (const role of SEAT_LOOK_ROLES) {
    const fig = hairSetOf(role).startsWith('w') ? 'female' : 'male';
    for (const h of SEAT_HAIRS[hairSetOf(role)])
      for (const g of hairCaps(role, h, 'None')) if (g.startsWith('hcap.')) assert.ok(FIGS[fig].hairCap[g.split('.')[2]!], `${role} · ${h}: cap ${g} is not baked`);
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
    const fringes = hairCaps('guestm', h, 'Curtain fringe').filter((g) => /\.(fringe|curtain|liftfr|curt2|frfr)$/.test(g));
    assert.equal(fringes.length, 1, `${h}: exactly one fringe, got ${fringes.join(', ')}`);
  }
  assert.ok(hairCaps('guestm', 'Short crop', 'Curtain fringe').includes('hcap.male.curtain'), 'other cuts still wear the bangs pick');
});

test('every baked cap carries its tips, so its edge breaks into locks (and a fade is stubble, not locks)', () => {
  for (const fig of ['female', 'male'] as const)
    for (const [k, c] of Object.entries(FIGS[fig].hairCap)) {
      const verts = Buffer.from(c.p, 'base64').length / 6, tips = c.t ? Buffer.from(c.t, 'base64') : null;
      assert.ok(tips && tips.length === verts, `${fig} · ${k}: one tip per point (${tips?.length} for ${verts})`);
      assert.ok(tips.includes(255) && Math.min(...tips) <= 32, `${fig} · ${k}: runs from the roots (near 0) to the edge (255)`);
    }
  const fade = lookPieces({ ...defaultSeatLook('guestm'), hair: 'Undercut fade', bangs: 'None' }, { marks }).find(([g]) => g === 'hcap.male.fade');
  assert.equal(fade?.[1], 'stubble');
});
