/**
 * home-control-reads-honestly.test.ts — A FAILED READ ALWAYS SAYS SO; IT NEVER SHOWS 0 OR ₱0 (owner-approved 2026-10-24,
 * `home_control_center_2026-10-24_fable.html`: *"'Couldn't load · not zero · unread' + Reload is the single face"*;
 * the rule of `lib/guests-read-is-honest.test.ts`, carried onto every upper widget).
 *
 *   1 · RENDERED: with every read failed, each upper widget — the board's ONE copy at every width since 23 Nov 2026
 *       (v5 drawing, the website look) — says it could not load, offers ⟳ Reload, and draws no 0, no ₱0.
 *   2 · THE MODEL: a failed widget is ONE face that never rotates; a payment ledger that could not be resolved never
 *       draws a payment face and says so on the summary.
 *   3 · THE READS: each widget's reader answers 'unread' on a refusal (Supabase RESOLVES with `{ error }`), and the
 *       page hands 'unread' — never an empty count — to the widget.
 *
 * SABOTAGE (seen red): render the failed Guests tile with `big: '0'` (1 red) · drop `threadsRes.error` from the
 * Suppliers refusal (3 red) · hand the Budget `pays: []` when the ledger is unresolved (2 + 3 red).
 *
 * RE-AIMED 1 Dec 2026 (owner, *"Approve it"* on the simpler event dashboard — drawing
 * `prototypes/event_dashboard_simpler_2026-12-01/` T2 "Removes (the whole board below the list)"): the part this guard
 * holds LEFT Today; it is not deleted (the Hub's Tools and the tabs mount the parts), so the guard draws it where it is
 * mounted — `drawBoard` — with the same assertions. Today draws none of it (`home-upper-opens-lower-grows.test.ts` 0).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import { fixtureControl, fixtureControlUnread } from '@/lib/home-control-fixture';
import { HOME_CONTROL_KEYS, composeHomeControl, homeControlTiles } from './_components/home-control-faces';
import { count, drawBoard, drawHome, loadHome, slice } from './home-render.harness';

test.before(loadHome);

const HERE = dirname(fileURLToPath(import.meta.url));
const WEB = join(HERE, '..', '..', '..');
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));
/** What a person reads. */
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ');
/** What a person reads, without the words that SAY it is not zero ("not ₱0", "not zero"). */
const figures = (html: string) => text(html).replace(/not (₱0|zero)/g, '');

test('1 · every failed widget says so, offers Reload, and draws no 0 / ₱0 — at every width', () => {
  const html = drawBoard({ control: fixtureControlUnread('e1') });
  // 🌐 23 Nov 2026 (owner, v5 drawing in the website look): the phone's tiles and the md copy are retired — the board's
  // cards are the ONE copy at every width, so each failed widget is checked there, once.
  assert.equal(count(html, 'data-home-control="compact"') + count(html, 'data-home-control="detail"'), 0, 'a retired copy of the widgets is back');
  const detail = slice(html, 'data-home-control="board"', ['data-home-services']);
  // 🎴 The Countdown is the event card's figure and the plan is the To do list under the card (Home redraw 2026-11-02):
  // neither is a widget, so the To do list is checked on its own below.
  const failing = HOME_CONTROL_KEYS.filter((k) => k !== 'count' && k !== 'plan');
  for (const key of failing) {
    const card = slice(detail, `data-home-card-key="${key}"`, HOME_CONTROL_KEYS.map((k) => `data-home-card-key="${k}"`).filter((m) => m !== `data-home-card-key="${key}"`));
    assert.ok(card.length > 0, `board: the ${key} card is not drawn`);
    assert.match(text(card), /couldn.t load/i, `board: the failed ${key} card does not say it could not load`);
    assert.match(card, /aria-label="Reload"/, `board: the failed ${key} card offers no Reload`);
    assert.doesNotMatch(figures(card), /(^|\s)0(\s|$)|₱0/, `board: the failed ${key} card prints a zero`);
    assert.equal(count(card, 'data-hc-dot'), 0, `board: a failed ${key} card has faces to swipe`);
  }
  // ✅ Today's list (the To do that stayed on Today): said, with ⟳ — never an empty list.
  const today = drawHome({ control: fixtureControlUnread('e1') });
  const todo = slice(today, 'data-home-todo="unread"', ['data-home-control="board"']);
  assert.ok(todo.length > 0, 'a failed plan read is not said on the To do list');
  assert.match(text(todo), /couldn.t load/i, 'the failed To do does not say it could not load');
  assert.match(todo, /data-home-todo-reload=""/, 'the failed To do offers no Reload');
  // …and Today names the failure, never "on track" or "nothing needs you".
  assert.doesNotMatch(text(today), /Nothing waits on you|Nothing needs you|on track|done for today/i, 'a failed read reads as calm');
});

