/**
 * event-today-is-focus-shaped.test.ts — 🔒 THE EVENT'S TODAY RUNS LIKE ADMIN FOCUS AND THE SUPPLIER'S TODAY.
 *
 * Owner, 20 Nov 2026: *"make the Today of the event dashboard run like the Focus of Admin and Today of Suppliers
 * Dashboard"* · on the dark event card: *"keep it, the information there is vital or maybe you can make it look
 * better"* · on Do it tomorrow: *"tasks would show whoever is on. they have independent tasks. one host may choose to
 * do it tomorrow but the other host hasn't so there is a change that can be done today"* · *"Yes, build it"*. Drawing
 * `prototypes/event_today_focus_2026-11-20/` v3.
 *
 *   1 · ONE list under the card, by urgency, on the SHARED parts (`orderByUrgency`, `useTodayDrag`, `TwoWayPanes`) —
 *       never a third shape; the To do block and the Today pill lines are gone from the first screen;
 *   2 · the card is KEPT: its countdown (the Date Finder's door), the count line, and the strip with its level word;
 *   3 · a red row never offers "Do it tomorrow", and drags right only;
 *   4 · the put-off is written in scope `event`, PER PERSON — the table, the policy, the write and the read agree;
 *   5 · the day-of and after-the-day screens keep their Today lines.
 *
 * RE-AIMED 1 Dec 2026 (owner, *"Approve it"* on the simpler event dashboard — drawing
 * `prototypes/event_dashboard_simpler_2026-12-01/` T1–T4, answers 1 · 2 · 5 · 7; DECISION_LOG "OWNER — SIMPLER EVENT
 * DASHBOARD DRAWING APPROVED; 14 RULINGS RETIRED BY NAME" amends 20 Nov "THE EVENT CARD STAYS"): the list's rules
 * (1 · 3 · 4) stand unchanged. What moved:
 *   1 · the list is built with nothing held out (`NOTHING_HELD`) — the strip's item is now a row (here the late
 *       ₱8,000), so it is counted in the heading;
 *   2 · the card's INFORMATION is kept, as the name strip and one number line (days · coming · to pay, each a door);
 *       the count line and the strip are gone (the count is the list's own head);
 *   5 · the event day leads with the same mast and list (T4) — its asks are rows, Go live / Open booth too; after the
 *       day keeps its lines; the first screen is handed what was done today.
 *
 * SABOTAGE (each seen red once, 2026-11-20, then reverted): `orderByUrgency(rows)` → `rows` in the lib (1; since 10 Dec the reds and the rest both walk that one `ordered`) ·
 * `useTodayDrag` swapped for a bare object in the row (1) · `need={…}` dropped from the band (2) · `level={…}` dropped
 * from the strip (2) · `row.putOff && canPutOff(level)` → `row.putOff` with the lib's red rule off (3) ·
 * `scope: 'event'` → `scope: 'admin'` in the list (4) · `user_id: user.id` dropped from the upsert (4).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import { fixtureControl, fixtureDay } from '@/lib/home-control-fixture';
import { NOTHING_HELD, buildEventToday } from '@/lib/event-today';
import { homeToday, homeWaiting, scheduleTile } from './_components/home-control-faces';
import { count, drawHome, loadHome, slice } from './home-render.harness';

test.before(loadHome);
const HERE = dirname(fileURLToPath(import.meta.url));
const WEB = join(HERE, '..', '..', '..');
const src = (...rel: string[]) => stripComments(readFileSync(join(WEB, ...rel), 'utf8'));
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#x27;/g, '’').replace(/\s+/g, ' ').trim();
const TODAY = '2026-11-20';

/** A Home with one late task beside the late payment the strip holds. */
function lateTask() {
  const c = fixtureControl('e1');
  if (c.checklist && c.checklist !== 'unread') c.checklist.next[0] = { ...c.checklist.next[0]!, dueDate: fixtureDay(-5), daysUntilDue: -5 };
  return c;
}

