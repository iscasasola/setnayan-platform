/**
 * counter-on-the-card.test.ts — the number rides the event it belongs to, and
 * the way to remove an event is a sibling of the card, never inside it.
 *
 * ─── WHAT THIS HOLDS (owner 2026-08-20) ─────────────────────────────────────
 * 1 · EVERY composition carries the count. The retired banner rendered
 *     `watchRows[0]` — the busiest event and no other — so a second event with
 *     something waiting said nothing at all, on a page whose entire job is to
 *     show you your events.
 *     ⚠ THERE USED TO BE THREE COMPOSITIONS (desktop glass · mobile hero ·
 *     mobile chip) and this file argued that a count on two of them was the
 *     same defect one size smaller. Since 2026-08-23 there is ONE card at every
 *     width (owner ruling — `DECISION_LOG.md`), so "every composition" is one
 *     composition. The assertions below are re-anchored to that, NOT relaxed:
 *     each still checks the same property, and the derived counts still fail if
 *     a shelf mounts a card the guard does not reach.
 *
 * 2 · A COUNT IS NEVER INVENTED. `decisionByEvent` only holds the organiser's
 *     active events, so an invited card, an archived card and a degraded read
 *     all arrive as `undefined` — and none of them may render "0 need you".
 *
 * 3 · THE MENU IS NOT INSIDE THE LINK. 🪤 A `<button>` nested in an `<a>` is
 *     invalid HTML and activates both, so the menu would navigate into the
 *     event under it. It is a sibling inside a `relative` wrapper.
 *
 * ⚖ RE-AIMED 2 Dec 2026 (simpler My Home, drawing `prototypes/my_home_simpler_2026-12-02/`). The board's card is
 * retired; its count now rides the Yours list's two compositions — the photo (the soonest event you run) and the
 * quiet row. The map card retires the NAMED counter ("43 TASKS OVERDUE · 21%" → one number, "N need you"), so the two
 * checks that held the label's wording ("the NAMED counter", "never says the same number twice") are retired with it;
 * the three holdings above are kept, each on the Yours list, and none can pass by comparing 0 to 0.
 *
 * Every assertion runs over `stripComments` output and is anchored to the ACT
 * (a rendered element, a passed prop) rather than a bare identifier — this file
 * argues about mechanisms in its own comments, and a guard that a comment can
 * satisfy is decoration. Each was mutation-checked with its occurrence count
 * printed before → after.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { stripComments } from '@/lib/strip-comments';

const HERE = dirname(fileURLToPath(import.meta.url));
const LAUNCHER = resolve(HERE, '..', '..', '(hub)', 'dashboard', 'page.tsx');
/** The Yours list's photo and rows (simpler My Home). */
const VIEW = resolve(HERE, '_components/unihome.tsx');
const MENU = resolve(HERE, '_components/event-card-menu.tsx');
const DELETE_ACTIONS = resolve(
  HERE,
  '../../dashboard/[eventId]/delete-actions.ts',
);
/** The attention ROW (the amber pill) moved here 2026-09-24 — the collection
 *  card standard, step 1. The launcher keeps the decision of WHAT it counts
 *  (`eventAttention`); the card keeps HOW it prints. Both are pinned below. */
const COLLECTION_CARD = resolve(HERE, '../../_components/collection-card.tsx');
const read = (p: string) => readFileSync(p, 'utf8');

test('EVERY card composition receives its own event’s summary', () => {
  const page = stripComments(read(LAUNCHER));
  const view = stripComments(read(VIEW));
  // ONE mapping builds every row's figure, from that row's own event — and every row goes through it.
  assert.equal((page.match(/\bneedYou: /g) ?? []).length, 1, 'the "need you" figure is set in more than one place — two copies drift');
  assert.match(page, /rows: ordered\.map\(toCard\),/, 'a Yours row is built outside the one mapping');
  // Both compositions print it: the photo and the quiet row.
  assert.match(view, /<span className=\{u\.hu\} data-yours-hero-num="need">\s*<b>\{formatCount\(card\.needYou\)\}<\/b>need you/, 'the photo lost its count');
  assert.match(view, /\{scored \? <NeedWords n=\{card\.needYou\} \/> : null\}/, 'the quiet row lost its count');
});

