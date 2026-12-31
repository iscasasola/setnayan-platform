/**
 * ✍ THE SUPPLIER SIDE SAYS WHAT IS TRUE — the live walk's supplier polish (prod 9814061, 9 Dec 2026; report
 * `build-sessions/walk-event-hub-run-2026-12-09/REPORT.md`).
 *
 *   M8  · the unset call time: blocks only while the day is AHEAD, never holds the chat, and takes the screen once per
 *         event (the chat asks `chat_blocker_shows` first); "EVENT DAY SOON" is never drawn once The Day closed;
 *   M7  · the Live redirect's "opens on <day>" is never said once the day is over (the card says "This day is over.");
 *   M9  · "Waiting for the the payment first payment" → "Waiting for the first payment";
 *   M10 · the Pages hint promises only what opens;
 *   M11 · "Their 2nd event" was typed — the place is counted from the asker's own chats with this shop;
 *   M12 · a sent quote refreshes the client page the supplier is looking at (header + inquiry card);
 *   M14 · a host's quote answer refreshes the event page the sheet sits over ("Accept quote" goes);
 *   M15 · the supplier's Agree / Decline refreshes the client page, so "They asked to book you" closes;
 *   M13 · the host's list says the supplier's yes ("Said yes · waiting for their quote"), not "Asked · waiting".
 *
 * Run: cd apps/web && npx tsx --test lib/the-supplier-side-says-what-is-true.test.ts
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { needsYouLevel, BLOCKS_WITHIN_DAYS } from './chat-pins';
import { blockerHoldSeconds, NEVER_HELD_BLOCKERS } from './blocker-hold';
import { moneyStepLine, type MoneyStep } from './accepted-quote-terms';
import { theDayClosed } from './event-clock';
import { nthEventWithShop, nthEventWords } from './supplier-event-lines';
import { askAwareLineOf, LIST_WORDS } from './my-list';
import { stripComments } from './strip-comments';
import { HUB_PAGES_HINT_BOOKED, hubSegmentHint } from '../app/vendor-dashboard/on-the-day/_components/hub-event-menu';

const WEB = join(import.meta.dirname, '..');
const src = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));
const NOON = (iso: string) => Date.parse(`${iso}T12:00:00+08:00`);

test('M8 · the unset call time blocks only while the day is ahead (0–7 days), never after it', () => {
  const callTime = { kind: 'call_time' as const, answerer: 'you' as const };
  const ev = '2026-12-12';
  assert.equal(needsYouLevel(callTime, { nowMs: NOON('2026-12-05'), eventDate: ev }), 'blocker', '7 days ahead');
  assert.equal(needsYouLevel(callTime, { nowMs: NOON('2026-12-12'), eventDate: ev }), 'blocker', 'the day itself');
  assert.equal(needsYouLevel(callTime, { nowMs: NOON('2026-12-13'), eventDate: ev }), 'due', 'the day after still takes the screen');
  assert.equal(needsYouLevel(callTime, { nowMs: NOON('2026-11-20'), eventDate: ev }), 'due', 'a far day blocks');
  assert.equal(BLOCKS_WITHIN_DAYS, 7);
  // A change awaiting approval keeps its own rule.
  assert.equal(needsYouLevel({ kind: 'change_approval', answerer: 'you' }, { nowMs: NOON('2026-12-10'), eventDate: ev }), 'blocker');
});

test('M8 · the call time never holds the chat; every other blocker keeps its 5 / 30 / 60 s hold', () => {
  assert.deepEqual([...NEVER_HELD_BLOCKERS], ['call_time_unset']);
  for (const n of [1, 2, 3, 9, null]) assert.equal(blockerHoldSeconds(n, 'call_time_unset'), 0, `held at count ${n}`);
  assert.equal(blockerHoldSeconds(1, 'booking_ask'), 5);
  assert.equal(blockerHoldSeconds(2, 'booking_fee_overdue'), 30);
  assert.equal(blockerHoldSeconds(3, 'change_approval'), 60);
  assert.equal(blockerHoldSeconds(null), 60, 'an unread count still holds the longest');
  const layer = src('app/_components/chat/chat-blocker.tsx');
  assert.match(layer, /NEVER_HELD_BLOCKERS\.includes\(kind\) \? blockerHoldSeconds\(labShownCount, kind\)/, 'the layer waits for a count before freeing the call time');
  assert.match(layer, /setHold\(blockerHoldSeconds\(n, kind\)\)/);
});

test('M8 · the chat shows the call-time blocker once per event — it asks its own count first', () => {
  const page = src('app/vendor-dashboard/messages/[threadId]/page.tsx');
  assert.match(page, /\.from\('chat_blocker_shows'\)[\s\S]{0,200}\.eq\('blocker_kind', 'call_time_unset'\)/);
  assert.match(page, /callTimeShown \? \['quote_expired', 'booking_fee', 'change_approval'\] : \['quote_expired', 'booking_fee', 'call_time', 'change_approval'\]/);
  assert.match(page, /Boolean\(error\) \|\|/, 'a refused count must read as shown — a nudge never repeats on a guess');
});

test('M8 · "Prepare for event day" is never offered once The Day closed (the one event clock)', () => {
  const ev = { nowMs: 0, closesMs: Date.parse('2026-12-13T06:00:00+08:00') };
  assert.equal(theDayClosed({ ...ev, nowMs: Date.parse('2026-12-13T05:59:00+08:00') }), false, '05:59 the morning after is still the day');
  assert.equal(theDayClosed({ ...ev, nowMs: ev.closesMs }), true);
  assert.equal(theDayClosed({ nowMs: Date.now(), closesMs: Number.NaN }), false, 'no day, nothing closed');
  const page = src('app/vendor-dashboard/messages/[threadId]/page.tsx');
  assert.match(page, /const theDayIsOver = event \? theDayClosed\(eventClockOf\(event\)\) : false;/);
  assert.match(page, /const showDayPrep = railStage === 'booked' && eventDay !== null && !theDayIsOver;/);
});

test('M7 · the Live redirect never says "opens on" a day that is over', () => {
  const page = src('app/vendor-dashboard/on-the-day/page.tsx');
  assert.match(page, /sp\.live === 'not-yet' && configureId === selected\.eventId && !dayOpen && selected\.when !== 'past'/);
});

test('M9 · the first-payment line never says "the the payment"', () => {
  const step = (amountCentavos: number | null) => ({ kind: 'first_payment_due', amountCentavos, resend: false }) as unknown as MoneyStep;
  assert.equal(moneyStepLine(step(null), 'vendor', 'Ana'), 'Waiting for the first payment');
  // With no amount agreed nothing is due yet, as Budget says (it read "First payment — due now" until 31 Dec 2026).
  assert.equal(moneyStepLine(step(null), 'couple', 'Liwanag'), 'The first payment comes next. No amount is set yet.');
  assert.equal(moneyStepLine(step(null), 'couple', 'Liwanag', { planShown: true }), 'The first payment comes next.');
  assert.match(moneyStepLine(step(2_250_000), 'couple', 'Liwanag')!, /^First payment ₱[\d,.]+ — due now$/);
  const withAmount = moneyStepLine(step(2_250_000), 'vendor', 'Ana')!;
  assert.match(withAmount, /^Waiting for the ₱[\d,.]+ first payment$/);
  assert.doesNotMatch(withAmount, /the the|the payment first/);
});

test('M10 · the Pages hint promises only what opens', () => {
  assert.equal(hubSegmentHint('pages', { runHref: '/dashboard/x' }), 'Guests · seats · schedule — the hosts’ own');
  assert.equal(hubSegmentHint('pages', { runHref: null }), HUB_PAGES_HINT_BOOKED);
  assert.equal(hubSegmentHint('pages', null), HUB_PAGES_HINT_BOOKED);
  assert.doesNotMatch(HUB_PAGES_HINT_BOOKED, /Guests|seats|schedule/, 'a booked-only shop is promised pages it is not shown');
  assert.equal(hubSegmentHint('crew', null), 'Phones on the day · the crew QR');
});

test('M11 · "Their Nth event with you" is counted from the asker\'s chats with this shop, never typed', () => {
  const threads = [
    { event_id: 'e1', created_by_user_id: 'u' },
    { event_id: 'x', created_by_user_id: 'someone-else' },
    { event_id: 'e2', created_by_user_id: 'u' },
    { event_id: 'e2', created_by_user_id: 'u' }, // a second chat on one event counts once
    { event_id: 'e3', created_by_user_id: 'u' },
  ];
  assert.equal(nthEventWithShop(threads, 'u', 'e2'), 2);
  assert.equal(nthEventWithShop(threads, 'u', 'e3'), 3);
  assert.equal(nthEventWithShop(threads, 'u', 'e9'), 4, 'an event whose chat was not read comes after every one that was');
  assert.equal(nthEventWords(2), 'Their 2nd event with you');
  assert.equal(nthEventWords(9), 'Their 9th event with you');
  assert.equal(nthEventWords(11), 'Their 11th event with you');
  assert.equal(nthEventWords(23), 'Their 23rd event with you');
  const ui = src('app/vendor-dashboard/_components/event-lines.tsx');
  assert.doesNotMatch(ui, /Their 2nd event/, 'the place is typed again');
  assert.match(ui, /nthEventWords\(lines\.firstEvent\.nth\)/);
  assert.match(src('lib/supplier-event-lines.server.ts'), /nth: nthEventWithShop\(earlier, /);
});

test('M12 · a sent quote refreshes the client page the supplier is looking at', () => {
  const code = src('app/vendor-dashboard/messages/[threadId]/proposal-actions.ts');
  const refresh = "if (result.eventId) revalidatePath(routes.vendorDashboard.clients.detail(result.eventId), 'layout');";
  assert.equal(code.split(refresh).length - 1, 2, 'both quote sends (template and custom) refresh the client page');
  assert.equal((src('lib/proposal-send.ts').match(/ok: true,\n    eventId: eventId \?\? null,/g) ?? []).length, 2, 'both sends answer with their event');
});

test('M15 · the supplier\'s Agree and Decline refresh the client page, so the "They asked to book you" layer closes', () => {
  const code = src('app/vendor-dashboard/clients/[eventId]/actions.ts');
  const agree = code.slice(code.indexOf('export async function vendorAgreeToLock'), code.indexOf('redirect(`${back}?lock_agree='));
  assert.ok(agree.length > 1000, 'vendorAgreeToLock moved — re-anchor this test');
  assert.match(agree, /if \(eventId\) revalidatePath\(routes\.vendorDashboard\.clients\.detail\(eventId\), 'layout'\);/);
  assert.equal(code.split("if (eventId) revalidatePath(routes.vendorDashboard.clients.detail(eventId), 'layout');").length - 1, 2, 'the no refreshes it too');
});

test('M14 · a host\'s answer to a quote refreshes the event page its sheet sits over', () => {
  const code = src('app/vendor-dashboard/proposals/actions.ts');
  const fn = code.slice(code.indexOf('export async function respondToProposal'));
  assert.match(fn, /\.select\('line_items, event_id, vendor_profile_id'\)/);
  assert.match(fn, /if \(proposalEventId\) revalidatePath\(`\/dashboard\/\$\{proposalEventId\}`, 'layout'\);/);
});

test('M13 · the host\'s list says the supplier\'s yes, not "Asked · waiting"', () => {
  assert.equal(askAwareLineOf('asked', null, null, 'accepted'), LIST_WORDS.askAccepted);
  assert.equal(askAwareLineOf('asked', null, null, 'pending'), LIST_WORDS.asked);
  assert.equal(askAwareLineOf('asked', null, null), LIST_WORDS.asked);
  // a quote, a booking, a fee due or an ended ask still outranks the yes
  assert.notEqual(askAwareLineOf('quote_in', null, 12000, 'accepted'), LIST_WORDS.askAccepted);
  assert.notEqual(askAwareLineOf('booked', null, null, 'accepted'), LIST_WORDS.askAccepted);
  assert.match(src('lib/my-list.ts'), /askAwareLineOf\(state, v\.lockRequestState, quoteOf\(standing\), v\.inquiryStatus\)/);
  assert.match(src('lib/card-in-list.server.ts'), /inquiryStatus: takenBack \? 'withdrawn' : \(thread\?\.inquiry_status \?\? null\),/);
  assert.match(src('lib/card-in-list.ts'), /askAwareLineOf\(state, row\.lockRequestState, quoteOf\(f\.standing\), row\.inquiryStatus \?\? null\)/);
});
