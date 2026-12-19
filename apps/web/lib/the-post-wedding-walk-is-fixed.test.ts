/**
 * the-post-wedding-walk-is-fixed.test.ts — THE WALK THE DAY AFTER THE FIRST REAL WEDDING, ITEM BY ITEM.
 *
 * Owner, 19 Dec 2026 (the wedding was 18 Dec): *"start the post-wedding walkthrough first"*. A walk of what the couple,
 * their guests and their suppliers meet AFTER the day found these; each is held here so it cannot come back quietly.
 *
 *   W1  the public page was still held on the Invitation by the couple's own pin, and nothing on their After page said so
 *   W2  `/{slug}/recap` told a guest the story "opens here after the day" — a day after the day
 *   W3  the After page's first row ("Open your page") opened the page it was on
 *   W4  "leave each of them a review" the morning after, when no review is open yet
 *   W5  the supplier marked the job done; the couple's own list read "nothing — all set"
 *   W6  three "today"s read on the server's UTC day, not Manila's (00:00–08:00 Manila is still yesterday in UTC)
 *
 * SABOTAGE (each seen red): drop the `dayOver` arm of `pinHeldAfterTheDay` · return STORY_LATER_WORDS always ·
 * `href={base}` back on the first row · the old review words · the `confirm` arm removed from `teamRowOf` ·
 * `new Date().toISOString().slice(0, 10)` back at any of the three sites.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { stripComments } from './strip-comments';
import { pinHeldAfterTheDay } from './lifecycle-stage';
import { teamRowOf, type TeamRowFacts } from './your-team-rows';
import type { AfterSummary } from './after-summary';
import { STORY_LATER_WORDS, STORY_NOT_OUT_WORDS, storyLaterWords } from '../app/[slug]/_lib/story-later';
import { FinishedEventSummary } from '../app/dashboard/[eventId]/_components/after/finished-event-summary';

// tsx compiles the component's JSX with the classic runtime outside Next, which reaches for a global React.
(globalThis as unknown as { React: unknown }).React = React;

const WEB = join(__dirname, '..');
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

const SUMMARY: AfterSummary = {
  guests: 120,
  guestsAttending: 110,
  checkedIn: 98,
  suppliers: 6,
  services: 3,
  photos: 400,
  editorial: 'none',
  editorialMeasured: true,
};
const draw = (over: Partial<React.ComponentProps<typeof FinishedEventSummary>> = {}) =>
  renderToStaticMarkup(
    React.createElement(FinishedEventSummary, {
      eventId: 'EVT1',
      noun: 'wedding',
      dateLabel: 'December 18, 2026',
      slug: 'ana-and-miguel',
      summary: SUMMARY,
      ...over,
    }),
  );

test('W1 · a pin from before the day, still held after it, is named — and only then', () => {
  assert.equal(pinHeldAfterTheDay('manual', 'rsvp', true), 'rsvp');
  assert.equal(pinHeldAfterTheDay('manual', 'save_the_date', true), 'save_the_date');
  assert.equal(pinHeldAfterTheDay('manual', 'event', true), 'event');
  assert.equal(pinHeldAfterTheDay('manual', 'editorial', true), null, 'Post Event pinned is what the day after wants');
  assert.equal(pinHeldAfterTheDay('auto', 'rsvp', true), null, 'no pin, nothing to say');
  assert.equal(pinHeldAfterTheDay('manual', 'rsvp', false), null, 'before the day is over a pin is the couple’s plan, not a leftover');
  assert.equal(pinHeldAfterTheDay(null, null, true), null);
});

test('W1 · the After page says what guests still see, beside the shipped "Pick what shows" door', () => {
  const held = draw({ guestsStillSee: 'rsvp', pinDoor: React.createElement('button', null, 'Pick what shows') });
  assert.match(held, /data-after-pin="rsvp"/);
  assert.match(held, /Guests still see your Invitation\./);
  assert.match(held, /Pick what shows/, 'the notice has no door');
  const free = draw();
  assert.doesNotMatch(free, /data-after-pin/, 'the notice is drawn with nothing pinned');
  assert.doesNotMatch(free, /Guests still see/);
  const page = read('app/dashboard/[eventId]/page.tsx');
  assert.match(page, /guestsStillSee=\{pinHeldAfterTheDay\(/, 'the After page never asks about the pin');
  assert.match(page, /afterActive,\s*\)\}/, 'the pin is asked without the page’s own "is it over"');
  assert.match(page, /pinDoor=\{<HubPickButton eventId=\{eventId\} look="button" \/>\}/, 'the notice’s door is not the shipped "Pick what shows"');
});

test('W2 · the recap line stops promising "after the day" once the day is behind us', () => {
  assert.equal(storyLaterWords(false), STORY_LATER_WORDS);
  assert.equal(storyLaterWords(true), STORY_NOT_OUT_WORDS);
  assert.doesNotMatch(STORY_NOT_OUT_WORDS, /after the day|opens|soon|tomorrow/i);
  assert.match(
    read('app/[slug]/page.tsx'),
    /storyDayOver: event\.event_date \? morningAfterInstantMs\(event\.event_date, venueTz, event\.event_end_date \?\? null\) <= Date\.now\(\) : false,/,
    'the page does not read The Day’s own closing instant',
  );
});

test('W3 · the first row opens the page guests see, in a new tab — never the page it is on', () => {
  const html = draw();
  const row = (html.match(/<a [^>]*href="\/ana-and-miguel"[^>]*>/) ?? [''])[0];
  assert.ok(row, 'the row to the public page is gone');
  assert.match(row, /target="_blank"/);
  assert.match(row, /rel="noopener noreferrer"/);
  assert.doesNotMatch(html, /href="\/dashboard\/EVT1"/, 'a row opens the Overview it is drawn on');
  assert.doesNotMatch(draw({ slug: null }), /Open your page/, 'an event with no address still draws the row');
  assert.equal((html.match(/400 photos/g) ?? []).length, 1, 'the photo count is said twice');
});

test('W4 · the day after, the Suppliers row does not ask for a review that is not open', () => {
  const html = draw();
  assert.doesNotMatch(html, /leave each of them a review/);
  assert.match(html, /A review opens once each one marks the job done\./);
});

const FACTS: TeamRowFacts = {
  vendorId: 'v1',
  name: 'Lumina Studio',
  service: 'Photo & video',
  logoUrl: null,
  status: 'deposit_paid',
  lockRequestState: null,
  lockRequestExpiresAt: null,
  inBuild: false,
  lockGroupId: null,
  lockBlocked: null,
  inquiryStatus: null,
  threadId: null,
  pricePhp: 50_000,
  depositStep: null,
  reviewStatus: null,
  quoteWaitingOnCouple: false,
};
const CTX = { eventId: 'E', lockHandshakeEnabled: true };

test('W5 · the supplier marked the job done → the couple’s row asks for their word, at the review page', () => {
  const r = teamRowOf({ ...FACTS, reviewStatus: 'confirm' }, CTX)!;
  assert.equal(r.needsYou, true);
  assert.equal(r.next, 'say you got everything, then review');
  assert.deepEqual(r.action, { kind: 'review', label: 'Review', href: '/dashboard/E/vendors/v1/review' });
  assert.equal(teamRowOf(FACTS, CTX)!.next, 'nothing — all set', 'premise: with no word from the supplier the row is quiet');
  const page = read('app/dashboard/[eventId]/vendors/page.tsx');
  assert.match(page, /reviewState\(c, eventDate\) === 'awaiting_confirm'\) m\.set\(v\.vendor_id, 'confirm'\);/, 'the page never reads the waiting confirm');
  assert.match(read('app/dashboard/[eventId]/vendors/[vendorId]/review/page.tsx'), /handshake === 'awaiting_confirm'[\s\S]{0,80}<ConfirmReceiptState/, 'premise: the review page draws the confirm step');
});

test('W6 · "today" is Manila’s day where the day after the wedding is decided', () => {
  for (const [file, pin] of [
    ['app/[slug]/_lib/back-cover.server.ts', /todayISO: manilaTodayISO\(\),/],
    ['app/dashboard/[eventId]/story/page.tsx', /todayISO: manilaTodayISO\(\),/],
    ['app/dashboard/[eventId]/guests/[guestId]/actions.ts', /if \(day && manilaTodayISO\(\) > day\) back\('swap_after_day'\);/],
  ] as const) {
    const src = read(file);
    assert.match(src, pin, `${file} reads the server's UTC day again`);
    assert.doesNotMatch(src, /new Date\(\)\.toISOString\(\)\.slice\(0, 10\)/, `${file} still has a UTC "today"`);
  }
});
