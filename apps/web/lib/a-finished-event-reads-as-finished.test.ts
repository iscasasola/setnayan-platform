import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getMenuLifecyclePhase, getDayOfPhase } from './day-of-mode';
import { getLifecyclePhase } from './invitation-widgets';
import { isFinishedEvent } from './event-board';
import { withEmbeddedPayments } from './booked-by-payment';
import { bookedSupplierCount } from './booked-status';
import { BOOKED_VENDOR_STATUSES } from './vendors';
import { timelineStatusOf } from './vendors-plan-budget';
import { roadmapLedeStage } from './wedding-roadmap';
import { stripComments } from '@/lib/strip-comments';

/**
 * a-finished-event-reads-as-finished.test.ts
 *
 * Owner, 2026-08-21, opening a Movie Night (2026-08-20, Asia/Manila) at 08:33
 * the morning after — and again after a first fix shipped: *"nothing changed.
 * i can still invite. prepare for event day, etc"*.
 *
 * 🛡 EVERY ASSERTION BELOW WAS MUTATION-CHECKED BY OCCURRENCE COUNT — the
 * sabotage applied, the count printed before → after, the test observed RED.
 */

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = (p: string) => readFileSync(join(WEB, p), 'utf8');
/** One call, from its name to its own closing bracket. */
const callAt = (body: string, from: number): string => {
  let depth = 0;
  for (let i = body.indexOf('(', from); i < body.length; i++) {
    if (body[i] === '(') depth++;
    else if (body[i] === ')' && --depth === 0) return body.slice(from, i + 1);
  }
  return body.slice(from);
};

const MNL = 'Asia/Manila';
const DAY = '2026-08-20';
const at = (iso: string) => new Date(iso).getTime();
const phaseAt = (iso: string, end?: string | null) =>
  getMenuLifecyclePhase(DAY, null, MNL, at(iso), end ?? null);

/*
  1 · THE MORNING AFTER IS "AFTER".

  The boundary used to be T+60h — two and a half days — so the owner's event
  was still "day-of" when he opened it, and every after-phase surface stayed
  dark. It is now 06:00 on the day after the last day.
*/
test('the morning after the event, the app says it is over', () => {
  assert.equal(phaseAt('2026-08-21T08:33:00+08:00'), 'after', "the owner's actual visit");
  assert.equal(phaseAt('2026-08-21T06:00:00+08:00'), 'after', 'the boundary itself');
});

/*
  2 · A PARTY RUNNING PAST MIDNIGHT KEEPS ITS DAY-OF DESK.

  This is the ONLY reason the boundary is 06:00 and not midnight. A Filipino
  reception routinely runs past twelve, and a couple whose after-party is still
  going must not lose the live desk because the calendar rolled over.
*/
test('a celebration still running at 2am has not been declared over', () => {
  assert.equal(phaseAt('2026-08-20T22:00:00+08:00'), 'dayof', 'the reception');
  assert.equal(phaseAt('2026-08-21T02:00:00+08:00'), 'dayof', 'the after-party');
  assert.equal(phaseAt('2026-08-21T05:59:00+08:00'), 'dayof', 'the last minute of the night');
});

/*
  3 · BEFORE THE DAY IS UNCHANGED.

  The whole change must be invisible to every event that has not happened yet.
*/
test('nothing before the event moved', () => {
  assert.equal(phaseAt('2026-08-19T09:00:00+08:00'), 'plan');
  assert.equal(phaseAt('2026-08-17T09:00:00+08:00'), 'plan');
  assert.equal(phaseAt('2026-08-20T10:00:00+08:00'), 'dayof');
  // The day-of window resolver itself is untouched — only the menu phase moved.
  assert.equal(getDayOfPhase(DAY, MNL, at('2026-08-20T10:00:00+08:00')), 'live');
});

