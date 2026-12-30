/**
 * 📱 THE SHOP'S DAY ON A PHONE (walk with real taps, 390 px, 24 Dec 2026). What was found dead, doubled or stale:
 *   1 · "Update this quote" and "Send a new quotation" moved the address and left the chat on screen: a dead press.
 *   2 · Accepting an update landed, and the card still offered Accept; the second press said it had not gone through.
 *   3 · Two bars offered the same booking ask, one line apart, each opening a different answer.
 *   4 · The booking ask's panel ran flush to both edges of the phone.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripComments } from '@/lib/strip-comments';
import { hostInitials } from '@/lib/chat-hosts';
import { monthOnArrival } from '@/app/vendor-dashboard/customers/segments';
import { closureReason, dayAnswerOf } from '@/lib/vendor-dates';
import { ownPageDoor } from './picked-url-page';

const code = (p: string) => stripComments(readFileSync(p, 'utf8'));
const O = 'https://x.test';
const PAGE = '/vendor-dashboard/clients/e1';

test('1 · a link to this same screen with a page to turn to is a door of its own', () => {
  assert.deepEqual(ownPageDoor(`${PAGE}?tab=quote`, O, PAGE), { tab: 'quote', part: '' });
  assert.deepEqual(ownPageDoor(`${O}${PAGE}?tab=quote#payment-asks`, O, PAGE), { tab: 'quote', part: 'payment-asks' });
  assert.equal(ownPageDoor(PAGE, O, PAGE), null);
  assert.equal(ownPageDoor(`${PAGE}?tab=quote&template=1`, O, PAGE), null, 'more asked of the server: it goes there');
  assert.equal(ownPageDoor('/vendor-dashboard/clients/e2?tab=quote', O, PAGE), null);
  assert.equal(ownPageDoor(`https://y.test${PAGE}?tab=quote`, O, PAGE), null);
  assert.equal(ownPageDoor('http://[', O, PAGE), null);
  assert.match(code('app/_components/picked/picked-shell.tsx'), /ownPageDoor\(link\.href, window\.location\.origin, pagePath\)[\s\S]{0,260}nav\.select\(door\.tab\)/);
});

test('2 · the cards are read again when the server draws the thread again', () => {
  const src = code('app/_components/chat-message-stream.tsx');
  assert.match(src, /const serverDraw = initialMessages;/);
  assert.equal(src.match(/, serverDraw\]\);/g)?.length, 3, 'the quote, the meeting and the change cards');
});

test('3 · one door to the booking ask: the row stands only where no pin does', () => {
  assert.match(code('app/vendor-dashboard/messages/[threadId]/page.tsx'), /const askRow = askOpen && toolsMounted && !askPin \? <ThreadAskRow \/> : null;/);
});

test('4 · a risen tool keeps the page\'s side room', () => {
  assert.match(code('app/_components/chat/thread-tool-rise.tsx'), /<div className="px-4 pb-4" data-thread-tool-rise-body="">\{children\}<\/div>/);
});

test('5 · a host with no name yet is an H beside the word Host, never an empty dot', () => {
  assert.equal(hostInitials({ firstName: null, name: null }), 'H');
  assert.equal(hostInitials({ firstName: 'Ana', name: 'Ana Cruz' }), 'AC');
});

test('6 · the month in its sheet keeps the page\'s side room, and a tapped day is brought into view', () => {
  const sheet = readFileSync('app/vendor-dashboard/customers/_components/clients-month-sheet.tsx', 'utf8');
  assert.match(sheet, /className="px-4 pb-4[^"]*" data-clients-month-sheet=""/);
  assert.match(sheet, /'\[data-dates-picked-col\]'\)\?\.scrollIntoView\(\{ block: 'nearest'/);
});

test('7 · a blocked day says "Not available" once, then its own reason if it has one', () => {
  assert.equal(closureReason('Not available'), '');
  assert.equal(closureReason('Unavailable'), '');
  assert.equal(closureReason('Family trip'), 'Family trip');
  assert.equal(dayAnswerOf({ schedules: 1, capacity: 1, taken: 0, asking: 0, closedWhy: 'Not available', partWords: [] })?.line, 'nothing new can take it');
});

test('8 · a save that lands on Clients is not hidden under the month', () => {
  assert.equal(monthOnArrival({ seg: 'dates' }), true);
  assert.equal(monthOnArrival({ seg: 'dates', notice: 'client_imported' }), false);
});

test('9 · the one late part of the supplier layout has its own boundary, so a page is never drawn twice', () => {
  const layout = code('app/vendor-dashboard/layout.tsx');
  assert.match(layout, /<Suspense fallback=\{null\}>\s*(\{\s*\}\s*)?<PromoFreeWindowBannerVendor\b/);
  assert.match(layout, /<Arriving>\{rise\}<\/Arriving>/);
  assert.doesNotMatch(layout, /^\s*\{rise\}\s*$/m, 'the slot stands bare in the <div>');
  // The page itself is a late child too: never directly in the entrance's <div>.
  assert.match(code('components/page-enter.tsx'), /<Arriving>\{children\}<\/Arriving>\s*<\/div>/);
  // The shell around every signed-in page holds it the same way, in both of its shapes.
  const shell = code('app/_components/frontdoor/front-door-shell.tsx');
  assert.equal((shell.match(/'fd-col fd-bleed' : 'fd-col'\}>\s*<Arriving>\{children\}<\/Arriving>/g) ?? []).length, 2);
  assert.equal((shell.match(/'fd-col fd-bleed' : 'fd-col'/g) ?? []).length, 2);
});

test('10 · a new inquiry has one answer bar: the card with the three answers, or the band when the card was not read', () => {
  const thread = code('app/vendor-dashboard/messages/[threadId]/page.tsx');
  const band = thread.slice(thread.indexOf('New inquiry.'), thread.indexOf('label="Talk to them"'));
  assert.match(band, /\{askLines \|\| !mayAnswer \? null : \(\s*<div className="flex flex-wrap gap-2">/);
});

test('11 · "Show clients from this day" moves the list: the month says it is leaving before it closes', () => {
  assert.match(code('app/vendor-dashboard/customers/_components/clients-month-sheet.tsx'), /markLeaving\(\);\s*setOpen\(false\);\s*router\.push/);
});
