/**
 * 🚶 THE GUEST WALK, ROUND 3 — 20 Dec 2026, two days after the first real wedding: what round 2 left, and the doors
 * it did not open (/welcome · /everyone · /request · /find-seat · Me's ticket · /claim · a public chapter).
 * Owner, 19 Dec: "start the post-wedding walkthrough first" · 20 Dec: "keep going… you do not ask decisions from me."
 * Owner rulings of 20 Dec 2026 this follows: "hide it" ("See you soon." and the door's instructions, after the day) ·
 * "we need to be able to edit" (the couple keeps control after the day) · replies close after the day
 * ("Replies have closed."). "After the day" is The Day's closing instant — 06:00 the morning after the LAST day, at
 * the venue (`theDayIsOverAt(theDayFor(event))`).
 *
 *   J1  /{slug}/request, still pending after the day: no more "Waiting for the couple to confirm you" for ever —
 *       "Replies have closed." · "Your request wasn't answered before the event." No pending ticket, no promise.
 *   J2  Find your seat: the "Show at the door" button (and the pass behind it, with its caption) is not drawn after
 *       the day. The table, the map and the tablemates stay.
 *   J3  Me's ticket, when its picture cannot be drawn: "this code still works at the door" is not said after the day.
 *   J4  The plus-one's door (/welcome): after the day no meal and no dietary note is asked or saved, and nobody is
 *       held at the door for one; "Scans once at the door." and "You're invited" are not said. The name is still asked.
 *   J5  /everyone speaks in the past after the day ("Everyone who was there" · "Also said yes" · "No one else said
 *       yes." · "The entourage wasn't shared.") — never "Check back closer to the day."
 *   J6  A public chapter prints the day it was published in Manila, not in the server's UTC.
 *   J7  /claim: a refused write is "we couldn't check this link", never "This link isn't active."
 *   J8  The profile's chronicle (/u/{person}) dates a chapter with no other day by its MANILA publish day, not the
 *       UTC day at the front of the stamp.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { REPLIES_HAVE_CLOSED } from './reply-window';
import { REQUEST_WORDS } from './request-key';
import { chronicleDay } from './creator-chronicle';
import { plusOneGate, plusOneMissing, type PlusOneRow } from './plus-one-welcome';

const read = (rel: string) => readFileSync(join(__dirname, '..', rel), 'utf8');
const DAY_OVER = 'theDayIsOverAt(theDayFor(event))';

test('J1 · a request nobody answered stops "waiting" once the day has closed', () => {
  const page = read('app/[slug]/request/page.tsx');
  assert.ok(page.includes(`const dayOver = ${DAY_OVER};`), 'asked of the one clock');
  assert.match(page, /venue_name, \$\{EVENT_CLOCK_COLUMNS\}, \$\{INVITE_LOOK_COLUMNS\}/, 'the last day and the venue zone are read');
  const plate = page.indexOf('if (dayOver) {');
  assert.ok(plate > -1, 'the after-the-day plate is gone');
  // After "declined" (a real answer keeps its own words), before "just sent" and "waiting".
  assert.ok(plate > page.indexOf("if (key.state.kind === 'declined') {"));
  assert.ok(plate < page.indexOf("if (search.sent === '1') {"), 'a reloaded ?sent=1 still offered a pending ticket');
  assert.ok(plate < page.indexOf('title={REQUEST_WORDS.waiting('), '"Waiting for … to confirm you" is drawn first');
  const drawn = page.slice(plate, page.indexOf("if (search.sent === '1') {"));
  assert.match(drawn, /title=\{REPLIES_HAVE_CLOSED\} sub=\{REQUEST_WORDS\.unansweredAfterTheDay\}/);
  assert.doesNotMatch(drawn, /TicketRow|CopyMyLink|waitingKeep|sentUnlocks/, 'no pending ticket, no "the moment you’re in"');
  assert.match(drawn, /\{back\}/, 'never a dead end');
  assert.equal(REPLIES_HAVE_CLOSED, 'Replies have closed.');
  assert.equal(REQUEST_WORDS.unansweredAfterTheDay, 'Your request wasn’t answered before the event.');
  // An accepted request still opens the invitation — that redirect stands before the plate.
  assert.ok(page.indexOf("key.state.kind === 'accepted'") < plate);
});

test('J2 · Find your seat draws no "Show at the door" after the day', () => {
  const page = read('app/[slug]/find-seat/page.tsx');
  assert.match(page, /pass=\{dayIsOver \? null : pass\}/);
  assert.equal(page.match(/\bpass=\{/g)?.length, 1, 'one place hands the pass over, and it is gated');
  assert.match(page, /const dayIsOver = seatClock !== null && Number\.isFinite\(seatClock\.closesMs\) && seatClock\.nowMs >= seatClock\.closesMs;/);
  // The button and the caption live only inside the pass, and the seat only draws a pass it was handed.
  const seat = read('app/[slug]/find-seat/_components/your-seat.tsx');
  assert.equal(seat.match(/<DoorPass /g)?.length, seat.match(/\{p\.pass \? \(/g)?.length, 'a pass is drawn without one handed in');
  const door = read('app/[slug]/find-seat/_components/door-pass.tsx');
  assert.match(door, /Show at the door/);
});

test('J3 · Me’s ticket fallback stops promising the door after the day', () => {
  const ticket = read('app/[slug]/_components/guest-ticket.tsx');
  assert.match(ticket, /\{pending \|\| !fallbackCode \|\| dayOver\s*\? `We couldn’t draw your \$\{PASS_CARD_WORDS\.noun\} just now\.`\s*: `We couldn’t draw your \$\{PASS_CARD_WORDS\.noun\} just now — this code still works at the door\.`\}/);
  assert.equal(ticket.match(/still works at the door\.`/g)?.length, 1, 'one place says it, and it is gated');
});

test('J4 · after the day the plus-one’s door asks no meal, holds nobody, and promises no door', () => {
  const BEN: PlusOneRow = {
    first_name: 'Ben', last_name: 'Reyes', name_prefix: null, middle_name: null, name_suffix: null,
    plus_one_name_confirmed_at: '2026-12-01T00:00:00Z', meal_preference: null, dietary_restrictions: null,
  };
  const asked = { meal: true, dietary: true };
  const afterTheDay = { ...asked, meal: false, dietary: false };
  assert.equal(plusOneGate(BEN, asked, false), 'welcome', 'before the day a missing meal is asked');
  assert.equal(plusOneGate(BEN, afterTheDay, false), 'inside');
  assert.deepEqual(plusOneMissing(BEN, afterTheDay), { name: false, meal: false, dietary: false });
  assert.equal(plusOneMissing({ ...BEN, first_name: null, plus_one_name_confirmed_at: null }, afterTheDay).name, true, 'the name is still asked');

  const page = read('app/[slug]/welcome/page.tsx');
  assert.ok(page.includes(`const dayOver = ${DAY_OVER};`));
  assert.match(page, /const ask = dayOver \? \{ \.\.\.askedNow, meal: false, dietary: false \} : askedNow;/);
  assert.match(page, /eyebrow=\{dayOver \|\| words\.solemn \? null : 'You’re invited'\}/);
  assert.match(page, /dayOver=\{dayOver\}/);
  const action = read('app/[slug]/welcome/actions.ts');
  assert.ok(action.includes(`const ask = ${DAY_OVER} ? { ...askedNow, meal: false, dietary: false } : askedNow;`), 'the writer takes none either');
  assert.match(action, /rsvp_ask_config, \$\{EVENT_CLOCK_COLUMNS\}`/);
  const door = read('app/[slug]/welcome/_components/plus-one-door.tsx');
  assert.match(door, /\{dayOver \? 'It is also in Me, on the invitation\.' : 'Scans once at the door\. It is also in Me, on the invitation\.'\}/);
  assert.equal(door.match(/Scans once at the door/g)?.length, 1);
  // The Event Hub's own gate: replies closed after the day ⇒ nobody is sent to /welcome for a meal.
  assert.match(read('app/[slug]/page.tsx'), /gateLocked \|\| repliesNow\.reason === 'after_the_day',\s*\) === 'welcome'/);
});

test('J5 · /everyone speaks in the past once the day has closed', () => {
  const page = read('app/[slug]/everyone/page.tsx');
  assert.ok(page.includes(`const dayOver = ${DAY_OVER};`));
  assert.match(page, /landing_page_visibility, \$\{EVENT_CLOCK_COLUMNS\}`/);
  for (const [after, before] of [
    ['Everyone who was there', 'Everyone who will be there'],
    ['Also said yes', 'Also coming'],
    ['Said yes', 'Coming'],
    ['No one else said yes.', 'No one else has said yes yet.'],
  ] as const) {
    assert.ok(page.includes(`{dayOver ? '${after}' : '${before}'}`), `"${before}" is said after the day`);
  }
  const entourage = page.slice(page.indexOf("'The entourage wasn’t shared.'"), page.indexOf('<section className="mt-12">'));
  assert.match(entourage, /^'The entourage wasn’t shared\.'\s*\) : \(/, '"Check back closer to the day." is said after it');
  assert.equal(page.match(/Check back closer to the day\./g)?.length, 1);
  assert.doesNotMatch(page, /title: 'Everyone who will be there'/, 'the tab title is tenseless');
});

test('J6 · a public chapter prints its Manila day', () => {
  const page = read('app/u/[userSlug]/c/[chapterId]/page.tsx');
  const at = page.indexOf("new Date(chapter.published_at).toLocaleDateString('en-PH', {");
  assert.ok(at > -1);
  assert.match(page.slice(at, at + 500), /timeZone: 'Asia\/Manila',/);
  // Published 07:30 on 19 Dec in Manila = 23:30 on the 18th in UTC.
  const opts = { year: 'numeric', month: 'long', day: 'numeric' } as const;
  const published = new Date('2026-12-18T23:30:00Z');
  assert.equal(published.toLocaleDateString('en-PH', { ...opts, timeZone: 'Asia/Manila' }), 'December 19, 2026');
  assert.equal(published.toLocaleDateString('en-PH', { ...opts, timeZone: 'UTC' }), 'December 18, 2026');
});

test('J7 · /claim: a refused write is not a dead link', () => {
  const action = read('app/claim/[token]/actions.ts');
  assert.equal(action.match(/const \{ data: updated, error: updateErr \} = await admin/g)?.length, 2, 'both hand-overs check their write');
  assert.equal(
    action.match(/if \(updateErr\) redirect\(`\/claim\/\$\{token\}\?error=unreadable`\);\s*if \(!updated\?\.length\) redirect\(`\/claim\/\$\{token\}\?error=invalid`\);/g)?.length,
    2,
  );
  assert.match(read('app/claim/[token]/page.tsx'), /if \(rowErr \|\| search\.error === 'unreadable'\)/);
});

test('J8 · the chronicle dates a publish stamp by its Manila day', () => {
  // 07:30 on 19 Dec in Manila, as Postgres and as JavaScript write it.
  assert.equal(chronicleDay({ publishedAt: '2026-12-18 23:30:00+00' }), '2026-12-19');
  assert.equal(chronicleDay({ publishedAt: '2026-12-18T23:30:00.123456+00:00' }), '2026-12-19');
  assert.equal(chronicleDay({ publishedAt: '2026-12-18T23:30:00+00' }), '2026-12-19');
  // New Year's morning in Manila files under the new year.
  assert.equal(chronicleDay({ publishedAt: '2026-12-31 20:00:00+00' }), '2027-01-01');
  // A bare day, the author's answer and the celebration's day are calendar days — never shifted.
  assert.equal(chronicleDay({ publishedAt: '2026-12-18' }), '2026-12-18');
  assert.equal(chronicleDay({ happenedOn: '2026-12-18', publishedAt: '2026-12-31 20:00:00+00' }), '2026-12-18');
  assert.equal(chronicleDay({ eventDate: '2026-12-18', publishedAt: '2026-12-31 20:00:00+00' }), '2026-12-18');
  assert.equal(chronicleDay({ publishedAt: 'not a date' }), null);
});
