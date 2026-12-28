/**
 * THE DAY LEADS WITH YOUR TICKET (owner 2026-12-07, drawing `qr_ticket_and_event_day_2026-12-07_fable.html` C1–C3).
 *
 *   Q1 · on the day, Live opens on a ticket strip — the guest's name, their table, their party — over ONE button,
 *        "Show my QR", that opens the one ticket on Me (`#site-pass`). No second QR is drawn (owner 2026-09-21,
 *        `one-qr-on-the-invitation.test.ts`). A seat that could not be read says so; it never reads as "no table".
 *   Q6 · the day's second tab reads "Details" (its key stays `home`, so every old link still lands), and that page
 *        opens on its title — only on the day, only for a reader whose bar has that page.
 *   C1 · the eve: one quiet line under the checklist about tomorrow, with a quiet link to the ticket for a guest
 *        who has one; never a second main button.
 *
 * Held by RENDERING the pieces (`ArrivalActionRow`, `GuestChecklist`, the real guest page through
 * `lib/stage-pages-fixture.ts`) and by the one place in `site-body.tsx` that hands each its facts.
 *
 * Sabotage seen red (restored): the strip's `action.kind === 'day-of'` check dropped (test 2 red); site-body's
 * strip handed to every stage (test 4 red); the heading's `pageStage === 'event'` dropped (test 5 red); the
 * checklist's `eve ?` made always-on (test 6 red).
 */
/* FIRST: this import brings in the renderer, which installs its seam before anything draws the guest page. */
import { STAGE_CASES, caseName, renderStagePage } from '@/lib/stage-pages-fixture';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { DAY_OF_PASS_LABEL, PASS_ANCHOR, resolveArrivalAction } from '@/lib/arrival-action';
import { ArrivalActionRow, ticketStripLine, type TicketStrip } from './arrival-action';
import { EVE_WORDS, GuestChecklist } from './guest-checklist';
import { DAY_DETAILS_WORDS } from './day-details-heading';
import { DAY_DETAILS_TAB_LABEL, resolveSiteNav } from '../_lib/site-nav';

const body = stripComments(readFileSync(join(__dirname, 'site-body.tsx'), 'utf8'));

const dayOf = resolveArrivalAction({
  slug: 'ana-miguel',
  rsvpStatus: 'attending',
  eventDate: '2026-12-18',
  today: '2026-12-18',
  hasPass: true,
});
const STRIP: TicketStrip = { name: 'Maria Santos', table: 'Table 7', tableUnreadable: false, extraSeats: 1 };
const html = (el: React.ReactElement) => renderToStaticMarkup(el);
const links = (s: string) => [...s.matchAll(/<a\b[^>]*>/g)].map((m) => m[0]);

test('1 · the day’s button says "Show my QR" and goes to the one ticket', () => {
  assert.equal(DAY_OF_PASS_LABEL, 'Show my QR');
  assert.equal(dayOf?.kind, 'day-of');
  assert.equal(dayOf?.label, DAY_OF_PASS_LABEL);
  assert.equal(dayOf?.href, `/ana-miguel#${PASS_ANCHOR}`);
});

test('2 · the strip: name, table · party, ONE link to the ticket, no QR picture — and only on the day', () => {
  assert.ok(dayOf);
  const out = html(React.createElement(ArrivalActionRow, { action: dayOf, strip: STRIP }));
  assert.match(out, /data-ticket-strip=""/);
  // 🎟 The day template (owner 8 Dec 2026): the table is the big value, the name and party the line under it.
  assert.match(out, /data-ticket-big="[^"]*"[^>]*>Table 7</);
  assert.match(out, />Maria Santos</);
  assert.match(out, /1 \+ 1/);
  const a = links(out);
  assert.equal(a.length, 1, `exactly one control on the strip (found ${a.length})`);
  assert.match(a[0] ?? '', new RegExp(`href="/ana-miguel#${PASS_ANCHOR}"`));
  assert.match(out, new RegExp(`>${DAY_OF_PASS_LABEL}<`));
  assert.doesNotMatch(out, /<img\b|<canvas\b|\/api\/guest\/qr/, 'the strip draws no second QR (owner 2026-09-21)');

  // Any other moment ignores a strip handed to it: the row as it shipped.
  const going = resolveArrivalAction({ slug: 'ana-miguel', rsvpStatus: 'attending', eventDate: '2026-12-18', today: '2026-12-01', hasPass: true });
  assert.ok(going && going.kind !== 'day-of');
  assert.doesNotMatch(html(React.createElement(ArrivalActionRow, { action: going, strip: STRIP })), /data-ticket-strip/);
});

test('3 · the strip’s line is honest: an unread seat says so, nothing known says nothing', () => {
  assert.equal(ticketStripLine({ ...STRIP, table: null, tableUnreadable: true }), 'Couldn’t read your table · 1 + 1');
  assert.equal(ticketStripLine({ ...STRIP, table: null, tableUnreadable: false, extraSeats: 0 }), null);
  assert.equal(ticketStripLine({ ...STRIP, table: '7', extraSeats: 0 }), 'Table 7');
  assert.equal(ticketStripLine({ ...STRIP, table: 'Ninong’s table', extraSeats: 0 }), 'Ninong’s table');
  // A table the page DID read wins over a later failed read.
  assert.equal(ticketStripLine({ ...STRIP, tableUnreadable: true, extraSeats: 0 }), 'Table 7');
});

