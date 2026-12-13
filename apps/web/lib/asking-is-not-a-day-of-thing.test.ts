/**
 * A COORDINATOR CAN ASK BEFORE THE WEDDING, NOT ONLY ON IT.
 *
 * The owner's rule for the guest list is "only the owner of the event and
 * coordinator (by request)". The request machinery all shipped — the ask, the
 * host's line-by-line answer, the grant — but the only screen that mounted the
 * ask was the LIVE FLOOR CONSOLE, and that page redirects unless the booking
 * is dated today.
 *
 * 🔑 A HANDLE THAT EXISTS FOR ONE DAY IS THE GATE-WITH-NO-HANDLE FAMILY IN A
 * DIFFERENT COSTUME. A planner working a wedding for six months could not ask
 * for the guest list until the morning of it — the one day nobody wants to be
 * waiting on an answer.
 *
 * These assertions read the SOURCE because the thing being proved is where a
 * component is mounted, which no runtime test on a pure function can see.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const LIVE_CONSOLE = 'app/vendor-dashboard/on-the-day/live/[eventId]/page.tsx';
const CLIENT_CARD = 'app/vendor-dashboard/clients/[eventId]/page.tsx';
const ASK = 'app/vendor-dashboard/on-the-day/live/[eventId]/_components/floor-command/ask-access.tsx';
const ACCESS_ACTIONS =
  // The reads moved to a server-only module on 8 Nov 2026 (the server-action budget) — the rule moved with them.
  'lib/my-area-grants.server.ts';

/** Source with comments stripped — a rule that matches a comment explaining
 *  the rule is a rule that cannot fail. */
function code(path: string): string {
  const raw = readFileSync(path, 'utf8');
  let out = '';
  let i = 0;
  let inBlock = false;
  let inLine = false;
  while (i < raw.length) {
    const two = raw.slice(i, i + 2);
    if (!inBlock && !inLine && two === '/*') { inBlock = true; i += 2; continue; }
    if (inBlock && two === '*/') { inBlock = false; i += 2; continue; }
    if (!inBlock && !inLine && two === '//') { inLine = true; i += 2; continue; }
    if (inLine && raw[i] === '\n') { inLine = false; out += '\n'; i += 1; continue; }
    if (!inBlock && !inLine) out += raw[i];
    i += 1;
  }
  return out;
}

test('THE PREMISE: the live console really is day-gated', () => {
  // If this ever stops being true the mount below is redundant rather than
  // load-bearing, and whoever changed it should be told by a red test.
  const src = code(LIVE_CONSOLE);
  // B1 (9 Dec 2026): the gate is the event's The Day on the one clock (06:00 on the day → 06:00 after the last day),
  // no longer a midnight "today" — but it is still a gate, which is the premise.
  assert.ok(
    src.includes("!clockPartOpen(eventClockOf(clockRow), 'supplier_today')"),
    'the live console no longer refuses a booking outside its day — re-read why the ask was moved',
  );
  // F-W1-76 (walk 13 Nov 2026): it still sends a closed booking back to the Hub — now ON that event, with the Hub
  // saying when the live page opens. The refusal is the premise; the bare address was not.
  assert.ok(src.includes('const notYet = `/vendor-dashboard/on-the-day?event=${encodeURIComponent(eventId)}&live=not-yet`;'));
  assert.ok(src.includes("'supplier_today')) redirect(notYet);"));
});

test('the ask is mounted on a screen that is NOT day-gated', () => {
  const src = code(CLIENT_CARD);
  assert.ok(src.includes('<AskAccess'), 'the client card must mount the ask');
  assert.ok(
    !src.includes('bookedDate !== today'),
    'the client card must not have inherited the day gate',
  );
  // It is offered to booked suppliers only — the server action re-checks this,
  // so the display rule must agree with it rather than contradict it.
  // Since 8 Nov 2026 the block is drawn for every booked supplier — it also shows what they hold and what was
  // answered, which matters with nothing left to ask for.
  assert.ok(src.includes('const askBlock = isBooked ?'));
});