/*
  4 · THE DASHBOARD AND THE EVENTS BOARD MUST AGREE, AND THE NIGHT GAP IS
      DELIBERATE.

  🚨 THIS IS THE DEFECT AT THE HEART OF THE COMPLAINT. `isFinishedEvent` — the
  board's rule, shipped and read by three surfaces — had said "finished" since
  midnight, while the dashboard the board's own card OPENS said "EVENT DAY
  SOON". Two answers to one question, one click apart.

  They now agree at every hour a person is realistically looking. Between
  midnight and 06:00 they differ ON PURPOSE (see assertion 2), and that gap is
  pinned here so neither can be "fixed" alone.
*/
test('the dashboard and the events board agree by breakfast', () => {
  const boardSaysFinished = (todayISO: string) =>
    isFinishedEvent({ event_date: DAY, archived: false }, todayISO);
  assert.equal(boardSaysFinished('2026-08-21'), true, 'the board flips at midnight');
  assert.equal(boardSaysFinished('2026-08-20'), false, 'and not on the day itself');

  for (const hour of ['06:00', '08:33', '12:00', '23:00']) {
    assert.equal(
      phaseAt(`2026-08-21T${hour}:00+08:00`),
      'after',
      `dashboard disagrees with the board at ${hour}`,
    );
  }
  // The deliberate gap — asserted, not merely tolerated.
  assert.equal(phaseAt('2026-08-21T01:00:00+08:00'), 'dayof', 'the night gap must stay');
});

/*
  5 · A CELEBRATION THAT SPANS SEVERAL DAYS IS NOT OVER ON ITS THIRD MORNING.

  The old rule was `event_date + 60h`, which for a five-day festival lands in
  the middle of day three. It was not merely redundant — it was wrong, and it
  is deleted rather than kept beside the new rule.
*/
test('a multi-day celebration runs to its last day', () => {
  const END = '2026-08-23';
  assert.equal(phaseAt('2026-08-22T12:00:00+08:00', END), 'dayof', 'day three, mid-festival');
  assert.equal(phaseAt('2026-08-23T20:00:00+08:00', END), 'dayof', 'the last evening');
  assert.equal(phaseAt('2026-08-24T06:00:00+08:00', END), 'after', 'the morning after the last day');
  // And the middle days are day-of, never 'plan' — telling a family in the
  // middle of their own celebration to go and plan it.
  assert.notEqual(phaseAt('2026-08-22T12:00:00+08:00', END), 'plan');
});

/*
  6 · THE NEXT MIDNIGHT IS A CALENDAR DAY, NOT "+24h".

  Month ends, year ends and leap days all have to roll over. Asia/Manila has no
  DST, so a fixed-24h version would be invisible in production and wrong the
  first time somebody holds an event in a zone that does.
*/
test('the day after rolls over months, years and leap days', () => {
  const p = (d: string, iso: string) => getMenuLifecyclePhase(d, null, MNL, at(iso));
  assert.equal(p('2026-08-31', '2026-09-01T07:00:00+08:00'), 'after', 'month end');
  assert.equal(p('2026-12-31', '2027-01-01T07:00:00+08:00'), 'after', 'year end');
  assert.equal(p('2028-02-29', '2028-03-01T07:00:00+08:00'), 'after', 'leap day');
  assert.equal(p('2026-08-31', '2026-09-01T05:00:00+08:00'), 'dayof', 'and not an hour early');
});

