/**
 * 👗 Role looks: every woman's and girl's outfit in the seat plan is a Gown Maker design.
 *   1. every outfit the seat plan offers those roles has a preset (a new outfit there fails here until it gets one);
 *   2. a preset is what a bride could build by hand: its choices survive the pairing rules, and the server's own check
 *      (`sanitizeGownConfig`) accepts the whole design unchanged;
 *   3. the research rules hold: only the bride wears a veil or a train; a guest never wears the bride's white or ivory;
 *      a flower girl stays in flat shoes with her shoulders covered; the colour is one the seat-plan outfit offers.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeGownConfig, stockGownOffer, GOWN_STRAPLESS } from '@/lib/gown-config';
import { SEAT_ROLES } from '@/lib/seat-plan-look';
import { GOWN_OUTFIT_LOOKS, GOWN_ROLE_LOOK_ROLES, gownRoleDesign, gownRolePreset } from './role-looks';

const every = GOWN_ROLE_LOOK_ROLES.flatMap((role) => SEAT_ROLES[role].outfits.map((o) => ({ role, outfit: o })));

test('every seat-plan outfit of a woman or girl has a preset', () => {
  for (const { role, outfit } of every) assert.ok(gownRolePreset(role, outfit.key), `${role} · ${outfit.key} has no Gown Maker preset`);
  assert.equal(gownRolePreset('bride', 'girl_tulle'), null, 'a preset is only for an outfit the role is offered');
  assert.equal(gownRolePreset('bride', 'no_such_outfit'), null);
});

test('a preset survives the pairing rules and the server check unchanged', () => {
  const offer = stockGownOffer();
  for (const { role, outfit } of every) {
    const preset = gownRolePreset(role, outfit.key)!;
    const g = gownRoleDesign(role, outfit.key)!;
    for (const [k, v] of Object.entries(preset.look)) {
      assert.deepEqual(g[k as keyof typeof g], v, `${role} · ${outfit.key}: the rules changed ${k}`);
    }
    const res = sanitizeGownConfig(g, offer);
    assert.ok(res.ok, `${role} · ${outfit.key}: refused (${res.ok ? '' : JSON.stringify(res.reason)})`);
    assert.deepEqual(res.config, g, `${role} · ${outfit.key}: the server check changed the design`);
  }
});

test('the research rules hold for each role', () => {
  const brideWhites = SEAT_ROLES.bride.outfits[0]!.colours.slice(0, 2); // ivory, white
  for (const { role, outfit } of every) {
    const g = gownRoleDesign(role, outfit.key)!;
    const at = `${role} · ${outfit.key}`;
    if (role !== 'bride') {
      assert.equal(g.veil, 'none', `${at}: only the bride wears a veil`);
      assert.equal(g.train, 'none', `${at}: only the bride wears a train`);
    }
    if (role === 'guestw' || role === 'ninang' || role === 'bridesmaid') {
      for (const c of outfit.colours) assert.ok(!brideWhites.includes(c), `${at}: offers the bride's ${c}`);
    }
    if (role === 'flowergirl') {
      assert.equal(g.heel, 0, `${at}: a flower girl wears flat shoes`);
      assert.ok(!GOWN_STRAPLESS.includes(g.neck) && g.straps === 'none', `${at}: her shoulders are covered`);
    }
    assert.ok(outfit.colours.includes(g.colourHex!), `${at}: wears a colour its outfit offers`);
  }
  assert.equal(gownRoleDesign('ninang', 'terno', '#7A2E3A')!.colourHex, '#7A2E3A', 'an offered colour is kept');
  assert.equal(gownRoleDesign('ninang', 'terno', '#000001')!.colourHex, SEAT_ROLES.ninang.outfits[0]!.colours[0], 'an unknown colour falls back');
});

test('no outfit shape sits unused', () => {
  const used = new Set(every.map((x) => x.outfit.key));
  for (const k of Object.keys(GOWN_OUTFIT_LOOKS)) assert.ok(used.has(k), `${k} is not a seat-plan outfit`);
});
