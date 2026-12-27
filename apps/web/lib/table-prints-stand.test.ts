/**
 * 🏕 TABLE PRINTS THAT STAND (owner 5 Dec 2026, DECISION_LOG "TABLE PRINTS STAND (TENT FOLD) · VIP TABLES PRINT PREMIUM · WHO GETS
 * THEMED PRINTS AND WHO LOSES THE SETNAYAN MARK"; drawing corpus `prototypes/table_prints_tent_vip_2026-12-05/index.html`).
 *
 *   1. Tent counts — the drawing's event: 7 tables → 7 table tents, one an A4; 22 guests → 4 pages of place tents, six a page,
 *      the VIP ones on their own sheets (12 pages, as drawn).
 *   2. A place card follows its table's Kind — a guest at a VIP table gets the premium card; Regular · Elders · Spare do not.
 *   3. The tier gate, owner verbatim "Plain is FREE · Themed is Plus, Pro and Ultra · no Setnayan is for Ultra only".
 *   4. The codes are unchanged — the same `?t=` / `?g=` payloads, and the SAME code on both sides of every tent.
 *   5. Fold ▾ is remembered per event in `print_details.seating_fold`; an untouched event's JSON stays as it was.
 *
 * 🛡 SABOTAGE (2026-12-05, seen RED, then restored): the place tents laid out in table order, one group (VIP not on their own
 * sheets) → test 1 fails; `seatingPackTierFrom` keyed `themed` on `ultra` alone → test 3 fails.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';
import { layoutSeatingPack, seatingPackCards, seatingPackPageCount, seatingPackTierFrom, type SeatingPackUnit } from './print-seating-pack';
import { parsePrintDetails, serializePrintDetails } from './print-pieces';
import { isVipTable, type TableKind } from './seating';
import type { PrintDoc, PrintOp, PrintSetData } from './print-layout';
import { printLookFor } from './print-pieces';
import { themeColours } from './theme-colours';

const WEB = join(__dirname, '..');
const read = (rel: string) => readFileSync(join(WEB, rel), 'utf8');

/* The drawing's sample event — names, tables and Kinds as drawn. */
const TABLES: Array<{ label: string; kind: TableKind; guests: string[] }> = [
  { label: 'VIP 1', kind: 'vip', guests: ['Lourdes Villanueva', 'Ramon Villanueva', 'Corazon Dimaculangan', 'Ernesto Dimaculangan'] },
  { label: 'VIP 2', kind: 'vip', guests: ['Teresita Magbanua', 'Rodolfo Magbanua', 'Ma. Cristina Salonga', 'Jose Antonio Salonga'] },
  { label: 'Couple', kind: 'vip', guests: ['Cale Dimaculangan', 'Ice Villanueva'] },
  { label: 'Table 4', kind: 'regular', guests: ['Bea Santiago', 'Paolo Reyes', 'Jasmine Abad', 'Miguel Tolentino'] },
  { label: 'Table 5', kind: 'regular', guests: ['Katrina Bautista', 'Enzo Mercado', 'Althea Ramos', 'Joaquin Dela Cruz'] },
  { label: 'Table 6', kind: 'elders', guests: ['Remedios Pangilinan', 'Benigno Pangilinan', 'Aurora Macaraeg', 'Felipe Macaraeg'] },
  { label: 'Table 7', kind: 'spare', guests: [] },
];
/* The route's own rule for premium (`u.members.some(isVipTable)`), on rows shaped as `fetchTables` reads them. */
const UNITS: SeatingPackUnit[] = TABLES.map((t, i) => ({
  label: t.label,
  joined: 1,
  qrRef: `t-${i}`,
  premium: [{ table_kind: t.kind, is_vip: false }].some(isVipTable),
  guests: t.guests.map((name, j) => ({ name, qrRef: `g-${i}-${j}` })),
}));
const VIP_NAMES = TABLES.filter((t) => t.kind === 'vip').flatMap((t) => t.guests);
const pack = (fold: 'flat' | 'tent', extra: Partial<Parameters<typeof layoutSeatingPack>[0]> = {}) =>
  layoutSeatingPack({ coupleName: 'Cale & Ice', dateLabel: '12 June 2027', units: UNITS, signLine: 'Scan to visit our wedding', fold, ...extra });
const words = (d: PrintDoc) => d.ops.flatMap((o) => (o.t === 'path' && o.text ? [o.text.s] : []));
const images = (d: PrintDoc) => d.ops.flatMap((o) => (o.t === 'image' ? [o] : []));
const GOLD_BORDER = (o: PrintOp) => o.t === 'rect' && !o.fill && o.stroke !== undefined && !o.dash && o.sw === 0.9;
const landscape = (d: PrintDoc) => d.w > d.h;

