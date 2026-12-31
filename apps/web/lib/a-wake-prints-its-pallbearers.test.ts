/**
 * 🕯 Owner 31 Dec 2026: "Rename entourage to pallbearers on the printed invitation too." A wake's printed Entourage
 * card is headed "The Pallbearers" (its continued pages too), the Our Day poster's rolls read "The pallbearers", the
 * prints list names the piece "The Pallbearers" and the poster builder's toggle reads "The pallbearers" — all from
 * `entourageWord`, keyed on the solemn register the print set already reads for "In loving memory of".
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { layoutPieceDocs, type PrintSetData } from './print-layout';
import { plainPrintLook } from './print-hub-look';
import { stressEvent } from './printed-pass-stress.fixture';

const read = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8');

/** Every word the card draws (text is drawn as paths that keep their words, `PrintTextMeta.s`). */
function wordsOn(data: PrintSetData): string {
  const docs = layoutPieceDocs('entourage', { look: plainPrintLook(), data, mode: 'print', foil: false });
  return docs.flatMap((d) => d.ops).map((op) => (op.t === 'path' && op.text ? op.text.s : '')).join(' | ');
}

const base = () => stressEvent({ long: false, logo: false, still: false, nfc: false, round: false, mark: false });

test('a wake’s Entourage card is headed "Pallbearers"', () => {
  const words = wordsOn({ ...base(), solemn: true });
  assert.match(words, /pallbearers/i);
  assert.doesNotMatch(words, /entourage/i);
  assert.match(words, /Your pallbearers print here once roles are set/, 'the empty card’s line, in the plural');
});

test('every other card keeps "Entourage"', () => {
  const words = wordsOn({ ...base(), solemn: false });
  assert.match(words, /entourage/i);
  assert.doesNotMatch(words, /pallbearers/i);
  assert.match(wordsOn(base()), /entourage/i, 'absent = not solemn');
});

test('the print set hands the layout its solemn register', () => {
  assert.match(read('lib/print-set.server.ts'), /eyebrow: isWedding \? 'The wedding of' : solemn \? 'In loving memory of' : 'Celebrating',\n[^\n]*\n\s+solemn,/);
});

test('the poster rolls, the prints list and the poster toggle ask entourageWord', () => {
  const layout = read('lib/print-layout.ts');
  assert.match(layout, /entourageHead: entourageWord\(data\.solemn\)\.the/);
  assert.match(layout, /sectionHead\(o, look, show\.entourageHead \?\? 'The entourage'/);
  assert.match(read('app/dashboard/[eventId]/prints/prints-to-save.tsx'), /key === 'entourage' \? `The \$\{entourageWord\(solemn\)\.label\}`/);
  assert.match(read('app/dashboard/[eventId]/launch/_components/day-poster-builder.tsx'), /k === 'entourage' \? entourageWord\(boot\.solemn\)\.the : DAY_POSTER_SHOW_LABEL\[k\]/);
  assert.match(read('app/dashboard/[eventId]/launch/page.tsx'), /solemn: eventWordsFromProfile\(detailsProfile\)\.solemn,/);
  assert.match(read('app/dashboard/[eventId]/launch/_components/maker-prints.tsx'), /solemn: input\.solemn === true,/);
});