test('1 · ONE list under the card, by urgency, on the shared parts — never a third shape', () => {
  const lib = src('lib', 'event-today.ts');
  // Red rows first, then the guided first login's rows, then the rest — every level from the one shared order.
  assert.match(lib, /const ordered = orderByUrgency\(rows\.filter\(\(r\) => !people\.has\(r\.key\)\)\);/, 'the list is no longer ordered by the shared orderByUrgency');
  assert.match(lib, /for \(const raw of ordered\) if \(isRed\(raw\)\) place\(raw\);[\s\S]*?for \(const raw of ordered\) if \(!isRed\(raw\)\) place\(raw\);/, 'a level is placed outside the shared order');
  assert.match(lib, /import \{ orderByUrgency, type TodayUrgency \} from '@\/lib\/supplier-today-v2'/, 'the urgency order is a private copy');
  const list = src('app', 'dashboard', '[eventId]', '_components', 'event-today-list.tsx');
  assert.match(list, /import \{ TwoWayPanes, useTodayDrag \} from '@\/app\/_components\/two-way-drag'/, 'the row no longer uses the shared two-way drag');
  assert.match(list, /= useTodayDrag\(\{\s*enabled: Boolean\(g\) && !open,\s*red,/, 'the row’s drag is not the shared gesture, or an open card drags');
  assert.match(list, /<TwoWayPanes tx=\{tx\} armed=\{armed\} red=\{red\} \/>/, 'the panes behind a moving row are not the shared ones');
  assert.doesNotMatch(list, /onTouchStart|onTouchMove|swipeBegin|swipeMove/, 'the list grew a gesture of its own');

  const c = lateTask();
  const html = drawHome({ control: c });
  const cover = html.indexOf('data-home-cover');
  const at = html.indexOf('data-event-today=""');
  assert.ok(at > cover, 'the list is not under the card');
  assert.equal(count(html, 'data-home-control='), 0, 'a widget is back under the list');
  assert.equal(count(html, 'data-event-today-list=""'), 1, 'the first screen draws the list more or less than once');
  const part = slice(html, 'data-event-today=""', ['data-home-control="board"']);
  // The rendered rows are the lib's rows, in the lib's order.
  const want = buildEventToday({ control: c, today: NOTHING_HELD, putOffs: [], todayIso: TODAY }).list.map((r) => r.key);
  const drawn = [...part.matchAll(/data-event-today-row="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(drawn, want, 'the rows drawn are not the lib’s rows in the lib’s order');
  // Anti-vacuity: both red rows lead — the late payment the old strip held, then the late task.
  assert.deepEqual(drawn.slice(0, 2), ['pay:li-1', 'task:t1'], 'the two red rows do not lead the list');
  // A level is a WORD plus the colour, never colour alone.
  const first = slice(part, 'data-event-today-row="task:t1"', ['data-event-today-row="']);
  assert.match(first, /data-event-today-urgency="red"/);
  assert.match(text(first), /Overdue · due /, 'a red row does not say its level in words');
  const amber = slice(part, 'data-event-today-row="pay:li-2"', ['data-event-today-row="']);
  assert.match(amber, /data-event-today-urgency="amber"/);
  assert.match(text(amber), /Soon · ₱22,275/, 'an amber row does not say its level in words');
  // The heading counts the rows — the old strip's item among them now (it moved, it is not doubled).
  assert.match(part, /Needs you today/);
  assert.match(part, new RegExp(`<em data-event-today-count="">${want.length}</em>`), 'the heading does not count the rows on Today');
  assert.equal(count(html, 'data-home-today='), 0, 'the strip is back — the late payment would be said twice');
  // The old To do head and the Today pill lines are gone from the first screen.
  assert.doesNotMatch(html, /data-home-today-asks|data-home-today-item|<em>soonest first<\/em>/, 'the To do block or the Today pill lines are back on the first screen');
  const screen = src('app', 'dashboard', '[eventId]', '_components', 'home-first-screen.tsx');
  assert.match(screen, /<HomeTodayList eventId=\{eventId\} today=\{list\}/, 'the first screen does not draw the one list');
  assert.doesNotMatch(screen, /HomeTodoList|\{asks\}/, 'the first screen still draws the To do block or the asks block');
});

test('2 · the card’s information is KEPT as the name strip and ONE panel of facts — each a door', () => {
  const c = fixtureControl('e1');
  const html = drawHome({ control: c });
  const card = slice(html, 'data-home-cover', ['data-home-column']);
  assert.match(text(card), /Wedding · December 12, 2026/, 'the eyebrow left the strip');
  assert.equal(count(card, 'data-home-card-countdown='), 1, 'the days number is not the countdown’s one door');
  assert.match(card, /data-home-card-countdown=""[^>]*href="\/dashboard\/e1\?date=find"|href="\/dashboard\/e1\?date=find"[^>]*data-home-card-countdown=""/, 'the days number no longer opens the Date Finder');
  const nums = slice(card, 'data-home-card-numbers', ['</div>']);
  // 3 Dec 2026 ("TODAY, PLANNED SIMPLY"): the line is the panel's top row — each figure over its words.
  assert.match(text(nums), /51 days to go ?96 coming ?₱44,550 to pay/, 'the top row is not days · coming · to pay');
  assert.match(nums, /data-home-card-number="coming"[^>]*href="\/dashboard\/e1\/guests\?q=coming"/, '"coming" does not open Guests');
  assert.match(nums, /data-home-card-number="pay"[^>]*href="\/dashboard\/e1\/budget"/, '"to pay" does not open Budget');
  // Gone from the card: the big countdown, the count line and the strip (the count is the list's head; the item is row one).
  assert.equal(count(card, 'data-home-card-need') + count(card, 'data-home-today='), 0, 'the count line or the strip is back on the card');
  assert.doesNotMatch(card, /class="hc-ecard-cd"|class="hc-ecard-n[ "]/, 'the big countdown is back beside the panel');
  const band = src('app', 'dashboard', '[eventId]', '_components', 'home-cover-band.tsx');
  assert.match(band, /data-home-card-numbers=""/);
  assert.match(src('app', 'dashboard', '[eventId]', '_components', 'home-first-screen.tsx'), /numbers=\{eventTodayNumbers\(control\)\}/, 'the line is not the one reader’s');
});

test('3 · a red row never offers "Do it tomorrow", and drags right only', () => {
  const c = lateTask();
  const t = buildEventToday({ control: c, today: homeToday(c.next, c.guests, homeWaiting(c)), putOffs: [{ task_key: 'task:t1', until_day: '2999-01-01' }], todayIso: TODAY });
  const red = t.list.find((r) => r.key === 'task:t1');
  assert.ok(red, 'a red row was hidden by a put-off record');
  assert.equal(red.putOff, false, 'the lib lets a red row go to tomorrow');
  assert.equal(t.tomorrow.length, 0);
  const list = src('app', 'dashboard', '[eventId]', '_components', 'event-today-list.tsx');
  assert.match(list, /\{row\.putOff && canPutOff\(level\) \? \(\s*<button type="button" onClick=\{\(\) => g\?\.putOff\(row\.key\)\}[^>]*data-event-today-do-it-tomorrow=""/, 'the open card’s "Do it tomorrow" is not held by canPutOff');
  assert.equal(count(list, 'data-event-today-do-it-tomorrow'), 1, '"Do it tomorrow" is offered somewhere the rule does not reach');
  assert.match(list, /onTomorrow: \(\) => \(row\.putOff \? g\?\.putOff\(row\.key\) : undefined\)/, 'a drag left can put off a row that may not go');
  assert.match(list, /onRefuse: \(\) => g\?\.refuse\(\)/, 'a red row dragged left is not refused in words');
  const html = drawHome({ control: c });
  const row = slice(html, 'data-event-today-row="task:t1"', ['data-event-today-row="']);
  assert.match(row, /data-event-today-swipe="right-only"/, 'a red row does not say it drags right only');
  const normal = slice(html, 'data-event-today-row="decide:suppliers"', ['data-event-today-row="']);
  assert.match(normal, /data-event-today-swipe="both"/);
  assert.doesNotMatch(src('app', 'dashboard', '[eventId]', '_components', 'event-today-list.tsx'), /Trash|Delete|✕/, 'a row grew a delete');
});

test('4 · the put-off is written in scope event, per person', () => {
  const list = src('app', 'dashboard', '[eventId]', '_components', 'event-today-list.tsx');
  assert.match(list, /todayPutOff\(\{ op, key, scope: 'event', eventId \}\)/, 'the list no longer writes its put-off in scope event');
  assert.equal(count(list, 'todayPutOff('), 1);
  const action = src('app', '_actions', 'today-put-off-actions.ts');
  assert.deepEqual([...action.matchAll(/^export (?:async )?function (\w+)/gm)].map((m) => m[1]), ['todayPutOff'], 'the action file grew a second route');
  const branch = action.slice(action.indexOf("if (scope === 'event' && eventId)"), action.indexOf('const vendorProfileId'));
  assert.match(branch, /\.from\('event_today_put_offs'\)\s*\.upsert\(\{ event_id: eventId, user_id: user\.id, task_key: key, until_day: tomorrowOf\(manilaToday\(\)\)/, 'the put-off is not this person’s own record');
  assert.match(branch, /onConflict: 'event_id,user_id,task_key'/, 'one host’s put-off can overwrite another’s');
  assert.match(branch, /\.delete\(\)\.eq\('event_id', eventId\)\.eq\('user_id', user\.id\)\.eq\('task_key', key\)/, 'Undo can remove another host’s record');
  assert.match(branch, /revalidatePath\(`\/dashboard\/\$\{eventId\}`\)/);
  assert.match(action, /const eventId = scope === 'event' && isUuid\(input\?\.eventId\) \? input\.eventId : null;/, 'the event id is not checked for its shape');
  // The read is this person's own rows too.
  const read = src('app', 'dashboard', '[eventId]', '_components', 'event-today-asks.tsx');
  assert.match(read, /\.from\('event_today_put_offs'\)\.select\('task_key, until_day'\)\.eq\('event_id', eventId\)\.eq\('user_id', userId\)\.gt\('until_day', todayIso\)/);
  // …and the database says the same: one row per event, person and task; own rows only, on an event they belong to.
  const sql = readFileSync(join(WEB, '..', '..', 'supabase', 'migrations', '20271356173915_event_today_put_offs.sql'), 'utf8');
  assert.match(sql, /PRIMARY KEY \(event_id, user_id, task_key\)/);
  assert.match(sql, /ENABLE ROW LEVEL SECURITY/);
  assert.equal(count(sql, 'user_id = (SELECT auth.uid()) AND event_id IN (SELECT public.current_event_ids())'), 2, 'the policy is not own-rows-on-my-events for both USING and WITH CHECK');
});

test('5 · the event day leads with the mast and the list; after the day keeps its Today lines', () => {
  const page = src('app', 'dashboard', '[eventId]', 'page.tsx');
  assert.match(page, /<div data-home-day-now="" [^>]*>\s*(?:\{\s*\}\s*)*\{homeFirstScreen\}/, 'the day-of console does not lead with Today');
  assert.match(page, /isDay=\{dayOfActive\}/, 'the first screen is not told it is the event day (Go live · Open booth)');
  assert.match(page, /\{afterActive \? todayAsks : null\}/, 'the after screen lost its Today lines');
  // (Composed by the event's one Today reader (`lib/event-today-read.server.ts`).)
  assert.match(src('lib', 'event-today-read.server.ts'), /const todayRows = afterActive\s*\? \{ asks: \[\], bodies: \{\} \}/, 'after the day the list would repeat the lines above it');
  assert.match(page, /todayList=\{\{ asks: todayRows\.asks, bodies: todayRows\.bodies, putOffs: todayPutOffs, todayIso, inviteNames: toInviteNames\(guests\), done: todayDone, closed: planClosed \}\}/, 'the first screen is not handed the asks as rows and what was done today');
});

/*
 * 6 · DRAWING PARITY (controller review of #8066, 20 Nov): a plan task with no tick row still wears the drawing's
 * tick circle (never the list icon), the "Needs you today" heading is the label and its count only (no ⓘ), and the
 * Schedule card no longer carries "N to approve" — that item is always on Today already (Now or the list row
 * `approve:schedule`). SABOTAGE (seen red, 20 Nov, then reverted): the ring branch removed from the row.
 */
test('6 · drawing parity: tick ring on every plan task, no ⓘ on the pinned row, no "to approve" chip on Schedule', () => {
  const row = src('app', 'dashboard', '[eventId]', '_components', 'event-today-list.tsx');
  assert.match(row, /\) : row\.task \? \(\s*<span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center" data-event-today-tick="ring">/, 'a plan task with no tick falls back to the list icon');
  const head = src('app', 'dashboard', '[eventId]', '_components', 'home-todo-list.tsx');
  assert.doesNotMatch(head, /InfoTip/, 'the pinned "Needs you today" row grew an ⓘ the drawing does not have');
  const control = fixtureControl('e1');
  const input = { ...control, schedule: { chapters: 3, now: [], next: [], then: [], toApprove: 2, needYou: 0, oweTimes: 12, pro: false } } as typeof control;
  const tile = scheduleTile(input, homeToday(input.next, input.guests, homeWaiting(input)));
  const doors = JSON.stringify(tile?.doors ?? []);
  assert.doesNotMatch(doors, /"id":"approve"|to approve/, 'the Schedule card repeats "N to approve" that Today already holds');
  const list = buildEventToday({ control: input, today: homeToday(input.next, input.guests, homeWaiting(input)), asks: [], putOffs: null, todayIso: TODAY } as never);
  const onToday = homeToday(input.next, input.guests, homeWaiting(input)).target === 'sched' || JSON.stringify(list).includes('approve:schedule');
  assert.ok(onToday, 'with the chip gone, supplier changes to approve must be on Today (Now or the list)');
});
