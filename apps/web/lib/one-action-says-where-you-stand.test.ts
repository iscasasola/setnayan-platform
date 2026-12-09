/**
 * ONE ACTION UNDER THE MARK, AND ITS LABEL IS THE STATUS — arrival design
 * slice 2 (owner-approved canvas, 2026-09-20).
 *
 * The two ways this goes wrong are both here:
 *   1. it asks a guest who has already answered — the label stops being a
 *      status and becomes a nag;
 *   2. the day flips on the SERVER's clock. `new Date('2026-12-18')` is
 *      midnight UTC, which is 08:00 on the 18th in Manila — so a naive
 *      comparison turns the day-of branch on eight hours early, during the
 *      night before the wedding.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PASS_ANCHOR, resolveArrivalAction } from './arrival-action';
import { theDayCalendarDay } from './day-of-mode';

const WEB = join(__dirname, '..');

const BASE = { slug: 'cale-ice', eventDate: '2026-12-18' };

test('a guest who has not answered is asked, once, in one word', () => {
  const a = resolveArrivalAction({ ...BASE, rsvpStatus: 'pending', today: '2026-09-20' });
  assert.equal(a?.label, 'RSVP');
  assert.equal(a?.kind, 'ask');
  assert.equal(Object.hasOwn(a ?? {}, 'secondary'), false, 'one accented control, nothing beside it');
});

test('a guest who answered is TOLD, not asked again', () => {
  const going = resolveArrivalAction({ ...BASE, rsvpStatus: 'attending', today: '2026-09-20' });
  assert.equal(going?.label, 'You’re going');
  assert.equal(going?.kind, 'going');
  // ONE control (owner 2026-10-03): the status label opens the reply sheet
  // itself — no "Change" beside it pointing at the same place.
  assert.equal(Object.hasOwn(going ?? {}, 'secondary'), false, 'a second control to the same sheet is back');
  // 🔁 RE-AIMED 2026-10-11 (owner, "ONE REPLY FORM"): every reply door opens the reply PAGE (`inviteReplyPath`); the sheet is drawn only in the Maker's canvas.
  assert.match(going?.href ?? '', /\/invite\/reply$/, 'and the status itself is how they change it');
  assert.doesNotMatch(going?.label ?? '', /RSVP/, 'the label is the status, not the verb');

  const no = resolveArrivalAction({ ...BASE, rsvpStatus: 'declined', today: '2026-09-20' });
  assert.match(no?.label ?? '', /can’t make it/);
  assert.equal(Object.hasOwn(no ?? {}, 'secondary'), false);
  assert.match(no?.href ?? '', /\/invite\/reply$/);
});

test('"maybe" still owes an answer, and says why it is asking', () => {
  const a = resolveArrivalAction({ ...BASE, rsvpStatus: 'maybe', today: '2026-09-20' });
  assert.equal(a?.kind, 'ask');
  assert.match(a?.note ?? '', /maybe/i);
});

test('an anonymous reader gets nothing — the public page keeps its own call to action', () => {
  assert.equal(resolveArrivalAction({ ...BASE, rsvpStatus: null, today: '2026-09-20' }), null);
  assert.equal(resolveArrivalAction({ ...BASE, today: '2026-09-20' }), null);
});

test('🕐 THE DAY IS MANILA’S DAY, and the boundary is not off by eight hours', () => {
  // The night before, in Manila: still asking.
  assert.equal(resolveArrivalAction({ ...BASE, rsvpStatus: 'attending', today: '2026-12-17' })?.kind, 'going');
  // The wedding day itself.
  const day = resolveArrivalAction({ ...BASE, rsvpStatus: 'attending', today: '2026-12-18', hasPass: true });
  assert.equal(day?.kind, 'day-of');
  assert.equal(day?.label, 'Show my QR'); // 🎫 owner 2026-12-07 (drawing C2): the strip's button says what it shows
  // After.
  assert.equal(resolveArrivalAction({ ...BASE, rsvpStatus: 'attending', today: '2026-12-19' })?.kind, 'after');

  // The trap, stated: at 00:30 Manila on the 18th, UTC still reads the 17th.
  const justAfterMidnightManila = new Date('2026-12-18T00:30:00+08:00');
  const utcDay = justAfterMidnightManila.toISOString().slice(0, 10);
  assert.equal(utcDay, '2026-12-17', 'precondition: UTC is a day behind at that instant');
  const manilaDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(justAfterMidnightManila);
  assert.equal(manilaDay, '2026-12-18');
  assert.equal(
    resolveArrivalAction({ ...BASE, rsvpStatus: 'attending', today: manilaDay, hasPass: true })?.kind,
    'day-of',
    'Manila’s day is the one that decides',
  );
});

test('a guest with no pass is not sent to a QR that is not there', () => {
  const a = resolveArrivalAction({ ...BASE, rsvpStatus: 'attending', today: '2026-12-18', hasPass: false });
  assert.equal(a?.kind, 'day-of');
  assert.doesNotMatch(a?.label ?? '', /pass/i);
});

test('someone who declined is not handed a door pass on the day', () => {
  const a = resolveArrivalAction({ ...BASE, rsvpStatus: 'declined', today: '2026-12-18', hasPass: true });
  assert.equal(a?.kind, 'declined', 'their answer stands; no pass is offered');
});

test('the page resolves it with the one clock’s day, never a bare Date', () => {
  // ⏱ Owner ruling, 10 Nov 2026: "today" is `theDayCalendarDay` at the venue — 06:00 to 06:00, the instants The Day
  // opens and closes on (it was `manilaToday()`, midnight to midnight).
  const src = readFileSync(join(__dirname, '..', 'app', '[slug]', '_components', 'site-body.tsx'), 'utf8');
  const call = src.slice(src.indexOf('resolveArrivalAction({'));
  const head = call.slice(0, call.indexOf('})') + 2);
  assert.match(head, /today: venueDayToday/, 'the one clock decides the day');
  assert.match(src, /const venueDayToday = theDayCalendarDay\(eventTimezoneFromCoords\(event\.venue_latitude, event\.venue_longitude\)\);/);
  assert.doesNotMatch(head, /new Date\(/, 'a bare Date here is the eight-hour bug');
  assert.match(theDayCalendarDay('Asia/Manila'), /^\d{4}-\d{2}-\d{2}$/);
});

test('it renders under the mark, and is not a second fixed bar', () => {
  const src = readFileSync(join(__dirname, '..', 'app', '[slug]', '_components', 'site-body.tsx'), 'utf8');
  const hero = src.lastIndexOf('guestCoverDrawn && hasHeroMedia', src.indexOf('<ArrivalActionRow'));
  const row = src.indexOf('<ArrivalActionRow');
  // (It sat above the "Hi again" status card, then above the home-screen card,
  // until the owner removed both on 2026-09-30; then above the account card,
  // which went to Me on 2026-10-03. The first personal card below it is now
  // the guest's checklist.)
  const card = src.indexOf('<GuestChecklist', row);
  assert.ok(hero > 0 && row > hero, 'the action sits below the hero');
  assert.ok(card > 0 && row < card, 'and above the guest’s personal cards');

  const component = readFileSync(
    join(__dirname, '..', 'app', '[slug]', '_components', 'arrival-action.tsx'),
    'utf8',
  );
  assert.doesNotMatch(component, /fixed bottom-0/, 'GuestHubBar was retired for covering the menu');
});

test('EVERY href the action can produce resolves to an id the page renders', () => {
  // 🔴 The first version invented #your-qr, #schedule, #photos and #rsvp. None
  // existed. A fragment link to a missing id scrolls nowhere and reports
  // nothing — so this walks every branch and checks the target is real.
  const body = readFileSync(join(__dirname, '..', 'app', '[slug]', '_components', 'site-body.tsx'), 'utf8');
  const menu = readFileSync(join(__dirname, '..', 'app', '[slug]', '_lib', 'site-menu.ts'), 'utf8');

  const cases = [
    { rsvpStatus: 'pending' as const, today: '2026-09-20' },
    { rsvpStatus: 'attending' as const, today: '2026-09-20' },
    { rsvpStatus: 'declined' as const, today: '2026-09-20' },
    { rsvpStatus: 'attending' as const, today: '2026-12-18', hasPass: true },
    { rsvpStatus: 'attending' as const, today: '2026-12-18', hasPass: false },
    { rsvpStatus: 'attending' as const, today: '2026-12-19' },
  ];

  const anchors = new Set<string>();
  for (const m of menu.matchAll(/:\s*'(site-[a-z-]+)'/g)) anchors.add(m[1]!);
  anchors.add(PASS_ANCHOR);
  assert.ok(anchors.size >= 5, `precondition: found the anchor map (${[...anchors].join(',')})`);
  // The RSVP / Change label goes to the reply PAGE since 2026-10-11 (the one reply form) — a route, not an anchor.
  const replyPage = '/cale-ice/invite/reply';
  assert.ok(existsSync(join(WEB, 'app/[slug]/invite/reply/page.tsx')), 'the reply page is gone — the RSVP label leads nowhere');

  for (const c of cases) {
    const action = resolveArrivalAction({ slug: 'cale-ice', eventDate: '2026-12-18', ...c });
    assert.ok(action, `a case produced no action: ${JSON.stringify(c)}`);
    for (const href of [action.href]) {
      if (href === replyPage) continue;
      const hash = href.split('#')[1];
      assert.ok(hash, `${href} has a target`);
      assert.ok(anchors.has(hash), `#${hash} is a real anchor, not an invented one`);
    }
  }

  // And the one this slice adds is actually rendered — since 2026-09-30 by the
  // Digital ticket on Me (the pass left Home), which page.tsx mounts into the
  // same page's Me section.
  const ticket = readFileSync(join(__dirname, '..', 'app', '[slug]', '_components', 'guest-ticket.tsx'), 'utf8');
  const page = readFileSync(join(__dirname, '..', 'app', '[slug]', 'page.tsx'), 'utf8');
  assert.match(ticket, /id=\{PASS_ANCHOR\}/, 'the pass anchor exists on the ticket');
  assert.match(page, /<GuestTicket\b/, 'and the ticket is mounted on the guest page');
  assert.doesNotMatch(body, /id=\{PASS_ANCHOR\}/, 'a second #site-pass on Home');
});
