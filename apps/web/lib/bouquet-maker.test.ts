/**
 * 💐 THE BOUQUET MAKER'S SHOP DESIGNS (specs BOUQUET_MAKER_PLAN_2026-12-22, phase B2; on sale since B3).
 *
 * Owner, 22 Dec 2026, verbatim: *"keep building the next versions of the makers"*. Earlier rulings this follows: admins
 * open every maker, shops buy them (30 Nov, "suppliers need to purchase these"); the bride never sees a price (every
 * maker); the Bag Maker's B2–B4 is the pattern.
 *
 * Pinned here:
 *   1. The florist's library starts with NO price on anything (no peso figure is chosen in code), and refuses a bad one.
 *   2. A design is checked against the florist's library — shapes, flowers, the colours it gets each in, accents,
 *      greens, wraps, pearl pins, "Any colour", copies — refused, never repaired.
 *   3. The quote is figured only from the florist's list: an unpriced part is named, never guessed.
 *   4. The bride never sees a cost: her design, her message and her read carry none.
 *   5. The chat words; the design message names its stored row.
 *   6. ON SALE (B3, owner 23 Dec 2026: "Put Bouquet on sale"): `tool: 'bouquet_tool'`, a maker sold by the month or
 *      the year; the gate goes through the one door; the switch-on migration turns on exactly its two rows, no amount.
 *   7. The migration: both tables have RLS, the design table has no price column, only the server writes.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import {
  BOUQUET_DESIGN_HEAD,
  BOUQUET_INVITE_BODY,
  bouquetDesignRefOf,
  bouquetDesignRows,
  bouquetOfferOf,
  bouquetQuoteOf,
  bouquetQuotePrefill,
  bouquetShopTemplate,
  formatBouquetDesignBlock,
  sanitizeBouquetShopOptions,
} from './bouquet-maker';
import { BQ_FOCAL, BQ_SHAPE_IDS, fullBouquetOffer, newBouquetCopy, offeredColours, sanitizeBouquetConfig, sanitizeBouquetCounts, startingBouquetConfig } from './bouquet-config';
import { MAKERS } from './makers';
import { MAKER_STORE_TOOLS, PAID_STORE_TOOLS, isMakerStoreTool, makerSku, storeToolSku } from './supplier-store';

const WEB = process.cwd();
const read = (p: string) => readFileSync(join(WEB, p), 'utf8');
const SAMPLE = 50_000; // a SAMPLE price in a test, never a product figure
const ID = '0b5e2d1c-4f3a-4b2c-9d8e-7f6a5b4c3d2e';

test('1 · a fresh library has every choice, no price on anything, and saves as it is', () => {
  const t = bouquetShopTemplate();
  const prices = JSON.stringify(t).match(/"(centavos|s|m|l)":(null|\d+)/g) ?? [];
  assert.ok(prices.length > 20);
  assert.ok(prices.every((p) => p.endsWith('null')), 'every price starts empty — the florist types its own');
  assert.equal(t.shapes.length, BQ_SHAPE_IDS.length);
  assert.equal(t.flowers.length, BQ_FOCAL.length);
  const ok = sanitizeBouquetShopOptions(t);
  assert.ok(ok.ok);
  assert.deepEqual(bouquetOfferOf(ok.options).flowers, [...BQ_FOCAL]);
});

test('1 · the library refuses a negative price, an unknown flower, a colour the flower does not come in, and no wrap', () => {
  const t = bouquetShopTemplate();
  assert.equal(sanitizeBouquetShopOptions({ ...t, pearls: { centavos: -1 } }).ok, false);
  assert.equal(sanitizeBouquetShopOptions({ ...t, shapes: [{ id: 'round', s: -5, m: null, l: null }] }).ok, false);
  assert.equal(sanitizeBouquetShopOptions({ ...t, flowers: [{ id: 'lily', cols: ['white'], centavos: null }] }).ok, false);
  assert.equal(sanitizeBouquetShopOptions({ ...t, flowers: [{ id: 'tulip', cols: ['natural'], centavos: null }] }).ok, false, 'tulips do not come in the waling-waling’s own colour');
  assert.equal(sanitizeBouquetShopOptions({ ...t, flowers: [{ id: 'tulip', cols: [], centavos: null }] }).ok, false, 'a flower keeps one colour');
  assert.equal(sanitizeBouquetShopOptions({ ...t, wraps: [] }).ok, false);
  assert.equal(sanitizeBouquetShopOptions({ ...t, copies: { max: 0, nameRequired: true } }).ok, false);
  assert.equal(sanitizeBouquetShopOptions({ ...t, v: 0 }).ok, false);
  assert.equal(sanitizeBouquetShopOptions({ ...t, floorLogo: 'no' }).ok, false);
  const off = sanitizeBouquetShopOptions({ ...t, floorLogo: false });
  assert.ok(off.ok && off.options.floorLogo === false, 'Logo on the floor: off is kept');
  const on = sanitizeBouquetShopOptions({ ...t, floorLogo: true });
  assert.ok(on.ok && !('floorLogo' in on.options), 'on is the default, never stored');
});

test('2 · a design is checked against the florist: its shapes, flowers, colours, accents, wraps, pearls and copies', () => {
  const t = bouquetShopTemplate();
  const narrow = sanitizeBouquetShopOptions({
    ...t,
    shapes: [{ id: 'round', s: null, m: null, l: null }],
    flowers: [{ id: 'rose', cols: ['white', 'blush'], centavos: null }],
    accents: [],
    greens: [{ id: 'euc', centavos: null }],
    wraps: [{ id: 'satin', centavos: null }],
    pearls: null,
    anyColour: false,
    copies: { max: 2, nameRequired: true },
  });
  assert.ok(narrow.ok);
  const offer = bouquetOfferOf(narrow.options);
  assert.deepEqual(offeredColours(offer, 'rose'), ['white', 'blush'], 'in the flower’s own order');
  // The opening design is kept inside the library: only roses, in one of its colours, no pearl pins.
  const c = startingBouquetConfig(offer);
  assert.deepEqual(BQ_FOCAL.filter((k) => c.fl[k].on), ['rose']);
  assert.equal(c.fl.rose.col, 'blush');
  assert.equal(c.pearls, false);
  assert.equal(c.gyp.on, false);
  assert.equal(c.rus.on, false);
  const ok = sanitizeBouquetConfig(c, offer);
  assert.ok(ok.ok, ok.ok ? '' : ok.problem);
  const no = (over: object) => sanitizeBouquetConfig({ ...c, ...over }, offer);
  assert.match((no({ shape: 'cascade' }) as { problem: string }).problem, /florist’s shapes/);
  assert.match((no({ fl: { ...c.fl, rose: { ...c.fl.rose, col: 'red' } } }) as { problem: string }).problem, /florist’s colours for the rose/);
  assert.match((no({ fl: { ...c.fl, rose: { ...c.fl.rose, col: '#123456' } } }) as { problem: string }).problem, /florist’s colours/, 'no "any colour" when the florist says no');
  assert.match((no({ fl: { ...c.fl, peony: { ...c.fl.peony, on: true } } }) as { problem: string }).problem, /does not offer peony/);
  assert.match((no({ gyp: { ...c.gyp, on: true } }) as { problem: string }).problem, /baby’s breath/);
  assert.match((no({ pearls: true }) as { problem: string }).problem, /pearl pins/);
  assert.match((no({ wrap: 'twine' }) as { problem: string }).problem, /florist’s wraps/);
  assert.match((no({ fl: Object.fromEntries(BQ_FOCAL.map((k) => [k, { ...c.fl[k], on: false }])) }) as { problem: string }).problem, /at least one flower/);
  assert.match((no({ copies: [newBouquetCopy(c, 'Bridesmaid')] }) as { problem: string }).problem, /1 copy has no name/);
  assert.match((no({ copies: [{ ...newBouquetCopy(c, 'Bridesmaid'), name: 'A' }, { ...newBouquetCopy(c, 'Ninong'), name: 'B' }] }) as { problem: string }).problem, /up to 2 pieces/);
  assert.equal(sanitizeBouquetConfig('nope', offer).ok, false);
  // "Any colour" — when the florist allows it, a #hex is kept (upper case).
  const any = sanitizeBouquetConfig({ ...c, fl: { ...c.fl, rose: { ...c.fl.rose, col: '#a1b2c3' } } }, { ...offer, anyColour: true });
  assert.ok(any.ok && any.config.fl.rose.col === '#A1B2C3');
  // The counts she saw are kept only for flowers in her design, and only as whole, bounded numbers.
  assert.deepEqual(sanitizeBouquetCounts({ rose: 9, peony: 2, tulip: -1 }, c), { rose: 9 });
  assert.deepEqual(sanitizeBouquetCounts({ rose: 1.5 }, c), {});
  assert.deepEqual(sanitizeBouquetCounts('x', c), {});
});

test('3 · the quote reads only the florist’s list: unpriced parts are named, priced parts are counted', () => {
  const c = startingBouquetConfig(fullBouquetOffer());
  const copies = [{ ...newBouquetCopy(c, 'Bridesmaid'), name: 'One' }, { ...newBouquetCopy(c, 'Ninong'), name: 'Two' }];
  const design = { ...c, copies };
  const bare = bouquetQuoteOf(bouquetShopTemplate(), design, { rose: 9, peony: 2 });
  assert.equal(bare.totalCentavos, 0);
  assert.equal(bare.lines.length, 0, 'nothing priced, nothing counted');
  assert.ok(bare.notPriced.some((x) => /Round, size M · arranging/.test(x)));
  assert.ok(bare.notPriced.some((x) => /Rose · about 9 stems/.test(x)));
  assert.ok(bare.notPriced.some((x) => /Flowers in the 2 copies/.test(x)), 'the copies’ flowers are named, never guessed');
  const t = bouquetShopTemplate();
  const priced = {
    ...t,
    shapes: t.shapes.map((s) => ({ ...s, s: SAMPLE, m: SAMPLE, l: SAMPLE })),
    flowers: t.flowers.map((f) => (f.id === 'rose' ? { ...f, centavos: SAMPLE } : f)),
    wraps: t.wraps.map((w) => ({ ...w, centavos: SAMPLE })),
  };
  const q = bouquetQuoteOf(priced, design, { rose: 9, peony: 2 });
  const line = (re: RegExp) => q.lines.find((l) => re.test(l.label));
  assert.equal(line(/^Round, size M · arranging$/)?.centavos, SAMPLE, 'her own piece');
  assert.equal(line(/^Round, size S · arranging$/)?.centavos, SAMPLE, 'the bridesmaid’s copy, a size smaller');
  assert.equal(line(/^Boutonniere \/ corsage, size S · arranging$/)?.centavos, SAMPLE, 'the ninong’s boutonniere');
  assert.equal(line(/^Rose · about 9 stems$/)?.centavos, SAMPLE * 9, 'per stem, from the counts she saw');
  assert.equal(line(/^Satin ribbon × 3$/)?.centavos, SAMPLE * 3, 'a wrap per piece');
  assert.ok(q.notPriced.includes('Peony · about 2 stems'), 'an unpriced flower is named');
  assert.equal(q.pieces, 3);
  const noCount = bouquetQuoteOf(priced, c, {});
  assert.ok(noCount.notPriced.includes('Rose · stems not counted'));
  const prefill = bouquetQuotePrefill(q, bouquetDesignRows(design, { rose: 9 }));
  assert.equal(prefill.offerCentavos, q.totalCentavos);
  assert.doesNotMatch(prefill.note, /not priced/i, 'the bride reads the note');
  assert.match(prefill.note, /Copy 1: Bridesmaid · One/);
});

test('4 · the bride never sees a cost: not in her design, her message or her read', () => {
  const c = startingBouquetConfig(fullBouquetOffer());
  const rows = bouquetDesignRows(c, { rose: 9 });
  assert.doesNotMatch(JSON.stringify(rows), /₱|centavos|price/i);
  assert.doesNotMatch(formatBouquetDesignBlock(c, { rose: 9 }, ID), /₱|\d{3,}\.\d{2}/);
  const actions = stripComments(read('app/_components/bouquet-maker/bouquet-actions.ts'));
  assert.match(actions, /if \(viewer === 'vendor'\) \{[\s\S]{0,400}bouquetQuoteOf/, 'the quote is figured for the florist only');
  assert.doesNotMatch(actions.slice(actions.indexOf("if (op !== 'open')")), /centavos|bouquetQuoteOf|options: options\.data,/, 'the bride’s open read carries no price or raw library');
  assert.match(actions, /offer: bouquetOfferOf\(options\.data\)/);
});

test('5 · the chat words: the design names its stored row, an invite is plain words', () => {
  const c = startingBouquetConfig(fullBouquetOffer());
  const body = formatBouquetDesignBlock(c, {}, ID);
  assert.ok(body.startsWith(BOUQUET_DESIGN_HEAD));
  assert.equal(bouquetDesignRefOf(body), ID);
  assert.equal(bouquetDesignRefOf(`${body} and more`), null);
  assert.equal(bouquetDesignRefOf(BOUQUET_INVITE_BODY), null);
  assert.match(BOUQUET_INVITE_BODY, /^💐 Design your bouquet with us/);
  assert.equal(bouquetDesignRows(c)[0]?.words, 'Round, size M · about 27 cm across');
});

test('6 · on sale (B3): the Toolkit sells it by the month or the year, the gate is the one door', () => {
  // Owner, 23 Dec 2026, verbatim: "Put Bouquet on sale".
  const bouquet = MAKERS.find((m) => m.key === 'bouquet');
  assert.equal(bouquet?.tool, 'bouquet_tool', 'B3: the Bouquet Maker is on sale');
  assert.ok((PAID_STORE_TOOLS as readonly string[]).includes('bouquet_tool'));
  assert.ok((MAKER_STORE_TOOLS as readonly string[]).includes('bouquet_tool'));
  assert.ok(isMakerStoreTool('bouquet_tool'), 'the trial and renewals key off MAKER_STORE_TOOLS');
  assert.equal(storeToolSku('bouquet_tool'), 'vendor_tool_bouquet_tool');
  assert.equal(makerSku('bouquet_tool', 'year'), 'vendor_tool_bouquet_tool_year');
  const server = stripComments(read('lib/bouquet-maker.server.ts'));
  assert.match(server, /readShopMakerOpen\(admin, vendorProfileId, 'bouquet', eventId\)/, 'the gate goes through the makers’ one door');
  const actions = stripComments(read('app/_components/bouquet-maker/bouquet-actions.ts'));
  assert.match(actions, /if \(!allowed\.data\) return fail\(/, 'save and invite refuse a shop that does not hold it');
  assert.match(actions, /locked: !allowed\.data/);
  assert.match(stripComments(read('app/_actions/supplier-scan-actions.ts')), /case 'bouquet_tool':\s*return \{ op: 'bouquet_tool', result: await runBouquetAction\(req\.input\) \}/, 'it rides the existing dispatcher — zero new actions');
  // The switch-on migration: exactly the two stored rows, no price, no row added or removed.
  const dir = join(WEB, '..', '..', 'supabase', 'migrations');
  const file = readdirSync(dir).find((f) => f.endsWith('_bouquet_maker_on_sale.sql'));
  assert.ok(file, 'the switch-on migration is missing');
  const raw = readFileSync(join(dir, file!), 'utf8');
  assert.match(raw, /Put Bouquet on sale/, 'the migration cites the owner');
  const code = raw.replace(/--[^\n]*/g, '');
  assert.doesNotMatch(code, /price_php|INSERT|DELETE|\b\d{3,}\b/, 'the switch-on writes no price and no row');
  const updates = [...code.matchAll(/UPDATE public\.vendor_billing_catalog[\s\S]*?WHERE sku_code = '([a-z_]+)';/g)].map((m) => m[1]);
  assert.deepEqual(updates.sort(), ['vendor_tool_bouquet_tool', 'vendor_tool_bouquet_tool_year']);
  assert.equal((code.match(/is_active = TRUE/g) ?? []).length, 2);
  // No other migration switches them on.
  for (const f of readdirSync(dir).filter((x) => x !== file)) {
    const sql = readFileSync(join(dir, f), 'utf8').replace(/--.*$/gm, '');
    assert.doesNotMatch(sql, /is_active\s*=\s*TRUE[\s\S]{0,400}vendor_tool_bouquet_tool/i, `${f} switches the Bouquet Maker's price rows on`);
  }
});

