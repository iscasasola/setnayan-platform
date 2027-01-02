/**
 * 🚶 THE GUEST WALK, 20 Dec 2026 — the day after the first real wedding, on the pages guests open.
 * Owner, 19 Dec: "start the post-wedding walkthrough first" · 20 Dec: "keep going… you do not ask decisions from me."
 *
 *   G1  After the day the seat pass no longer says "See you soon." (owner 20 Dec 2026, verbatim: "hide it").
 *       Before and on the day it is unchanged.
 *   G2  The couple's pin stands after the day (owner 20 Dec 2026, verbatim: "we need to be able to edit") — and the
 *       After page always offers the two doors that change the page: the Maker and "Pick what shows".
 *   G4  After the day the guest's landing keeps the ticket but drops "How to use it" ("Show this at the door.").
 *   G3  Once the day is over, replies are closed — even where a pinned Invitation is still shown. The door says
 *       "Replies have closed." and every reply writer refuses with that sentence (they all ask `replyWindow`).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { theDayIsOpenAt, theDayIsOverAt } from './event-clock';
import { manualLaunchPhase, pinHeldAfterTheDay } from './lifecycle-stage';
import { REPLIES_HAVE_CLOSED, replyRefusedWords, replyWindow, replyWindowWords, type ReplyFace, type ReplyWindowEvent } from './reply-window';
import { SeatFrame } from '../app/[slug]/find-seat/_components/seat-frame';
import { FinishedEventSummary } from '../app/dashboard/[eventId]/_components/after/finished-event-summary';

// tsx compiles the component's JSX with the classic runtime outside Next, which reaches for a global React.
(globalThis as unknown as { React: unknown }).React = React;

const read = (rel: string) => readFileSync(join(__dirname, '..', rel), 'utf8');
const at = (iso: string) => Date.parse(iso);
const MNL = 'Asia/Manila';
const WEDDING: ReplyFace = { phasesEnabled: true, solemn: false };

/** A wedding on Fri 18 Dec 2026 (Manila). The Day: 06:00 on the 18th → 06:00 on the 19th. */
const DAY = { opensMs: at('2026-12-18T06:00:00+08:00'), closesMs: at('2026-12-19T06:00:00+08:00') };
const ev = (more: Partial<ReplyWindowEvent> = {}): ReplyWindowEvent => ({
  event_date: '2026-12-18',
  event_end_date: null,
  launch_mode: null,
  manual_phase: null,
  std_invitation_launch_date: null,
  guest_list_edit_deadline: null,
  rsvp_ask_config: {},
  ...more,
});

test('G1 · "is the day over?" is asked of The Day’s own closing instant, at the venue', () => {
  assert.equal(theDayIsOverAt(DAY, at('2026-12-18T23:59:00+08:00')), false, 'the evening of the day is not after it');
  assert.equal(theDayIsOverAt(DAY, at('2026-12-19T05:59:00+08:00')), false, 'still The Day until 06:00 the morning after');
  assert.equal(theDayIsOverAt(DAY, at('2026-12-19T06:00:00+08:00')), true);
  assert.equal(theDayIsOverAt(null, at('2026-12-20T12:00:00+08:00')), false, 'no date is not "over"');
  // A bare date is read on the venue fallback zone (Manila) — never the server's UTC day.
  assert.equal(theDayIsOverAt('2026-12-18', at('2026-12-18T23:30:00Z')), true, '07:30 on the 19th in Manila');
  assert.equal(theDayIsOverAt('2026-12-18', at('2026-12-18T21:30:00Z')), false, '05:30 on the 19th in Manila');
  assert.equal(theDayIsOpenAt(DAY, at('2026-12-19T06:00:00+08:00')), false);
});

test('G1 · the seat pass hides "See you soon." once the day has closed — and only then', () => {
  const frame = (dayOver: boolean) =>
    renderToStaticMarkup(
      React.createElement(SeatFrame, { slug: 'ana-and-miguel', backHref: '/ana-and-miguel', who: 'For Ana', roomFooter: null, names: 'Ana & Miguel', dayOver } as React.ComponentProps<typeof SeatFrame>, null),
    );
  assert.match(frame(false), /See you soon\./);
  assert.doesNotMatch(frame(true), /See you soon/);
  assert.match(frame(true), /Ana &amp; Miguel · Event Hub by Setnayan/, 'the names line went with it');
  const findSeat = read('app/[slug]/find-seat/page.tsx');
  assert.equal((findSeat.match(/<SeatFrame\b/g) ?? []).length, (findSeat.match(/dayOver=\{words\.solemn \|\| theDayIsOverAt\(theDayFor\(event\)\)\}/g) ?? []).length, 'a SeatFrame is not told the day is over');
  const pass = read('app/[slug]/seat/page.tsx');
  assert.match(pass, /const dayOver = theDayIsOverAt\(eventDate\);/);
  assert.match(pass, /\{dayOver \|\| notComing \|\| solemn \? null : <p [^>]*>See you soon\.<\/p>\}/);
  assert.doesNotMatch(pass + findSeat + read('app/[slug]/find-seat/_components/seat-frame.tsx'), /Thank you for celebrating/, 'the owner said hide it, not replace it');
});

test('G2 · the pin stands after the day — nothing lets go of it by itself', () => {
  assert.equal(manualLaunchPhase('manual', 'rsvp'), 'rsvp');
  assert.equal(pinHeldAfterTheDay('manual', 'rsvp', true), 'rsvp', 'the After page no longer names the held pin');
  assert.doesNotMatch(read('lib/lifecycle-stage.ts'), /pinInForce|letsGo/);
});

