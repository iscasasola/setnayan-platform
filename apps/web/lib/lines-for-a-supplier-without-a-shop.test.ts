/** What the Suppliers pages say about a supplier nobody runs here, and to somebody who doesn't see payments. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { NEXT_WITH_THE_HOSTS, bookedView, type BookedFacts } from './booked-rows';
import { BOOK_STATUS_PAY, type TeamRow } from './your-team-rows';

const row = (pill: string): TeamRow =>
  ({ group: 'booked', vendorId: 'v', name: 'Lake House', service: 'Venue', pill: { text: pill, tone: 'warn' }, next: 'x', action: null }) as unknown as TeamRow;
const facts: BookedFacts[] = [{ vendorId: 'v', groupId: null, own: true, shopId: null, pricePhp: null, threadId: null, moneyMoved: false, lockRequestExpiresAt: null }];

test('a seat without Budget & payments is not asked for a price, and reads no count of missing ones', () => {
  const hidden = bookedView({ rows: [row(BOOK_STATUS_PAY)], facts, money: null, moneyHidden: true });
  assert.deepEqual(hidden.booked[0]!.next, { kind: 'said', text: NEXT_WITH_THE_HOSTS, needsYou: false });
  assert.equal(hidden.booked[0]!.pill.text, 'Booked');
  assert.equal(hidden.unpriced, null);
  assert.ok(!hidden.booked[0]!.verbs.some((v) => v.key === 'set_price' || v.key === 'pay'));
});

test('a host still is', () => {
  const host = bookedView({ rows: [row(BOOK_STATUS_PAY)], facts, money: [], plans: new Map() });
  assert.equal(host.booked[0]!.next.kind, 'set_price');
  assert.equal(host.unpriced, 1);
  assert.equal(host.booked[0]!.pill.text, BOOK_STATUS_PAY);
});

const D = 'app/dashboard/[eventId]/vendors/';
test('the cancel question promises a word and a calendar only where there is a shop', () => {
  const b = readFileSync(D + '_components/cancel-booking-button.tsx', 'utf8');
  assert.match(b, /\{hasShop \? \([\s\S]{0,400}their calendar[\s\S]{0,200}\) : \(\s*<p>[\s\S]{0,200}please tell them yourself/);
  assert.match(b, /hasShop \? `Booking with \$\{vendorName\} cancelled — your date is open again on their calendar\.` : `Booking with \$\{vendorName\} cancelled\.`/);
  assert.match(readFileSync(D + '_components/booked-row.tsx', 'utf8'), /hasShop=\{!own\}/);
});

test('hosts who left them are offered no price to change and nothing to add', () => {
  const page = readFileSync(D + '[vendorId]/workspace/page.tsx', 'utf8');
  assert.match(page, /const paymentModeSection = left \? null :/);
  assert.match(page, /\{left && changeOrders\.length === 0 \? null : <ChatReadOnly value=\{!isHost \|\| left\}>\s*<ChangeOrderTrail/);
  assert.match(page, /readOnly=\{!isHost \|\| left\}/);
  assert.match(page, /ended=\{left \|\| hasEnded\}/);
  const lines = readFileSync('app/dashboard/[eventId]/_components/vendor-itemization-card.tsx', 'utf8');
  assert.equal(lines.match(/li\.due_date && !ended \? \(/g)?.length, 2, 'a line of an ended booking still names a day to pay');
  assert.match(page, /isHost && !hasEnded \? ' Log a payment above/);
});