test('2 · a failed widget is ONE face that never rotates; an unresolved ledger draws no payment', () => {
  const { tiles } = homeControlTiles(fixtureControlUnread('e1'));
  for (const t of tiles.filter((x) => x.key !== 'count')) {
    assert.equal(t.failed, true, `${t.key}: not marked failed`);
    assert.equal(t.faces.length, 1, `${t.key}: a failed widget must be a single face`);
    assert.equal(t.faces[0]!.action?.href, null, `${t.key}: the failed face's action must be ⟳ Reload`);
  }
  const ledgerUnread = homeControlTiles(fixtureControl('e1', { budget: { paidPhp: 120450, owingPhp: 44550, pays: 'unread' } })).tiles.find((t) => t.key === 'budget')!;
  assert.deepEqual(ledgerUnread.faces.map((f) => f.id), ['budget-summary'], 'an unresolved ledger drew payment faces');
  assert.match(ledgerUnread.faces[0]!.sm, /payments couldn.t load/, 'the summary does not say the payments were unread');
  // A measured, empty ledger is a fact and may be said: just the summary, no "couldn't load".
  const none = homeControlTiles(fixtureControl('e1', { budget: { paidPhp: 0, owingPhp: 0, pays: [] } })).tiles.find((t) => t.key === 'budget')!;
  assert.doesNotMatch(none.faces[0]!.sm, /couldn.t/);
});