test('BOTH renders mount it — the ask must not depend on an environment flag', () => {
  // 🚨 THE FIRST VERSION OF THIS FILE ASKED ONLY `src.includes('<AskAccess')`,
  // and the mount sat inside the flag-OFF body while the flag-ON
  // `RelationshipTabShell` return never mentioned it. A file-level match cannot
  // say WHICH branch renders a thing — the same shape that let a colour guard
  // report a screen clean. So whether a coordinator could ask for the guest
  // list depended on a variable whose production value is not readable from a
  // session, and this guard said it was fine.
  const src = code(CLIENT_CARD);
  // THE ONE BUILD (8 Nov 2026): the flag-ON render is the picked client; its Details body (`detailsShipped`) is
  // composed after the flag-OFF return and handed to `PickedClientShell` as the `details` page.
  const split = src.indexOf('const detailsShipped =');
  assert.ok(split > 0, 'the flag-ON render moved — re-derive this split before trusting it');
  assert.ok(src.indexOf('if (!relationshipShellEnabled)') < split, 'the flag-OFF render must come first');
  assert.match(src, /details: detailsShipped,/, 'the Details page must be the body that carries the ask');
  assert.ok(src.indexOf('<PickedClientShell') > split, 'the flag-ON render must draw the picked client');

  const uses = [...src.matchAll(/\{\s*askBlock\s*\}|\?\s*askBlock/g)].map((m) => m.index ?? 0);
  const before = uses.filter((i) => i < split).length;
  const after = uses.filter((i) => i > split).length;

  assert.ok(before >= 1, 'the flag-OFF render does not mount the ask');
  assert.ok(after >= 1, 'the flag-ON render does not mount the ask');
  assert.equal(
    (src.match(/const askBlock =/g) ?? []).length,
    1,
    'one definition, used twice — two copies is how the branches drifted in the first place',
  );
});

test('"what you already hold" asks the same question the database does', () => {
  // An unaccepted invitation grants nothing, so counting it as held would hide
  // that area from the ask — the coordinator could not ask for a thing they did
  // not have. The database gate filters on accepted_at; this read must too.
  const src = code(ACCESS_ACTIONS);
  assert.ok(
    /\.not\('accepted_at', 'is', null\)/.test(src),
    'fetchMyAreaGrants counts unaccepted grants as already held',
  );
});

test('the ask component says nothing that only makes sense on the day', () => {
  // It is mounted twice now. Copy naming "the day", or promising tools appear
  // "here", is wrong on one of the two screens.
  const src = code(ASK);
  for (const phrase of ['appear here', 'on the day']) {
    assert.ok(!src.includes(phrase), `"${phrase}" reads wrong on the client card`);
  }
});

test('the askable parts are one list, not two', () => {
  // Both mounts must offer the same set, or a coordinator sees different
  // options depending on which screen they opened.
  const { FLOOR_REQUESTABLE_AREAS } = require('./floor-command') as {
    FLOOR_REQUESTABLE_AREAS: readonly string[];
  };
  assert.ok(FLOOR_REQUESTABLE_AREAS.includes('guest_list'), 'the owner ruled on this one by name');
  // Six since 8 Nov 2026: Mood Board and Budget & payments joined (owner: "request for access for different parts").
  assert.equal(FLOOR_REQUESTABLE_AREAS.length, 6);
  // Derived, not typed out: BOTH mounts filter the same exported constant, so
  // a coordinator cannot be offered a different set depending on which screen
  // they opened. (The dead loop that used to sit here read a path that does
  // not exist and threw — a search that cannot match is not a negative result,
  // and this one was not even a search.)
  const FLOOR_CONSOLE_MOUNT =
    'app/vendor-dashboard/on-the-day/live/[eventId]/_components/floor-command/floor-command.tsx';
  let filtering = 0;
  for (const path of [FLOOR_CONSOLE_MOUNT, CLIENT_CARD]) {
    if (code(path).includes('FLOOR_REQUESTABLE_AREAS.filter')) filtering += 1;
  }
  assert.equal(filtering, 2, 'both mounts must derive the offer from the shared list');
});
