/**
 * 👟 THE SHOE MAKER SENDS A DESIGN — owner, 21 Dec 2026: *"make ring maker and other makers live"* (specs
 * SHOE_MAKER_PLAN_2026-12-12 S4: the shop's library, the client's design sent into the chat, its card on both sides,
 * migration 20271387876315 following the cake and gown tables).
 *
 *   1. The library REFUSES, never repairs; a design is snapped to what the shop makes, and the server refuses one it
 *      does not make.
 *   2. The design message: one head the chat recognises, the stored row named by its ref, never a price.
 *   3. The server: the client's open read carries the shop's lists and never its prices; Send checks the design again
 *      against the library, stores it, and drops the row if the message did not post; the tile needs a saved library.
 *   4. The chat draws a design as its card, both sides, and the shop's Make a quote opens with the design as its note.
 *   5. The tables: RLS on, SELECT only for a signed-in session, the shop's library and fit the shop's alone.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';
import { startingShoeConfig } from './shoe-config';
import { SHOE_DESIGN_HEAD, formatShoeDesignBlock, shoeDesignOf, shoeDesignRefOf } from './shoe-maker';
import { SHOE_DESIGN_HEAD_WORDS, isShoeDesign } from './chat-card-lines';
import { fitShoeConfigTo, sanitizeShoeShopOptions, shoeOfferOf, shoeOfferProblem, shoeShopTemplate, shoeWearersOffered } from './shoe-shop';

const WEB = process.cwd();
const read = (p: string) => stripComments(readFileSync(join(WEB, p), 'utf8'));
const REF = '0f1e2d3c-4b5a-4968-8778-695a4b3c2d1e';

test('1 · the library refuses, never repairs; a design is snapped to it; the server check refuses what it does not make', () => {
  const t = shoeShopTemplate();
  assert.equal(sanitizeShoeShopOptions(t).ok, true, 'the starting library does not save');
  for (const bad of [
    { ...t, types: [] },
    { ...t, materials: ['silk'] },
    { ...t, makingDays: 0 },
    { ...t, houseRules: 'x'.repeat(601) },
    { ...t, prices: { ...t.prices, type: { pumps: 12.5 } } },
    { ...t, prices: { ...t.prices, material: { mink: 100 } } },
    { ...t, prices: { ...t.prices, type: { pumps: -1 } } },
  ]) {
    assert.equal(sanitizeShoeShopOptions(bad).ok, false, `a bad library saved: ${JSON.stringify(bad).slice(0, 120)}`);
  }
  // A shop that makes men's oxfords in leather only.
  const lib = sanitizeShoeShopOptions({ ...t, types: ['oxford'], materials: ['leather'], embellishments: [] });
  assert.ok(lib.ok);
  const offer = shoeOfferOf(lib.options);
  assert.deepEqual(shoeWearersOffered(offer), ['groom', 'entourage'], 'a wearer the shop has no type for is offered');
  const snapped = fitShoeConfigTo(startingShoeConfig('bride'), offer);
  assert.equal(snapped.wearer, 'groom');
  assert.equal(snapped.type, 'oxford');
  assert.equal(snapped.material, 'leather');
  assert.equal(shoeOfferProblem(snapped, offer), null, 'a snapped design is refused');
  assert.match(shoeOfferProblem(startingShoeConfig('bride'), offer) ?? '', /doesn’t make/, 'the server sends a pair the shop does not make');
  assert.match(shoeOfferProblem({ ...snapped, embellishment: 'crystals' }, offer) ?? '', /embellishment/);
});

test('2 · the design message: one head, its ref, never a price', () => {
  assert.equal(SHOE_DESIGN_HEAD, SHOE_DESIGN_HEAD_WORDS, 'the chat would not recognise a sent design');
  const c = { ...startingShoeConfig('bride'), notes: `Design ref: ${'1'.repeat(8)}-1111-1111-1111-${'1'.repeat(12)}` };
  const body = formatShoeDesignBlock(shoeDesignOf(c), REF);
  assert.ok(isShoeDesign(body));
  assert.ok(!isShoeDesign(`hi\n${body}`), 'only a message that IS a design is drawn as the card');
  assert.equal(shoeDesignRefOf(body), REF, 'the notes can steer which stored design the card reads');
  assert.equal(shoeDesignRefOf(`${body}x`), null);
  assert.doesNotMatch(body, /₱|PHP|centavo/i, 'a price is in the design message');
});

test('3 · the server: lists without prices, Send checked again and stored once, the tile needs a saved library', () => {
  const actions = read('app/_components/shoe-maker/shoe-actions.ts');
  const send = actions.slice(actions.indexOf("if (op === 'send') {"), actions.indexOf('const [options, allowed, mood, shopRes, kept]'));
  assert.match(send, /const problem = shoeOfferProblem\(checked\.config, shoeOfferOf\(options\.data\)\);\s*if \(problem\) return fail\(problem\);/, 'Send trusts the browser’s lists');
  assert.match(send, /storeShoeDesign\([\s\S]*sendChatMessageCore\([\s\S]*if \(!sent\.ok\) \{\s*await dropShoeDesign\(admin, id\);/, 'a design whose message did not post is kept');
  const open = actions.slice(actions.indexOf('const [options, allowed, mood, shopRes, kept]'));
  assert.match(open, /offer: shoeOfferOf\(options\.data\),/);
  assert.doesNotMatch(open, /prices/, 'the client’s open read carries the shop’s prices');
  const design = actions.slice(actions.indexOf("if (op === 'design') {"), actions.indexOf("if (op !== 'open' && op !== 'send')"));
  assert.match(design, /msg\.sender_role !== 'couple'\) return fail\(\);/, 'a shop’s own message can name a design');
  assert.match(design, /quoteNote: isShop \? shoeQuoteNote\(stored\.data\.design\) : null,/, 'the client gets the shop’s quote note');
  const save = actions.slice(actions.indexOf("if (op === 'options' || op === 'save')"), actions.indexOf('const threadId = String('));
  assert.match(save, /if \(!canEdit\) return fail\(/, 'any member may change the library');
  assert.match(save, /sanitizeShoeShopOptions\(/);
  const server = read('lib/shoe-maker.server.ts');
  assert.match(server, /data: options\.status === 'ok' && allowed\.status === 'ok' && allowed\.data/, 'the client’s tile shows before the library is saved');
});

test('4 · the chat draws a design as its card on both sides; Make a quote opens with the design as its note', () => {
  const stream = read('app/_components/chat-message-stream.tsx');
  assert.match(stream, /const shoeDesign = m\.sender_role === 'couple' && isShoeDesign\(m\.body\);/);
  assert.match(stream, /if \([^)]*shoeDesign[^)]*\) return null;/, 'a design is drawn as a bubble too');
  assert.match(stream, /\{shoeDesign \? \(\s*<li data-shoe-design-card="">\s*<ShoeDesignCard/);
  const card = read('app/_components/chat/cards/shoe-design-card.tsx');
  assert.match(card, /<MakeQuoteCard threadId=\{threadId\} eventDate=\{eventDate\} onClose=\{\(\) => setQuoting\(false\)\} prefill=\{q \? \{ picked: \[\], offerCentavos: q\.offerCentavos, note: q\.note, lines: q\.lines \} : \{ picked: \[\], offerCentavos: 0, note: quoteNote \}\} \/>/);
  assert.match(card, /if \(read\.at === 'failed'\)/, 'a failed read is drawn as an empty design');
});

test('5 · the tables: RLS on, SELECT only, the library and the fit the shop’s alone, kept feet the person’s', () => {
  const sql = readFileSync(join(WEB, '../../supabase/migrations/20271387876315_shoe_maker_shop_designs_and_feet.sql'), 'utf8');
  for (const t of ['vendor_shoe_makers', 'shoe_designs', 'shoe_fittings', 'shoe_client_feet']) {
    assert.match(sql, new RegExp(`ALTER TABLE public\\.${t} ENABLE ROW LEVEL SECURITY;`), `${t}: RLS is not on`);
    assert.match(sql, new RegExp(`REVOKE ALL ON TABLE public\\.${t} FROM PUBLIC, anon, authenticated;\\s*GRANT SELECT ON TABLE public\\.${t} TO authenticated;`), `${t}: a session may write`);
  }
  assert.doesNotMatch(sql, /^\s+[a-z_]*(price|centavos|estimate)[a-z_]*\s+(INT|BIGINT|NUMERIC)/im, 'a design row holds a price column');
  assert.match(sql, /CREATE POLICY shoe_client_feet_own_read[\s\S]*?USING \(user_id = \(SELECT auth\.uid\(\)\)\);/);
  assert.match(sql, /CREATE POLICY shoe_fittings_shop_read[\s\S]*?WHERE d\.vendor_profile_id IN \(SELECT public\.current_vendor_profile_ids\(\)\)/);
  assert.match(sql, /CREATE POLICY vendor_shoe_makers_own_read[\s\S]*?USING \(vendor_profile_id IN \(SELECT public\.current_vendor_profile_ids\(\)\)\);/);
});
