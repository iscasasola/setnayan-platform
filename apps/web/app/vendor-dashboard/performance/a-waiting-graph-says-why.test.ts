/**
 * 📊 A graph the shop picked and that is not drawn says why, and the count beside "Business" counts only what is drawn.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { graphsWaiting, graphsWaitingLine } from '@/lib/graphs-waiting';
import { stripComments } from '@/lib/strip-comments';

type View = Parameters<typeof graphsWaiting>[0];
const few: View = {
  bench: { show: true, unread: false, rows: null },
  price: { show: true, unread: false, positioned: null, emptyWhy: 'no_data' },
};

test('too few similar shops: both are named, in one line', () => {
  const waiting = graphsWaiting(few, ['opened', 'bench', 'price']);
  assert.deepEqual(waiting, ['bench', 'price']);
  assert.equal(graphsWaitingLine(waiting), '“Compared with similar suppliers” and “Where your price sits” show when enough similar shops are on Setnayan.');
  assert.equal(graphsWaitingLine(['price']), '“Where your price sits” shows when enough similar shops are on Setnayan.');
});

test('a graph that is not picked, that is drawn, or that has another reason is not named', () => {
  assert.deepEqual(graphsWaiting(few, ['opened']), []);
  assert.equal(graphsWaitingLine([]), null);
  // A refused read draws its own failure; a shop with no starting price is asked for one on the card.
  assert.deepEqual(graphsWaiting({ bench: { ...few.bench, unread: true }, price: { ...few.price, unread: true } }, ['bench', 'price']), []);
  assert.deepEqual(graphsWaiting({ ...few, price: { ...few.price, emptyWhy: 'no_own_price' } }, ['price']), []);
  assert.deepEqual(graphsWaiting({ bench: { ...few.bench, show: false }, price: { ...few.price, show: false } }, ['bench', 'price']), []);
});

test('the count is taken from the cards that were drawn, and the Store says "added", not "on"', () => {
  const src = (p: string) => stripComments(readFileSync(p, 'utf8'));
  const carousel = src('app/vendor-dashboard/performance/_components/analytics-carousel.tsx');
  assert.match(carousel, /if \(!g\) continue;[\s\S]*const graphCount = cards\.length;/);
  assert.match(carousel, /formatCount\(graphCount\)/);
  assert.match(src('app/vendor-dashboard/shop/store/_components/store-screens.tsx'), /\$\{d\.on\.length\} added to your Analytics\./);
});