test('G2 · the After page always offers the Maker and "Pick what shows"', () => {
  const draw = (over: Record<string, unknown> = {}) =>
    renderToStaticMarkup(
      React.createElement(FinishedEventSummary, {
        eventId: 'EVT1',
        noun: 'wedding',
        dateLabel: 'December 18, 2026',
        slug: 'ana-and-miguel',
        summary: { guests: 120, guestsAttending: 100, checkedIn: 96, suppliers: 8, services: 3, photos: 400, editorial: 'none', editorialMeasured: true },
        pinDoor: React.createElement('button', null, 'Pick what shows'),
        ...over,
      } as React.ComponentProps<typeof FinishedEventSummary>),
    );
  const free = draw();
  assert.match(free, /data-after-edit=""/);
  assert.match(free, /href="\/dashboard\/EVT1\/launch"/, 'no door to the Maker');
  assert.match(free, /Edit your page/);
  assert.equal((free.match(/Pick what shows/g) ?? []).length, 1, 'on Automatic the pick has no door');
  const held = draw({ guestsStillSee: 'rsvp' });
  assert.match(held, /Guests still see your Invitation\./);
  assert.equal((held.match(/Pick what shows/g) ?? []).length, 1, 'the pick is drawn twice while a pin is held');
  assert.match(held, /href="\/dashboard\/EVT1\/launch"/);
  assert.doesNotMatch(draw({ slug: null }), /data-after-edit/, 'an event with no page offers to edit one');
  // The write itself asks nothing of the date: a pin is taken before, on and after the day.
  const action = read('app/dashboard/[eventId]/website/editor/actions.ts');
  const body = action.slice(action.indexOf('export async function setLaunchPhase'), action.indexOf('async function draftBackdrop'));
  assert.doesNotMatch(body, /event_date|getLifecyclePhase|eventClock|afterActive/, 'the pin’s write is gated on the date');
});

test('G3 · after the day replies are closed — a pinned Invitation, "Now", every pick', () => {
  const MORNING_AFTER = at('2026-12-19T06:00:00+08:00');
  const LAST_HOUR = at('2026-12-19T05:59:00+08:00');
  const BEFORE = at('2026-11-20T12:00:00+08:00');
  const pinned = ev({ launch_mode: 'manual', manual_phase: 'rsvp' });
  assert.equal(replyWindow(pinned, BEFORE, MNL, WEDDING).state, 'open');
  assert.equal(replyWindow(pinned, LAST_HOUR, MNL, WEDDING).state, 'open', 'a pinned Invitation still takes replies until the day closes');
  assert.deepEqual(replyWindow(pinned, MORNING_AFTER, MNL, WEDDING), { state: 'closed', reason: 'after_the_day', opensOn: null, closesOn: null });
  for (const manual_phase of ['save_the_date', 'rsvp', 'event', 'editorial', null]) {
    for (const cfg of [{}, { repliesOpen: 'now' }, { repliesClose: 'on_date', repliesCloseOn: '2027-01-31' }, { repliesOpen: 'on_date', repliesOpenOn: '2027-01-05' }]) {
      const w = replyWindow(ev({ launch_mode: manual_phase ? 'manual' : 'auto', manual_phase, rsvp_ask_config: cfg }), at('2026-12-20T12:00:00+08:00'), MNL, WEDDING);
      assert.equal(w.state, 'closed', `${manual_phase}/${JSON.stringify(cfg)} still takes a reply after the day`);
      assert.equal(w.reason, 'after_the_day');
    }
  }
  // The couple's own "Closed" keeps its own reason; an undated event is never "after".
  assert.equal(replyWindow(ev({ rsvp_ask_config: { repliesOpen: 'closed' } }), MORNING_AFTER, MNL, WEDDING).reason, 'closed_by_couple');
  assert.notEqual(replyWindow(ev({ event_date: null }), MORNING_AFTER, MNL, WEDDING).reason, 'after_the_day');
  // A celebration of several days closes after its LAST day.
  const twoDays = ev({ launch_mode: 'manual', manual_phase: 'rsvp', event_end_date: '2026-12-19' });
  assert.equal(replyWindow(twoDays, at('2026-12-19T12:00:00+08:00'), MNL, WEDDING).state, 'open');
  assert.equal(replyWindow(twoDays, at('2026-12-20T06:00:00+08:00'), MNL, WEDDING).reason, 'after_the_day');
});

test('G3 · the door and the refusal say the one sentence', () => {
  const closed = replyWindow(ev({ launch_mode: 'manual', manual_phase: 'rsvp' }), at('2026-12-20T12:00:00+08:00'), MNL, WEDDING);
  assert.equal(REPLIES_HAVE_CLOSED, 'Replies have closed.');
  assert.deepEqual(replyWindowWords(closed, 'the couple', { canMessage: true }), { line: 'Replies have closed.', sub: null });
  assert.equal(replyRefusedWords(closed), 'Your reply was not sent. Replies have closed.');
  // The guest's writer refuses on the window's state — never on its own reading of the date or the pin.
  assert.match(read('app/[slug]/actions.ts'), /\(await replyWindowOfRow\(evRsvp\)\)\.state !== 'open'/);
});

test('G4 · the landing stops telling a guest to show the ticket at a door that has closed', () => {
  const page = read('app/[slug]/invite/enter/page.tsx');
  assert.match(page, /\{\(ticket === 'full' \|\| ticket === 'faded'\) && !theDayIsOverAt\(theDayFor\(event\)\) \? \(\s*<section data-landing="how"/);
});