test('3 · each reader answers "unread" on a refusal, and the page hands it on — never an empty count', () => {
  const reads = read('lib/home-control.server.ts');
  // L5 · C7: the excluded-categories read (Find's own) joined the suppliers reads — a refusal of it is "unread" too.
  assert.match(reads, /if \(vendorsRes\.error \|\| threadsRes\.error \|\| excludedRes\.error\) \{[\s\S]{0,220}?return 'unread';/, 'Suppliers: a refused read is not "unread"');
  assert.match(reads, /if \(!standings\) return 'unread';/, 'Suppliers: a refused standing read is not "unread"');
  // To do (owner 2026-11-01): the one list's reader reports a refused task read in `unread` — Home says so.
  assert.match(reads, /if \(agenda === null \|\| agenda\.unread\.length > 0\) return 'unread';/, 'To do: a refused read is not "unread"');
  // Composed by the event's one Today reader (`lib/event-today-read.server.ts`).
  const page = read('lib/event-today-read.server.ts');
  assert.match(page, /roster: guestsMeasured \? homeRoster : null,/, 'Guests: an unmeasured read reaches the widget as a count');
  assert.match(page, /money: moneyNow,/);
  assert.match(page, /ledger: guardMoney \? \{ allOk: moneyReadsAllOk\(guardMoney\), lines: guardMoney\.lines \} : null,/, 'Budget: the ledger reaches the widget without its honesty');
  // …and the ONE composer says it (run, not grepped):
  const base = { eventId: 'e1', next: fixtureControl('e1').next, days: { value: '51', label: 'days to go' }, daysN: 51, eventDate: '2026-12-12', venueName: null, needs: { guestList: true, suppliers: true }, hub: null, suppliers: null, checklist: null };
  assert.equal(composeHomeControl({ ...base, roster: null, money: 'hidden', ledger: null }).guests, 'unread', 'Guests: an unmeasured read reaches the widget as a count');
  assert.equal(composeHomeControl({ ...base, roster: null, money: null, ledger: null }).budget, 'unread', 'Budget: a failed money read reaches the widget as a figure');
  const unresolved = composeHomeControl({ ...base, roster: null, money: { paid: 1, owing: 2 }, ledger: null }).budget;
  assert.ok(unresolved && unresolved !== 'unread' && unresolved.pays === 'unread', 'Budget: an unresolved ledger reaches the widget as "nothing to settle"');
  const partial = composeHomeControl({ ...base, roster: null, money: { paid: 1, owing: 2 }, ledger: { allOk: false, lines: [] } }).budget;
  assert.ok(partial && partial !== 'unread' && partial.pays === 'unread', 'Budget: a ledger with a refused source reads as complete');
  for (const r of ['homeSuppliersRead', 'homeChecklistRead', 'homeHubRead']) {
    assert.match(page, new RegExp(`const ${r} = startAhead\\([\\s\\S]*?\\.catch\\(\\(\\): 'unread' => 'unread'\\),\\s*\\);`), `${r}: a throw is not "unread"`);
  }
});

/**
 * 4 · 📅 THE SCHEDULE WIDGET (owner 2026-11-01) — a refused read of ANY of its four (blocks · tasks · supplier requests ·
 * suppliers) is 'unread', and Home then says "Schedule couldn't load" with ⟳ Reload: never "No chapters yet", never a
 * door that reads 0 ("0 to approve"), never a face to swipe.
 *
 * SABOTAGE (seen red, 2026-11-01): drop `tasksRes.error` from the refusal (4 red) · draw the failed Schedule with its
 * doors (4 red).
 */
test('4 · the Schedule widget: a refused read says so — never "No chapters yet", never a door that reads 0', async () => {
  const { readHomeSchedule } = await import('@/lib/home-schedule.server');
  const TABLES = ['event_schedule_blocks', 'event_schedule_tasks', 'event_schedule_suggestions', 'event_vendors'] as const;
  /** A client whose `refuse` table answers `{ error }` (Supabase RESOLVES a refusal) and the rest answer empty. */
  const client = (refuse: string | null, countNull = false) =>
    ({
      from(table: string) {
        const res = table === refuse ? { data: null, error: { message: 'permission denied', code: '42501' }, count: null } : { data: [], error: null, count: countNull ? null : 0 };
        const q: Record<string, unknown> = {};
        for (const m of ['select', 'eq', 'is', 'or', 'order', 'in']) q[m] = () => q;
        q.then = (ok: (v: unknown) => unknown, bad?: (e: unknown) => unknown) => Promise.resolve(res).then(ok, bad);
        return q;
      },
    }) as never;
  for (const t of TABLES) assert.equal(await readHomeSchedule(client(t), 'e1', { show: true, tz: 'Asia/Manila' }), 'unread', `a refused ${t} read is not "unread"`);
  assert.equal(await readHomeSchedule(client(null, true), 'e1', { show: true, tz: 'Asia/Manila' }), 'unread', 'a request count that did not come back reads as 0');
  const measured = await readHomeSchedule(client(null), 'e1', { show: true, tz: 'Asia/Manila' });
  assert.ok(measured && measured !== 'unread' && measured.chapters === 0, 'an answered, empty read is not a measured zero');
  assert.equal(await readHomeSchedule(client(null), 'e1', { show: false, tz: null }), null, 'a viewer who does not plan gets a widget');

  const html = drawBoard({ control: fixtureControl('e1', { schedule: 'unread' }) });
  // 🌐 One copy at every width since 23 Nov 2026 (v5 drawing): the board's Schedule tile.
  for (const [where, part] of [
    ['board', slice(slice(html, 'data-home-board="middle"', ['data-home-services']), 'data-home-tile="sched"', ['data-home-board="right"'])],
  ] as const) {
    assert.ok(part.length > 0, `${where}: the failed Schedule is not drawn`);
    assert.match(text(part), /Schedule couldn.t load/, `${where}: the failed Schedule does not say so`);
    assert.match(part, /aria-label="Reload"/, `${where}: the failed Schedule offers no Reload`);
    assert.doesNotMatch(text(part), /No chapters yet/, `${where}: a refused read reads as an empty schedule`);
    assert.doesNotMatch(part, /data-home-sched-door/, `${where}: the failed Schedule draws its doors`);
    assert.doesNotMatch(figures(part), /(^|\s)0(\s|$)/, `${where}: the failed Schedule prints a zero`);
    assert.equal(count(part, 'data-hc-dot'), 0, `${where}: the failed Schedule has faces to swipe`);
  }
  const page = read('lib/event-today-read.server.ts');
  assert.match(page, /const homeScheduleRead = startAhead\([\s\S]*?\.catch\(\(\): 'unread' => 'unread'\),\s*\);/, 'homeScheduleRead: a throw is not "unread"');
});
