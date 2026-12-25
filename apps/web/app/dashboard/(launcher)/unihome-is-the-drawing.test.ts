/**
 * 🏠 MY HOME IS THE SIMPLER DRAWING (owner said yes to all 10, DECISION_LOG 2026-12-02 "MY HOME SIMPLER: YES TO ALL
 * 10"; drawing approved the same day, "MY HOME SIMPLER DRAWING APPROVED", `prototypes/my_home_simpler_2026-12-02/`).
 *
 * RE-AIMED, NOT DELETED: this guard held Unihome v5 (23 Nov — the one scroll of six parts, the jump icons, "no bottom
 * bar", the Shop quick view). The 2 Dec drawing's map card retires those rulings, so the same file now holds what
 * replaced them, so a later edit cannot quietly bring back what was removed or cut a way in:
 *   1 · plain `/dashboard` is the Yours list; Q8: `?seg=events` and `?seg=shop` forward to it; the landing rules run.
 *   2 · the list's rules (pure): All = what is ahead, today's first then soonest; past events leave the main list;
 *       Show filters; Sort by name; the tally says what it counts.
 *   3 · the shop row is ALWAYS first under the photo (owner 2 Dec), and only the soonest event keeps its photo.
 *   4 · Unihome v5's pieces are gone from Home: the jump icons, the parts, the pinned row, the rule that hid the bar,
 *       Q7's shop cover · VERIFIED · stats.
 *   5 · a row opens its dashboard (Q3); invited opens its hub only where guests can; one terracotta button.
 *   6 · every old door lands somewhere real (`#finished`, `#worth-planning`, `#people` …).
 *   7 · a failed read says so — never 0; Q4's "N need you" is drawn only when measured, and comes from the event's
 *       ONE Today reader (`readEventTodayCount`, lib/event-today-read.server.ts) — never a count of Home's own.
 *   8 · one fixture, one count: the figure the event dashboard's Today list shows and the figure My Home's row shows
 *       are the same number, because both are `composeEventToday(...).today` (CLAUDE.md §4, rule C8).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import {
  UNIHOME_EVENTS_ALL,
  YOURS_SHOWS,
  unihomeHref,
  yoursCounts,
  yoursForwardFor,
  yoursFromHash,
  yoursHref,
  yoursPartDoor,
  yoursRows,
  yoursShowsShop,
  yoursTally,
  type YoursRowFacts,
} from '@/lib/unihome';
import { MEMORIES_HOME, PEOPLE_HOME } from '@/lib/home-segments';
import { DISCOVER_HREF } from '@/lib/discover-href';
import { planningCountOf } from '@/lib/event-board';

const HERE = dirname(fileURLToPath(import.meta.url));
const read = (...p: string[]) => stripComments(readFileSync(join(HERE, ...p), 'utf8'));
const page = () => read('..', '..', '(hub)', 'dashboard', 'page.tsx');
const view = () => read('_components', 'unihome.tsx');
const list = () => read('_components', 'yours-list.tsx');
const css = () => stripComments(readFileSync(join(HERE, '_components', 'unihome.module.css'), 'utf8'));

const row = (key: string, stance: YoursRowFacts['stance'], phase: YoursRowFacts['phase'], title = key): YoursRowFacts => ({
  key,
  title,
  stance,
  phase,
  dateISO: null,
});
// The board's own order, as the page hands it: today's, then soonest first, then celebrated, then put away.
const ROWS: YoursRowFacts[] = [
  row('today', 'organiser', 'today', 'Zeny at 60'),
  row('soon', 'organiser', 'ahead', 'Maria & Jose'),
  row('help', 'helper', 'ahead', 'Rico & Tess'),
  row('inv', 'invited', 'ahead', 'Ana & Miguel'),
  row('past', 'organiser', 'celebrated', 'Lola Nena at 80'),
  row('away', 'organiser', 'putaway', 'Office party'),
];
const keys = (r: readonly YoursRowFacts[]) => r.map((x) => x.key);

test('1 · plain /dashboard is the Yours list; ?seg=events and ?seg=shop forward to it (Q8)', () => {
  assert.match(page(), /if \(one\('seg'\) !== seg\) \{\s*return \(\s*<UnihomeHome/, 'Home no longer branches to the list');
  assert.equal(yoursForwardFor('events'), '/dashboard', '?seg=events must land on the list, Show = All');
  assert.equal(yoursForwardFor('shop'), '/dashboard?show=shops', '?seg=shop must land on the list, Show = Shops');
  assert.equal(yoursForwardFor('people'), null, 'People keeps its own page');
  assert.equal(yoursForwardFor('memories'), null, 'Memories keeps its own page');
  assert.equal(UNIHOME_EVENTS_ALL, '/dashboard?seg=events');
  assert.match(page(), /const forward = [^\n]*yoursForwardFor\(one\('seg'\)\);\s*if \(forward\) redirect\(forward\);/, 'the forward is not wired');
  assert.match(page(), /one\('putaway'\) === '1' \? yoursHref\(\{ show: 'putaway' \}\)/, 'the old Put away switch must open Show › Put away');
  // The landing rules still run — from Home, once.
  assert.match(page(), /landHome\(\{ sp, boardEvents, active,/, 'Home stopped applying the landing rules');
});

test('2 · the list’s rules: All is what is ahead, in the board’s order; Show filters; Sort by name; the tally says what it counts', () => {
  const v = (show: (typeof YOURS_SHOWS)[number], sort: 'date' | 'name' = 'date', q = '') => keys(yoursRows(ROWS, { show, sort, q }));
  assert.deepEqual([...YOURS_SHOWS], ['all', 'planning', 'invited', 'helping', 'shops', 'celebrated', 'putaway'], 'Show is the drawing’s seven, in order');
  assert.deepEqual(v('all'), ['today', 'soon', 'help', 'inv'], 'All = every event ahead, today’s on top, past events out');
  assert.deepEqual(v('planning'), ['today', 'soon', 'help'], 'Planning is planningCountOf’s set: organise or help run');
  assert.deepEqual(v('invited'), ['inv']);
  assert.deepEqual(v('helping'), ['help']);
  assert.deepEqual(v('shops'), []);
  assert.deepEqual(v('celebrated'), ['past']);
  assert.deepEqual(v('putaway'), ['away']);
  assert.deepEqual(v('all', 'name'), ['inv', 'soon', 'help', 'today'], 'By name sorts by the name');
  assert.deepEqual(v('all', 'date', 'maria'), ['soon'], 'Search events matches the name');
  const c = yoursCounts(ROWS, 1);
  assert.equal(c.planning, planningCountOf([{ member_type: 'couple' }, { member_type: 'couple' }, { member_type: 'coordinator' }] as never), 'the Planning chip and planningCountOf must agree');
  assert.equal(c.invited, 1);
  assert.equal(c.shops, 1);
  assert.equal(c.celebrated, 1);
  assert.equal(yoursTally(c), '3 planning · 1 invited');
  assert.match(page(), /planning: planningCountOf\(\[\.\.\.happeningNow, \.\.\.planning\]\)/, 'the tally must come from planningCountOf (one reader)');
  assert.match(list(), /\.\.\.yoursCounts\(rows\.map\(\(r\) => r\.facts\), shopCount\), planning \}/, 'the Planning chip must print the page’s planningCountOf figure');
  assert.equal(yoursTally(yoursCounts([], 0)), null, 'nothing to count says nothing — never "0 planning"');
  assert.equal(yoursHref(), '/dashboard');
  assert.equal(yoursHref({ show: 'celebrated', sort: 'name', q: ' ana ' }), '/dashboard?show=celebrated&sort=name&q=ana');
});

test('3 · the shop row is first under the photo, on All and Shops; only the soonest event keeps its photo', () => {
  assert.ok(yoursShowsShop('all') && yoursShowsShop('shops'));
  assert.ok(!yoursShowsShop('planning') && !yoursShowsShop('celebrated'));
  const src = list();
  const hero = src.indexOf('{heroOn ? <div className={u.heroWrap}>');
  const shop = src.indexOf('{withShop ? <div data-yours-shop-row="">');
  const rows = src.indexOf('{list.map((r) =>');
  assert.ok(hero > 0 && shop > hero && rows > shop, 'the order must be: the photo, the shop row, then the event rows');
  assert.match(src, /heroOn \? kept\.filter\(\(r\) => r\.key !== hero!\.key\)/, 'the photo’s event must not also be a row');
  assert.match(view(), /r\.stance !== 'invited' && r\.dashboardHref/, 'the photo is an event you organise or help with');
});

test('4 · Unihome v5’s pieces are gone: jump icons, the parts, the pinned row, the hidden bar, the shop’s cover/VERIFIED/stats (Q7)', () => {
  const src = view();
  assert.doesNotMatch(src, /UnihomeJump|CollapsingTop|<section id="(events|shop|people|memories|discover)"/, 'the one scroll of parts is back');
  assert.doesNotMatch(src, /HomePinnedRow|PinnedRow|PickMenu/, 'the Events ▾ pinned row is back on Home');
  assert.doesNotMatch(src, /Verified|coverUrl|Open shop dashboard|service cards online|View page/, 'Q7: the shop’s cover, VERIFIED and stats left Home');
  assert.doesNotMatch(css(), /data-account-bar/, 'Home hides the bottom bar again — the drawing shows it');
  assert.doesNotMatch(css(), /\.fd-acct|\.fd-topright/, 'Home hides the photo at the top right');
  assert.match(src, /data-unihome=""/);
  assert.match(src, /gear=\{[\s\S]*?<HomeGearSheet/, 'Q6: Home’s ⚙ must open the ⚙ My Home sheet (frame 4)');
  assert.doesNotMatch(src, /AccountSwitcher/, 'Q6: the old account sheet must not be a second ⚙ on Home — it stays behind the photo');
  assert.match(page(), /readHomeHandle\(userId\)/, '⚙ › Profile needs the handle, read in Home’s one wait');
  assert.match(src, /data-home-username-made=""/, 'a just-made username is said once on the face, since the read stamps it seen');
  assert.match(list(), /<SortFace on=\{changed\} \/>/, 'the sliders must be the shipped Show & sort face');
  assert.match(read('_components', 'yours-show-sort.tsx'), /<ShowSortSheet/, 'Show & sort must be the shipped sheet frame');
});

test('5 · a row opens its dashboard (Q3); invited opens its hub only where guests can; one terracotta button', () => {
  const src = view();
  assert.match(src, /<EventCardMenu\s+trigger="card"/, 'the organiser’s and helper’s rows must carry the ⋯ menu');
  assert.match(src, /dashboardHref: card\.dashboardHref,/, 'the row’s tap must be the dashboard');
  assert.match(src, /if \(card\.hubUrl\) \{\s*return \(\s*<a href=\{card\.hubUrl\}/, 'an invited row must open its hub');
  assert.match(page(), /r\.landing_page_visibility === 'public' \|\| r\.landing_page_visibility === 'unlisted'/, 'the guests’ hub rule changed');
  assert.match(page(), /dashboardHref: stance === 'invited' \? null : v\.href/, 'an invited row must not open a dashboard');
  assert.match(page(), /menu: stance === 'invited' \? null : cardMenu\(e, stance\)/, 'an invited row must not get a menu');
  assert.match(src, /<ActionButton href="\/dashboard\/create-event" tone="brand" main icon=\{<Plus aria-hidden \/>\} label="Create an event"/);
  assert.equal((src.match(/tone="brand"/g) ?? []).length, 1, 'there is exactly one terracotta button on Home');
  assert.match(src, /href="\/dashboard\/create-event" className=\{u\.door\}/, 'Plan your first event must open the shipped sheet');
  assert.match(src, /href="\/vendor-dashboard" className=\{u\.rowLink\}/, 'the shop row must open the shop dashboard');
});

test('6 · every old door lands somewhere real', () => {
  assert.equal(yoursPartDoor('#people'), PEOPLE_HOME);
  assert.equal(yoursPartDoor('#memories'), MEMORIES_HOME);
  assert.equal(yoursPartDoor('#discover'), DISCOVER_HREF);
  assert.equal(yoursPartDoor('#events'), null, '#events is the list itself');
  assert.deepEqual(yoursFromHash('#finished'), { show: 'celebrated' });
  assert.deepEqual(yoursFromHash('#worth-planning'), { openSheet: true });
  assert.equal(yoursFromHash('#nothing'), null);
  for (const part of ['events', 'shop', 'people', 'memories', 'discover'] as const) assert.equal(unihomeHref(part), `/dashboard#${part}`);
  assert.match(list(), /const door = yoursPartDoor\(hash\);\s*if \(door\) \{\s*router\.replace\(door\);/, 'the old part anchors are not forwarded');
  // 🔁 2 Dec 2026: the ☰'s rows ARE the bar's tabs (Home · People · Memories · Discover), drawn from the bar's own list;
  // Events and Shop left. Held by `(account)/my-home-pages-lose-the-old-head.test.ts` 4 and `lib/every-rail-is-its-bar.test.ts`.
  const shell = read('..', '..', '_components', 'frontdoor', 'front-door-shell.tsx');
  assert.doesNotMatch(shell, /data-home-door=/);
});

test('7 · a failed read says so — never 0; "N need you" is drawn only when measured (Q4)', () => {
  const src = view();
  assert.match(list(), /'Couldn’t count your events'/);
  assert.match(list(), /Couldn’t read all your events just now/);
  assert.match(src, /shop\.newCount === null \? \(\s*<span data-yours-shop-new="unread">Couldn’t read what’s new<\/span>/);
  assert.match(src, /'Couldn’t count your cards'/);
  assert.match(src, /Couldn’t read your shop just now/);
  assert.match(src, /card\.coming === 'unread'/, 'an unmeasured guest list must be said, never "0 coming"');
  assert.match(src, /if \(typeof n !== 'number' \|\| n <= 0\) return null;/, 'an unmeasured "need you" must draw nothing — never 0');
  assert.match(page(), /counted: !refusedAny/, 'refused membership reads must not be counted');
  assert.match(page(), /r\.measured \? rosterStats\(r\.rows\)\.yes : \('unread' as const\)/, '"N coming" must come from the Guests summary’s own count');
  // 🔢 Q4 — "N need you" is the event's OWN Today count, through the ONE reader the event dashboard composes its list by.
  const home = page();
  assert.match(home, /import \{ readEventTodayCount \} from '@\/lib\/event-today-read\.server';/, 'Home does not read the shared Today reader');
  assert.match(home, /readEventTodayCount\(supabase, o\.e\.event_id, \{ userId \}\)\s*\.catch\(\(\): 'unread' => 'unread'\)/, 'a failed Today read must be said, never 0');
  assert.match(home, /\(o\.phase === 'today' \|\| o\.phase === 'ahead'\) && eventStance\(o\.e\.member_type\) !== 'invited'/, 'only the events ahead you organise or help with are asked');
  assert.match(home, /needYou: needYou\.get\(e\.event_id\) \?\? null,/, 'the row does not take the reader’s figure');
  assert.match(home, /comingRead,\s*handleRead,\s*needYouRead,\s*\]\);/, 'the Today counts are not in Home’s one wait');
  assert.doesNotMatch(home, /buildEventToday\(|composeHomeControl\(|needYou: \d/, 'Home computes a Today count of its own');
  const reader = read('..', '..', '..', 'lib', 'event-today-read.server.ts');
  assert.match(reader, /const reads = startEventTodayReads\(early, \{[^}]*count: true \}\);\s*return eventTodayNeedYou\(composeEventToday\(await reads\.all\)\.today\);/, 'the count is not the composed Today’s');
  assert.match(reader, /catch \(err\) \{[\s\S]{0,200}?return 'unread';/, 'a thrown Today read must be said, never 0');
  // …and the event page draws the very list the reader composes (no second build on the page).
  const event = read('..', '[eventId]', 'page.tsx');
  assert.match(event, /const todayReads = startEventTodayReads\(todayEarly, /);
  assert.match(event, /today: eventToday,\s*\} = composeEventToday\(todayRaw\);/);
  assert.match(event, /today=\{eventToday\}/);
  assert.match(read('..', '[eventId]', '_components', 'home-first-screen.tsx'), /const list = today \?\? buildEventToday\(\{/);
});

test('8 · one fixture, one count: the event dashboard’s Today and My Home’s "N need you" agree (Q4)', async () => {
  // The reader is a server module: `server-only` is Next's build-time alias (the runner cannot resolve it), and its rows
  // are JSX — the same stub `lib/apple-device.test.ts` uses.
  (globalThis as unknown as { React: unknown }).React = (await import('react')).default;
  {
    const Mod = require('node:module');
    const load = Mod._load;
    Mod._load = function (request: string, ...rest: unknown[]) {
      if (request === 'server-only' || request === 'client-only') return {};
      return load.call(this, request, ...rest);
    };
  }
  const { composeEventToday } = await import('@/lib/event-today-read.server');
  const { eventTodayNeedYou, eventTodayHead } = await import('@/lib/event-today');
  const { computeGuestStats } = await import('@/lib/guests');
  const day = (n: number) => new Date(Date.UTC(2026, 11, 1 + n)).toISOString().slice(0, 10);
  const now = new Date(Date.UTC(2026, 11, 1, 2));
  const guests = [
    { guest_id: 'g1', full_name: 'Ana', role: 'guest', rsvp_status: null, invitation_sent_at: null },
    { guest_id: 'g2', full_name: 'Ben', role: 'guest', rsvp_status: null, invitation_sent_at: null },
    { guest_id: 'g3', full_name: 'Cara', role: 'guest', rsvp_status: 'attending', invitation_sent_at: '2026-11-01T00:00:00Z' },
  ];
  const raw = {
    eventId: 'e1',
    event: { event_id: 'e1', event_type: 'wedding', event_date: day(40), display_name: 'Maria & Jose', timezone: 'Asia/Manila' },
    phase: 'plan',
    isNikahEvent: false,
    todayIso: day(0),
    needs: { guestList: true, suppliers: true, hubDetails: true },
    profile: { marketplaceEnabled: true, enabledSurfaces: [] },
    viewer: { canViewPapicCounts: true, viewerMemberType: 'couple' },
    guide: null,
    guests: { rows: guests, measured: true, stats: computeGuestStats(guests as never) },
    money: { now: 'hidden', guard: null },
    nikah: { nikahImamBooked: false, nikahImamNote: null },
    ai: { aiOffer: null, aiOfferSettings: null, paywallOn: false },
    storeShell: false,
    iapGate: { storeShell: false, iap: false },
    apple: null,
    papicTile: null,
    paid: null,
    suppliers: { booked: 1, of: 6, toDecide: [{ name: 'Ilaw Lights', vendorId: 'v1' }], replied: 0 },
    moved: null,
    checklist: { done: 2, total: 10, open: 8, next: [{ id: 't1', title: 'Pick the menu', dueDate: day(2), daysUntilDue: 2 }], dueThisWeek: 1 },
    closed: { guests: false, schedule: false },
    schedule: { chapters: 2, now: [], next: [], then: [], toApprove: 1, needYou: 0, oweTimes: 0 },
    hub: null,
    access: { ok: true, count: 1, claims: [] },
    mood: { ok: true, asks: { suggestions: [], changes: [] } },
    dateChange: { ok: true, view: null },
    putOffs: [],
    done: [],
  } as never;

  // The event dashboard: the list it draws (`today={eventToday}`) and the head over it.
  const page = composeEventToday(raw, now).today;
  // My Home: the very same reader's figure (`readEventTodayCount` returns `eventTodayNeedYou` of this list).
  const home = eventTodayNeedYou(composeEventToday(raw, now).today);
  // pay none (budget hidden) · 1 plan task · 1 access ask · Schedule's change to answer · 1 quote to answer · invite
  assert.equal(page.count, 5, page.list.map((r) => r.key).join(', '));
  assert.equal(home, page.count, 'My Home’s "N need you" is not the event’s Today count');
  assert.equal(eventTodayHead(page).count, home, 'the dashboard’s head and My Home disagree');

  // A row put off for tomorrow leaves BOTH figures (the person's own records, the same reader).
  const later = { ...(raw as object), putOffs: [{ task_key: 'task:t1', until_day: day(1) }] } as never;
  assert.equal(composeEventToday(later, now).today.count, 4, 'a row put off for tomorrow still counts');
  assert.equal(eventTodayNeedYou(composeEventToday(later, now).today), composeEventToday(later, now).today.count);

  // A Today with nothing to do that could not read part of itself is SAID on Home — never 0.
  const blind = { ...(raw as object), access: { ok: true, count: 0, claims: [] }, suppliers: 'unread', checklist: null, schedule: null, guests: { rows: [guests[2]], measured: true, stats: computeGuestStats([guests[2]] as never) } } as never;
  const t = composeEventToday(blind, now).today;
  assert.equal(t.count, 0);
  assert.equal(t.unread, true);
  assert.equal(eventTodayNeedYou(t), 'unread');
});

test('9 · a row’s "N need you" is never cut: who · date gives way, days · count never shrink (controller, 2 Dec)', () => {
  // At 375 px "YOU HELP · Jan 11 · 40 days · 4 need you" ran past the row and the one ellipsis on the whole
  // line ate the figure ("4 need y…"). Days and the count now sit in their own part after the lead (who · date).
  const v = view();
  const sub = v.slice(v.indexOf('const sub = ('), v.indexOf('const face = ('));
  assert.ok(sub.length > 0, 'The row’s meta line moved; re-aim this guard to it.');
  const lead = sub.indexOf('className={u.lead}');
  const need = sub.indexOf('className={u.need}');
  const words = sub.indexOf('<NeedWords n={card.needYou} />');
  assert.ok(sub.includes('className={`${u.s} ${u.split}`}'), 'The row’s meta line is no longer the split line.');
  assert.ok(lead >= 0 && need > lead, 'The row’s meta line lost its two parts (lead, then the count).');
  assert.ok(words > need, '"N need you" left the part that never shrinks, so the ellipsis can eat it again.');
  const daysAt = sub.indexOf('{days && !invited ? (');
  assert.ok(daysAt > need && daysAt < words, 'The days left the part that never shrinks (only who · date gives way).');

  const c = css();
  const rule = (name: string) => c.match(new RegExp(`\\.${name} \\{([^}]*)\\}`))?.[1] ?? '';
  assert.match(rule('need'), /flex:\s*none/, 'The count’s part can shrink again, so the ellipsis can cut it.');
  assert.doesNotMatch(rule('need'), /overflow:\s*hidden|text-overflow/, 'The count’s part was given an ellipsis.');
  assert.match(rule('lead'), /min-width:\s*0/, 'The lead no longer gives way, so the count is pushed out of the row.');
  assert.match(rule('lead'), /text-overflow:\s*ellipsis/, 'The lead no longer ellipsises.');
  assert.match(rule('split'), /display:\s*flex/, 'The row’s line is one run of text again, and its one ellipsis eats the count.');
});

test('All keeps an event celebrated in the last 30 days (owner 2026-12-19, "Show recent events")', () => {
  const recent = { ...row('wed', 'organiser', 'celebrated', 'Cale & Ice'), recent: true };
  const v = (show: (typeof YOURS_SHOWS)[number]) => keys(yoursRows([...ROWS, recent], { show, sort: 'date', q: '' }));
  assert.deepEqual(v('all'), ['today', 'soon', 'help', 'inv', 'wed'], 'a recent celebration is under All, after what is ahead');
  assert.deepEqual(v('celebrated'), ['past', 'wed']);
  assert.equal(yoursCounts([...ROWS, recent], 0).all, 5);
});
