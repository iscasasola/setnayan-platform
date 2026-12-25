/**
 * 📱 AT 360 PX NOTHING IS HIDDEN, OVERLAPPED OR LEFT ON A DOT (walk, 24 Dec 2026).
 *   · the pins folded to one row hid the Waiting line and did not say so;
 *   · "Where" was squeezed under its own width and ran over its ⓘ;
 *   · a Team row cut its service and its chapters to one line;
 *   · a payment's row wrapped and ended on a "·".
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DOT } from './dot';

const read = (p: string) => readFileSync(p, 'utf8');
const TEAM = 'app/dashboard/[eventId]/vendors/_components';

test('the folded pins count the ones that wait', () => {
  assert.match(read('app/_components/chat/chat-pins.tsx'), /kicker=\{wLine \? `Due now · \$\{wLine\}` : 'Due now'\}/);
});

test('a row’s name keeps its own width; the pill gives way', async () => {
  const src = read('app/_components/form-row.tsx');
  assert.match(src, /className="sn-row-name flex min-w-min flex-1 items-center"/);
  const { FORM_PILL_CLASS, FORM_PICK_CLASS } = await import('@/app/_components/form-row');
  for (const c of [FORM_PILL_CLASS, FORM_PICK_CLASS]) {
    assert.ok(c.split(/\s+/).includes('shrink') && !c.split(/\s+/).includes('flex-none'), c);
  }
});

test('a Team row wraps its lines before it cuts them', () => {
  const where = read(`${TEAM}/booked-where.tsx`);
  const line = where.slice(where.indexOf('export function BookedWhereLine'), where.indexOf('export function QuoteWhereFact'));
  assert.equal(line.match(/line-clamp-2/g)?.length, 3);
  assert.doesNotMatch(line, /\btruncate\b/);
  assert.match(read(`${TEAM}/booked-row.tsx`), /line-clamp-2 text-\[13px\] leading-snug text-ink\/70">\s+\{\[row\.service, row\.own/);
});

test('the dot goes down with the words it introduces', () => {
  assert.equal(DOT, ' ·\u00A0');
  const history = read('app/_components/payment-history-list.tsx');
  assert.doesNotMatch(history, /\} ·<\/span>/);
  assert.match(history, /overflow-hidden/);
  for (const f of [
    `${TEAM}/booked-row.tsx`,
    'app/dashboard/[eventId]/budget/_components/budget-sheets.tsx',
    'app/dashboard/[eventId]/_components/vendor-itemization-card.tsx',
    'app/dashboard/[eventId]/vendors/[vendorId]/workspace/_components/payment-asks-card.tsx',
    'app/vendor-dashboard/messages/[threadId]/_components/vendor-payment-live.tsx',
  ]) {
    assert.match(read(f), /\$\{DOT\}/, f);
    assert.doesNotMatch(read(f), /` · \$\{p\.method\}/, f);
  }
});
