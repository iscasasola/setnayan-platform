/**
 * ✍ THE SUPPLIER'S ONE LINE ON THE GUEST'S STUB — owner 2026-12-08: "add the supplier's one line under the service
 * name". One optional line per service (`supplier_scan_settings.stub_line`, migration 20271381536499), written by the
 * supplier in the same row as the service's scanner, shown under the service name on each guest's stub.
 *
 *   1 · the reader: null, empty and whitespace are no line (null); a line is trimmed and folded to one line; the
 *       stubs carry it from the SAME list read (`event_claim_stub_services`), with no second query.
 *   2 · the cap is ONE number: STUB_LINE_MAX (23 — measured: what fits on one line of the stub at 320 px) is the
 *       database CHECK too, and the field's counter.
 *   3 · the save (`saveStubLine`, the action's `set_stub_line`): over the cap is refused before anything is written;
 *       a row the caller's RLS does not admit (another shop's service) updates nothing and is refused — never "saved";
 *       the database's own refusal is said; empty saves NULL (cleared); the save is an UPDATE under the caller's own
 *       session, never the service role.
 *
 * Sabotage (recorded in the PR): make stubLineOf keep '   ' → 1 and 3 red; set STUB_LINE_MAX to 24 → 2 red; treat 0 rows as
 * saved → 3 red.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { STUB_LINE_MAX, STUB_LINE_NOT_YOURS, STUB_LINE_TOO_LONG, saveStubLine, stubLineOf, type StubLineWriter } from './supplier-scan';
import { buildClaimStubs } from './claim-stubs';
import { stripComments } from './strip-comments';

const src = (p: string) => stripComments(readFileSync(join(process.cwd(), p), 'utf8'));

test('1 · the reader: null, empty and whitespace are no line; a line is trimmed to one line; one read', () => {
  for (const none of [null, undefined, '', '   ', '\n\t ', 42]) assert.equal(stubLineOf(none), null, `${JSON.stringify(none)} is no line`);
  assert.equal(stubLineOf('  Two 4R prints in 10 min  '), 'Two 4R prints in 10 min', 'trimmed');
  assert.equal(stubLineOf('One jar\n of  ube jam'), 'One jar of ube jam', 'folded to one line');

  const svc = (key: string, stubLine: string | null | undefined) => ({
    key,
    service: 'Photo booth',
    stubLine,
    tile: null,
    shop: 'Sample Booth',
    logo: null,
    logoFrame: null,
    mode: 'once',
    window: null,
  });
  const stubs = buildClaimStubs({
    services: [svc('1', ' Slow-mo spins to keep '), svc('2', null), svc('3', ''), svc('4', '   '), svc('5', undefined)],
    numbers: [],
    clock: () => '',
  });
  assert.deepEqual(
    stubs.map((s) => s.stubLine),
    ['Slow-mo spins to keep', null, null, null, null],
    'the stub carries the trimmed line; null, empty and whitespace are null',
  );

  const reader = src('lib/guest-claim-stubs.server.ts');
  assert.match(reader, /stubLine: s\.stub_line,/, 'the line comes from the list row');
  assert.equal((reader.match(/admin\.rpc\(/g) ?? []).length, 1, 'one RPC — the line rides on event_claim_stub_services, no extra query');
  assert.equal((reader.match(/\.from\('supplier_scan_settings'\)/g) ?? []).length, 0, 'never a second read of the settings');
});

test('2 · one cap: the field, the save and the database CHECK say the same number', () => {
  assert.equal(STUB_LINE_MAX, 23, 'measured at 320 px: 23 characters of sentence text fit on one line');
  const sql = readFileSync(join(process.cwd(), '../../supabase/migrations/20271381536499_a_guest_sees_the_stubs_they_can_claim.sql'), 'utf8');
  assert.match(sql, new RegExp(`CHECK \\(stub_line IS NULL OR char_length\\(btrim\\(stub_line\\)\\) BETWEEN 1 AND ${STUB_LINE_MAX}\\)`), 'the CHECK is the same cap');
  assert.match(sql, /stub_line TEXT\n\)/, 'the guests’ list returns stub_line');
  const pick = src('app/vendor-dashboard/shop/_components/service-scanner-pick.tsx');
  assert.match(pick, /name="One line on the guest’s stub"/, 'the field says what it is');
  assert.match(pick, /maxLength=\{STUB_LINE_MAX\}[\s\S]*?\bcounts\b/, 'the house field, capped at the same number, with its live counter');
});

/** A stand-in for the caller's own session: `rows` is what its RLS lets the UPDATE touch. */
function fakeDb(answer: { rows: number; error?: { code?: string; message?: string } }) {
  const writes: { values: unknown; coverageId: number }[] = [];
  const db: StubLineWriter = {
    from: () => ({
      update: (values) => ({
        eq: (_c, coverageId) => ({
          select: async () => {
            writes.push({ values, coverageId });
            return answer.error ? { data: null, error: answer.error } : { data: Array.from({ length: answer.rows }, () => ({ coverage_id: coverageId })), error: null };
          },
        }),
      }),
    }),
  };
  return { db, writes };
}

