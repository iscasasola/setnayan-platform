/**
 * EVERY GUEST COUNT SAYS WHICH GUEST COUNT IT IS.
 *
 * ── WHAT BROKE ──────────────────────────────────────────────────────────────
 * A conversation stores two headcounts — `pax_at_inquiry` (what the couple
 * asked with, what a quote is written against) and the live count (what they
 * are planning now). The supplier's thread page showed BOTH, in different
 * places, and only one of them said so: the header read "planning for ~170
 * guests · was 150 at inquiry" while the accept card, four hundred lines away,
 * rendered a bare "150 pax". The owner caught it on a drawing.
 *
 * 🔑 MONEY RIDES ON IT — a supplier quotes against one number and is paid
 * against the other, which is why a "guest count changed — accept or hold your
 * price" card already exists.
 *
 * ── WHAT IS PINNED, AND WHY IT IS PINNED THIS WAY ───────────────────────────
 * Two halves, and the negative one is the one that matters:
 *
 *   • POSITIVE: each of the four surfaces goes through the shared helper. A
 *     surface can be checked by name.
 *   • NEGATIVE: the RAW COLUMNS may only appear on lines that hand them to the
 *     helper or to a fetcher. Any other line mentioning `pax_at_inquiry` or
 *     `pax_current` is a fifth surface inventing a sixth wording — which is
 *     exactly how the fourth one got here. The allow-list is by LINE and its
 *     size is asserted, so adding a render site fails even if it is spelled
 *     differently than anything anticipated here.
 *
 * ⚠ IT SCANS THE STRIPPED SOURCE, because this file and the page both talk
 * about the columns at length and a guard that matches its own explanation
 * guards nothing.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import {
  guestCountChip,
  guestCountLine,
  guestCountRow,
  readGuestCount,
} from '@/lib/guest-count-provenance';
import { buildCustomerEventSummary } from '@/lib/customer-event-summary';

const WEB = join(import.meta.dirname, '..');
const THREAD = 'app/vendor-dashboard/messages/[threadId]/page.tsx';
const MAKER = 'app/_components/proposal-maker.tsx';
const RAIL = 'app/vendor-dashboard/messages/[threadId]/_components/chat-info-rail.tsx';

const threadSrc = stripComments(readFileSync(join(WEB, THREAD), 'utf8'));
const makerSrc = stripComments(readFileSync(join(WEB, MAKER), 'utf8'));
const railSrc = stripComments(readFileSync(join(WEB, RAIL), 'utf8'));

function linesWith(src: string, needle: string): string[] {
  return src.split('\n').filter((l) => l.includes(needle)).map((l) => l.trim());
}

// ───────────────────────────────────────────────────────────────────────────
// 1 · THE HELPER — both numbers survive, and each is named
// ───────────────────────────────────────────────────────────────────────────

test('the live count leads with a tilde and names the inquiry count behind it', () => {
  const r = readGuestCount({ live: 170, atInquiry: 150 }, 'live');
  assert.equal(r!.label, '~170 guests');
  assert.equal(r!.basisLabel, 'now planning');
  assert.equal(r!.otherLabel, 'was 150 at inquiry');
  assert.equal(guestCountLine({ live: 170, atInquiry: 150 }), '~170 guests · was 150 at inquiry');
});

test('the count a supplier is being paid against is never softened with a tilde', () => {
  const r = readGuestCount({ live: 170, atInquiry: 150 }, 'at_inquiry', { unit: 'pax' });
  assert.equal(r!.label, '150 pax', 'the quoted figure is a fact, not an estimate');
  assert.equal(r!.basisLabel, 'at inquiry');
  assert.equal(r!.otherLabel, 'their plan says 170 now');
});

test('a SHRINKING guest count still names both numbers', () => {
  // ⚠ THE SHIPPED HEADER ONLY NAMED THE INQUIRY COUNT WHEN IT WAS SMALLER
  // (`pax_at_inquiry < headerPax`). A couple who cut their list from 200 to 120
  // therefore saw the second number vanish — the direction that costs a
  // supplier money.
  assert.equal(guestCountLine({ live: 120, atInquiry: 200 }), '~120 guests · was 200 at inquiry');
});

test('one number is still labelled, and no number renders nothing', () => {
  const only = guestCountChip({ live: null, atInquiry: 150 }, 'at_inquiry', { unit: 'pax' });
  assert.deepEqual(only, { label: '150 pax', basisLabel: 'at inquiry' });
  assert.equal(
    readGuestCount({ live: null, atInquiry: null }, 'live'),
    null,
    'a surface with no headcount must draw nothing, never invent one',
  );
});

test('asking for a basis the thread does not carry answers under the OTHER basis’s name', () => {
  const r = readGuestCount({ live: 170, atInquiry: null }, 'at_inquiry', { unit: 'pax' });
  assert.equal(r!.count, 170);
  assert.equal(r!.basisLabel, 'now planning', 'never the live number under the words "at inquiry"');
});

test('two equal counts do not render as a change', () => {
  assert.equal(guestCountLine({ live: 150, atInquiry: 150 }), '~150 guests');
  assert.equal(guestCountRow({ live: 150, atInquiry: 150 })!.note, null);
});

// ───────────────────────────────────────────────────────────────────────────
// 2 · THE RAIL ROW, built by the same helper
// ───────────────────────────────────────────────────────────────────────────

test('the customer rail’s Guests row carries the inquiry count as its note', () => {
  const s = buildCustomerEventSummary({
    hostName: 'Ice Casasola',
    eventTypeLabel: 'Wedding',
    eventName: 'Cale & Ice',
    createdAt: '2026-06-19T02:00:00.000Z',
    targetDate: '2026-12-18',
    pax: 170,
    paxAtInquiry: 150,
    location: 'Tagaytay',
    lockedVendors: 4,
    totalVendors: 9,
  });
  const pax = s.facts.find((f) => f.label === 'Pax')!;
  assert.equal(pax.value, '~170 now');
  assert.equal(pax.note, '150 at inquiry');
});

// ───────────────────────────────────────────────────────────────────────────
// 3 · EVERY SURFACE GOES THROUGH THE HELPER — positively
// ───────────────────────────────────────────────────────────────────────────

test('the header names both counts through the helper', () => {
  assert.match(threadSrc, /Planning for \{guestCountLine\(guestCounts\)\}/);
});

test('the accept card renders the count AND its basis label', () => {
  assert.match(
    threadSrc,
    /guestCountChip\(guestCounts, 'at_inquiry', \{ unit: 'pax' \}\)/,
    'the chip leads with the count being accepted',
  );
  assert.match(
    threadSrc,
    /\{chip\.label\}[\s\S]{0,120}\{chip\.basisLabel\}/,
    'and the basis label renders beside it — the label is what was missing',
  );
});

test('the quote builder OPENS AT THE LIVE COUNT, and says so beside the inquiry count', () => {
  // Owner decision, 2026-09-09, matching the binding prototype's booked frame.
  // Before it, the builder opened at `pax_at_inquiry` and this assertion said
  // the opposite — the change is a re-pricing, so it is pinned rather than left
  // to a prop-passing accident.
  assert.match(threadSrc, /livePax=\{headerPax \?\? null\}/, 'the live count must reach the builder');
  assert.match(
    threadSrc,
    // Supplier walk 24 Nov 2026 (controller): the typed `?? 100` stand-in is gone — no count is null, never a guess
    // (lib/no-guest-count-is-guessed.test.ts).
    /requestedPax=\{thread\.pax_at_inquiry \?\? headerPax \?\? null\}/,
    'and so must the inquiry count — it is still named, it is just no longer the seed',
  );
  assert.match(
    makerSrc,
    /const seedPax = paxKnown \? openingPax\(livePax, requestedPax\) : null;/,
    'the seed is the LIVE count, falling back to the inquiry count when there is none',
  );
  // 👥 12 Nov 2026 (owner): *"our quotation maker will follow their pax at auto. but they will set the minimum count
  // for their pax."* The field the supplier could type over is GONE — the quote bills max(their live count, ONE
  // minimum). So the seed is no longer something to reset to; it is read, every render, and named beside the
  // inquiry count it may have moved away from.
  assert.match(
    makerSrc,
    /const pax = billedPax\(seedPax \?\? 0, minPax\);/,
    'the billed count follows the live count (never below the minimum) — a seed nothing reads is not a seed',
  );
  assert.equal(
    (makerSrc.match(/was \{formatCount\(requestedPax\)\} at inquiry/g) ?? []).length,
    1,
    'the guest-list row must name the inquiry count the quote is moved away from',
  );
  // With no count from them at all, the row says so instead of drawing the page's stand-in seed (owner screenshot
  // 17 Nov, "Debut 18": "On their list 100" with no count anywhere — the-client-workspace-says-what-is-true.test.ts 8).
  assert.match(
    makerSrc,
    /\{seedPax != null \? \(\s*<strong[^>]*data-quote-live-pax=""[^>]*>\s*\{formatCount\(seedPax\)\}[\s\S]{0,240}?data-quote-live-pax="none"[^>]*>\s*No guest count yet/,
    'and show their live count as "On their list"',
  );
});

test('nothing snaps the quote back to the inquiry count', () => {
  // With no editable field there is nothing to reset; what must never happen is a quiet re-pricing back to the
  // inquiry count behind the supplier.
  assert.equal(
    (makerSrc.match(/setPax\(|requestedPax\)\s*;/g) ?? []).length,
    0,
    'nothing may snap the field back to the inquiry count behind the supplier',
  );
});

test('the customer rail is fed both counts, and renders the second one', () => {
  assert.match(threadSrc, /paxAtInquiry: guestCounts\.atInquiry/);
  assert.match(railSrc, /\{note\}/, 'the rail must actually render a fact row’s note');
});

// ───────────────────────────────────────────────────────────────────────────
// 4 · AND NO FIFTH SURFACE MAY READ THE COLUMNS RAW — negatively
// ───────────────────────────────────────────────────────────────────────────

test('the raw guest-count columns are only ever handed to the helper or a fetcher', () => {
  // Every line of the thread page that names a raw count column, and the reason
  // that line is allowed to. A new render site produces a line that matches
  // none of these.
  const ALLOWED = [
    /atInquiry: noCount \? null : \(thread\.pax_at_inquiry \?\? null\)/, // → the one guestCounts object
    /paxAtInquiry: thread\.pax_at_inquiry/, // → fetchVendorPaxProposals + the rail builder
    /requestedPax=\{thread\.pax_at_inquiry \?\? headerPax \?\? null\}/, // → the quote seed (no guessed count, 24 Nov)
    /paxKnown=\{thread\.pax_at_inquiry != null \|\| headerPax != null\}/, // → is the seed a real count
    /const headerPax = livePax \?\? thread\.pax_current;/, // → the live count, read once
    // → the same line under owner Add 35 (25 Nov): an unread live count is said, never replaced by the snapshot.
    /const headerPax = livePaxUnread \? null : \(livePax \?\? thread\.pax_current\);/,
  ];

  const offending = [...linesWith(threadSrc, 'pax_at_inquiry'), ...linesWith(threadSrc, 'pax_current')]
    .filter((l) => !ALLOWED.some((re) => re.test(l)));

  assert.deepEqual(
    offending,
    [],
    'a guest count outside the helper is a surface that can lose its label',
  );

  // The allow-list is exhaustive in the other direction too: if one of these
  // reads disappears, a surface has silently stopped being fed.
  assert.equal(linesWith(threadSrc, 'pax_at_inquiry').length, 4);
  assert.equal(linesWith(threadSrc, 'pax_current').length, 1);
});