/*
  7 · THE GUESTS' OWN PAGE MOVES ON AT THE SAME MOMENT.

  The public page ran the live day-of surface until T+36h, so on the morning
  after a wedding the couple's dashboard could call it finished while the page
  their guests were opening still said "Happening now".

  ⚠ THE CAUSE WAS THE WINDOW, NOT THE MISSING TIMEZONE. At 08:33 Manila both
  the UTC anchor (+24.5h) and the venue anchor (+32.5h) sit inside the 36-hour
  live window, so passing the zone alone would have changed nothing here. The
  zone is fixed too, and separately — see assertion 8.
*/
test('the public page shows the story, not the live day, once it is over', () => {
  /*
    🪤 THE FIRST VERSION OF THIS ASSERTION PASSED FOR THE WRONG REASON and was
    caught by a mutation that stayed GREEN. It ran at the real wall clock, and
    by then `getDayOfPhase` had already reached 'post' — which the old switch
    ALSO maps to 'editorial'. Deleting the new boundary changed nothing it
    could see. The instant is now pinned, and it is pinned INSIDE the old live
    window (08:33 the morning after ⇒ T+32.5h &lt; 36h), which is the only place
    the two answers differ.
  */
  const morningAfter = at('2026-08-21T08:33:00+08:00');
  /* ⏱ THE ONE CLOCK (owner ruling, 10 Nov 2026): the day-of window used to run to noon the day after, so at 08:33 it
     still said 'live' while this switch said 'editorial' — the disagreement this test was written around. There is
     ONE window now, and both answers agree that 08:33 the morning after is past The Day (06:00). */
  assert.equal(getDayOfPhase(DAY, MNL, morningAfter), 'post', 'the day-of window agrees: The Day closed at 06:00');
  assert.equal(getLifecyclePhase(DAY, MNL, null, morningAfter), 'editorial');
  // And during the celebration itself it is emphatically NOT the recap.
  assert.equal(getLifecyclePhase(DAY, MNL, null, at('2026-08-20T22:00:00+08:00')), 'event');
});