test('1 · tent: 7 tables → 7 table tents, one an A4; 22 guests → 4 place-tent pages, VIP on their own sheets', () => {
  const docs = pack('tent');
  assert.equal(docs.length, 12, 'the drawing’s event is 12 pages in Tent');
  assert.equal(seatingPackPageCount({ units: UNITS, fold: 'tent' }), docs.length, 'the count said beside the picture is not the file');
  const tents = docs.slice(1, 8);
  assert.equal(tents.length, 7);
  tents.forEach((d, i) => {
    assert.ok(!landscape(d), `table tent ${i + 1} is not an A4 portrait sheet`);
    assert.equal(Math.round(d.h), 842);
    assert.ok(words(d).some((w) => w.includes(UNITS[i]!.label.toUpperCase()) || w === UNITS[i]!.label), `table tent ${i + 1} does not name ${UNITS[i]!.label}`);
  });
  const cardPages = docs.slice(8);
  assert.equal(cardPages.length, 4, '22 guests are not 4 pages of place tents');
  assert.ok(cardPages.every(landscape), 'place tents are six to a LANDSCAPE A4');
  // 10 VIP guests → 2 pages (6 + 4); 12 regular → 2 pages (6 + 6). Each guest's face is drawn twice (front and back).
  const perPage = cardPages.map((d) => images(d).length / 2);
  assert.deepEqual(perPage, [6, 4, 6, 6]);
  cardPages.forEach((d, p) => {
    const names = words(d).filter((w) => TABLES.some((t) => t.guests.some((g) => g.includes(w) || w.includes(g.split(' ')[0]!))));
    const vipHere = names.some((n) => VIP_NAMES.some((v) => v.includes(n) || n.includes(v)));
    const regularHere = names.some((n) => !VIP_NAMES.some((v) => v.includes(n) || n.includes(v)));
    if (p < 2) assert.ok(vipHere && !regularHere, `place-tent page ${p + 1} is a VIP sheet but holds a regular card`);
    else assert.ok(regularHere && !vipHere, `place-tent page ${p + 1} is a regular sheet but holds a VIP card — a VIP card is on a regular sheet`);
  });
  /* VIP sheets come first even when the VIP tables are listed last in the seat plan. */
  for (const fold of ['flat', 'tent'] as const) {
    const late = layoutSeatingPack({ coupleName: 'Cale & Ice', dateLabel: null, units: [...UNITS].reverse(), signLine: 'x', fold });
    const first = late[8]!;
    assert.ok(words(first).some((w) => VIP_NAMES.some((v) => v.startsWith(w) || w.startsWith(v.split(' ')[0]!))), `${fold}: the first card sheet is not a VIP sheet`);
    assert.ok(!words(first).some((w) => TABLES.filter((t) => t.kind !== 'vip').some((t) => t.guests.some((g) => g.startsWith(w)))), `${fold}: a regular card is on a VIP sheet`);
  }
  /* Flat stays as shipped in count and order (directory, a sign per table, place cards eight a page) — with VIP on their own sheets. */
  const flat = pack('flat');
  assert.equal(flat.length, 12);
  assert.equal(seatingPackPageCount({ units: UNITS, fold: 'flat' }), flat.length);
  assert.deepEqual(seatingPackCards(UNITS).slice(0, VIP_NAMES.length).map((c) => c.name), VIP_NAMES, 'VIP cards are not sorted first');
});

test('2 · a place card follows its table’s Kind: VIP prints premium; Regular, Elders and Spare print regular', () => {
  for (const fold of ['flat', 'tent'] as const) {
    const docs = pack(fold);
    const cardPages = docs.slice(8);
    assert.ok(cardPages.slice(0, 2).every((d) => d.ops.some(GOLD_BORDER)), `${fold}: a VIP card page has no gold double border`);
    assert.ok(cardPages.slice(2).every((d) => !d.ops.some(GOLD_BORDER)), `${fold}: a regular card wears the premium border`);
    // The table signs follow the same Kind.
    const signs = docs.slice(1, 8);
    signs.forEach((d, i) => assert.equal(d.ops.some(GOLD_BORDER), TABLES[i]!.kind === 'vip', `${fold}: ${TABLES[i]!.label} (${TABLES[i]!.kind}) prints the wrong style`));
    // The premium style carries the couple's monogram ("C & I" in a ring, from the couple's names).
    assert.ok(words(signs[0]!).includes('C & I'), `${fold}: the VIP sign has no monogram`);
    assert.ok(!words(signs[3]!).includes('C & I'), `${fold}: a regular sign carries the monogram`);
  }
  // One guest at a VIP table, alone (View as ▾): still premium, still one page.
  const one = layoutSeatingPack({ coupleName: 'Cale & Ice', dateLabel: null, units: [{ ...UNITS[0]!, guests: UNITS[0]!.guests.slice(0, 1) }], signLine: 'x', cardsOnly: true, fold: 'tent' });
  assert.equal(one.length, 1);
  assert.ok(one[0]!.ops.some(GOLD_BORDER), 'a VIP guest’s own card is not premium');
});

