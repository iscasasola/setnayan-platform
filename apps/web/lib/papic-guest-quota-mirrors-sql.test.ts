/**
 * THE BROWSER WAS THE ONLY THING ENFORCING A LIMIT THAT DOES NOT EXIST.
 *
 * `papic_record_guest_capture` decides whether the per-guest ceiling binds with
 * TWO writes to `v_unlimited`. The TypeScript mirror learned only the first —
 * the pool disjunct arrived with the one-pool model and never crossed over — so
 * on every celebration (all of them arm the free 50-shot pot on render) the
 * camera counted a guest down from a hardcoded 150, hid its own shutter and
 * said "That's all 150 photos" while the database applied NO per-guest limit at
 * all and the route never pre-checked the number.
 *
 * ── WHY TEST 1 IS SHAPED THE WAY IT IS ──────────────────────────────────────
 * It DERIVES the number of disjuncts from the migration and compares it against
 * the number of entries `papicGuestCapLifts` actually returns. A guard that
 * hard-codes "there are two" would be a THIRD copy of the rule and would rot
 * exactly the way the second one did — it would still pass on the day somebody
 * adds a third condition in SQL and forgets the app.
 *
 * ⚠ AND IT COUNTS BOTH plpgsql WRITE FORMS. `v_unlimited :=` **and**
 * `SELECT … INTO v_unlimited`. Counting only `:=` reports 1, which is how the
 * first cut of this guard lied to itself: it "derived" a number that happened
 * to disagree with reality in the same direction as the bug.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { papicGuestCapLifts, papicGuestCapApplies } from './papic-guest-cap';

const REPO = join(process.cwd(), '..', '..');
const read = (...p: string[]) => readFileSync(join(...p), 'utf8');
const web = (...p: string[]) => read(process.cwd(), ...p);

/** A guard must read the CODE, not the docblock that quotes the defect. Every
 *  file touched by this fix repeats the old expression verbatim in a comment. */
const code = (s: string) =>
  s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
/** plpgsql line comments. */
const sqlCode = (s: string) => s.replace(/--.*$/gm, '');

const MIGRATION = join(
  REPO,
  'supabase',
  'migrations',
  // The LATEST definition of the function (the Unlock pass came out here).
  '20271309535584_papic_unlock_and_seats_pack_come_off.sql',
);

// ─────────────────────────────────────────────────────────────────────────
// 1 · THE MIRROR — derived from the SQL, never restated
// ─────────────────────────────────────────────────────────────────────────

test('every write to v_unlimited in the RPC has an entry in the TS rule', () => {
  const sql = sqlCode(readFileSync(MIGRATION, 'utf8'));
  assert.match(
    sql,
    /CREATE OR REPLACE FUNCTION public\.papic_record_guest_capture/,
    'the migration this guard derives from no longer defines that function — ' +
      'point this guard at whichever migration now does, do not delete it',
  );

  // BOTH plpgsql write forms. `INTO v_unlimited` is an assignment too.
  const assigned = sql.match(/\bv_unlimited\s*:=/g) ?? [];
  const selectedInto = sql.match(/\bINTO\s+v_unlimited\b/gi) ?? [];
  const sqlDisjuncts = assigned.length + selectedInto.length;

  assert.ok(
    sqlDisjuncts > 0,
    'found ZERO writes to v_unlimited — the scan broke, it did not pass',
  );

  const tsDisjuncts = papicGuestCapLifts({
    poolApplies: false,
    poolUnknown: false,
  }).length;

  assert.equal(
    tsDisjuncts,
    sqlDisjuncts,
    `The RPC writes v_unlimited ${sqlDisjuncts} time(s); papicGuestCapLifts ` +
      `returns ${tsDisjuncts} condition(s). A condition was added or removed in ` +
      'SQL and the TypeScript mirror did not learn it — which is the exact ' +
      'drift that let the browser enforce a 150 nobody chose.',
  );
});

test('the pool disjunct is really wired — the half that was missing', () => {
  // Each input alone must lift the cap, or the OR has lost a term.
  assert.equal(papicGuestCapApplies({ poolApplies: true, poolUnknown: false }), false);
  // Nothing true → the ceiling binds. This is the ONLY shape that still caps,
  // and a celebration in it must behave exactly as it did before.
  assert.equal(papicGuestCapApplies({ poolApplies: false, poolUnknown: false }), true);
});

