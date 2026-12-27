import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { viewerIsRecognised } from '@/lib/pabuya-recognition-rule';
import { stripComments } from '@/lib/strip-comments';

/**
 * THE RULE THE OWNER GAVE TWICE, FINALLY EXECUTED.
 *
 * "Gate the account number" (2026-09-15), then "gate the wallet handles too" —
 * the whole payment identifier, the QR included, is for invited guests and
 * hosts, never for the internet.
 *
 * 🔴 UNTIL NOW IT WAS GUARDED BY REGEXES OVER PROSE. `lib/pabuya-recognition.ts`
 * is `server-only`, so no test could import it; the three assertions that
 * referenced it read its own source text. A rename inside the function passed
 * every one. The decision now lives in a pure module and every combination
 * below is a real call.
 */

const EVENT = '044f7e64-95aa-4dcb-84c1-7263bf494eaa';
const OTHER = '11111111-2222-3333-4444-555555555555';

let ran = 0;
const recognised = (facts: Parameters<typeof viewerIsRecognised>[0]) => {
  ran++;
  return viewerIsRecognised(facts);
};

test('a guest carrying a session for THIS event is recognised', () => {
  assert.equal(
    recognised({ guestSessionEventId: EVENT, eventId: EVENT, memberType: null, hostsEvent: false }),
    true,
  );
});

test('🔒 a session for ANOTHER celebration is not', () => {
  assert.equal(
    recognised({ guestSessionEventId: OTHER, eventId: EVENT, memberType: null, hostsEvent: false }),
    false,
    'a guest at one wedding could read another couple’s bank details',
  );
});

test('🔒 a passer-by holding the link is not recognised — deliberately', () => {
  assert.equal(
    recognised({ guestSessionEventId: null, eventId: EVENT, memberType: null, hostsEvent: false }),
    false,
    'holding the link is how a relative abroad REACHES the page; it is not how they earn the number',
  );
});

test('the couple’s membership is recognised; every other seat’s, by what the seat is', () => {
  for (const [memberType, hostsEvent, answer] of [['couple', false, true], ['coordinator', true, true], ['coordinator', false, false]] as const) {
    assert.equal(recognised({ guestSessionEventId: null, eventId: EVENT, memberType, hostsEvent }), answer, `${memberType} ${hostsEvent}`);
  }
});

test('🔒 EXISTENCE IS NOT AUTHORITY — a non-host member row is refused', () => {
  /*
    The regression host-scope.ts records: a `guest`-typed member row once waved
    somebody into a private site because membership was tested for EXISTENCE and
    never compared. These rows all EXIST; none of them is a host.
  */
  for (const t of ['guest', 'vendor', 'viewer', 'supplier', '', 'COUPLE', 'Couple']) {
    assert.equal(
      recognised({ guestSessionEventId: null, eventId: EVENT, memberType: t, hostsEvent: false }),
      false,
      `member_type ${JSON.stringify(t)} was treated as a host`,
    );
  }
});

test('🔒 a null/absent event id on the session cannot match a null event id', () => {
  // Defensive: if both sides were ever null, `null === null` would recognise
  // every reader on a page whose event id failed to resolve.
  assert.equal(
    recognised({ guestSessionEventId: null, eventId: null as unknown as string, memberType: null, hostsEvent: false }),
    false,
    'two nulls compared equal and recognised a stranger',
  );
});

test('the two arms are independent — either alone suffices, neither is required', () => {
  assert.equal(
    recognised({ guestSessionEventId: EVENT, eventId: EVENT, memberType: 'guest', hostsEvent: false }),
    true,
    'a valid guest session was overridden by a non-host member row',
  );
  assert.equal(
    recognised({ guestSessionEventId: OTHER, eventId: EVENT, memberType: 'couple', hostsEvent: false }),
    true,
    'a signed-in couple was refused because they also held another event’s session',
  );
});

