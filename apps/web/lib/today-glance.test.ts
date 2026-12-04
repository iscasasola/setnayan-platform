/**
 * today-glance.test.ts — 🧊 TODAY, PLANNED SIMPLY (owner 3 Dec 2026, *"Approve, build it"* on
 * `prototypes/today_planners_2026-12-03/index.html` v7; DECISION_LOG "OWNER — TODAY, PLANNED SIMPLY").
 *
 * The photo band's number line became ONE frosted panel of five facts, each a door, and the band's pinned line carries
 * the numbers once scrolled. This holds:
 *
 *   1 · every fact is a door to the right place — days → Date Finder (a helper's: Event Details) · coming → Guests,
 *       coming · to pay → Budget · next → Schedule · plan → the plan screen (Event services); the page hands the plan in
 *       from the one reader, with the plan screen's own route;
 *   2 · a helper without budget access never sees "to pay" — not in the panel, not on the pinned row;
 *   3 · a failed read says "Couldn't read" in its own fact — never ₱0, "—" or empty;
 *   4 · the plan fact says "Free Event" with no paid plan, from the ONE reader (`readEventPlanHeld`), and the plan screen
 *       and /pricing name the free level the same way;
 *   5 · the schedule fact covers all five states, read off the chapters in the venue's zone;
 *   6 · the pinned row carries the numbers and the ⚙ — each a door, woken only once the band has pinned; the date left it.
 *
 * SABOTAGE (each seen red once, 3 Dec 2026, then restored): next's href → `budgetPageHref` (1) · the pay fact pushed
 * for `budget === null` (2) · the unread coming value → `'0'` (3) · `FREE_EVENT_NAME` → `'Free'` in `readEventPlanHeld`
 * (4) · the `untimed` branch dropped from `eventTodayPlanFacts` (5) · `facts={…}` dropped from `<HomeCoverPin` (6).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';
import { fixtureControl, fixtureControlUnread } from './home-control-fixture';
import { eventTodayNumbers, eventTodayPlanFacts, type EventTodayPlan } from './event-today';
import { FREE_EVENT_NAME } from './event-plans';
import { homeScheduleFrom, type HomeScheduleBlock } from './home-schedule';
import { plannedInstant } from './run-of-show';
import { routes } from './routes';
import { drawHome, loadHome, slice, count } from '@/app/dashboard/[eventId]/home-render.harness';

test.before(loadHome);

const WEB = process.cwd();
const code = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

const PRO: EventTodayPlan = { held: { key: 'pro', name: 'Event Pro' }, href: routes.dashboard.eventServices('e1') };
const FREE: EventTodayPlan = { held: { key: 'free', name: FREE_EVENT_NAME }, href: routes.dashboard.eventServices('e1') };

/** The panel's door for one fact: its opening tag through its </a>. */
const fact = (html: string, key: string) => {
  const f = slice(slice(html, 'data-home-glance=""', ['data-home-cover-pin']), `data-home-card-number="${key}"`, ['</a>', '</span></span></span>']);
  return f ? f.slice(f.indexOf('>') + 1) : '';
};
const hrefOf = (html: string, key: string) => {
  const panel = slice(html, 'data-home-glance=""', ['data-home-cover-pin']);
  const tag = new RegExp(`<a [^>]*data-home-card-number="${key}"[^>]*>`).exec(panel)?.[0] ?? '';
  return /href="([^"]*)"/.exec(tag)?.[1] ?? null;
};

