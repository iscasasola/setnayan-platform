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

const FIGS = JSON.parse(readFileSync(join(process.cwd(), 'public', 'seat-plan', 'carmina-figs.json'), 'utf8')) as Record<'female' | 'male', { hairCap: Record<string, { p: string; i: string; t?: string }>; prop: { top: number; chin: number; U: number; W: number; zc: number } }>;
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

/* The proportion rules, measured on the SHIPPED caps against the head's own landmarks (`prop`, measured by the bake):
   THIRDS — U = crown-to-chin / 3.5; the forehead shown (hairline → brow at 1.5 U) is the third's golden part, U/φ, so
   the hairline sits 0.882 U below the crown (a faceless head reads the full canon third as too tall); a fringe ends on
   its thirds line.
   GOLDEN RATIO — hair top to chin over the width at the temples (above the eye line) is φ for every cut worn down
   (not the sleek cut, worn flat, nor the tops worn over a fade, whose outline is the fade's). */
const PHI = (1 + Math.sqrt(5)) / 2;
const measure = (fig: 'female' | 'male', cap: string) => {
  const P = FIGS[fig].prop, b = Buffer.from(FIGS[fig].hairCap[cap]!.p, 'base64'), p = new Int16Array(b.buffer, b.byteOffset, b.length / 2);
  let top = -9, w = 0, front = 9;
  for (let i = 0; i < p.length; i += 3) {
    const x = p[i]! / 1e4, y = p[i + 1]! / 1e4, z = p[i + 2]! / 1e4;
    top = Math.max(top, y);
    if (y > P.top - 1.75 * P.U) w = Math.max(w, 2 * Math.abs(x));
    if (Math.abs(x) < 0.006 && z > P.zc + 0.05) front = Math.min(front, y);
  }
  return { ratio: (top - P.chin) / w, frontU: (P.top - front) / P.U };
};
const WORN_DOWN = { female: ['short', 'bob', 'long', 'shag', 'layers', 'crop'], male: ['short', 'bob', 'long', 'crop', 'flow', 'lcurt', 'lifted'] } as const;

test('golden ratio: every cut worn down makes a φ silhouette (hair top to chin over temple width)', () => {
  for (const fig of ['female', 'male'] as const)
    for (const cap of WORN_DOWN[fig]) {
      const { ratio } = measure(fig, cap);
      assert.ok(Math.abs(ratio - PHI) / PHI < 0.03, `${fig} · ${cap}: silhouette ${ratio.toFixed(3)}, φ is ${PHI.toFixed(3)}`);
    }
});

test('thirds: the forehead shown is U/φ (hairline 0.882 U below the crown); a fringe ends on its line', () => {
  for (const fig of ['female', 'male'] as const) {
    for (const cap of WORN_DOWN[fig]) {
      const { frontU } = measure(fig, cap);
      /* a ragged cut (wolf cut, layers, textured crop) hangs its edge a little lower at random */
      const tol = ['shag', 'layers', 'crop'].includes(cap) ? 0.3 : 0.12;
      assert.ok(Math.abs(frontU - (1.5 - 1 / PHI)) < tol, `${fig} · ${cap}: hairline ${frontU.toFixed(2)} U below the crown (0.882 U: the forehead is U/φ)`);
    }
    /* a blunt fringe to the brow line (1.5 U), a parted curtain at the forehead's golden point (0.5 + 0.618 U) */
    const blunt = measure(fig, 'blunt').frontU, curtain = measure(fig, 'curtain').frontU;
    assert.ok(Math.abs(blunt - 1.5) < 0.3, `${fig} · blunt fringe ends at ${blunt.toFixed(2)} U, the brow line is 1.5`);
    assert.ok(Math.abs(curtain - 1.118) < 0.3, `${fig} · curtain parts at ${curtain.toFixed(2)} U, the golden point is 1.12`);
  }
});
