/**
 * guest-hub-speed.test.ts — THE GUEST'S OWN PAGES, HOW DEEP THEIR READS RUN.
 *
 * Walk F7 (2026-12-08, build-sessions/walk-event-hub-2026-12-08/REPORT.md): opening a personal link took 2.0–4.5 s,
 * a guest's hub or Me 2–4 s, against the house budget of 0.7 s. A guest waits for round trips that run ONE AFTER
 * ANOTHER; `lib/guest-hub-speed.harness.ts` runs the real redeem route, find-seat page, Event Hub body and
 * `loadGuestContext` against a database that counts how deep they ran. This file pins it.
 *
 *   SAME WORLD, BEFORE (6414dfb59) → AFTER the speed pass:
 *     redeem (personal link → landing)   8 deep → 4
 *     find-seat (seated, holding a pass) 14 deep → 8
 *     find-seat (a stranger, name search) 9 deep → 6
 *     the Event Hub body, and Me         13 deep → 8
 *     loadGuestContext, on the day       7 deep → 5
 *   …with the SAME answer from each (the harness's fingerprints matched, tree for tree).
 *
 * A change that makes a view deeper fails here: start the new read beside the others (`lib/start-ahead.ts`) or
 * chain it to the one read it needs. A change that makes one SHALLOWER should lower its number here.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

type View = { depth: number; calls: number; ms: number; outcome: string; forgot: number; facts?: Record<string, unknown> };
type Report = Record<'redeem' | 'findSeat' | 'findSeatStranger' | 'hub' | 'me' | 'guestContext' | 'seatPass' | 'seatTable', View>;

const WEB = join(__dirname, '..');

function measure(): Report {
  const out = execFileSync(join(WEB, '..', '..', 'node_modules', '.bin', 'tsx'), ['lib/guest-hub-speed.harness.ts'], {
    cwd: WEB,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, NODE_OPTIONS: '' },
    timeout: 180_000,
  });
  const line = out.split('\n').find((l) => l.startsWith('GUEST_HUB_SPEED '));
  assert.ok(line, `the harness printed no report:\n${out.slice(-2000)}`);
  return JSON.parse(line.slice('GUEST_HUB_SPEED '.length)) as Report;
}

const REPORT = measure();

/** The most round trips, one after another, each view may wait for. */
const DEPTH = { redeem: 4, findSeat: 8, findSeatStranger: 6, hub: 8, me: 8, guestContext: 5, seatPass: 18, seatTable: 17 } as const;

for (const [name, most] of Object.entries(DEPTH) as Array<[keyof Report, number]>) {
  test(`${name}: its reads run at most ${most} deep`, () => {
    const v = REPORT[name];
    assert.ok(!v.outcome.startsWith('threw'), `${name} did not finish: ${v.outcome}`);
    assert.ok(v.depth <= most, `${name} now waits for ${v.depth} round trips in single file (was ${most}) — ${v.calls} requests`);
  });
}

/* ⏱ THE EVENT'S PULSE IS REMEMBERED FOR SECONDS (2026-12-27). Find-your-seat used to await it last: two more round trips
   for whoever opened the page with nobody just before them. The harness counted them only when a slow run let the
   answer run out (10 deep, 35 requests), and passed at 8 otherwise. Now it always measures without that answer. */
test('find-seat is measured as a guest who opens it alone: nothing remembered from the seconds before', () => {
  for (const name of ['findSeat', 'findSeatStranger', 'seatPass', 'seatTable'] as const)
    assert.ok(REPORT[name].forgot > 0, `${name}: no live answer was dropped, so the count depends on how fast the runner is`);
});

/* 🎟 The seat pass (2026-12-27): drawn to the end — the pass, its refresher, its brand and mark lines — for an event whose
   host added the Custom QR pass. 19 deep before the pulse left beside the reads, 18 after; the table's sign 17 (its
   last word is the plan's mark line). Most of it is the page's own reads in single file: lower these when they are not. */
test('the seat pass and the table sign are what was measured, not the "open your invitation" plate', () => {
  assert.match(String(REPORT.seatPass.facts?.said), /Your seat pass[\s\S]*Table 1/);
  assert.match(String(REPORT.seatTable.facts?.said), /Table view[\s\S]*Table 1/);
});

test('the personal link still lands on the invitation, carrying its landing code', () => {
  assert.equal(REPORT.redeem.outcome, '307 https://setnayan.test/maria-and-jose?k=<code>');
});

test('the personal link asks the database no more than it did', () => {
  assert.ok(REPORT.redeem.calls <= 7, `redeem sent ${REPORT.redeem.calls} requests (was 8; 7 once the pass book takes the slug the route just read)`);
});

/* 🪑 THE PASS COUNTS WHO THEY BRING (2026-12-10). The harness's Ana brings Ben, a named plus-one who is coming. Find
   your seat's door pass must print him: "party of N" counts every named seat row who is coming
   (lib/extra-seats.ts `companionNames`). Until 2026-12-10 the page handed `companionNames` the TABLE's seat assignments
   instead (a `seatRows` inside `if (table)` shadowed the guest's own), so the line never printed for anyone — and a
   source check that only asked for `companionNames(` could not see it. This one runs the real page. */
test('find-seat: the seated guest\'s pass prints the party they bring', () => {
  const party = REPORT.findSeat.facts?.party;
  assert.equal(typeof party, 'string', `the pass printed no party line for a guest bringing a named plus-one (got ${String(party)})`);
  assert.match(party as string, /^party of 2 · Ben\b/, `the party line is not Ana's own two: ${String(party)}`);
});