test('1 · every fact is a door to the right place', () => {
  const html = drawHome({ plan: PRO, control: fixtureControl('e1', { schedule: { chapters: 3, untimed: 0, now: [], next: [{ chapterId: 'c1', k: 'Hair & makeup', v: '6:00 AM', clock: '6:00 AM' }], then: [], toApprove: 0, needYou: 0, oweTimes: 0, pro: true } }) });
  assert.equal(hrefOf(html, 'days'), '/dashboard/e1?date=find', 'days does not open the Date Finder');
  assert.equal(hrefOf(html, 'coming'), '/dashboard/e1/guests?q=coming', 'coming does not open Guests, coming');
  assert.equal(hrefOf(html, 'pay'), '/dashboard/e1/budget', 'to pay does not open the Budget Planner');
  assert.equal(hrefOf(html, 'next'), '/dashboard/e1/schedule', 'next does not open the Schedule Planner');
  assert.equal(hrefOf(html, 'plan'), '/dashboard/e1/studio/website-pro', 'your plan does not open the plan screen');
  assert.equal(count(slice(html, 'data-home-glance=""', ['data-home-cover-pin']), 'hc-gf-c"'), 5, 'a fact lost its ›');
  // A helper's days open Event Details, as the countdown always did.
  const helper = drawHome({ plan: PRO, control: fixtureControl('e1', { countdown: { ...fixtureControl('e1').countdown, door: '/dashboard/e1/details' } }) });
  assert.equal(hrefOf(helper, 'days'), '/dashboard/e1/details');
  // The page hands the plan in from the one reader (the read already in its one wait), opening the plan screen.
  const page = code('app/dashboard/[eventId]/page.tsx');
  assert.match(page, /plan=\{\{ held: eventPlanHeld, href: storeShell && !appleFacts \? null : routes\.dashboard\.eventServices\(eventId\) \}\}/, 'the page does not hand Today the plan from its one reader');
  assert.match(code('app/dashboard/[eventId]/_components/home-first-screen.tsx'), /facts=\{eventTodayPlanFacts\(control, plan\)\}\s+numbers=\{eventTodayNumbers\(control\)\}/, 'the band is not handed the five facts');
  // Where Apple does not sell, the plan is said with no door — never a press that bounces back.
  const noDoor = drawHome({ plan: { ...PRO, href: null } });
  assert.equal(hrefOf(noDoor, 'plan'), null);
  assert.match(noDoor, /<span class="hc-ecard-num" data-home-card-number="plan"/, 'the plan is not said where it has no door');
});

test('2 · a helper without budget access never sees "to pay"', () => {
  const html = drawHome({ plan: PRO, control: fixtureControl('e1', { budget: null }) });
  assert.equal(count(html, 'data-home-card-number="pay"'), 0, 'the panel still draws to pay');
  assert.equal(count(html, 'data-home-pin-fact="pay"'), 0, 'the pinned row still draws to pay');
  assert.match(html, /class="hc-glance-r1" data-cols="2"/, 'the top row does not become two');
  assert.doesNotMatch(text(slice(html, 'data-home-glance=""', ['data-event-today'])), /to pay/);
});