test('7 · the migration: both tables have RLS, the design table has no price column, only the server writes', () => {
  const dir = join(WEB, '..', '..', 'supabase', 'migrations');
  const f = readdirSync(dir).find((x) => /_bouquet_maker_shop_and_designs\.sql$/.test(x));
  assert.ok(f, 'the B2 migration is in the repo');
  const sql = readFileSync(join(dir, f!), 'utf8').replace(/--.*$/gm, '');
  for (const t of ['vendor_bouquet_makers', 'bouquet_designs']) {
    assert.match(sql, new RegExp(`ALTER TABLE public\\.${t} ENABLE ROW LEVEL SECURITY`), `${t} has RLS`);
    assert.match(sql, new RegExp(`REVOKE ALL ON TABLE public\\.${t} FROM PUBLIC, anon, authenticated;\\s*GRANT SELECT ON TABLE public\\.${t} TO authenticated;`), `${t}: read only, the server writes`);
  }
  const designs = sql.slice(sql.indexOf('CREATE TABLE IF NOT EXISTS public.bouquet_designs'), sql.indexOf('ALTER TABLE public.bouquet_designs'));
  assert.doesNotMatch(designs, /price|centavos|amount|estimate|total/i, 'the design the bride reads carries no price');
  assert.doesNotMatch(sql, /vendor_tool_bouquet_tool|UPDATE public\.|INSERT INTO/i, 'no price row, no data touched');
});