test('the server module gathers facts and decides NOTHING', () => {
  const src = stripComments(
    readFileSync(join(process.cwd(), 'lib/pabuya-recognition.ts'), 'utf8'),
  );
  assert.match(src, /viewerIsRecognised\(\{/, 'the server module no longer calls the pure rule');
  assert.ok(
    !src.includes('isHostMemberType'),
    'the decision is back inside the server-only module, where no test can execute it',
  );
  /*
    The raw string must be threaded through, never reduced to a boolean.

    ⚠ POSITION-INDEPENDENT. A first cut matched `memberType` immediately before
    the closing `})`, which broke the moment a third fact (`hostsEvent`) was
    added after it — the assertion failed against correct code because it had
    pinned ORDER while claiming to check SHAPE.
  */
  assert.match(
    src,
    /^\s*memberType,\s*$/m,
    'memberType is not passed through as itself — a hasRow boolean here re-creates the host-scope regression',
  );
  assert.ok(
    !/memberType:\s*(Boolean|!!)/.test(src),
    'memberType was reduced to a boolean on the way in',
  );
  // The third arm must come from the SHARED definition, not a local re-derivation.
  assert.match(
    src,
    /hostsEvent = \(await standingOnEvent\([^;]*=== 'host'/,
    'hostsEvent is not the shared answer — the two doors can drift again',
  );
});

test('case count', () => {
  console.log(`      (${ran} recognition decisions executed)`);
  assert.ok(ran >= 15, `expected >= 15 executed decisions, ran ${ran}`);
});

test('⚖ AN ACCEPTED MODERATOR IS RECOGNISED — owner ruling 2026-09-17', () => {
  /*
    This test previously PINNED the divergence and refused to resolve it, because
    converging two definitions of "host" is a disclosure change and the corpus
    records why that is not a session's call (DECISION_LOG 2026-09-15: the wallet
    ruling was issued separately rather than inferred). Asked; answered yes.

    A co-host invited as a moderator used to open their own celebration's gift
    page and be told "payment details are shown to invited guests" — the product
    contradicting itself about who they are. `hostsEvent` comes from
    `standingOnEvent`, the one answer the event's own pages ask, so this converges the doors rather than adding a third answer.

    🔢 Measured before the change: 6 accepted moderators, 0 without a host member
    row. Nobody was affected — which made it the cheapest moment to agree it.
  */
  assert.equal(
    recognised({
      guestSessionEventId: null,
      eventId: EVENT,
      memberType: null,
      hostsEvent: true,
    }),
    true,
    'an accepted moderator is still refused on their own event',
  );
  // And the arm is INDEPENDENT: it must not require a member row as well.
  assert.equal(
    recognised({
      guestSessionEventId: OTHER,
      eventId: EVENT,
      memberType: 'guest',
      hostsEvent: true,
    }),
    true,
  );
});

test('🔒 the third arm does not open anything to a stranger', () => {
  // hostsEvent is the platform's own host predicate, not a session flag. With
  // it false, every non-host case must still be refused.
  for (const memberType of [null, 'guest', 'vendor', 'viewer']) {
    assert.equal(
      recognised({ guestSessionEventId: null, eventId: EVENT, memberType, hostsEvent: false }),
      false,
      `member_type ${JSON.stringify(memberType)} was recognised with hostsEvent false`,
    );
  }
});

test('case count', () => {
  console.log(`      (${ran} recognition decisions executed)`);
  assert.ok(ran >= 15, `expected >= 15 executed decisions, ran ${ran}`);
});

test('a membership word alone never recognises a seat', () => {
  // One answer (`standingOnEvent`, lib/events.ts) says what a seat is; the rule reads that answer, never the word.
  for (const memberType of ['coordinator', 'moderator']) {
    assert.equal(recognised({ guestSessionEventId: null, eventId: EVENT, memberType, hostsEvent: false }), false, memberType);
  }
});
