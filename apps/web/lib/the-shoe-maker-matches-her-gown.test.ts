/**
 * 🧵 THE SHOE MAKER'S V2 · MATCH MY GOWN — the shoe starts from her gown's colour, fabric and lace, and nothing else.
 *
 * Owner, 22 Dec 2026: *"keep building the next versions of the makers"*. Specs SHOE_MAKER_PLAN_2026-12-12 §4.1 (owner
 * 12 Dec: yes): *"Match my gown, the same as the bag … The shoe reads only the gown's colour, fabric name and lace …
 * It never reads her measurements or the gown shop's prices."*
 *
 *   1. Of a gown design, only `colour` (+ `colourHex`), `fabric` and `lace` are read; a gown whose colour does not read
 *      gives no match (never a made-up colour).
 *   2. The gown's fabric becomes the nearest shoe material, its NAME is kept in the words; the lace carries by id.
 *   3. The match stays inside what THIS shop makes: no lace overlay offered → no lace on the pair.
 *   4. The check: a design sent before v2 still reads (no lace, not matched); lace on a pair that cannot carry it is
 *      refused; the matched words are one clean line.
 *   5. The words: a Lace row and a Matches row, on the card and the build sheet.
 *   6. The read: the Bag Maker's rule (her latest gown design in this event's chats, on HER session, `config` alone);
 *      a refused read leaves the button out; the gown's catalog never rides the designer's bundle.
 *   7. The designer: the button for the bride only; changing what was matched un-matches the pair.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';
import { sanitizeShoeConfig, startingShoeConfig, fitShoeConfig, type ShoeConfig } from './shoe-config';
import { shoeDesignRows } from './shoe-maker';
import { applyShoeGownMatch } from './shoe-gown';
import { shoeGownMatchOf, shoeMaterialForGownFabric } from './shoe-gown-read';
import { shoeOfferOf, shoeShopTemplate } from './shoe-shop';

const WEB = process.cwd();
const read = (p: string) => stripComments(readFileSync(join(WEB, p), 'utf8'));

const gown = {
  colour: 'ivory',
  colourHex: null,
  fabric: 'crepe',
  lace: 'alencon',
  // Everything below must never reach a shoe.
  body: { bust: 88 },
  estimate_centavos: 123,
  lookName: 'A secret look',
};

test('1 · only the colour, fabric and lace of her gown are read', () => {
  const m = shoeGownMatchOf(gown)!;
  assert.ok(m);
  assert.deepEqual(Object.keys(m).sort(), ['colour', 'fabricName', 'lace', 'material', 'words']);
  assert.equal(m.colour.hex, '#F3ECDF');
  assert.equal(m.colour.name, 'Ivory');
  assert.equal(m.words, 'Ivory · Crepe · Alençon lace');
  assert.doesNotMatch(JSON.stringify(m), /88|123|secret/i, 'something beyond colour, fabric and lace was read');
  const custom = shoeGownMatchOf({ colour: 'custom', colourHex: '#7a1f2b', fabric: 'satin', lace: 'none' })!;
  assert.equal(custom.colour.hex, '#7A1F2B');
  assert.equal(custom.lace, 'none');
  assert.doesNotMatch(custom.words, /lace/);
  assert.equal(shoeGownMatchOf({ colour: 'custom', colourHex: 'red', fabric: 'satin' }), null, 'a colour that does not read was made up');
  assert.equal(shoeGownMatchOf(null), null);
});

test('2 · the fabric becomes the nearest shoe material; its name is kept', () => {
  assert.equal(shoeMaterialForGownFabric('lace'), 'lace');
  assert.equal(shoeMaterialForGownFabric('velvet'), 'velvet');
  assert.equal(shoeMaterialForGownFabric('sequin'), 'glitter');
  for (const f of ['satin', 'duchess', 'mikado', 'crepe', 'tulle', 'pina']) assert.equal(shoeMaterialForGownFabric(f), 'satin', f);
  const m = shoeGownMatchOf(gown)!;
  assert.equal(m.material, 'satin');
  assert.equal(m.fabricName, 'Crepe');
  assert.equal(m.lace, 'alencon');
});

test('3 · the match stays inside what this shop makes', () => {
  const m = shoeGownMatchOf(gown)!;
  const start = startingShoeConfig('bride');
  const all = fitShoeConfig(applyShoeGownMatch(start, m, null));
  assert.equal(all.embellishment, 'lace_overlay');
  assert.equal(all.lace, 'alencon');
  assert.equal(all.matched, 'Her gown: Ivory · Crepe · Alençon lace');
  assert.ok(sanitizeShoeConfig(all).ok);

  const noOverlay = { ...shoeShopTemplate(), embellishments: ['pearls' as const] };
  const shop = fitShoeConfig(applyShoeGownMatch(start, m, shoeOfferOf(noOverlay)));
  assert.equal(shop.embellishment, start.embellishment, 'a lace overlay the shop does not offer was put on');
  assert.equal(shop.lace, 'none');
  assert.match(shop.matched ?? '', /Alençon lace/, 'the words still name her lace for the shoemaker');

  const noSatin = { ...shoeShopTemplate(), materials: ['leather' as const] };
  assert.equal(applyShoeGownMatch({ ...start, material: 'leather' }, m, shoeOfferOf(noSatin)).material, 'leather', 'a material the shop does not make was picked');

  const laceGown = fitShoeConfig(applyShoeGownMatch(start, shoeGownMatchOf({ ...gown, fabric: 'lace', lace: 'chantilly' })!, null));
  assert.equal(laceGown.material, 'lace');
  assert.equal(laceGown.lace, 'chantilly');
  assert.equal(laceGown.embellishment, start.embellishment, 'a lace upper also got a lace overlay');
});

test('4 · the check: older designs read, lace needs a lace pair, the words are one line', () => {
  const old = { ...startingShoeConfig('bride') } as Partial<ShoeConfig>;
  delete old.lace;
  delete old.matched;
  const r = sanitizeShoeConfig(old);
  assert.ok(r.ok, 'a design sent before v2 no longer reads');
  if (r.ok) {
    assert.equal(r.config.lace, 'none');
    assert.equal(r.config.matched, null);
  }
  const bad = sanitizeShoeConfig({ ...startingShoeConfig('bride'), material: 'satin', embellishment: 'none', lace: 'alencon' });
  assert.equal(bad.ok, false, 'lace on a pair with no lace was let through');
  assert.equal(sanitizeShoeConfig({ ...startingShoeConfig('bride'), lace: 'paisley' }).ok, false);
  assert.equal(sanitizeShoeConfig({ ...startingShoeConfig('bride'), matched: 42 }).ok, false);
  const clean = sanitizeShoeConfig({ ...startingShoeConfig('bride'), matched: 'Her gown:\nIvory' });
  assert.ok(clean.ok && clean.config.matched === 'Her gown: Ivory');
  assert.equal(fitShoeConfig({ ...startingShoeConfig('bride'), lace: 'leaf' }).lace, 'none', 'a pair without lace kept a lace');
});

test('5 · the words: a Lace row and a Matches row, on the card and the build sheet', () => {
  const c = fitShoeConfig(applyShoeGownMatch(startingShoeConfig('bride'), shoeGownMatchOf(gown)!, null));
  const rows = shoeDesignRows(c);
  assert.deepEqual(rows.find((x) => x.label === 'Lace'), { label: 'Lace', words: 'Alençon lace' });
  assert.deepEqual(rows.find((x) => x.label === 'Matches'), { label: 'Matches', words: 'Her gown: Ivory · Crepe · Alençon lace' });
  assert.ok(!shoeDesignRows(startingShoeConfig('bride')).some((x) => x.label === 'Lace' || x.label === 'Matches'));
  assert.match(read('lib/shoe-build-sheet.ts'), /\['Material', 'Embellishment', 'Lace', 'Matches', 'Strap', 'Sole'\]/, 'the sheet’s materials list drops the lace or the match');
});

test('6 · the read: the Bag Maker’s rule, on her session, config alone; the catalog stays out of the designer', () => {
  const server = read('lib/shoe-maker.server.ts');
  const fn = server.slice(server.indexOf('export async function readShoeGownMatch'));
  assert.match(fn, /from\('chat_threads'\)\.select\('thread_id'\)\.eq\('event_id', eventId\)/);
  assert.match(fn, /from\('gown_designs'\)\.select\('config'\)\.in\('thread_id', ids\)\.order\('created_at', \{ ascending: false \}\)\.limit\(1\)/, 'not her latest gown design, or more than its config');
  assert.match(fn, /if \(error\) \{[\s\S]*?return \{ status: 'unread' \};/, 'a refused read is not unread');
  const actions = read('app/_components/shoe-maker/shoe-actions.ts');
  assert.match(actions, /readShoeGownMatch\(supabase, t\.event_id\)/, 'the gown is read on the service role, not her session');
  assert.match(actions, /gown: gown\.status === 'ok' \? gown\.data : null,/);
  assert.doesNotMatch(read('lib/shoe-gown.ts'), /gown-config|color-names/, 'the gown’s catalog rides the shoe designer’s bundle');
  assert.match(read('app/_components/shoe-maker/shoe-chat-maker.tsx'), /gown=\{read\.data\.gown\}/);
});

test('7 · the designer: the button for the bride only, and a change un-matches', () => {
  const d = read('app/_components/shoe-maker/shoe-designer.tsx');
  assert.match(d, /\{gown && config\.wearer === 'bride' \? \(/);
  assert.match(d, /aria-pressed=\{config\.matched !== null\}\s*data-shoe-match-gown=""/);
  assert.match(d, /applyShoeGownMatch\(c, gown, offer\)/, 'the match ignores the shop’s library');
  assert.match(d, /if \(!\('matched' in over\) && SHOE_MATCH_KEYS\.some\(\(k\) => k in over\)\) over = \{ \.\.\.over, matched: null \};/);
  assert.match(d, /\{shoeTakesLace\(config\) \? \(\s*<Sec title="Lace">/);
});