test('3 · a failed read says "Couldn’t read" in its fact — never ₱0, "—" or empty', () => {
  const html = drawHome({ plan: { held: null, href: PRO.href }, control: fixtureControlUnread('e1', { schedule: 'unread' }) });
  for (const k of ['coming', 'pay', 'next', 'plan']) {
    const f = fact(html, k);
    assert.ok(f, `no ${k} fact drawn for a failed read`);
    assert.match(slice(html, `data-home-card-number="${k}"`, ['>']), /data-home-card-unread=""/, `${k} is not marked unread`);
    assert.match(text(f), /^Couldn’t read /, `${k} does not say "Couldn’t read"`);
  }
  const panel = text(slice(html, 'data-home-glance=""', ['data-event-today']));
  assert.doesNotMatch(panel, /₱0\b|(^| )0 coming| — /, 'a failed read printed as zero or a dash');
  const facts = eventTodayNumbers(fixtureControlUnread('e1')).concat(eventTodayPlanFacts(fixtureControlUnread('e1', { schedule: 'unread' }), { held: null, href: null }));
  for (const x of facts.filter((y) => y.key !== 'days')) assert.equal(x.value, 'Couldn’t read', `${x.key} reads "${x.value}"`);
  for (const x of facts) assert.ok(x.value.trim().length > 0 && x.short.trim().length > 0, `${x.key} is empty`);
  // 📱 Said in full on a phone (4 Dec 2026, live fault "Couldn’t re…" in the plan fact at 375 px): an unread fact's
  // value wraps instead of ending in an ellipsis, and every surface keeps the one wording.
  const css = code('app/dashboard/[eventId]/_components/today-website.css');
  assert.match(css, /\.hc-glance \[data-home-card-unread\] \.hc-gf-t \{\s*white-space: normal;/, 'a failed read is cut to an ellipsis on a phone again');
  assert.equal(new Set(facts.filter((x) => x.unread).map((x) => x.short)).size, 1, 'the pinned row words a failed read differently');
});

test('4 · the plan fact says "Free Event" with no paid plan — the one reader, and the same word on the plan screen and /pricing', () => {
  assert.equal(FREE_EVENT_NAME, 'Free Event');
  const free = eventTodayPlanFacts(fixtureControl('e1'), FREE).find((x) => x.key === 'plan')!;
  assert.deepEqual([free.value, free.label], ['Free Event', 'your plan']);
  assert.match(text(fact(drawHome({ plan: FREE }), 'plan')), /^Free Event your plan$/);
  // The one reader names the free level, and the plan screen's own name comes from it too.
  const services = code('lib/event-services.server.ts');
  assert.match(services, /return \{ key, name: key === 'free' \? FREE_EVENT_NAME : PLAN_NAME\[key\] \};/, 'readEventPlanHeld does not say Free Event');
  assert.match(services, /planName: plan === null \? null : plan === 'free' \? FREE_EVENT_NAME : titleOf\(plan\)/, 'the plan screen does not say Free Event');
  assert.match(code('app/(shell)/pricing/_pricing-pickers.tsx'), /\{FREE_EVENT_NAME\} · Included with every event/, '/pricing does not name the Free Event level');
  assert.doesNotMatch(JSON.stringify(free), /₱/, 'the plan fact typed a price');
});

/* ── 5 · the schedule fact, all five states, from the chapters (`homeScheduleFrom`, the venue's zone) ── */
const TZ = 'Asia/Manila';
const block = (id: string, label: string, start: string, end: string | null, extra: Partial<HomeScheduleBlock> = {}): HomeScheduleBlock => ({
  block_id: id,
  parent_block_id: null,
  label,
  start_at: `${start}:00+00:00`,
  end_at: end ? `${end}:00+00:00` : null,
  location: null,
  spot: null,
  ...extra,
});
const at = (wall: string) => plannedInstant(`${wall}:00+00:00`, TZ)!;
const DAY = [
  block('hair', 'Hair & makeup', '2026-12-18T06:00', '2026-12-18T09:00'),
  block('cer', 'Ceremony', '2026-12-18T15:00', '2026-12-18T16:30'),
];
const schedFact = (blocks: HomeScheduleBlock[], nowWall: string) => {
  const f = homeScheduleFrom({ blocks, tasks: [], openRequests: 0, bookedVendorIds: [], nowMs: at(nowWall), tz: TZ, today: nowWall.slice(0, 10) });
  return eventTodayPlanFacts(fixtureControl('e1', { schedule: { ...f, pro: false } })).find((x) => x.key === 'next')!;
};

test('5 · the schedule fact covers all five states', () => {
  const next = schedFact(DAY, '2026-12-04T10:00');
  assert.deepEqual([next.value, next.label, next.href], ['Hair & makeup · 6:00 AM', 'next on the schedule', '/dashboard/e1/schedule']);
  const none = schedFact([block('a', 'Ceremony', '2026-12-18T00:00', null, { time_tba: true }), block('b', 'Reception', '2026-12-18T00:00', null, { time_tba: true })], '2026-12-04T10:00');
  assert.deepEqual([none.value, none.label], ['2 chapters need a time', 'schedule']);
  const now = schedFact(DAY, '2026-12-18T15:30');
  assert.deepEqual([now.value, now.label], ['Ceremony · until 4:30 PM', 'on now']);
  const after = schedFact(DAY, '2026-12-19T10:00');
  assert.deepEqual([after.value, after.label], ['How the day ran', 'schedule']);
  const empty = schedFact([], '2026-12-04T10:00');
  assert.deepEqual([empty.value, empty.label], ['Start your schedule', 'schedule']);
  // Every state opens the Schedule Planner; a viewer the schedule is not read for has no fact; a failed read says so.
  for (const f of [next, none, now, after, empty]) assert.equal(f.href, '/dashboard/e1/schedule');
  assert.equal(eventTodayPlanFacts(fixtureControl('e1', { schedule: null })).some((x) => x.key === 'next'), false);
  assert.equal(eventTodayPlanFacts(fixtureControl('e1', { schedule: 'unread' })).find((x) => x.key === 'next')?.value, 'Couldn’t read');
});

test('6 · the pinned row carries the numbers and the ⚙ — each a door, awake only once pinned; the date left it', () => {
  const html = drawHome({ plan: PRO, eventSettings: true, control: fixtureControl('e1', { schedule: { chapters: 3, untimed: 0, now: [], next: [{ chapterId: 'c1', k: 'Hair & makeup', v: '6:00 AM', clock: '6:00 AM' }], then: [], toApprove: 0, needYou: 0, oweTimes: 0, pro: true } }) });
  const pin = slice(html, 'data-home-cover-pin=""', ['data-home-settings-gear']);
  assert.ok(pin, 'no pinned row');
  for (const [k, href] of [['days', '/dashboard/e1?date=find'], ['coming', '/dashboard/e1/guests?q=coming'], ['pay', '/dashboard/e1/budget']] as const) {
    const tag = new RegExp(`<a [^>]*data-home-pin-fact="${k}"[^>]*>`).exec(pin)?.[0] ?? '';
    assert.ok(tag.includes(`href="${href}"`) && tag.includes('data-phone=""'), `the pinned row does not carry ${k} as a door on a phone`);
  }
  // On a desktop all five ride it: next and plan are drawn, shown from lg (`data-phone` absent).
  for (const k of ['next', 'plan']) assert.match(pin, new RegExp(`data-home-pin-fact="${k}"`), `the pinned row does not carry ${k} on a desktop`);
  assert.match(pin, /class="hc-pin-short">51 d</, 'the phone pin does not say the days compactly');
  assert.match(pin, /class="hc-pin-short">₱44\.\dK</, 'the phone pin does not say the money compactly');
  // Asleep at rest: neither a press nor a Tab reaches a pinned door before the band has pinned.
  assert.match(pin, /class="hc-pin-facts invisible group-data-\[collapsed\]\/cover:visible"/, 'the pinned doors are live at rest');
  // The ⚙ is still the line's right end, and the date left it.
  assert.equal(count(html, 'data-menu-settings="home"'), 1, 'the band does not draw Home’s ⚙ exactly once');
  assert.match(html, /data-home-settings-gear="" class="[^"]*group-data-\[collapsed\]\/cover:bottom-1/, 'the ⚙ does not ride the pinned row');
  assert.doesNotMatch(text(pin), /Dec 12/, 'the date is back on the pinned row');
  // The pin draws no control of its own: the doors are handed in by the band.
  assert.doesNotMatch(code('app/dashboard/[eventId]/_components/home-cover-pin.tsx'), /<button\b|<Link\b|<a\b/, 'the pin grew a control of its own');
  assert.match(code('app/dashboard/[eventId]/_components/home-cover-band.tsx'), /<HomeCoverPin name=\{cover\.name\} gear=\{gear\}[^\n]*\n\s+facts=\{card \? <HomeGlancePinFacts facts=\{\[\.\.\.\(numbers \?\? \[\]\), \.\.\.\(facts \?\? \[\]\)\]\} \/> : null\} \/>/, 'the band does not hand the pinned row its facts');
});
