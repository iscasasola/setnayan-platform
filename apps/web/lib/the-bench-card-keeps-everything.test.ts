/**
 * THE BENCH CARD KEEPS EVERYTHING IT HAS.
 *
 * ── WHY THIS EXISTS ─────────────────────────────────────────────────────────
 * Owner, 2026-09-09, on a redesign of this surface: *"the imagery of each vendor
 * is important. You lost add manually. Or you are just getting key information
 * and did not check the full bench"* — and then, of the whole stream: *"make
 * sure that we are adding value and not deleting feature on the pages that will
 * be edited (bench)."*
 *
 * A design pass had drawn a bench card from scratch and silently lost TEN
 * things: the photograph, the initials fallback, the ★ Chosen / Asked corner,
 * the city, the rating, the Setnayan and Verified badges, the fit badges, the
 * price, the free-dates line, and both Find and Add manually. Nothing failed.
 * No test, no lint, no review caught it — the owner's eye did.
 *
 * 🔑 THE BENCH IS THE DENSEST SURFACE IN THIS PRODUCT, and every element on a
 * card was added because somebody needed it. Losing one is silent by
 * construction: the card still renders, still looks deliberate, and the couple
 * simply never learns the thing it used to tell them. So the set is pinned
 * here, and a change that drops one has to say so out loud by editing this file.
 *
 * ⚠ THIS IS A FLOOR, NOT A CEILING. Adding an element is free. Removing one
 * costs a line in this test and a sentence in a PR body — which is the whole
 * point.
 *
 * ⚠ AND IT SCANS THE STRIPPED SOURCE. A guard that matches its own explanation
 * guards nothing; this repo has already shipped one that did (a file-level
 * match passing on the comment that described the fix).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

// Owner 3 Dec: retire the old bench. The bench card was replaced by two approved surfaces
// (`prototypes/suppliers_simplest_2026-12-02/`): Find's card (the one service face, mall layout) and My list's row.
// The rule stands — nothing is lost silently — so this pins what each keeps, and DROPPED_BY_THE_DRAWING names out
// loud what the approved drawing removed.
const WEB = join(import.meta.dirname, '..');
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));
const FIND = read('app/dashboard/[eventId]/vendors/_components/find-grid.tsx');
const LIST = read('app/dashboard/[eventId]/vendors/_components/my-list.tsx');

type Pin = { element: string; anchor: RegExp; count: number; why: string };

/** Find's card — every fact handed to the one face. */
const FIND_CARD: readonly Pin[] = [
  { element: 'the photograph (initials when none — the face draws them)', anchor: /coverUrl=\{c\.coverUrl \?\? c\.photos\?\.\[0\] \?\? null\}/, count: 1, why: 'a card with no picture is not a card' },
  { element: 'the name', anchor: /name=\{c\.name \|\| item\.tileLabel\}/, count: 1, why: 'what it is' },
  { element: 'the shop + Verified', anchor: /shop=\{\{ name: item\.shop\.name, href: null, logoUrl: null, verified: item\.shop\.verified \}\}/, count: 1, why: 'who it is, and it is checked' },
  { element: 'the city', anchor: /city=\{item\.shop\.city\}/, count: 1, why: 'where they work' },
  { element: 'the rating', anchor: /rating=\{item\.shop\.rating != null \? \{ avg: item\.shop\.rating, count: item\.shop\.reviewCount \} : null\}/, count: 1, why: 'what other couples said' },
  { element: 'the price', anchor: /price=\{c\.priceText\}/, count: 1, why: 'the number a couple is comparing on' },
  { element: 'the offer', anchor: /discount=\{c\.discountBadge\}/, count: 1, why: 'the best offer pill' },
  { element: 'the way in', anchor: /door=\{c\.detailsHref \?/, count: 1, why: 'a press opens the grown card' },
  { element: 'Add to list / In your list', anchor: /label="Add to list"|label="In your list"/, count: 2, why: 'the one verb on a Find card' },
];

/** My list's row. */
const LIST_ROW: readonly Pin[] = [
  { element: 'the photograph (a quiet tile when none)', anchor: /<img src=\{r\.photoUrl\}/, count: 1, why: 'the imagery of each supplier is important (owner 2026-09-09)' },
  { element: 'the name', anchor: /\{r\.name\}<\/span>/, count: 1, why: 'who it is' },
  { element: 'the standing line', anchor: /\{r\.line\}/, count: 1, why: 'where this supplier stands, without opening it' },
  { element: 'the ★ of your set', anchor: /data-list-star=\{on \? 'on' : 'off'\}/, count: 1, why: 'the chosen one per category' },
  { element: 'the unread count', anchor: /<ListUnread n=\{cardUnread\(benchUnread, r\.threadId\)\} \/>/, count: 1, why: 'a reply waiting on the couple' },
  { element: 'the claim link line', anchor: /data-invite-status=/, count: 1, why: 'whether the supplier the couple added has joined' },
];

/** What the approved drawing removed, on purpose — said here so no one "restores" it, and no one loses more. */
const DROPPED_BY_THE_DRAWING = [
  'the bench card’s Book / Pay / chat buttons (My list: "no Book or Pay buttons, no chat icons")',
  'the tick boxes and the reason pill',
  'the fit badges and the free-dates line on a card (Find filters to the date instead: "free on <date>")',
  'the "More to compare" rail and Find more (Find is the whole marketplace grid now)',
] as const;

function countOf(anchor: RegExp, haystack: string): number {
  return (haystack.match(new RegExp(anchor.source, 'g')) ?? []).length;
}
const wrongOf = (pins: readonly Pin[], src: string) =>
  pins.filter((e) => countOf(e.anchor, src) !== e.count).map((e) => `${e.element}: expected ${e.count}, found ${countOf(e.anchor, src)} — ${e.why}`);

test('the scan read the real files (an empty read is a green lie)', () => {
  assert.ok(FIND.length > 4000, `Find read as ${FIND.length} chars`);
  assert.ok(LIST.length > 4000, `My list read as ${LIST.length} chars`);
  assert.equal(FIND_CARD.length + LIST_ROW.length, 15, 'the pinned element list changed size — say so in the PR');
  assert.equal(DROPPED_BY_THE_DRAWING.length, 4, 'a drop was added — say so in the PR');
});

test('🔑 every element of Find’s card is still handed to the face', () => {
  assert.deepEqual(wrongOf(FIND_CARD, FIND), [], 'Find’s card lost something. Put it back; do not edit the count here to go green.');
});

test('🔑 every element of My list’s row is still drawn', () => {
  assert.deepEqual(wrongOf(LIST_ROW, LIST), [], 'My list’s row lost something. Put it back; do not edit the count here to go green.');
});

test('🔑 Add manually still has a home — the last row of every Find search', () => {
  assert.match(FIND, /data-find-add-yourself=""/, 'Find lost its way to add a supplier the couple already knows');
  assert.match(FIND, /<AddYourOwnWalk\b/, 'the add-your-own walk is no longer the shipped one');
});

test('🔑 a BOOKED supplier can still be reached from My list', () => {
  assert.match(LIST, /\{bookedSeen \? bookedSlot : null\}/, 'the Booked row no longer opens the shipped booked rows');
  assert.ok(
    !/if \(vendor\.status === 'locked'\) return NO_ACTIONS;/.test(read('lib/bench-card-actions.ts')),
    'a locked card returns NO_ACTIONS again — its conversation is unreachable',
  );
});