test('the counter never renders for an invited card', () => {
  const page = stripComments(read(LAUNCHER));
  const view = stripComments(read(VIEW));
  // An invited person has no payments to settle and no quotes to approve — those are the host's decisions.
  assert.match(view, /const scored = !invited && phase !== 'celebrated';/, 'an invited row is scored');
  // The photo is only ever an event you run or help with, so it never quotes a host's count at a guest.
  assert.match(page, /\(o\.phase === 'today' \|\| o\.phase === 'ahead'\) && eventStance\(o\.e\.member_type\) !== 'invited'/, 'the photo can be an invited event');
});

test('an absent summary renders nothing — never a zero', () => {
  const view = stripComments(read(VIEW));
  assert.match(
    view,
    /if \(typeof n !== 'number' \|\| n <= 0\) return null;/,
    'an unmeasured or zero count must print nothing on a row. An absence is not a zero.',
  );
  assert.match(view, /if \(n === 'unread'\) return <span data-yours-need="unread">Couldn’t read Today<\/span>;/, 'a refused read must be said, not dropped');
  assert.match(view, /typeof card\.needYou === 'number' && card\.needYou > 0 \? \(/, 'the photo prints a zero or an unmeasured count');
});

test('the one-event nudge banner is gone', () => {
  const src = stripComments(read(LAUNCHER)) + stripComments(read(VIEW));
  assert.doesNotMatch(
    src,
    /watchRows\[0\]/,
    'The single-event banner is back. It could only ever name the busiest ' +
      'event, which is the defect the per-card counter replaced.',
  );
});

test('the card menu is a sibling of the card, never inside the link', () => {
  const src = stripComments(read(MENU));
  // The row's tap is a <Link>; the ⋯ is a <button> AFTER it, inside the same wrapper.
  assert.match(
    src,
    /<Link href=\{card\.dashboardHref\} className=\{ecm\.hit\}[^>]*>\s*\{card\.body\}\s*<\/Link>\s*<button/,
    'the ⋯ must render as a sibling AFTER the row’s link. Nested inside the <Link> it is invalid HTML and every ' +
      'press on it also navigates to the event underneath.',
  );
});

test('only a couple member is offered the menu, matching the server gate', () => {
  const page = stripComments(read(LAUNCHER));
  const fn = page.slice(page.indexOf('const cardMenu = '), page.indexOf('const toCard = '));
  // An invited row has no menu; a helper's has only doors (Hub · Chat · Memories). Put away and Delete — the two
  // controls deleteOwnEvent / setEventArchived gate on the couple seat — are the organiser's alone.
  assert.match(page, /menu: stance === 'invited' \? null : cardMenu\(e, stance\),/, 'an invited row is offered a menu');
  assert.match(fn, /const organiser = stance === 'organiser';/);
  assert.match(fn, /canPutAway: organiser,\s*canDelete: organiser,/, 'put away / delete offered beyond the couple seat');
});

test('every card that shows a menu also reserves room for it', () => {
  const view = stripComments(read(VIEW));
  assert.match(
    view,
    /\{card\.menu && card\.dashboardHref \? <span className=\{u\.dotsRoom\} aria-hidden \/> :/,
    'a row with a ⋯ no longer reserves its corner — the button sits on top of a truncating line of text',
  );
});

test('put away is offered above delete, and delete costs a typed name', () => {
  const src = stripComments(read(MENU));
  const putAwayAt = src.indexOf('Put this away');
  const deleteAt = src.indexOf('Remove for good');
  assert.ok(putAwayAt > 0 && deleteAt > 0, 'both controls must exist');
  assert.ok(
    putAwayAt < deleteAt,
    'Put away must come first. It is the reversible option delete is measured ' +
      'against; a menu that leads with destruction turns "I am done looking at ' +
      'this" into a deletion.',
  );
  assert.match(
    src,
    /value=\{typed\}/,
    'The typed confirmation input is gone — the delete became a one-tap action.',
  );
  assert.match(
    src,
    /disabled=\{pending \|\| typed\.trim\(\)\.length === 0\}/,
    'The confirm button must stay disabled until something is typed.',
  );
});

test('a blocked event states the refusal before anything is typed', () => {
  const src = stripComments(read(MENU));
  assert.match(
    src,
    /impact\.blocked \?[\s\S]{0,400}?impact\.blockedReason/,
    'The blocked branch must render its reason INSTEAD of the confirm form. ' +
      'Asking somebody to type their wedding’s name and then refusing is a ' +
      'worse refusal than offering no button at all.',
  );
});

test('the card menu is actually MOUNTED on every card, not merely defined', () => {
  const view = stripComments(read(VIEW));
  // Both compositions go through Pressable, and Pressable renders the menu whenever the row has one.
  assert.match(view, /return <Pressable card=\{card\} body=\{body\} place="hero" \/>;/, 'the photo is not wrapped in the menu');
  assert.match(view, /if \(card\.menu && card\.dashboardHref\) return <Pressable card=\{card\} body=\{face\} place="row" \/>;/, 'a row is not wrapped in the menu');
  const pressable = view.slice(view.indexOf('function Pressable('), view.indexOf('function ShopRow('));
  assert.match(pressable, /<EventCardMenu\s+trigger="card"/, 'Pressable defines the menu but never mounts it');
});

/*
  ⛔ DELETED 2026-08-23 — "every two-up chip grid alternates the popover anchor".

  It derived its subject list from `<MobileEventChip` mounts, and there are now
  none: one card renders at every width, one column on a phone, so no card sits
  in a left column with a 280px popover to hang off the side of the screen.

  🪤 IT IS DELETED RATHER THAN LEFT PASSING. With zero chips it compared 0 to 0
  and went green — a vacuous assertion that reads exactly like a guard doing its
  job. If two-up chips ever return, this check must return with them; leaving a
  hollow version standing would make it look like they were already covered.
*/

test('the pill never prints its total straight into a count-led label', () => {
  // The pill is the collection card's attention row since 2026-09-24.
  const src = stripComments(read(COLLECTION_CARD));
  // summarizeEventDecisions returns "3 payments to settle" — the label ALREADY
  // leads with a number. Rendering {count} immediately before it produced
  // "9 3 payments to settle", and "3 3 payments to settle" when one kind was
  // the only kind waiting. The total needs its own noun.
  assert.match(
    src,
    /\{formatCount\(count\)\} need you/,
    'The pill total lost its noun. Printed bare it collides with the label’s ' +
      'own leading count and the card reads "3 3 payments to settle".',
  );
  // And no remainder tail is printed beside a total that already counts it.
  // (The old pill's "· N more" was only ever passed `more={0}` by the event
  // card, and went with the extraction — ONE attention item per card is rule 1
  // of the standard.)
  assert.doesNotMatch(
    src,
    /\{more\} more|· \{[a-z.]+\} more/,
    'A "· N more" tail is back beside the total — the total already includes ' +
      'it, so printing both states the arithmetic twice.',
  );
});

test('the removal dialog counts only guests the couple can actually see', () => {
  const src = stripComments(read(DELETE_ACTIONS));
  // 🚨 GUESTS ARE SOFT-DELETED. Removing one writes `deleted_at` and leaves the
  // row; every guest read in the app filters it out, and so does the RLS SELECT
  // policy. This read uses the ADMIN client, which applies no RLS at all — so
  // without the clause it counts people the couple deleted long ago.
  //
  // Measured in prod: "Cale & Ice" holds 6 rows of which 2 are visible. The
  // dialog said "6 guests go with it", and because zero-valued lines are hidden
  // that wrong number was the ONLY figure on a screen read immediately before
  // an irreversible press.
  assert.match(
    src,
    /\.from\('guests'\)[\s\S]{0,200}?\.is\('deleted_at', null\)/,
    'The guests count lost its soft-delete filter — the confirmation would ' +
      'name more people than the couple has ever seen on their own list.',
  );
});

/*
  ⛔ RETIRED 2026-12-02 — "the pill never says the same number twice" (and "the one card renders the NAMED counter").
  Both held the board card's NAMED attention row ("9 need you · 9 tasks overdue"). The simpler My Home drawing's map
  card replaces it with one number, "N need you", with no label beside it — so there is no second number to repeat.
  The collection card's own pill rule is still held above ("the pill never prints its total…").
*/