test('3 · the save: over the cap and another shop’s service are refused; empty clears it; the database refusal is said', async () => {
  const long = fakeDb({ rows: 1 });
  const tooLong = await saveStubLine(long.db, 'u1', 7, 'x'.repeat(STUB_LINE_MAX + 1));
  assert.deepEqual(tooLong, { ok: false, error: STUB_LINE_TOO_LONG }, 'one character over the cap is refused');
  assert.equal(long.writes.length, 0, '…before anything is written');
  const atCap = fakeDb({ rows: 1 });
  assert.deepEqual(await saveStubLine(atCap.db, 'u1', 7, `  ${'x'.repeat(STUB_LINE_MAX)}  `), { ok: true, line: 'x'.repeat(STUB_LINE_MAX) }, 'the cap itself is kept, trimmed');

  const notYours = fakeDb({ rows: 0 });
  assert.deepEqual(await saveStubLine(notYours.db, 'stranger', 7, 'Not my booth'), { ok: false, error: STUB_LINE_NOT_YOURS }, 'a non-owner: the RLS touched no row — refused, never “saved”');
  const denied = fakeDb({ rows: 0, error: { code: '42501', message: 'permission denied' } });
  assert.deepEqual(await saveStubLine(denied.db, 'stranger', 7, 'Not my booth'), { ok: false, error: STUB_LINE_NOT_YOURS }, 'a refused write is refused');
  const check = fakeDb({ rows: 0, error: { code: '23514', message: 'supplier_scan_settings_stub_line_check' } });
  assert.deepEqual(await saveStubLine(check.db, 'u1', 7, 'ok'), { ok: false, error: STUB_LINE_TOO_LONG }, 'the database CHECK’s refusal is said as the cap');

  const clear = fakeDb({ rows: 1 });
  assert.deepEqual(await saveStubLine(clear.db, 'u1', 7, '   '), { ok: true, line: null }, 'empty saves NULL — the line is cleared');
  assert.deepEqual(clear.writes[0], { values: { stub_line: null, updated_by_user_id: 'u1' }, coverageId: 7 });
  assert.deepEqual(await saveStubLine(clear.db, 'u1', 0, 'x'), { ok: false, error: 'That service could not be found.' });

  const action = src('app/_actions/supplier-scan-actions.ts');
  const body = action.slice(action.indexOf('async function setServiceStubLine'), action.indexOf('async function claim('));
  assert.match(body, /const supabase = await createClient\(\);/, 'the caller’s own session — its RLS is the owner / team check');
  assert.match(body, /if \(!user\) return \{ ok: false, error: 'Please sign in again\.' \};/, 'signed out: refused');
  assert.doesNotMatch(body, /createAdminClient/, 'never the service role');
  assert.match(action, /case 'set_stub_line':\s*return \{ op: 'set_stub_line', result: await setServiceStubLine\(req\.coverageId, req\.line\) \};/);
});
