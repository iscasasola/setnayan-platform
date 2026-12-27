/**
 * A LONG LIST PRINTS IN PARTS (lib/print-parts.ts): a file of every guest is drawn whole before it leaves, so a list longer than
 * one file holds is answered with its parts, each its own file. Together the parts hold every guest once; a list that fits is
 * one file, as before.
 *
 * And a file is packed as it is drawn (lib/print-render-pdf.ts): each picture and each finished page, so what is held while it is
 * made grows with the file, not with its drawing steps.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PDFContentStream, PDFDocument, PDFRawStream } from 'pdf-lib';
import { PRINT_PART_GUESTS, askedPart, partFile, partMovedResponse, partRanges, partsOf, partsResponse, printParts } from './print-parts';
import { layoutPasses } from './print-layout';
import { formatFor, printLookFor } from './print-pieces';
import { renderImposedPdf } from './print-render-pdf';
import { layoutSeatingPack } from './print-seating-pack';
import { stressEvent } from './printed-pass-stress.fixture';
import { stripComments } from './strip-comments';

const list = (n: number) => Array.from({ length: n }, (_, i) => ({ guest_id: `g-${i}`, first_name: `Lab ${i}`, last_name: `Ñame ${String(i).padStart(4, '0')}` }));
const ask = (query: string) => new URLSearchParams(query);

test('the parts hold every guest once, in the list’s order, and no part is over what one file holds', () => {
  for (const n of [1, PRINT_PART_GUESTS, PRINT_PART_GUESTS + 1, 1005, 2400]) {
    const rows = list(n);
    const parts = printParts(rows, 'Passes');
    const drawn = parts.flatMap((p) => {
      const got = askedPart(rows, ask(p.query));
      assert.equal(got.k, 'rows');
      return got.k === 'rows' ? [...got.rows] : [];
    });
    assert.deepEqual(drawn, rows, `${n} guests`);
    const sizes = partRanges(n).map((r) => r.to - r.from + 1);
    assert.ok(Math.max(...sizes) <= PRINT_PART_GUESTS && Math.max(...sizes) - Math.min(...sizes) <= 1, `${n}: ${sizes}`);
  }
});

test('a part’s name says where to look, also when one surname is on both sides of a border or fills a whole part', () => {
  const of = (...names: string[]) => names.map((n, i) => ({ guest_id: `g-${i}`, last_name: n.split(', ')[0]!, first_name: n.split(', ')[1]! }));
  const names = (rows: ReturnType<typeof of>) => printParts(rows, 'Passes', undefined, 2).map((p) => p.names);
  assert.deepEqual(names(of('Abad, Lab', 'Cruz, Lab', 'Diaz, Lab', 'Reyes, Lab')), ['Abad to Cruz', 'Diaz to Reyes'], 'surnames alone where they are enough');
  assert.deepEqual(names(of('Abad, Lab', 'Santos, Ana', 'Santos, Mila', 'Yu, Lab')), ['Abad to Santos, Ana', 'Santos, Mila to Yu'], 'one surname across the border');
  assert.deepEqual(names(of('Santos, Ana', 'Santos, Bea', 'Santos, Carl', 'Santos, Dan')), ['Santos, Ana to Santos, Bea', 'Santos, Carl to Santos, Dan'], 'nothing but one surname');
  assert.deepEqual(names([{ guest_id: 'a', last_name: '—', first_name: 'Ana' }, { guest_id: 'b', last_name: '—', first_name: 'Ana' }, { guest_id: 'c', last_name: '—', first_name: 'Ben' }]), ['Ana', 'Ben'], 'one name only');
  const tables = printParts(of('Cruz, Ana', 'Yu, Ben', 'Abad, Carl', 'Lim, Dan'), 'Place cards', (r) => (r.guest_id === 'g-0' ? 'Table 1' : 'Table 2'), 2, (r) => `Table, ${r.first_name}`);
  assert.deepEqual(tables.map((p) => p.names), ['Table 1 to Table, Ben', 'Table, Carl to Table, Dan']);
});

test('a list that fits is one file with no part in its name; a longer one is answered with its parts', () => {
  const fits = askedPart(list(PRINT_PART_GUESTS), ask(''));
  assert.ok(fits.k === 'rows' && fits.rows.length === PRINT_PART_GUESTS && fits.tag === '');
  assert.equal(askedPart(list(PRINT_PART_GUESTS + 1), ask('')).k, 'parts');
});

test('a part of a list that has changed since is refused, also when it is as long as before', () => {
  const rows = list(1005);
  const [, second] = printParts(rows, 'Passes');
  const swapped = [...rows.slice(1), { guest_id: 'g-new', first_name: 'New', last_name: 'Guest' }];
  assert.equal(askedPart(swapped, ask(second!.query)).k, 'moved', 'one out, one in');
  assert.equal(askedPart(rows.slice(1), ask(second!.query)).k, 'moved', 'one out');
  for (const q of ['part=2', 'part=0&of=1005', 'part=x&of=1005', 'part=99&of=1005']) assert.equal(askedPart(rows, ask(q)).k, 'moved', q);
});

test('the parts reach the button with their names, and each has its own address and file', () => {
  const parts = printParts(list(1005), 'Passes');
  const res = partsResponse(parts);
  assert.equal(res.status, 409);
  assert.deepEqual(partsOf(res), parts);
  assert.match(parts[0]!.label, /^Passes 1 to \d+$/);
  assert.equal(parts[0]!.names?.startsWith('Ñame 0000 to '), true);
  assert.equal(partsOf(partMovedResponse()), null);
  const one = partFile({ href: '/api/x?event=1', file: 'ana-ben-passes.pdf' }, parts[1]!, 1, parts.length);
  assert.equal(one.href, `/api/x?event=1&${parts[1]!.query}`);
  assert.equal(one.file, `ana-ben-passes-2-of-${parts.length}.pdf`);
});

test('a long seating pack: its first part is the table list and signs, and the cards are in the others', () => {
  const guest = (name: string) => ({ name, qrRef: null });
  const units = [1, 2].map((n) => ({ label: `Table ${n}`, premium: false, guests: [guest(`Lab ${n}a`), guest(`Lab ${n}b`)], qrRef: null })) as unknown as Parameters<typeof layoutSeatingPack>[0]['units'];
  const pack = { coupleName: 'Lab & Lab', dateLabel: null, units, signLine: 'Scan' };
  const whole = layoutSeatingPack(pack).length;
  const signs = layoutSeatingPack({ ...pack, signsOnly: true }).length;
  const cards = layoutSeatingPack({ ...pack, cardsOnly: true }).length;
  assert.equal(signs, 3, 'the list, and a sign for each table');
  assert.equal(signs + cards, whole);
});

test('Everything never leaves out a piece that comes in parts: a list too long is said before anything is drawn', () => {
  const route = stripComments(readFileSync(join(__dirname, '../app/api/hub-print/[piece]/route.ts'), 'utf8'));
  const all = route.slice(route.indexOf('async function everythingPdf('));
  const refused = all.indexOf('if (rows.length > PRINT_PART_GUESTS) return everythingTooLong();');
  assert.ok(refused > 0 && refused < all.indexOf('loadGuestPasses('));
  assert.match(all, /if \(partsOf\(res\)\) return everythingTooLong\(\);\s*if \(!res\.ok/);
});

test('every finished page is packed when the next is begun, and the file still opens with all its pages', async () => {
  const f = formatFor('passes', 'calling-card')!;
  const passes = Array.from({ length: 24 }, (_, i) => ({ name: `Lab Guest ${i}`, seat: `Table ${i}`, qrRef: null, serial: null }));
  const docs = layoutPasses({ look: printLookFor('house'), data: stressEvent({ long: false, logo: false, still: false, nfc: false, round: false, mark: false }), mode: 'print', foil: false, format: 'calling-card' }, passes);
  const save = PDFDocument.prototype.save;
  let held = { open: -1, packed: -1 };
  PDFDocument.prototype.save = function (this: PDFDocument, ...a: Parameters<typeof save>) {
    const all = this.context.enumerateIndirectObjects().map(([, o]) => o);
    held = { open: all.filter((o) => o instanceof PDFContentStream).length, packed: all.filter((o) => o instanceof PDFRawStream).length };
    return save.apply(this, a);
  };
  try {
    const bytes = await renderImposedPdf(docs, {}, { ...f.sheet!, title: 'Lab' });
    const pages = (await PDFDocument.load(bytes)).getPageCount();
    assert.ok(pages >= 2);
    assert.equal(held.open, 0, 'a page’s drawing steps are still held when the file is saved');
    assert.ok(held.packed >= pages);
  } finally {
    PDFDocument.prototype.save = save;
  }
});
