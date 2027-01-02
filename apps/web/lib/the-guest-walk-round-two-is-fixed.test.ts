/**
 * 🚶 THE GUEST WALK, ROUND 2 — 20 Dec 2026, two days after the first real wedding, on the doors round 1 did not open.
 * Owner, 19 Dec: "start the post-wedding walkthrough first" · 20 Dec: "keep going… you do not ask decisions from me."
 * Owner rulings of 20 Dec 2026 this follows: "hide it" ("See you soon." on the seat pass, after the day) · "we need to
 * be able to edit" (the couple keeps control after the day) · replies close after the day ("Replies have closed.").
 *
 *   H1  /venue with no room plan: "Ask the welcome desk for your table." is said on the day(s) only. After The Day has
 *       closed — 06:00 the morning after the LAST day, at the venue — the plate says only that no plan was posted.
 *   H2  The Event Hub's foot: the DEFAULT "See you soon." is not drawn after the day. The couple's own closing words
 *       stay, and the Maker's canvas always draws the line (so it can still be edited).
 *   H3  Me's ticket: "Show this at the door." is not drawn after the day. The ticket stays.
 *   H4  The join door: after the day the request form ("Will you be there?" … Send request) is not drawn — one plate
 *       with the reply door's sentence. Before the day the door, and its "Replies are closed." wording, are unchanged.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { EVENT_CLOCK_COLUMNS, theDayIsOverAt } from './event-clock';
import { theDayWindow } from './day-of-mode';
import { REPLIES_HAVE_CLOSED } from './reply-window';
import { joinDoorRefusalMessages } from './join-door-refusal-copy';
import { VENUE_ASK_THE_DESK, venueNotPostedWords } from '../app/[slug]/venue/_lib/venue-not-posted';
import { ClosingLine } from '../app/[slug]/_components/closing-line';

// tsx compiles the component's JSX with the classic runtime outside Next, which reaches for a global React.
(globalThis as unknown as { React: unknown }).React = React;

const read = (rel: string) => readFileSync(join(__dirname, '..', rel), 'utf8');
const at = (iso: string) => new Date(iso);
const MNL = 'Asia/Manila';

test('H1 · the "no room plan" plate sends a guest to the welcome desk on the day, never after it', () => {
  const onTheDay = venueNotPostedWords('2026-12-18', 'day', at('2026-12-18T19:00:00+08:00'), false);
  assert.equal(onTheDay.line, `The hosts didn’t post a room plan. ${VENUE_ASK_THE_DESK}`);
  const after = venueNotPostedWords('2026-12-18', 'day', at('2026-12-20T10:00:00+08:00'), true);
  assert.equal(after.title, 'No 3D room for this event');
  assert.equal(after.line, 'The hosts didn’t post a room plan.');
  assert.doesNotMatch(String(after.line), /welcome desk/);
  // Before the day `dayOver` is never true, and the wait wording is untouched.
  assert.equal(venueNotPostedWords('2026-12-25', 'day', at('2026-12-20T10:00:00+08:00'), false).line, null);
});

test('H1 · "after the day" is the LAST day’s morning after, at the venue — a three-day event keeps its desk', () => {
  // Fri 18 → Sun 20 Dec 2026. Sat 19 Dec, 10:00 Manila: the first day is behind, the event is not.
  const span = theDayWindow('2026-12-18', MNL, '2026-12-20', null);
  assert.equal(theDayIsOverAt(span, Date.parse('2026-12-19T10:00:00+08:00')), false);
  assert.equal(theDayIsOverAt(span, Date.parse('2026-12-21T05:59:00+08:00')), false, 'still The Day until 06:00');
  assert.equal(theDayIsOverAt(span, Date.parse('2026-12-21T06:00:00+08:00')), true);
  // The page asks exactly that clock, with the last day and the venue's coordinates on its one event read.
  const page = read('app/[slug]/venue/page.tsx');
  assert.match(page, /venueNotPostedWords\(eventRow\.event_date, eventRow\.event_date_precision, new Date\(\), theDayIsOverAt\(theDayFor\(eventRow\)\)\)/);
  assert.match(page, /landing_page_visibility, \$\{EVENT_CLOCK_COLUMNS\}` as const;/);
  assert.match(page, /\.select\(VENUE_PAGE_EVENT_COLUMNS\)/);
  assert.match(EVENT_CLOCK_COLUMNS, /event_end_date/);
  assert.match(EVENT_CLOCK_COLUMNS, /venue_latitude, venue_longitude/);
});

test('H2 · the Hub’s foot drops the default "See you soon." after the day; the couple’s own words and the Maker keep theirs', () => {
  const draw = (props: Partial<React.ComponentProps<typeof ClosingLine>>) =>
    renderToStaticMarkup(React.createElement(ClosingLine, { className: 'x', ...props }));
  assert.match(draw({}), /See you soon\./, 'before the day: as it always was');
  assert.equal(draw({ dayOver: true }), '', 'after the day the default line is not drawn');
  assert.equal(draw({ dayOver: true, line: { word: '   ' } }), '', 'blank words are the default');
  assert.match(draw({ dayOver: true, line: { word: 'Salamat sa lahat.' } }), /Salamat sa lahat\./, 'their own words stay');
  assert.match(draw({ dayOver: true, stamp: true }), /See you soon\./, 'the Maker’s canvas still draws it, to be edited');
  // Wired from the page’s one "is the day over" through the shell to both sign-offs.
  assert.match(read('app/[slug]/_components/site-body.tsx'), /closingDayOver=\{clientWords\.solemn \|\| storyDayOver \|\| \(identity\.kind === 'guest' && identity\.guest\.rsvp_status === 'declined'\)\}/);
  const shell = read('app/[slug]/_components/invitation-shell.tsx');
  assert.equal(shell.match(/dayOver=\{closingDayOver\}/g)?.length, 2, 'the plain footer and the kit’s closing');
  assert.match(read('app/[slug]/_components/kit-piece.tsx'), /<ClosingLine line=\{line\} stamp=\{stamp\} dayOver=\{dayOver\}/);
  assert.match(read('app/[slug]/page.tsx'), /storyDayOver: eventOver,/);
  assert.match(read('app/[slug]/page.tsx'), /const eventOver = eventIsOver\(event, venueTz\);/);
});

test('H3 · Me’s ticket stops saying "Show this at the door." once the day has closed', () => {
  const ticket = read('app/[slug]/_components/guest-ticket.tsx');
  assert.match(ticket, /\{pending \|\| !dayOver \? \(\s*<p className="mx-auto mt-3 max-w-prose text-sm text-ink\/70">\s*\{pending \? REQUEST_WORDS\.sentUnlocks : 'Show this at the door\.'\}/);
  assert.equal(ticket.match(/'Show this at the door\.'/g)?.length, 1, 'one place says it, and it is gated');
  assert.match(read('app/[slug]/page.tsx'), /dayOver=\{eventIsPast\}\s*mark=\{passBlockMark\}/);
});

test('H4 · after the day the join door draws no request form — one plate, the reply door’s sentence', () => {
  const flow = read('app/join/[eventId]/_components/join-flow.tsx');
  // Asked of the ONE window, on the row already read; never on a one-QR event (nobody replies there).
  assert.match(flow, /const dayOver =\s*!!askRow && !oneQrLetsYouIn\(askRow\.rsvp_ask_config\) && \(await replyWindowOfRow\(askRow\)\)\.reason === 'after_the_day';/);
  // Signed out: the plate stands before both request arms (confirm · none); the name and the digits stay.
  const signedOut = flow.slice(flow.indexOf('{!found ? ('), flow.indexOf('Already have a Setnayan account?'));
  assert.ok(signedOut.indexOf(') : dayOver ? (') > signedOut.indexOf("found.outcome === 'digits'"), 'finding yourself is not a reply');
  assert.ok(signedOut.indexOf(') : dayOver ? (') < signedOut.indexOf("found.outcome === 'confirm'"), 'no request form after the day');
  // Signed in: the plate returns before the last form.
  const signedIn = flow.slice(flow.indexOf('if (dayOver) {'));
  assert.ok(signedIn.indexOf('<RequestsClosedAfterTheDay') < signedIn.indexOf('<RequestForm'));
  const plate = flow.slice(flow.indexOf('function RequestsClosedAfterTheDay'), flow.indexOf('function AskToJoinIntro'));
  assert.match(plate, /\{REPLIES_HAVE_CLOSED\}/);
  assert.doesNotMatch(plate, /<form|RequestForm|SubmitButton/);
  assert.equal(REPLIES_HAVE_CLOSED, 'Replies have closed.');
  // Decided: before the day the couple's own Closed setting keeps "are closed".
  assert.equal(joinDoorRefusalMessages({ theOrganizer: 'the couple' }).replies_closed, 'Replies are closed.');
});