test('an unreadable pool fails OPEN — an outage is not a decision', () => {
  // Failing closed here reproduces the defect: a browser locking a guest out of
  // a celebration that still has shots. The RPC is the authoritative gate and
  // its refusal carries its own copy, so the cost of failing open is one
  // refused shot at the very end.
  assert.equal(
    papicGuestCapApplies({ poolApplies: false, poolUnknown: true }),
    false,
  );
});

test('capApplies is the inverse of the mirrored rule, computed once', () => {
  for (const poolApplies of [false, true])
    for (const poolUnknown of [false, true]) {
      const i = { poolApplies, poolUnknown };
      assert.equal(
        papicGuestCapApplies(i),
        !papicGuestCapLifts(i).some(Boolean),
        `capApplies drifted from the lift list at ${JSON.stringify(i)}`,
      );
    }
});

test('fetchGuestQuota asks BOTH sources and publishes capApplies', () => {
  const src = code(web('lib', 'papic-guest.ts'));
  assert.match(src, /papicGuestCapLifts\(/, 'the quota read no longer uses the shared rule');
  assert.doesNotMatch(src, /eventHasPapicUnlock\(/, 'the retired Unlock pass is back in the quota read');
  assert.match(src, /readEventPoolStatus\(/, 'the pool disjunct is gone from the quota read');
  assert.match(src, /capApplies/, 'GuestQuota stopped publishing capApplies');
  assert.match(src, /poolLow/, 'GuestQuota stopped publishing poolLow');
  // 🔒 INVERTED ON PURPOSE, NOT RELAXED (owner-locked, PRIV-1). This line used
  // to REQUIRE `poolRemaining` — the pot's balance — and that requirement was
  // the leak held in place by a guard. Every caller of fetchGuestQuota renders
  // to a guest, so publishing the couple's balance here is now the defect. The
  // real per-surface assertions live in papic-pool-balance-is-the-couples.test.ts;
  // this one keeps the shape itself honest at the source.
  assert.doesNotMatch(
    src,
    /poolRemaining/,
    'GuestQuota is publishing the pot balance to a guest again — see PRIV-1',
  );
});

// ─────────────────────────────────────────────────────────────────────────
// 2 · THE CAMERA — the screen may only enforce what the database enforces
// ─────────────────────────────────────────────────────────────────────────

const CAMERA = ['app', 'papic', 'guest', '_components', 'papic-guest-capture.tsx'];

test('`exhausted` is gated on capApplies and is NOT the old expression', () => {
  const src = code(web(...CAMERA));
  assert.doesNotMatch(
    src,
    /!guestUnlimited\s*&&\s*remaining\s*<=\s*0/,
    'the old countdown-off-a-number-nobody-chose is back',
  );
  assert.doesNotMatch(src, /\bguestUnlimited\b/, 'the retired prop is back in the code');
  assert.match(
    src,
    /capApplies\s*&&\s*remaining\s*<=\s*0/,
    'the personal countdown is no longer gated on whether a cap applies',
  );
});

test('the personal countdown pill is NOT unconditional', () => {
  const src = code(web(...CAMERA));
  // It used to render on every celebration, printing a ceiling the database
  // does not apply. It must now sit behind capApplies.
  assert.doesNotMatch(
    src,
    /\{guestUnlimited \? 'Unlimited' : `\$\{remaining\} left`\}/,
    'the unconditional pill is back',
  );
  assert.match(
    src,
    // The unit is "credits" since 2026-10-13: `${formatCount(remaining)} … credits left`.
    // (2026-10-24: and not once the event's credits ran out — the camera says so itself.)
    /capApplies(?: && !poolEmpty)? \?[\s\S]{0,600}?\$\{formatCount\(remaining\)\} \$\{remaining === 1 \? 'credit' : 'credits'\} left/,
    'the "N left" pill is no longer behind capApplies',
  );
});

test('the ONE uploader handler separates the two refusals — the guest\'s ceiling is not the pot', () => {
  const src = code(web(...CAMERA));
  // 📮 Since 2026-10-23 the photo and clip handlers are one: the uploader's
  // 'credits' event, split by the server's own status string.
  const credits = src.slice(src.indexOf("if (e.type === 'credits')"), src.indexOf("if (e.type === 'refused')"));
  assert.ok(credits.length > 0, 'the credits branch moved — re-point this guard');
  assert.match(credits, /if \(e\.code === 'quota_exhausted'\) \{[\s\S]*?setCapReached\(true\)[\s\S]*?\} else \{[\s\S]*?setPoolEmpty\(true\)/,
    'the per-guest ceiling and the empty pot must latch different states');
  assert.equal((src.match(/setCapReached\(true\)/g) ?? []).length, 1);
  assert.equal((src.match(/setPoolEmpty\(true\)/g) ?? []).length, 1);
  // The collapse that caused the bug: a bare 409 read as the per-guest arm.
  assert.doesNotMatch(src, /res\.status === 409/, 'an HTTP status is being read as a refusal again');
});

test('the empty pot has its own sentence, and the per-guest one survives', () => {
  const src = web(...CAMERA); // rendered copy, comments included is fine here
  assert.match(
    src,
    /credits have run out — the hosts can add more/,
    'the celebration-is-out sentence is gone — the pool case would inherit the ' +
      'per-guest congratulation again',
  );
  assert.match(
    src,
    // No first name — no casual greetings on a guest's screen (owner, DECISION_LOG 2026-09-30).
    /That&rsquo;s all \{formatCount\(total\)\} photos!/,
    'the per-guest congratulation was lost; a celebration where the ceiling ' +
      'genuinely binds must behave byte-identically',
  );
  assert.match(src, /poolEmpty \?/, 'nothing branches on the pool refusal any more');
});

// ─────────────────────────────────────────────────────────────────────────
// 3 · THE SHAPE — one declaration, because two copies is the same disease
// ─────────────────────────────────────────────────────────────────────────

test('GuestPapicCamera is declared once and imported by the loader', () => {
  const types = code(web('app', '[slug]', '_lib', 'types.ts'));
  const loaders = code(web('app', '[slug]', '_lib', 'loaders.ts'));
  assert.match(types, /export type GuestPapicCamera = \{/);
  assert.match(loaders, /GuestPapicCamera/, 'the loader no longer references the shared type');
  assert.doesNotMatch(
    loaders,
    /let papicGuest:\s*\|\s*\{/,
    'the loader re-declared the camera shape inline again — two copies of one ' +
      'shape is the disease this fix exists to treat',
  );
  // ✂ Since #8907 review 1 the hub draws no camera: the shape is the GATE alone. The Camera page (`/papic/guest`) reads
  // `capApplies` and `poolLow` from `fetchGuestQuota` itself, where they are drawn.
  assert.match(types, /export type GuestPapicCamera = \{ open: true \};/, 'GuestPapicCamera carries camera props again');
  // 🔒 `poolRemaining` was the third entry in that list until PRIV-1. Keeping it
  // required the couple's pot balance to be serialized into the RSC payload of a
  // PUBLIC page on every render. `types` is already comment-stripped above, so
  // the docblock explaining the removal cannot itself satisfy this check.
  assert.doesNotMatch(
    types,
    /poolRemaining/,
    'GuestPapicCamera is carrying the pot balance to a guest again — see PRIV-1',
  );
});

test('the camera mount hands the camera the real answer (the hub draws none)', () => {
  // ✂ the day template (owner-approved 8 Dec 2026, PLAN §6) took the hub's inline camera out — the Camera page is its one home.
  assert.equal(code(web('app', '[slug]', '_components', 'site-body.tsx')).indexOf('<PapicGuestCapture'), -1, 'the hub mounts a camera again — it must pass capApplies and poolLow too');
  for (const [label, src] of [
    ['the standalone guest camera', code(web('app', 'papic', 'guest', 'page.tsx'))],
  ] as const) {
    assert.match(src, /capApplies=\{/, `${label} stopped passing capApplies`);
    assert.match(src, /poolLow=\{/, `${label} stopped passing poolLow`);
  }
});