/*
  8 · EVERY PUBLIC-PHASE CALLER HANDS OVER THE VENUE'S CLOCK.

  On `app/[slug]/page.tsx` the day-of resolver was given the venue zone and the
  lifecycle resolver, fifteen lines below it, was not — two clocks deciding one
  page. A guard, because the next call site will forget.
*/
test('no call site asks a UTC server what time it is at the venue', () => {
  const CALLERS = [
    'app/[slug]/page.tsx',
    'app/[slug]/print/page.tsx',
    'app/[slug]/_components/guest-column-card.tsx',
    // The Event Hub controller stopped calling this by hand on 2026-09-02: the
    // page asks `resolveHubStage`, and THAT is the call site now. Following the
    // symbol keeps the guard pointed at the code that could forget the zone —
    // dropping the line would have been the silent way to go green.
    'lib/event-hub-control.ts',
    'app/dashboard/[eventId]/website/editor/page.tsx',
    'app/api/std/view/route.ts',
    // The invite link's first door asks whether its reveal may play (2026-09-10).
    'lib/invite-reveal.ts',
  ];
  for (const f of CALLERS) {
    /*
      🪤 COMMENTS STRIPPED FIRST. This read the raw file until 2026-09-02, so the
      FIRST `getLifecyclePhase(` it found could be PROSE ABOUT the call — a
      docblock saying `getLifecyclePhase(null)` returns 'save_the_date' pinned
      the window 400 characters of English away from the real call site, and the
      guard failed a file that passes zone correctly. Same class of defect the
      repo's one stripper exists for; use it rather than wording comments around
      a guard.
    */
    const body = stripComments(src(f));
    // `eventIsOver(event, tz)` is the other right question: the same clock, asked only whether the day is over.
    const i = body.search(/\b(?:getLifecyclePhase|eventIsOver)\(/);
    assert.ok(i >= 0, `${f} no longer calls getLifecyclePhase or eventIsOver — update this list`);
    // The call itself, to its closing bracket — a zone named in the lines after it proves nothing.
    const call = callAt(body, i);
    assert.match(call, /tz|timezone|venueTz|eventTz|venueTimezone/, `${f} resolves the phase without a timezone`);
  }
});

/*
  9 · "EVENT DAY SOON" DOES NOT GREET SOMEBODY THE MORNING AFTER.

  Its own window is T-3d .. T+1d and it never asked whether the day had been
  and gone — the banner the owner photographed. It is TOLD, from the one
  resolver, rather than handed a third opinion of its own.
*/
test('the prepare-for-event-day banner is told the event has happened', () => {
  const page = src('app/dashboard/[eventId]/page.tsx');
  assert.match(page, /<EventDayPrepCta[^/]*finished=\{afterActive\}/);
  assert.match(page, /<AutoPreloadOnEventDay[^/]*finished=\{afterActive\}/);
  const cta = src('app/_components/event-day-prep-cta.tsx');
  assert.match(cta, /if \(finished\) return null;/, 'the banner must refuse to render');
  const pre = src('app/_components/auto-preload-on-event-day.tsx');
  assert.match(pre, /if \(finished\) return;/, 'the preloader must not fire');
});

/*
  10 · THE GUEST LIST KNOWS, AND STILL LETS YOU ADD SOMEBODY.

  The page did not read the event's date at all, which is why it kept offering
  to invite people to a party that was over. It now asks the one resolver — and
  the add paths RECEDE rather than disappear, because the cousin who turned up
  unannounced still belongs on the list.
*/
test('the guest list knows the event happened, and nothing is taken away', () => {
  const g = src('app/dashboard/[eventId]/guests/page.tsx');
  // ⏱ The one clock (lib/event-clock.ts) — `eventClockOf(row).menu` IS `getMenuLifecyclePhase` on the venue's zone.
  assert.match(g, /eventClockOf\(eventRow\.data\)\.menu/, 'the Guests page must resolve the phase');
  assert.match(g, /const GUESTS_EVENT_COLUMNS =\s*'role_palette, estimated_pax, timezone, slug, event_date, event_date_precision, event_end_date,/, 'it must read the date');
  // ⤷ Maker PR 4f: the round + and its "Still adding someone?" left with the
  // phone title; the thumb row's "Search or add" is drawn after the event too
  // (no phase gate on it), and its Add opens the same sheet, which holds the
  // capture bar.
  const screen = src('app/dashboard/[eventId]/guests/_components/guests-screen.tsx');
  // ⤷ 2026-10-22 ("One thumb row"): the field reads "Search guests". ⤷ 2026-10-25 (no ＋): the field IS the add —
  // Enter, or the typed results' "Add “…” as a guest" — and ≡ holds the other ways (no phase gate on any of them).
  assert.match(screen, /placeholder: 'Search guests',/, 'the add path must still be reachable');
  assert.match(screen, /<SearchAddRow query=\{q\} as="a guest" onAdd=\{addTypedOrSheet\}[^>]*\/>/, 'the add path must still be reachable');
  assert.match(screen, /const addWays: PickOption\[\] = writesOff\s*\? \[\]\s*: ADD_WAYS\.map/, 'the other ways must still be reachable');
  // ⤷ 2027-01-02: the screen knows the day is past, for the invitations alone (needs-you-is-made-of-filters.test.ts renders
  // it, with the search that adds still there).
  assert.doesNotMatch(screen, /phase|finished[^\n]*(?:addMode|addWays|ADD_WAYS|addTyped|writesOff)/, 'the thumb row is gated on the event being over');
  assert.match(src('app/dashboard/[eventId]/guests/_components/add-guest-sheet.tsx'), /<CaptureBar/, 'the capture bar must still be mounted');
  // The empty list's door is the SAME add sheet the header + opens (first-timer
  // fix 11, 2026-10-02) — the quick-add form is one of its rows (`AddDoors`).
  assert.match(g, /<OpenAddGuestTextButton label=\{finished \? 'Add someone who came'/, 'the empty list must still offer an add, worded for a finished event');
  assert.match(g, /<AddGuestSheet/, 'and the sheet it opens must be mounted');
});

/*
  11 · THE WAY TO SAY "WE FINISHED EARLY" IS VISIBLE.

  It was the last element of the day-of block, under seven cards — below the
  fold on a phone, and the only door to it in the whole app.
*/
test('the close-out door sits above the day-of cards, and there is still only one', () => {
  const grid = src('app/dashboard/[eventId]/_components/day-of-mode/grid.tsx');
  const banner = grid.indexOf('<DayOfModeBanner');
  const door = grid.indexOf('/clearance');
  const firstCard = grid.indexOf('<WhatsHappeningCard');
  assert.ok(banner >= 0 && door >= 0 && firstCard >= 0);
  assert.ok(door > banner, 'the door belongs under the banner');
  assert.ok(door < firstCard, 'the door must come before the cards, not after them');
  assert.equal(
    grid.split('/clearance').length - 1,
    1,
    'two entrances to one switch inside one block is clutter',
  );
});

/*
  12 · THE SUMMARY COUNTS SUPPLIERS WHO WORKED THE DAY, NOT ONES WHO WERE
       SHOPPED FOR.

  The first cut counted every row on the event's vendor list, so a couple who
  shortlisted eleven caterers and hired one would have read "11 suppliers".
  The status set is pinned against `lib/vendors.ts` so the two cannot drift.
*/
test('only booked suppliers count as having worked the event', () => {
  const summary = src('lib/after-summary.ts');
  // The ONE resolver every other screen asks — not a stored status filtered here (2 Jan 2027: a supplier added by hand and
  // paid keeps the status it was filed under, and the count said one while Suppliers showed two).
  assert.match(summary, /bookedSupplierCount\(\s*withEmbeddedPayments\(/, 'the supplier count must ask what is booked');
  assert.match(summary, /\$\{BOOKED_BY_PAYMENT_EMBED\}/);
  assert.doesNotMatch(summary, /\.in\('status'/, 'and not decide it by a stored status');
  const paidByHand = [
    { vendor_id: 'a', status: 'considering', manual_vendor_id: 'm', vendor_payments: [{ payment_refused_at: null }] },
    { vendor_id: 'b', status: 'considering', manual_vendor_id: 'm', vendor_payments: [] },
    { vendor_id: 'c', status: 'contracted', marketplace_vendor_id: 's' },
    { vendor_id: 'd', status: 'shortlisted', marketplace_vendor_id: 's' },
  ];
  assert.equal(bookedSupplierCount(withEmbeddedPayments(paidByHand)), 2);
  const booked = BOOKED_VENDOR_STATUSES as readonly string[];
  assert.ok(!booked.includes('shortlisted'), 'a shortlist is a shopping list, not a booking');
  assert.ok(booked.includes('contracted'), 'a contracted supplier worked the day');
});

/*
  13 · AND IT USES THE SHIPPED HEAD-COUNT.

  A second count without the soft-delete filter would show a couple who removed
  a guest one number on the summary and a smaller one on the guest list.
*/
test('the summary and the guest list count the same guests', () => {
  const summary = src('lib/after-summary.ts');
  assert.match(summary, /countGuestsByEvent\(supabase, eventId\)/);
  assert.ok(
    !/from\('guests'\)[\s\S]{0,200}\.eq\('event_id', eventId\),\n/.test(summary) ||
      /is\('deleted_at', null\)/.test(summary),
    'every guests count here must exclude soft-deleted rows',
  );
});


/*
  14 · RECEDING WAS NOT ENOUGH.

  PR #4651 folded the whole planning dashboard behind a disclosure in the After
  phase. One click down it still told a finished celebration it was "0%
  planned", that locking a venue was overdue, and headed its digest "Needs you
  this week". A wrong statement one click down is still a wrong statement — so
  the component is TOLD the phase and gates each of those on it.
*/
test('the planning dashboard stops stating things that are no longer true', () => {
  const dash = src('app/dashboard/[eventId]/_components/event-dashboard.tsx');
  assert.match(dash, /lifecyclePhase\?: MenuLifecyclePhase;/, 'it must be told the phase');
  assert.match(dash, /const eventHasHappened = lifecyclePhase === 'after';/);
  // The specific statements, each one asserted at its own site.
  assert.match(dash, /marketplaceEnabled && !eventHasHappened/, "today's one thing");
  assert.match(dash, /!eventHasHappened \|\| g\.id === 'pay'/, 'the book/pick/role groups');
  // (The "% planned" / "% locked in" gold bar this line used to pin was deleted outright —
  //  owner 2026-10-03 — so there is nothing left for the phase to gate.)
  assert.doesNotMatch(dash, /lockedInPct/, 'the locked-share bar is back');
  assert.match(dash, /eventHasHappened \? 'Still open' : 'Needs you this week'/);
  /*
    ⚠ THIS ASSERTION MOVED WITH ITS MECHANISM (2026-09-22), it was not relaxed.
    The RSVP nag used to be gated inline as `!eventHasHappened && stats.pending
    > 0`. It now runs through `shouldChaseRsvps` in
    lib/one-decision-list-not-two.ts, which takes the phase as a named input —
    so the same property is asserted here AND executed, arm by arm, in
    a-date-is-not-a-decision.test.ts. Matching the old literal would have gone
    red on a change that made the rule stronger, which is what a phrasing ban
    does; matching the call keeps this guard pointed at the phase.
  */
  assert.match(dash, /shouldChaseRsvps\(\{\s*\n?\s*eventHasHappened,/, 'the RSVP nag');
  // And the page hands it down at EVERY mount, not just the one in view.
  const page = src('app/dashboard/[eventId]/page.tsx');
  assert.equal(
    page.split('lifecyclePhase={lifecyclePhase}').length - 1,
    // The What's next mount went with the What's next row (owner-approved 2026-10-24) — two mounts remain.
    2,
    'every EventDashboard mount (day-of, after the day) must be told',
  );
});

/*
  15 · THE MARKETPLACE CLOCK STOPS.

  Every booking deadline is computed backwards from the event date, so once it
  is past, EVERY category reads overdue and the red "⚠ Nd overdue" chip grows by
  one a day forever. `'upcoming'` is this ladder's own quiet rung — the same one
  a dateless event gets — so it renders no chip at all.
*/
test('a past event has no overdue supplier categories', () => {
  assert.equal(timelineStatusOf('reception_venue', -1, 'empty'), 'upcoming', 'the day after');
  assert.equal(timelineStatusOf('reception_venue', -366, 'empty'), 'upcoming', 'and a year later');
  // The rungs that must NOT be swallowed by the new branch.
  assert.equal(timelineStatusOf('reception_venue', 5, 'empty'), 'overdue', 'still overdue before the day');
  assert.equal(timelineStatusOf('reception_venue', -1, 'finalized'), 'locked', 'a booking stays booked');
  assert.equal(timelineStatusOf('reception_venue', -1, 'awaiting'), 'awaiting', 'an ask stays an ask');
});

/*
  16 · "YOUR LAST STRETCH" IS NOT WHAT YOU SAY THE MORNING AFTER.

  Two ladders read months-to-date and neither had a negative branch, so a
  celebration that happened last night fell through the bottom of both. The
  RUNG is shared; the words stay each hub's own.
*/
test('the Suite and the Studio know the event is behind them', () => {
  assert.equal(roadmapLedeStage(-0.03), 'past', 'last night');
  assert.equal(roadmapLedeStage(null), 'undated');
  assert.equal(roadmapLedeStage(0.5), 'last_stretch', 'and the rung below is untouched');
  assert.equal(roadmapLedeStage(7), 'far');
  // The two hubs that drew this lede (/suite, /studio) were deleted 2026-10-02
  // (owner, tracker d1); the shared rung above is what remains of it.
});

/*
  17 · THE COUNTDOWN ANCHORS ON THE VENUE'S MIDNIGHT.

  It used `new Date(`${d}T00:00:00`)` against `today.setHours(0,0,0,0)` — both
  the runtime's own clock, UTC on Vercel — so between midnight and 08:00 Manila
  the day after a wedding it still returned 0 and the hero read "It's your event
  day" while the rest of the page had moved on.
*/
test('the dashboard countdown reads the venue clock', () => {
  const dash = src('app/dashboard/[eventId]/_components/event-dashboard.tsx');
  // The countdown now lives in lib/home-facts.ts — ONE copy, handed to the dashboard (Root map: one fact, shown once).
  const facts = src('lib/home-facts.ts');
  const fn = facts.slice(facts.indexOf('function daysUntil('), facts.indexOf('function daysUntil(') + 900);
  assert.match(fn, /eventDateToEpoch\(eventDate, tz\)/, 'the event side');
  assert.match(fn, /eventDateToEpoch\(todayIso, tz\)/, 'and the today side, in the SAME zone');
  assert.ok(!/setHours\(0, 0, 0, 0\)/.test(fn), 'the runtime-local midnight must be gone');
  assert.match(dash, /event_date_precision, timezone/, 'and the zone must actually be selected');
});

/*
  18 · THE EVENT NAMES ITSELF IN THE BROWSER TAB.

  Every sibling surface exports a title; this one — the page a person actually
  lands on — exported none, so it fell through to the marketing default and
  several open events were indistinguishable in the tab strip.

  🔒 The read must go through the CALLER's session. `generateMetadata` runs
  before the page body's membership check, so an admin-client read would put an
  event's name in front of anyone who guessed an id.
*/
test('the event Overview names the event, and reads it as the caller', () => {
  const page = src('app/dashboard/[eventId]/page.tsx');
  const i = page.indexOf('export async function generateMetadata(');
  assert.ok(i >= 0, 'the Overview must name itself');
  const fn = page.slice(i, page.indexOf('export default async function', i));
  assert.match(fn, /createClient\(\)/, 'through the caller’s own session');
  assert.ok(!/createAdminClient/.test(fn), 'never the admin client — it runs before the auth check');
  assert.match(fn, /return name \? \{ title: name \} : \{\}/, 'and falls back rather than guessing');
});

/*
  19 · THE FROZEN HEAD COUNT SAYS WHAT IT IS FOR.

  It is `max(estimated_pax, headcount)` — on an event nobody was added to, it is
  just the number typed at sign-up. Labelling that "N guests locked in" printed a
  figure contradicting the list directly above it.
*/
test('the finalized banner does not claim guests the list does not have', () => {
  /*
    The banner moved (2026-09-30, owner "i must click a finalize to finalize
    it"): it is now the finalized face of the Finalize / Reopen control, which
    the Guest list mounts. Both halves are checked: the page still mounts it,
    and the banner's own words still say what the number is FOR.
  */
  /* ⤷ 2026-10-07 (owner: *"finalize should be inside the Setup. not on its current
     location"*): the banner left the page header — its finalized face is Guests ›
     Setup's Finalize row (`guest-setup-rows.tsx`), its words `lib/headcount-row.ts`. */
  const page = src('app/dashboard/[eventId]/guests/page.tsx');
  // ⤷ 2026-10-07 (owner: "finalize should be inside the Setup. not on its
  // current location"): nothing above List · Map · Setup — PR 4d mounts it in Setup.
  assert.doesNotMatch(page, /<FinalizeGuestListControl\b/, 'the finalize row is back above the List · Map · Setup switcher');
  assert.ok(!/guests locked in/.test(page.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')), '"N guests locked in" must not return to the page');
  assert.match(src('app/dashboard/[eventId]/_components/guest-setup/guest-setup-rows.tsx'), /headcountLockedLine\(view\.heads\)/, 'the finalized row no longer says the locked count');
  const g = src('lib/headcount-row.ts');
  /*
    🪤 COMMENTS STRIPPED FIRST — this assertion failed on its own first run
    because the fix carries a comment QUOTING the string it removed. A raw
    source match reports the defect it just repaired, which is the same trap
    `doors-are-designed.test.ts` was corrected for. Raw: 1. Stripped: 0. Zero
    is the true number.
  */
  const code = g.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  assert.ok(!/guests locked in/.test(code), '"N guests locked in" must not return');
  // ⤷ 2027-01-01: "Your suppliers price for it" read as if the lock set a price. The number says instead where it comes from
  // (`plannedCountLine`) whenever it isn't the count of those who said yes.
  assert.match(code, /`Locked at \$\{heads\} heads\. Guests can no longer reply\.`/);
  assert.match(code, /You planned \$\{v\.heads\}, and the list locks at the bigger number/, 'it must say where the number comes from');
  // ⤷ 2026-10-07: the old Finalize / Reopen control was deleted (finalize lives
  // in Setup, PR 4d #6409, and the hosts can reopen it there).
  // What holds HERE: the old file is gone, so its banner cannot return.
  assert.ok(!existsSync(join(WEB, 'app/dashboard/[eventId]/guests/_components/finalize-guest-list-control.tsx')), 'the retired finalize control is back');
});