test('4 · site-body hands the strip over only on the day, only to a guest with a ticket', () => {
  const at = body.indexOf('<ArrivalActionRow');
  assert.ok(at > -1, 'precondition: the row is mounted');
  const mount = body.slice(at, body.indexOf('/>', body.indexOf('strip=', at)) + 2);
  assert.match(mount, /strip=\{\s*pageStage === 'event' && g\.passCard === 'pass'/);
  assert.match(mount, /tableUnreadable: Boolean\(guestHubData\.seatUnreadable\)/);
  assert.match(mount, /extraSeats: plusOneSeats\(guest\)/, 'the party is the reply card’s own reader');
});

test('5 · the day’s second tab is "Details", and its page opens on that title — on the day only', async () => {
  assert.equal(DAY_DETAILS_TAB_LABEL, 'Details');
  assert.equal(DAY_DETAILS_WORDS.title, DAY_DETAILS_TAB_LABEL);
  const day = resolveSiteNav({
    viewer: { kind: 'guest' }, phase: 'day', hostAllowsCamera: true, anyChapterPublic: false, hasWelcome: true, liveBroadcast: false, tabbed: true,
    destinations: { camera: '/papic/guest?from=ana-miguel', join: '/ana-miguel/invite' },
  });
  const details = day.find((s) => s.key === 'home');
  assert.equal(details?.label, 'Details');
  assert.equal(details?.icon, 'details', 'the day’s Details wears Details’ one icon, never the house (one icon per topic)');
  assert.equal(details?.href, '?tab=home', 'the key stays `home`, so every old link still lands');
  const bar = stripComments(readFileSync(join(__dirname, 'site-menu-bar.tsx'), 'utf8'));
  assert.equal(bar.split('ICONS[slot.icon ?? slot.key]').length - 1, 2, 'the bar and the rail both draw the slot’s icon');
  let sawIt = 0;
  for (const c of STAGE_CASES) {
    const page = (await renderStagePage(c)).html;
    const has = page.includes('data-day-details=""');
    if (c.stage === 'event' && c.reader === 'guest') {
      assert.ok(has, `${caseName(c)}: the day’s Details page has no title`);
      const at = page.indexOf('data-day-details=""');
      const tab = page.lastIndexOf('data-hub-tab="', at);
      assert.equal(page.slice(tab + 14, page.indexOf('"', tab + 14)), 'home', `${caseName(c)}: the title is not on the Details page`);
      // ✂ No line under the title (day template PLAN §6).
      assert.doesNotMatch(page, /Everything from your invitation, in one page\./);
      sawIt += 1;
    } else {
      assert.ok(!has, `${caseName(c)}: the day’s Details title drew off the day`);
    }
  }
  assert.ok(sawIt >= 3, 'anti-vacuity: no day page was drawn');
});

test('6 · the eve: one quiet line and a quiet link to the ticket; nothing on any other day', () => {
  const base = { items: [], initialTicks: [], save: async () => {}, daysLeft: null, dateLabel: null };
  const eve = html(React.createElement(GuestChecklist, { ...base, eve: true, hasTicket: true }));
  assert.match(eve, /data-checklist-eve=""/);
  assert.match(eve, new RegExp(`>${EVE_WORDS.title}<`));
  assert.match(eve, new RegExp(`href="#${PASS_ANCHOR}"[^>]*>${EVE_WORDS.link}<`));
  assert.doesNotMatch(EVE_WORDS.line, /stub/i, 'the claim stubs are not live yet: the eve does not promise them');

  const noTicket = html(React.createElement(GuestChecklist, { ...base, eve: true, hasTicket: false }));
  assert.match(noTicket, /data-checklist-eve=""/);
  assert.doesNotMatch(noTicket, new RegExp(EVE_WORDS.link), 'no ticket, no link to one');

  const notEve = html(React.createElement(GuestChecklist, { ...base, daysLeft: 5, dateLabel: 'December 18, 2026' }));
  assert.doesNotMatch(notEve, /data-checklist-eve/);

  assert.match(body, /eve=\{daysToGo\(knownEventDay\(event\.event_date, event\.event_date_precision\), eventTzForDay, Date\.now\(\)\)\?\.kind === 'tomorrow'\}/, 'the eve is the countdown’s own clock');
  // The eve's link promises only a ticket Me will show: a guest still owing a reply gets Me's reply
  // card instead of the ticket, and the ticket widget must be on (review of #8877, 2026-12-08).
  assert.match(
    body,
    /hasTicket=\{g\.passCard === 'pass' && meReplyCard\?\.kind !== 'ask' && widgetShouldRender\(widgetByType\(widgets, 'qr_card'\)\)\}/,
    'a guest who still owes a reply is not sent to a ticket Me does not draw',
  );
});
