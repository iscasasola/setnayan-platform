/**
 * today-is-one-list.test.ts — 📋 FIVE TABS: TODAY IS ONE LIST (owner 1 Dec 2026, "Approved"; corpus
 * `prototypes/supplier_five_tabs_2026-12-01`, frames today-work · today-new · today-done · today-fail; brief
 * `SUPPLIER_DASHBOARD_SIMPLER_BRIEF_2026-12-01.md` § 4.1 and § 11).
 *
 *   1 · the page draws the date, ONE title and ONE list — nothing else from the old Today is mounted;
 *   2 · the list holds only Today's kinds: NO reply rows (an inquiry, a message, a meeting, a quote draft);
 *   3 · done rows GREY OUT AND STAY (owner 1 Dec: "Just gray it out. Don't hide it.");
 *   4 · a new shop's setup is ROWS, each a door to its one home, and a met step is born grey;
 *   5 · a failed read shows "Couldn't read your list" + Try again, and the title is never "done" on a guess;
 *   6 · only the event that is today is a row, and it opens the live console.
 *
 * SABOTAGE (each seen red once): mount `<TodayStats` on the screen → 1 red; add 'inquiry' to TODAY_DESK_KINDS → 2 red;
 * drop `greyDone.map` → 3 red; let `todayTitle(null, …)` say done → 5 red.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { TODAY_DESK_KINDS, eventDayOnly, isTodayNeed, todayDoneRows, todayHealthRows, todayTitle } from '@/lib/supplier-today-v2';
import { SETUP_ROW_HREF, todaySetupRows } from '@/lib/supplier-setup';
import { buildFirstStepsRail } from '@/lib/vendor-first-steps';
import { businessProfileChecklist } from '@/lib/vendor-profile';

const WEB = join(import.meta.dirname, '..', '..', '..');
const code = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));
const PAGE = code('app/vendor-dashboard/page.tsx');
const SCREEN = code('app/vendor-dashboard/_components/supplier-today-screen.tsx');
const FIRST = code('app/vendor-dashboard/_components/supplier-today-first-screen.tsx');
const V2 = code('app/vendor-dashboard/_components/today-v2.tsx');

test('1 · Today is the date, one title and one list — the old parts are not mounted', () => {
  assert.match(PAGE, /const \{ view: viewV2, v2 \} = buildTodayV2\(/);
  assert.match(PAGE, /<SupplierTodayScreen view=\{viewV2\} v2=\{v2\}/);
  for (const gone of ['TodayWelcome', 'SupplierSetupScreen', 'TodaySettings', 'TodayCover', 'TodayStats', 'BadgeEarnedLine', 'TodayNextEvents', 'TodayThumbRow', 'EventsYouRunRows', 'TodayGrow', 'TodayRecommended', 'TodayTrending', 'TodayNextBadge']) {
    for (const [name, src] of [['page', PAGE], ['screen', SCREEN], ['first screen', FIRST], ['rows', V2]] as const) {
      assert.doesNotMatch(src, new RegExp(`<${gone}\\b`), `${name} still mounts ${gone}`);
    }
  }
  // No Shop row, no Inspiration library row, no Verified row, no "How is business".
  for (const gone of ['How is business', 'Setnayan Verified', 'Coming up', 'Events you run', 'Grow your business', 'Also for your badges']) {
    assert.ok(!FIRST.includes(gone) && !V2.includes(gone), `"${gone}" is still drawn on Today`);
  }
  // The date and the day's sentence share ONE line — no title row (owner 11 Dec 2026); the h1 is screen-reader-only.
  assert.match(FIRST, /<PageMasthead title="Today" \/>/);
  assert.match(FIRST, /data-today-date="">\s*\{shortDay\(todayIso\)\}[\s\S]*?\{' · '\}\s*<span[^>]*data-today-title="">\{title\}<\/span>/, 'the day’s sentence left the date line');
  assert.match(FIRST, /className="sn-frame[^"]*"[^>]*data-today-needs=""/, 'the list is not one frame');
});

test('2 · only Today\'s kinds are rows — never a reply', () => {
  assert.deepEqual([...TODAY_DESK_KINDS].sort(), ['booking_end', 'change_order', 'date_change', 'later_payment', 'lock', 'lock_request', 'report', 'review']);
  for (const reply of ['inquiry', 'message', 'meeting', 'quote_draft', 'contract_draft'] as const) {
    assert.equal(isTodayNeed({ key: 'c1' }, reply), false, `${reply} became a Today row`);
  }
  assert.equal(isTodayNeed({ key: 'unread' }, null), true, 'the honest "couldn\'t load" row was dropped');
  assert.equal(isTodayNeed({ key: 'door-payout' }, null), false, 'a shop gap is back on Today');
  assert.match(code('app/vendor-dashboard/_components/today-v2-assemble.tsx'), /i\.view\.needs\.filter\(\(n\) => isTodayNeed\(/);
  // The done counts say only Today's kinds.
  const rows = todayDoneRows({ replies: 1, payments: 1, delivered: 1, bookings: 1, dates: 1, inquiries: 3, meetings: 2, cancels: 1 });
  assert.deepEqual(rows.map((r) => r.key), ['done-replies', 'done-payments', 'done-dates', 'done-bookings']);
});

test('3 · done rows grey out and stay in the same list', () => {
  assert.match(V2, /done\.map\(\(d\) => \(\s*<TodayDoneRow\b/);
  assert.match(V2, /greyDone\.map\(\(x\) => \(\s*<TodayDoneRow\b/);
  assert.match(FIRST, /export function TodayDoneRow\(/);
  assert.match(FIRST, /data-today-done-row=/);
});

test('4 · setup is rows, each opening its one home; a met step is born grey', () => {
  const rail = buildFirstStepsRail({ verified: false, profileDone: 1, profileTotal: 8, serviceCount: 1, docsStatus: 'pending_review', docsIn: 3, docsTotal: 3, customerCount: 0 } as Parameters<typeof buildFirstStepsRail>[0]);
  const checklist = businessProfileChecklist({ business_name: 'Saysay', logo_url: 'x.png' } as Parameters<typeof businessProfileChecklist>[0]).items;
  const rows = todaySetupRows({ rail, checklist, alertsOn: null, pay: 'unreadable' });
  assert.deepEqual(rows.map((r) => r.key), ['setup-details', 'setup-logo', 'setup-card', 'setup-papers', 'setup-pay', 'setup-clients', 'setup-alerts']);
  const by = (key: string) => rows.find((r) => r.key === key)!;
  assert.equal(by('setup-details').done, false);
  assert.match(by('setup-details').href, /^\/vendor-dashboard\/profile#(name|what|where|contact)$/);
  assert.equal(by('setup-logo').done, true, 'a logo on file is not grey');
  assert.equal(by('setup-logo').href, SETUP_ROW_HREF.logo);
  assert.equal(by('setup-card').done, true, 'a first card made is not grey');
  assert.equal(by('setup-papers').done, true, 'papers sent (being checked) are not grey');
  // The papers are the owner's to send: a teammate has them on the list only once they are in.
  const mate = (docsStatus: 'none' | 'pending_review') =>
    todaySetupRows({ rail: buildFirstStepsRail({ verified: false, profileDone: 1, profileTotal: 8, serviceCount: 1, docsStatus, docsIn: 0, docsTotal: 4, submitMissing: [], customerCount: 0, papersAreTheOwners: true }), checklist, alertsOn: null, pay: 'ready' }).find((r) => r.key === 'setup-papers');
  assert.equal(mate('none'), undefined);
  assert.equal(mate('pending_review')?.done, true);
  assert.equal(by('setup-alerts').done, false, 'an unread alerts read claimed the alerts are on');
  assert.equal(by('setup-pay').done, false, 'an unread way to be paid was called done');
  assert.equal(by('setup-pay').href, '/vendor-dashboard/profile#pay');
  for (const [pay, done] of [['ready', true], ['in_review', true], ['none', false]] as const)
    assert.equal(todaySetupRows({ rail, checklist, alertsOn: null, pay }).find((r) => r.key === 'setup-pay')!.done, done, pay);
  assert.equal(by('setup-clients').href, '/vendor-dashboard/customers?add=outside');
});

test('5 · a failed read is said, and Today is never "done" on a guess', () => {
  assert.equal(todayTitle(null, true), 'Today');
  assert.equal(todayTitle(0, false), 'Today', 'an unread bill list was called done');
  assert.equal(todayTitle(0, true), 'You’re done for today');
  assert.equal(todayTitle(5, false), '5 things to do');
  assert.equal(todayTitle(1, false), '1 thing to do');
  assert.match(PAGE, /title="Couldn’t read your list"/);
  assert.match(PAGE, /label="Try again"/);
  // A refused health read is said on the list, never drawn as "nothing to fix".
  assert.match(V2, /healthUnread\.length > 0 \?/);
  assert.deepEqual(todayHealthRows({ fair: null, couplePhotosWaiting: null, noCover: null }), []);
});

test('6 · only today\'s event is a row, and it opens the live console', () => {
  assert.deepEqual(eventDayOnly([{ inDays: 0 }, { inDays: 1 }, { inDays: 3 }]), [{ inDays: 0 }]);
  assert.match(code('app/vendor-dashboard/_components/today-v2-assemble.tsx'), /eventHubViewHref\(e\.eventId, 'day'\)/);
});
