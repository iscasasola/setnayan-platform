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
 *     the seat pass · a table's sign    18 → 6 · 17 → 7   (2026-12-27)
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
type Report = Record<'redeem' | 'findSeat' | 'findSeatStranger' | 'hub' | 'me' | 'guestContext' | 'seatPass' | 'seatTable', View> & { answers: Record<string, Answer> };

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
const DEPTH = { redeem: 4, findSeat: 8, findSeatStranger: 6, hub: 8, me: 8, guestContext: 5, seatPass: 6, seatTable: 7 } as const;

for (const [name, most] of Object.entries(DEPTH) as Array<[keyof typeof DEPTH, number]>) {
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

/* 🎟 THE SEAT PASS (2026-12-27): 18 deep for a guest, 17 for a table's sign, nearly all of it in single file → 6 and 7.
   What may leave early is the room and the questions that let somebody in. One guest's seat, or who sits at one table, is
   asked only once the pass (or the sign) is good AND the couple's seats are open. The harness changes one thing in the
   world at a time and draws the whole page; each answer below is what the page said before its reads moved. */
type Answer = { outcome: string; said: string; began: boolean | null; seatAsked: boolean; seatInTree: string[]; seatInLog: string[] };
const ANSWERS = REPORT.answers;
const REFUSED: Record<string, RegExp> = {
  passDraft: /Your seat shows on the day/,
  signDraft: /Your seat shows on the day/,
  passHidden: /^threw NEXT_REDIRECT;replace;\/maria-and-jose;307;$/,
  signHidden: /^threw NEXT_REDIRECT;replace;\/maria-and-jose;307;$/,
  noPass: /Open this from your invitation/,
  passRemovedGuest: /Open this from your invitation/,
  passRemovedJustNow: /Open this from your invitation/, // the pass was good seconds ago: the guest list still refuses it
  passEnded: /Open this from your invitation/,
  personalCode: /^threw NEXT_REDIRECT;replace;\/maria-and-jose\/seat\/claim\?t=/,
  removedGuestCode: /This QR code isn’t active/,
  wrongCode: /This QR code isn’t active/,
  otherEventGuestCode: /This QR code isn’t active/,
  otherEventTableCode: /This QR code isn’t active/,
  noEvent: /^threw NEXT_HTTP_ERROR_FALLBACK;404$/,
  // A question that let nobody in, refused by the database: the error page or "couldn't load", never a guess.
  passRuleRefused: /^threw Failed to resolve whether guests may see their seats/,
  signRuleRefused: /^threw Failed to resolve whether guests may see their seats/,
  passGuestRefused: /We couldn't load your seat pass/,
  codeRefused: /We couldn't load your seat pass/,
  draftTablesRefused: /We couldn't load your seat pass/,
};

for (const [name, says] of Object.entries(REFUSED)) {
  test(`the seat pass, ${name}: the same refusal, and no seat asked, drawn or logged`, () => {
    const a = ANSWERS[name]!;
    assert.match(a.outcome.startsWith('threw') ? a.outcome : a.said, says);
    assert.deepEqual({ asked: a.seatAsked, tree: a.seatInTree, log: a.seatInLog }, { asked: false, tree: [], log: [] });
  });
}

test('the seat pass, let in: the seat, the arrival, and each thing that may be missing', () => {
  for (const name of ['pass', 'passAlone', 'passDeclined', 'passEarly', 'passCheckinRefused']) assert.match(ANSWERS[name]!.said, /Your seat pass You’re at Table 1 · Seat 2 /, name);
  assert.notEqual(ANSWERS.passArrived!.outcome, ANSWERS.pass!.outcome, 'an arrival reaches the pass');
  assert.match(ANSWERS.passRoomRefused!.said, /You’re at Table 1 San Agustin/, 'the room refused: the table without a chair number');
  assert.match(ANSWERS.passNotSeated!.said, /Your seat is being arranged/);
  assert.match(ANSWERS.passNoTables!.said, /The floor plan is on its way/);
  assert.match(ANSWERS.sign!.said, /Table view Table 1 San Agustin Church Seated here Ana R\./);
  assert.match(ANSWERS.signEmpty!.said, /No one has been seated here yet\./);
  for (const name of ['passSeatRefused', 'passTablesRefused', 'signSeatsRefused', 'signGuestsRefused']) {
    assert.match(ANSWERS[name]!.said, /We couldn't load your seat pass/, name);
    assert.deepEqual(ANSWERS[name]!.seatInTree, [], name);
  }
});

test('the refresher counts from when the page began, on every state that is drawn', () => {
  const drawnStates = Object.entries(ANSWERS).filter(([, a]) => !a.outcome.startsWith('threw'));
  assert.ok(drawnStates.length > 20);
  // (A table the pulse reads too, refused: no baseline, and the page keeps its plain 45 s refresh.)
  const noBaseline = ['draftTablesRefused', 'passCheckinRefused', 'passTablesRefused'];
  assert.deepEqual(drawnStates.filter(([, a]) => a.began === null).map(([name]) => name).sort(), noBaseline);
  assert.deepEqual(drawnStates.filter(([, a]) => a.began === false).map(([name]) => name), []);
});

test('every answer the harness asked is held here', () => {
  const held = [...Object.keys(REFUSED), 'pass', 'passAlone', 'passArrived', 'passDeclined', 'passEarly', 'passNotSeated', 'passNoTables', 'passCheckinRefused', 'passSeatRefused', 'passTablesRefused', 'passRoomRefused', 'sign', 'signEmpty', 'signSeatsRefused', 'signGuestsRefused'];
  assert.deepEqual(Object.keys(ANSWERS).sort(), held.sort());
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
