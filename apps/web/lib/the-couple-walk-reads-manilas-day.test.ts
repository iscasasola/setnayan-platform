/**
 * 🔒 THE COUPLE-SIDE WALK (20 Dec 2026) — A DAY AND A TIME ARE MANILA'S, NEVER THE SERVER'S.
 *
 * Owner, 19 Dec 2026, the day after the first real wedding: "start the post-wedding walkthrough first" — and on the
 * 20th: "yes keep going… you do not ask decisions from me."
 *
 * The server runs on UTC. A page drawn there with no `timeZone` shows a time eight hours early and, until 8 AM Manila,
 * yesterday's date; a "today" cut from `toISOString()` is yesterday until 8 AM. The walk met these on the couple's side:
 *   · "Last changed" on the event QR, a manpower offer, a cancelled contract and a queued video said the UTC hour.
 *   · Recent activity grouped "Today / Yesterday" by the UTC day.
 *   · The Suppliers page counted the days to the wedding from a UTC instant, so it lost a day after 8 PM Manila.
 *   · A suggested first payment and an "expired" paper were dated the UTC day; the date pickers' "today" likewise.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import { daysUntilEventDay, manilaTodayISO } from '@/lib/event-board';

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..');
const code = (f: string) => stripComments(readFileSync(join(WEB, f), 'utf8'));
const EVENT = 'app/dashboard/[eventId]';

/** Server-drawn pages whose every date/time formatter must name Manila. */
const SERVER_DRAWN = [
  `${EVENT}/event-qr/page.tsx`,
  `${EVENT}/manpower/page.tsx`,
  `${EVENT}/contracts/[contractId]/page.tsx`,
  `${EVENT}/studio/patiktok/page.tsx`,
  `${EVENT}/studio/photo-delivery/_components/photo-delivery-panel.tsx`,
  `${EVENT}/documents/page.tsx`,
  `${EVENT}/refer/page.tsx`,
  `${EVENT}/website/hero-photo/page.tsx`,
  `${EVENT}/vendors/[vendorId]/workspace/_components/working-folder-notes.tsx`,
  `${EVENT}/studio/live-studio-control/page.tsx`,
  `${EVENT}/studio/panood/setup/page.tsx`,
  'app/dashboard/(account)/samahan/[communityId]/page.tsx',
];

test('a stamp drawn on the server names Manila — never the UTC hour or the UTC day', () => {
  for (const f of SERVER_DRAWN) {
    const src = code(f);
    // Each call that formats a moment (a `new Date(...)` or a Date variable) with date/time parts.
    const calls = [...src.matchAll(/\.toLocale(?:Date|Time)?String\(\s*'en-(?:PH|US)',\s*\{[^}]*\}/g)].map((m) => m[0]);
    const stamps = calls.filter((c) => /dateStyle|timeStyle|month|hour|day|year/.test(c) && !/minimumFractionDigits|maximumFractionDigits|currency/.test(c));
    assert.ok(stamps.length > 0, `${f}: no date formatter found — did it move?`);
    for (const c of stamps) assert.match(c, /timeZone: 'Asia\/Manila'/, `${f}: a date is drawn in the server's UTC again → ${c}`);
  }
});

test('"today" is Manila’s day in the couple’s forms and writes — never cut from toISOString()', () => {
  for (const f of [
    `${EVENT}/paperwork/actions.ts`,
    `${EVENT}/details/_components/governed-fields.tsx`,
    'app/dashboard/(account)/create-event/actions.ts',
    'app/dashboard/(account)/create-event/_components/create-date-picker.tsx',
    'app/dashboard/(account)/create-event/_components/event-type-picker.tsx',
  ]) {
    const src = code(f);
    assert.doesNotMatch(src, /new Date\(\)\.toISOString\(\)\.slice\(0, 10\)/, `${f}: "today" is the UTC day again`);
    assert.match(src, /manilaTodayISO\(\)/, f);
  }
  const budget = code(`${EVENT}/budget/actions.ts`);
  assert.match(budget, /const depositDue = manilaTodayISO\(\);/, 'the suggested first payment is dated the UTC day again');
});

test('Recent activity groups by Manila’s day; Suppliers counts whole Manila days to the wedding', () => {
  const activity = code(`${EVENT}/activity/page.tsx`);
  assert.doesNotMatch(activity, /setHours\(0, 0, 0, 0\)/, 'the day groups are cut at the server’s midnight again');
  assert.match(activity, /daysUntilEventDay\(manilaTodayISO\(\), manilaTodayISO\(d\)\)/);
  const vendors = code(`${EVENT}/vendors/page.tsx`);
  assert.match(vendors, /daysUntilEventDay\(eventDate, manilaTodayISO\(\)\)/);
  assert.doesNotMatch(vendors, /new Date\(eventDate\)\.getTime\(\) - Date\.now\(\)/);
});

test('the sums themselves: 7 AM Manila sees last night as Yesterday, and 10 PM on the eve is still 1 day to go', () => {
  // 7 AM Manila on the 20th is 23:00 UTC on the 19th; 9 PM Manila on the 19th is 13:00 UTC on the 19th — one UTC day.
  const now = new Date('2026-12-19T23:00:00Z');
  const lastNight = new Date('2026-12-19T13:00:00Z');
  assert.equal(daysUntilEventDay(manilaTodayISO(now), manilaTodayISO(lastNight)), 1);
  assert.equal(daysUntilEventDay(manilaTodayISO(now), manilaTodayISO(now)), 0);
  // 10 PM Manila on 24 Dec (14:00 UTC): the old instant sum rounded 0.42 days down to 0.
  assert.equal(daysUntilEventDay('2026-12-25', manilaTodayISO(new Date('2026-12-24T14:00:00Z'))), 1);
});