test('3 · the tier gate: free → Plain with the line; Plus/Pro/Ultra → themed; Ultra alone → no Setnayan', () => {
  const free = seatingPackTierFrom({ holdsTheme: false, ultra: false, theme: 'hagdan' });
  assert.deepEqual(free, { themed: false, brand: 'line' }, 'a free event printed themed, or without the free line');
  for (const plan of ['Event Plus', 'Event Pro']) {
    assert.deepEqual(seatingPackTierFrom({ holdsTheme: true, ultra: false, theme: 'hagdan' }), { themed: true, brand: 'mark' }, `${plan}: not themed, or the mark came off (Ultra only)`);
  }
  assert.deepEqual(seatingPackTierFrom({ holdsTheme: true, ultra: true, theme: 'hagdan' }), { themed: true, brand: 'none' }, 'Ultra still carries Setnayan');
  assert.deepEqual(seatingPackTierFrom({ holdsTheme: true, ultra: true, theme: 'house' }), { themed: false, brand: 'none' }, 'Classic is Plain whatever is held');
  /* The reads are the whole-Hub holding and the Ultra SKU — never the Pro plan gate. */
  const tier = stripComments(read('lib/seating-pack-tier.server.ts'));
  assert.match(tier, /eventHubOwnership\(admin, eventId\)\)\s*\.then\(\(o\) => o\.full\)/);
  assert.match(tier, /eventSkuActive\(admin, eventId, EVENT_ULTRA_SKU\)/);
  assert.doesNotMatch(tier, /eventProPlanActive|eventHubPartActive/, 'themed is read from the Pro plan or a part, not the whole Hub (Plus, Pro, Ultra)');
  /* The pack draws what the gate says: the route hands the tier's brand and only a held theme to the layout. */
  const route = read('app/dashboard/[eventId]/seating/print/route.ts');
  assert.match(route, /const tier = await seatingPackTier\(eventId, printThemeFor\(/);
  assert.match(route, /const set = tier\.themed \? await loadPrintSet\(/, 'the theme is loaded for an event that does not hold it');
  assert.match(route, /layoutSeatingPack\(\{[^}]*theme, brand: tier\.brand, cardsOnly, signsOnly \}\)/);
  /* And the pages carry exactly that: the line on every free page, nothing with Ultra. */
  const brands = (docs: PrintDoc[]) => docs.map((d) => d.ops.filter((o) => o.t === 'path' && o.brand).length);
  assert.ok(brands(pack('tent')).every((n) => n === 1), 'a free tent page is not branded exactly once');
  assert.ok(brands(pack('tent', { brand: 'none' })).every((n) => n === 0), 'an Ultra page still carries Setnayan');
  assert.ok(brands(pack('flat', { brand: 'none' })).every((n) => n === 0), 'an Ultra flat page still carries Setnayan');
});

test('4 · the codes are unchanged — same payloads, and the SAME code on both sides of every tent', () => {
  const route = read('app/dashboard/[eventId]/seating/print/route.ts');
  assert.match(route, /png\(`\$\{site\}\?t=\$\{u\.lead\.public_id\}`\)/, 'the table’s code payload moved');
  assert.match(route, /png\(`\$\{site\}\?g=\$\{codes\.get\(g\.qrRef\.slice\(2\)\)\}`\)/, 'the guest’s code payload moved');
  assert.match(route, /qrRef: `t-\$\{u\.key\}`/);
  assert.match(route, /qrRef: withCodes \? `g-\$\{g\.guest_id\}` : null/);
  const docs = pack('tent');
  docs.slice(1, 8).forEach((d, i) => {
    const refs = images(d).map((o) => o.ref);
    assert.deepEqual(refs, [UNITS[i]!.qrRef, UNITS[i]!.qrRef], `table tent ${i + 1}: not its own code on both sides`);
    assert.deepEqual(images(d).map((o) => Boolean(o.flip)), [true, false], 'the back is not turned half a turn');
  });
  const guestRefs = docs.slice(8).flatMap((d) => images(d).map((o) => o.ref));
  const want = seatingPackCards(UNITS).flatMap((c) => [c.qrRef, c.qrRef]);
  assert.deepEqual(guestRefs, want, 'a place tent is not its guest’s own code on both sides');
  /* Papic tagging reads those payloads, untouched by this build. */
  assert.doesNotMatch(read('app/api/papic/guest-tag/route.ts'), /seating_fold|SeatingFold/);
});

test('5 · Fold ▾ is remembered per event; an untouched event’s print_details stays byte for byte', () => {
  const untouched = parsePrintDetails({ opening_line: 'Hello' });
  assert.equal(untouched.seatingFold, undefined);
  assert.ok(!('seating_fold' in serializePrintDetails(untouched)), 'an event that never picked a fold gained a key');
  const tent = parsePrintDetails(serializePrintDetails({ ...untouched, seatingFold: 'tent' }));
  assert.equal(tent.seatingFold, 'tent');
  assert.equal(parsePrintDetails({ seating_fold: 'sideways' }).seatingFold, undefined, 'an unknown fold was kept');
  /* The one writer and its readers. */
  const post = read('app/api/hub-print/[piece]/route.ts');
  assert.match(post, /if \(piece === 'seating-fold'\) \{[\s\S]*?updatePrintDetails\(admin, eventId, \(now\) => \(\{ \.\.\.now, seatingFold: parseSeatingFold\(asked\) \}\)\)/);
  assert.match(read('app/dashboard/[eventId]/seating/print/route.ts'), /parsePrintDetails\(\(event as \{ print_details\?: unknown \}\)\.print_details\)\.seatingFold \?\? 'flat'/, 'the pack does not fall back to the remembered fold');
  assert.match(read('app/dashboard/[eventId]/launch/page.tsx'), /seatingFold: stored\.seatingFold \?\? 'flat'/, 'the Prints row is not handed the remembered fold');
  const pick = read('app/dashboard/[eventId]/launch/_components/seating-fold-pick.tsx');
  assert.match(pick, /fetch\('\/api\/hub-print\/seating-fold', \{ method: 'POST'/);
  assert.match(pick, /router\?\.refresh\(\)/, 'a kept fold does not redraw the row');
});

test('6 · a flat sign’s line sits clear below its code — themed premium (with the picture), themed regular and plain', () => {
  /* Controller review of #8776: on the themed VIP sign the picture pushed the words down and the code covered "Scan to visit
     our wedding". The line's outline must start below the code's plate (the image plus its 4 pt), on every sign. */
  const look = { ...printLookFor('hagdan' as never, themeColours('hagdan' as never, null)), brand: 'mark' as const };
  const data = { names: { first: 'Cale', second: 'Ice' }, initials: 'C & I', monogram: null, hasStill: true } as unknown as PrintSetData;
  const topOf = (d: string) => Math.min(...[...d.matchAll(/-?\d+(?:\.\d+)?\s+(-?\d+(?:\.\d+)?)/g)].map((m) => Number(m[1])));
  const ys = (d: string) => [...d.matchAll(/-?\d+(?:\.\d+)?\s+(-?\d+(?:\.\d+)?)/g)].map((m) => Number(m[1]));
  const bottomOf = (d: string) => Math.max(...ys(d));
  /* …and a VIP table named "Table 9" (the tallest words: TABLE, a large number) — the picture's band gives way. */
  const units: SeatingPackUnit[] = [...UNITS, { label: 'Table 9', joined: 1, qrRef: 't-9', premium: true, guests: [] }];
  const path = (doc: PrintDoc, s: string) => doc.ops.find((o): o is Extract<PrintOp, { t: 'path' }> => o.t === 'path' && o.text?.s === s);
  let checked = 0;
  for (const theme of [null, { look, data, mode: 'screen' as const, foil: false }]) {
    for (const doc of layoutSeatingPack({ coupleName: 'Cale & Ice', dateLabel: '12 June 2027', units, signLine: 'Scan to visit our wedding', fold: 'flat', theme, brand: theme ? 'mark' : 'line' })) {
      for (const u of units) {
        const qr = images(doc).find((o) => o.ref === u.qrRef);
        const line = path(doc, 'Scan to visit our wedding');
        if (!qr || !line) continue;
        checked += 1;
        const name = `${theme ? 'themed' : 'plain'} ${u.label}${u.premium ? ' (VIP)' : ''}`;
        assert.ok(topOf(line.d) >= qr.y + qr.h + 4, `${name}: the line starts at ${topOf(line.d).toFixed(1)}, under the code's plate (${(qr.y + qr.h + 4).toFixed(1)})`);
        const names = path(doc, 'Cale & Ice');
        if (theme && names) assert.ok(qr.y - 4 >= bottomOf(names.d), `${name}: the code's plate (${(qr.y - 4).toFixed(1)}) rides up into the names (${bottomOf(names.d).toFixed(1)})`);
      }
    }
  }
  assert.equal(checked, units.length * 2, 'not every sign was measured');
});
