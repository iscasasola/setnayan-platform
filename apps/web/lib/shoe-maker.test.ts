/**
 * 👟 THE SHOE MAKER IS THE THIRD MAKER: IN THE APP, OPEN TO A SETNAYAN ADMIN, NOT ON SALE.
 *
 * Owner, 20 Dec 2026: *"gown, cake, shoemaker, ring maker, bag maker"* (the makers to build). Owner, 30 Nov 2026:
 * *"allow admin account to access these makers anytime. Cake maker, Gown maker, shoe maker"* · *"suppliers need to
 * purchase these"*. Owner, 1 Dec 2026 (specs SHOE_MAKER_PLAN_2026-12-12 §8): the Shoe Maker's price rows are stored
 * and OFF until the owner switches them on.
 *
 *   1. Every wearer has a type, and every type is a real shoe: its heels, toes and straps are catalog picks, and the
 *      first of each is where a fresh pair starts.
 *   2. Wearer and type decide the rest: `fitShoeConfig` snaps a design to what its type takes, and never carries a size
 *      across charts.
 *   3. The check REFUSES, never repairs: each refusal is a sentence, and a refused design is not returned.
 *   4. The design's words: every pick the person made is a row, the size leads with the system they read it in, and an
 *      unpicked size says the shoemaker measures.
 *   5. The size chart is a guide, and says so wherever a size is picked.
 *   6. ONE drawing: the figure reads `ShoeFigureSpec` and nothing else, and the spec carries the real colours.
 *   7. No money: no price, no peso sign, no catalog read anywhere in the Shoe Maker.
 *   8. In the app for an admin and on sale (S6): `built: 'app'`, `tool: 'shoe_tool'`; a shop opens it only while it
 *      holds it; the admin tab opens it on the sample shop with no `send`.
 *   9. The designer rises through the one full screen, wears the Cake Maker's frame, checks the design before it leaves, and never shows an unsent design
 *      as sent.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';
import { MAKERS, canOpenMaker, makerOf } from './makers';
import { PAID_STORE_TOOLS } from './supplier-store';
import {
  SHOE_COLOURS,
  SHOE_HEELS,
  SHOE_SIZE_CHART,
  SHOE_SOLES,
  SHOE_STRAPS,
  SHOE_TOES,
  SHOE_TYPES,
  SHOE_WEARERS,
  fitShoeConfig,
  sanitizeShoeConfig,
  shoeFigureSpec,
  shoeTypesFor,
  startingShoeConfig,
  type ShoeConfig,
} from './shoe-config';
import { SHOE_SIZE_GUIDE_LINE, SHOE_SIZE_UNPICKED, shoeDesignLines, shoeDesignRows, shoeDesignTitle, shoeSizeWords } from './shoe-maker';

const WEB = process.cwd();
const read = (p: string) => stripComments(readFileSync(join(WEB, p), 'utf8'));
const FILES = ['lib/shoe-config.ts', 'lib/shoe-maker.ts', 'app/_components/shoe-maker/shoe-designer.tsx', 'app/_components/shoe-maker/shoe-figure.tsx'];
const designer = read('app/_components/shoe-maker/shoe-designer.tsx');
const figure = read('app/_components/shoe-maker/shoe-figure.tsx');
const refused = (input: unknown) => {
  const r = sanitizeShoeConfig(input);
  assert.equal(r.ok, false, 'the design was let through');
  return r.ok ? '' : r.problem;
};

test('1 · every wearer has a type, and every type is a real shoe', () => {
  assert.deepEqual(SHOE_WEARERS.map((w) => w.id), ['bride', 'groom', 'entourage', 'flower_girl', 'ring_bearer']);
  for (const w of SHOE_WEARERS) assert.ok(shoeTypesFor(w.id).length >= 1, `${w.label} has no type to pick`);
  assert.deepEqual(shoeTypesFor('bride').map((t) => t.id), ['pumps', 'sandals', 'flats', 'wedge', 'block_heel']);
  assert.deepEqual(shoeTypesFor('groom').map((t) => t.id), ['oxford', 'loafer', 'derby', 'monk_strap']);
  assert.deepEqual(shoeTypesFor('flower_girl').map((t) => t.id), ['mary_jane', 'kids_loafer']);
  assert.equal(shoeTypesFor('entourage').length, 9, 'the entourage picks from the women’s and the men’s lines');
  for (const t of SHOE_TYPES) {
    assert.ok(t.heels.length && t.toes.length && t.straps.length, `${t.id} is missing a list`);
    for (const h of t.heels) assert.ok(SHOE_HEELS.some((x) => x.id === h), `${t.id}: ${h} is not a heel`);
    for (const x of t.toes) assert.ok(SHOE_TOES.some((y) => y.id === x), `${t.id}: ${x} is not a toe`);
    for (const x of t.straps) assert.ok(SHOE_STRAPS.some((y) => y.id === x), `${t.id}: ${x} is not a strap`);
  }
  // A sandal is held on by a strap; a flat has no heel to pick.
  assert.ok(!SHOE_TYPES.find((t) => t.id === 'sandals')!.straps.includes('none'));
  assert.deepEqual(SHOE_TYPES.find((t) => t.id === 'flats')!.heels, ['flat']);
  // Every wearer's fresh pair passes the check as it stands.
  for (const w of SHOE_WEARERS) assert.equal(sanitizeShoeConfig(startingShoeConfig(w.id)).ok, true, `${w.label}'s fresh pair is refused`);
  assert.equal(startingShoeConfig('ring_bearer').type, 'kids_loafer');
});

test('2 · wearer and type decide the rest; a size never crosses charts', () => {
  const bride: ShoeConfig = { ...startingShoeConfig('bride'), heel: 'very_high', toe: 'peep', strap: 't_strap', size: '7' };
  assert.equal(sanitizeShoeConfig(bride).ok, true);
  const flats = fitShoeConfig({ ...bride, type: 'flats' });
  assert.deepEqual([flats.heel, flats.toe, flats.strap, flats.size], ['flat', 'almond', 'none', '7'], 'same line: the size stays');
  const groom = fitShoeConfig({ ...bride, wearer: 'groom' });
  assert.deepEqual([groom.type, groom.heel, groom.strap], ['oxford', 'flat', 'none']);
  assert.equal(groom.size, '7', 'a size on both charts names the same row ref');
  const child = fitShoeConfig({ ...bride, size: '6.5', wearer: 'flower_girl' });
  assert.deepEqual([child.type, child.strap, child.size], ['mary_jane', 'across', null], 'a size not on the new chart is dropped, never guessed');
  // What the person chose and the type still takes is kept.
  const block = fitShoeConfig({ ...bride, type: 'block_heel', heel: 'high' });
  assert.deepEqual([block.heel, block.toe, block.strap], ['high', 'peep', 't_strap']);
});

test('3 · the check refuses, never repairs', () => {
  const ok = startingShoeConfig('bride');
  assert.match(refused(null), /could not be read/);
  assert.match(refused({ ...ok, wearer: 'guest' }), /who the shoes are for/);
  assert.match(refused({ ...ok, type: 'oxford' }), /not a type for this person/);
  assert.match(refused({ ...ok, type: 'flats', heel: 'high' }), /heel height/);
  assert.match(refused({ ...ok, type: 'sandals', toe: 'open', heel: 'mid', strap: 'none' }), /strap/);
  assert.match(refused({ ...ok, toe: 'open' }), /toe shape/);
  assert.match(refused({ ...ok, colour: { hex: 'red', name: 'Red' } }), /Pick a colour/);
  assert.match(refused({ ...ok, colour: { hex: '#FF0000', name: ' ( ) ' } }), /Pick a colour/);
  assert.match(refused({ ...ok, size: '99' }), /not on this chart/);
  assert.match(refused({ ...ok, notes: 'x'.repeat(601) }), /600 letters/);
  assert.match(refused({ ...ok, material: 'gold' }), /material/);
  const r = sanitizeShoeConfig({ ...ok, colour: { hex: '#abcdef', name: 'Sea (pale) · mist' }, notes: '  wide toes  ', extra: 1 });
  assert.ok(r.ok);
  assert.deepEqual(r.config.colour, { hex: '#ABCDEF', name: 'Sea pale - mist' }, 'the name cannot break the design’s separators');
  assert.equal(r.config.notes, 'wide toes');
  assert.ok(!('extra' in r.config), 'nothing outside the design is kept');
});

test('4 · the design in words', () => {
  const c: ShoeConfig = { ...startingShoeConfig('bride'), heel: 'high', embellishment: 'pearls', strap: 'ankle', size: '7', sizeSystem: 'eu', width: 'wide', notes: 'Bunion on the left.\nSoft lining.' };
  assert.deepEqual(shoeDesignLines(c), [
    'For: Bride',
    'Type: Heels · pumps',
    'Heel: High · 3 to 4 in',
    'Toe: Pointed',
    'Material: Satin · Ivory',
    'Embellishment: Pearls',
    'Strap: Ankle strap',
    'Sole: Nude',
    'Size: EU 37.5 · PH 7 · US 7 · 24 cm · wide width',
    'Notes: Bunion on the left. Soft lining.',
  ]);
  assert.equal(shoeDesignTitle(c), 'Bride · Heels · pumps · Satin · Ivory');
  // Nothing picked is nothing said: no "Embellishment: None", no heel row for a shoe with one heel.
  const groom = shoeDesignRows(startingShoeConfig('groom')).map((r) => r.label);
  assert.deepEqual(groom, ['For', 'Type', 'Toe', 'Material', 'Sole', 'Size']);
  assert.match(shoeDesignLines(startingShoeConfig('groom')).at(-1)!, new RegExp(SHOE_SIZE_UNPICKED.replace(/\./g, '\\.')));
});

test('5 · the size chart is a guide and says so', () => {
  assert.match(SHOE_SIZE_GUIDE_LINE, /guide only/i);
  assert.match(SHOE_SIZE_GUIDE_LINE, /measures your feet/);
  assert.match(designer, /\{SHOE_SIZE_GUIDE_LINE\}/, 'the Size step says the chart is a guide');
  for (const [line, chart] of Object.entries(SHOE_SIZE_CHART)) {
    assert.ok(chart.length >= 8, `${line}: a chart too short to pick from`);
    assert.equal(new Set(chart.map((r) => r.ref)).size, chart.length, `${line}: a size is listed twice`);
    const cm = chart.map((r) => Number(r.cm));
    const eu = chart.map((r) => Number(r.eu));
    for (let i = 1; i < chart.length; i += 1) {
      assert.ok(cm[i]! > cm[i - 1]!, `${line}: the feet do not grow down the chart at row ${i}`);
      assert.ok(eu[i]! > eu[i - 1]!, `${line}: the EU sizes do not grow down the chart at row ${i}`);
    }
  }
  assert.equal(shoeSizeWords(SHOE_SIZE_CHART.women[4]!, 'ph'), 'PH 7 · US 7 · EU 37.5 · 24 cm');
  // The size is optional: tapping the picked size clears it.
  assert.match(designer, /patch\(\{ size: config\.size === r\.ref \? null : r\.ref \}\)/);
});

test('6 · one drawing, from the spec alone, in the real colours', () => {
  const c: ShoeConfig = { ...startingShoeConfig('bride'), heel: 'high', sole: 'red' };
  const spec = shoeFigureSpec(c);
  assert.deepEqual([spec.build, spec.heelShape, spec.hex, spec.soleHex], ['court', 'stiletto', c.colour.hex, SHOE_SOLES.find((s) => s.id === 'red')!.hex]);
  assert.equal(shoeFigureSpec({ ...c, sole: 'match' }).soleHex, c.colour.hex, '“Same as the shoe” is the shoe’s colour');
  assert.equal(shoeFigureSpec(fitShoeConfig({ ...c, type: 'wedge' })).heelShape, 'wedge');
  assert.equal(shoeFigureSpec(fitShoeConfig({ ...c, type: 'block_heel' })).heelShape, 'block');
  assert.equal(shoeFigureSpec(fitShoeConfig({ ...c, type: 'sandals' })).build, 'sandal');
  assert.equal(shoeFigureSpec(startingShoeConfig('groom')).build, 'laced');
  assert.equal(shoeFigureSpec(fitShoeConfig({ ...startingShoeConfig('groom'), type: 'loafer' })).build, 'slip_on');
  // A higher heel stands higher, and a flat is the lowest.
  const lifts = SHOE_HEELS.map((h) => shoeFigureSpec(fitShoeConfig({ ...c, type: 'sandals', heel: h.id })).lift);
  assert.deepEqual([...lifts].sort((a, b) => a - b), lifts);
  assert.equal(new Set(lifts).size, lifts.length);
  assert.doesNotMatch(figure, /ShoeConfig\b/, 'the drawing reads the spec, never the design');
  assert.doesNotMatch(figure, /use(State|Effect|Memo|Id)\(/, 'the drawing has no hooks, so it draws anywhere');
  assert.match(figure, /fill=\{spec\.hex\}/);
  assert.match(figure, /stroke=\{spec\.soleHex\}/);
  // Colours are named once each, and are real hex codes.
  assert.equal(new Set(SHOE_COLOURS.map((x) => x.name)).size, SHOE_COLOURS.length);
  assert.equal(new Set(SHOE_COLOURS.map((x) => x.hex)).size, SHOE_COLOURS.length);
  for (const x of SHOE_COLOURS) assert.match(x.hex, /^#[0-9A-F]{6}$/);
});

test('7 · no money anywhere in the Shoe Maker', () => {
  for (const f of FILES) {
    const src = read(f);
    assert.doesNotMatch(src, /₱|centavos|formatPhp|price_php|retail_catalog|billing_catalog/i, `${f} names money`);
    assert.doesNotMatch(src, /\bfree\b/i, `${f} promises something free`);
  }
  assert.match(designer, /\{shopName\} quotes the price/, 'the designer says who prices the pair');
});

test('8 · in the app for an admin; the shop side is built and opens only for a shop that holds it', () => {
  // Owner, 21 Dec 2026: "make ring maker and other makers live" (specs SHOE_MAKER_PLAN_2026-12-12 S3). The Toolkit tool,
  // the chat's tiles and the invite card are built; a shop opens them only through the one maker door.
  const shoe = makerOf('shoe');
  assert.equal(shoe.built, 'app');
  assert.equal(canOpenMaker({ setnayanAdmin: true }, shoe), true);
  assert.equal(canOpenMaker({ setnayanAdmin: false }, shoe), false);
  // S6, owner 21 Dec 2026: on sale — the shoe row names its Toolkit tool, so a shop that holds it opens it.
  assert.equal(shoe.tool, 'shoe_tool', 'the Shoe Maker is on sale');
  assert.equal(canOpenMaker({ setnayanAdmin: false, shopHolds: true }, shoe), true);
  assert.ok((PAID_STORE_TOOLS as readonly string[]).includes('shoe_tool'), 'the Shoe Maker is a Toolkit tool');
  assert.match(read('lib/makers.server.ts'), /if \(!maker\.tool\) return \{ status: 'ok', data: false \}/, 'a maker with nothing to buy is held by no shop');
  assert.match(read('lib/shoe-maker.server.ts'), /readShopMakerOpen\(admin, vendorProfileId, 'shoe', eventId\)/, 'the shoe gate is the one maker door');
  assert.equal(MAKERS.filter((m) => m.built === 'app').length >= 3, true); // + the Bag Maker (21 Dec 2026)
  const surface = read('app/admin/studio/_surfaces/makers-surface.tsx');
  assert.match(surface, /shoe: ShoePreview/);
  assert.match(surface, /<ShoeDesigner shopName=\{MAKERS_PREVIEW_SHOP\} preview onClose=\{onClose\} onDone=\{onClose\} \/>/, 'the admin preview hands the designer no send');
  assert.match(surface, /lazy\(\(\) => import\('@\/app\/_components\/shoe-maker\/shoe-designer'\)/, 'the designer loads only when an admin opens it');
});

test('9 · the designer: the cake frame, a checked design, an honest send', () => {
  assert.match(designer, /import base from '\.\.\/cake-maker\/cake-designer\.module\.css'/, 'one frame for the makers');
  // A whole tool rises through the ONE full screen: no pop-up of its own (lint:one-pop-up), and every way out is its close.
  assert.match(designer, /<RiseScreen\s+bare="Design a pair of shoes"\s+kind="zoom"\s+data="shoe-designer"/);
  assert.doesNotMatch(designer, /aria-modal|role="dialog"|useModalA11y/, 'the designer built its own pop-up');
  assert.match(designer, /const close = useRiseClose\(\) \?\? onClose;/);
  assert.match(designer, /aria-label="Close" onClick=\{close\}/, 'a way out on a phone');
  assert.match(designer, /aria-label="Back" onClick=\{close\}/, 'and on a computer');
  assert.match(designer, /if \(config && props\.onDone\) props\.onDone\(config\);\s*else props\.onClose\(\);/, 'Done hands the design back; ✕ does not');
  const finish = designer.slice(designer.indexOf('const finish = async'), designer.indexOf('return (', designer.indexOf('const finish = async')));
  assert.ok(finish.indexOf('send(checked.config') > 0 && finish.indexOf('sanitizeShoeConfig(config)') < finish.indexOf('send(checked.config'), 'the design is checked before it leaves');
  assert.ok(finish.indexOf('sanitizeShoeFeet(out)') > 0 && finish.indexOf('sanitizeShoeFeet(out)') < finish.indexOf('send(checked.config'), 'the feet are checked before they leave');
  assert.match(finish, /if \(!checked\.ok\) return setProblem\(checked\.problem\)/, 'a refused design says why');
  assert.match(finish, /if \(preview\) return;/, 'a preview press never sends');
  assert.match(finish, /setState\(r\.ok \? \{ s: 'sent' \} : \{ s: 'failed', message: r\.message \}\)/);
  assert.match(finish, /catch \{\s*setState\(\{ s: 'failed'/, 'a thrown send is a failed send');
  assert.match(designer, /state\.s === 'failed' \? \(\s*<p className=\{base\.warn\} role="alert" data-shoe-not-sent=""/);
  assert.match(designer, /setConfig\(\(c\) => fit\(\{ \.\.\.c, \.\.\.over \}\)\)/, 'every change is snapped to a real shoe');
  assert.match(designer, /const fit = \(c: ShoeConfig\) => \(offer \? fitShoeConfigTo\(c, offer\) : fitShoeConfig\(c\)\);/, 'a change is not snapped to the shop’s library');
  // Every step can be reached, and every step but the last has a Next.
  assert.match(designer, /STEPS\.map\(\(s\) => \(\s*<button key=\{s\} type="button" aria-pressed=\{s === step\}/);
  assert.match(designer, /step !== 'notes' \? \(\s*<ActionButton tone="brand" main icon=\{ArrowRight\} label="Next"/);
});