test('8 · the shop setup page: a shop not holding it saves nothing and is sent to the Toolkit; an admin sees it on the sample florist, Save off', () => {
  const panel = stripComments(read('app/vendor-dashboard/shop/_components/bouquet-maker-panel.tsx'));
  assert.match(panel, /if \(load\.locked && !preview\) \{[\s\S]{0,600}MAKER_LOCKED_WORDS/, 'locked says how it is paid');
  assert.match(panel, /routes\.vendorDashboard\.shop\.store\.item\('tools', 'bouquet_tool'\)/, 'a shop without it is sent to the Toolkit item (B3)');
  assert.doesNotMatch(panel, /₱\s*\d/, 'no peso amount typed in the panel');
  const makers = read('app/vendor-dashboard/shop/_components/shop-makers.tsx');
  assert.match(makers, /tool\.door\.kind === 'bouquet_tool'[\s\S]*?<BouquetMakerPanel \/>/, 'Shop › Your widgets opens the setup panel');
  assert.match(panel, /const save = async \(\) => \{\s*if \(preview\) return;/, 'a preview never saves');
  assert.match(panel, /preview \? \(\s*<ActionButton tone="neutral" icon=\{Save\} label="Preview: saving is off" disabled/);
  const surface = stripComments(read('app/admin/studio/_surfaces/makers-surface.tsx'));
  assert.match(surface, /const SETUPS: Partial<Record<MakerKey, \(p: PreviewProps\) => ReactNode>> = \{ bouquet: BouquetSetupPreview \}/);
  assert.match(surface, /options: bouquetShopTemplate\(\), saved: false, locked: false/, 'the sample florist: the fresh library, nothing priced');
  assert.match(surface, /<BouquetMakerPanel seed=\{seed\} preview \/>/);
  assert.match(surface, /setup && canOpenMaker\(viewer, makerOf\(setup\)\) \? <SetupPreview/, 'it opens through canOpenMaker, like the makers');
});

test('10 · the chat knows the two cards: the same words, each drawn as its card instead of a bubble', async () => {
  // Owner, 22 Dec 2026: "keep building the next versions of the makers" — B2's chat side, the Bag Maker's way.
  const lines = await import('./chat-card-lines');
  const maker = await import('./bouquet-maker');
  assert.equal(lines.BOUQUET_DESIGN_HEAD_WORDS, maker.BOUQUET_DESIGN_HEAD, 'the design head drifted from the card detector');
  assert.ok(maker.BOUQUET_INVITE_BODY.startsWith(lines.BOUQUET_INVITE_WORDS), 'the invite body drifted from the card detector');
  const c = startingBouquetConfig(fullBouquetOffer());
  assert.ok(lines.isBouquetDesign(maker.formatBouquetDesignBlock(c, {}, '00000000-0000-4000-8000-000000000000')));
  assert.ok(lines.isBouquetInvite(maker.BOUQUET_INVITE_BODY));
  assert.ok(!lines.isBouquetDesign('Bouquet design please') && !lines.isBouquetInvite(null));
  const stream = stripComments(read('app/_components/chat-message-stream.tsx'));
  assert.match(stream, /const bouquetDesign = m\.sender_role === 'couple' && isBouquetDesign\(m\.body\);/, 'only the bride’s message is a design');
  assert.match(stream, /const bouquetInvite = m\.sender_role === 'vendor' && isBouquetInvite\(m\.body\);/, 'only the florist’s message is an invite');
  assert.match(stream, /bouquetDesign \|\| bouquetInvite \|\| sharedTool\) return null;/, 'a card message is also drawn as a bubble');
  assert.match(stream, /<BouquetDesignCard\s/);
  assert.match(stream, /<BouquetInviteCard\s/);
  const lazy = read('app/_components/chat/cards/lazy-cards.tsx');
  assert.match(lazy, /export const BouquetDesignCard = dynamic\([^\n]*ssr: false/);
  assert.match(lazy, /export const BouquetInviteCard = dynamic\([^\n]*ssr: false/);
});

test('11 · the doors: the ＋ tiles ask the server first, the cards keep the bride from any price', () => {
  const sheet = stripComments(read('app/vendor-dashboard/messages/[threadId]/_components/thread-tools-sheet.tsx'));
  assert.match(sheet, /const bouquetOn = useBouquetTile\(cake \? threadId : undefined, cake \?\? 'couple'\);/);
  assert.match(sheet, /if \(bouquetOn && threadId && cake === 'couple'\)/, 'the bride’s tile is not behind the florist’s switch');
  assert.match(sheet, /\{bouquetOn \? \(/, 'the florist’s tile is not behind its switch');
  assert.match(sheet, /await askForBouquetDesign\(threadId\)/);
  const plus = stripComments(read('app/_components/bouquet-maker/bouquet-plus.tsx'));
  assert.match(plus, /bouquetAction\(\{ op: 'status', threadId \}\)/, 'the tile is drawn without the server’s yes');
  assert.match(plus, /if \(!r\.ok \|\| r\.op !== 'status'\) return;/, 'a failed read draws a tile');
  assert.match(plus, /BOUQUET_TILE_WORDS = \{ couple: 'Design a bouquet', vendor: 'Ask for a bouquet design' \}/);
  const card = stripComments(read('app/_components/chat/cards/bouquet-design-card.tsx'));
  assert.match(card, /bouquetAction\(\{ op: 'design', threadId, messageId \}\)/, 'the card reads the browser’s copy');
  assert.match(card, /if \(quoting && !bride && quote\)/, 'the bride reaches Make a quote');
  assert.match(card, /prefill=\{\{ picked: \[\], \.\.\.quote\.prefill, notPriced: quote\.notPriced \}\}/);
  assert.match(card, /<BouquetMakerFromChat threadId=\{threadId\} start=\{config\}/, 'Change my design does not start from her design');
  assert.doesNotMatch(card, /centavos|₱/, 'the card draws a price itself');
  // The designer sends the design and the counts it showed; her Mood Board colours come first on each flower.
  const designer = stripComments(read('app/_components/bouquet-maker/bouquet-designer.tsx'));
  assert.match(designer, /bouquetAction\(\{ op: 'send', threadId, config, counts: info\?\.counts \?\? \{\} \}\)/);
  assert.match(designer, /for \(const m of data\.mood\)/);
  assert.match(designer, /floor: data\.floorLogo !== false/, 'the florist’s floor-logo switch is not honoured');
});
