/**
 * 🕰 B5 (live walk, prod 9814061, 9 Dec 2026) — THE CREW QR SAYS WHEN IT REALLY ENDS, AND IS NEVER ISSUED DEAD.
 *
 * The database derives a crew QR's end as The Day's close on the one clock (06:00 the morning after the last day,
 * Manila; migration `…_crew_qr_ends_with_the_day.sql`, held by `tests/db/a-crew-qr-ends-with-the-day.db.test.ts`). The
 * app half, held here:
 *   · both places that draw the shop's crew QR (Hub › Crew and QR codes › Crew) say its REAL end — "ends …" ahead,
 *     "ended …" once passed — through ONE helper, `crewQrEndsWords`;
 *   · making (or replacing) a QR after The Day closed is refused by the database, and the shop is told in plain words
 *     (`CREW_QR_DAY_OVER_WORDS`) — never a dead code, never "only the owner or an admin can".
 *
 * Run: cd apps/web && npx tsx --test lib/a-crew-qr-says-when-it-ends.test.ts
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';
import { CREW_QR_DAY_OVER_WORDS, crewQrEndsWords } from './crew-pass';
import { changeCrew } from './crew-writes';
import { stripComments } from './strip-comments';

const WEB = join(import.meta.dirname, '..');

test('1 · the words: "ends" ahead, "ended" once passed — the real end, Manila time', () => {
  const end = '2026-12-12T22:00:00.000Z'; // 06:00 on 13 Dec, Manila — The Day's close after a 12 Dec event
  assert.equal(crewQrEndsWords(end, Date.parse('2026-12-12T16:30:00Z')), 'ends Dec 13, 6:00 AM', '00:30 on day+1 is ahead of the end');
  assert.equal(crewQrEndsWords(end, Date.parse(end)), 'ended Dec 13, 6:00 AM', 'a code at its end still reads as live');
  assert.equal(crewQrEndsWords(end, Date.parse('2026-12-14T00:00:00Z')), 'ended Dec 13, 6:00 AM');
  assert.equal(crewQrEndsWords(null), null);
  assert.equal(crewQrEndsWords('not a date'), null);
});

/** A client whose crew-QR write the database refuses with `message` (as PostgREST passes the RAISE through). */
function refusing(message: string): SupabaseClient {
  const answer = { data: null, error: { code: '22023', message } };
  const chain: Record<string, unknown> = {};
  for (const k of ['insert', 'update', 'delete', 'eq', 'select']) chain[k] = () => chain;
  (chain as { then: unknown }).then = (res: (v: unknown) => unknown) => Promise.resolve(answer).then(res);
  return { from: () => chain } as unknown as SupabaseClient;
}

test('2 · a QR made or replaced after The Day closed is refused in plain words — never a dead code', async () => {
  const over = "the event's day is over — a crew QR made now would let nobody in";
  assert.deepEqual(await changeCrew(refusing(over), 's', 'e', { kind: 'make' }), { ok: false, error: CREW_QR_DAY_OVER_WORDS });
  assert.deepEqual(await changeCrew(refusing(over), 's', 'e', { kind: 'replace' }), { ok: false, error: CREW_QR_DAY_OVER_WORDS });
  assert.match(CREW_QR_DAY_OVER_WORDS, /day is over/);
  // The other refusals keep their own words.
  const undated = await changeCrew(refusing('the event has no date yet — a crew pass needs a day to end on'), 's', 'e', { kind: 'make' });
  assert.deepEqual(undated, { ok: false, error: 'This event has no date yet — a crew pass needs a day to end on.' });
  const refused = await changeCrew(refusing('new row violates row-level security policy'), 's', 'e', { kind: 'make' });
  assert.equal(refused.ok, false);
  assert.notEqual((refused as { error: string }).error, CREW_QR_DAY_OVER_WORDS);
  // The database's own sentence is the one the app listens for.
  const migration = readFileSync(
    join(WEB, '..', '..', 'supabase', 'migrations', '20271382963784_crew_qr_ends_with_the_day.sql'),
    'utf8',
  );
  assert.match(migration, /RAISE EXCEPTION 'the event''s day is over — a crew QR made now would let nobody in'/);
});

test('3 · both crew QR displays say the real end through the one helper — no midnight words of their own', () => {
  for (const rel of ['app/vendor-dashboard/on-the-day/page.tsx', 'app/vendor-dashboard/invite/page.tsx']) {
    const src = stripComments(readFileSync(join(WEB, rel), 'utf8'));
    assert.match(src, /endsWords: crewQrEndsWords\((?:code|row)\.ends_at\) \?\? 'its end couldn’t be read'/, `${rel} draws its own end words`);
    assert.doesNotMatch(src, /endsWords: `ends \$\{/, `${rel} still says "ends" for a code that has ended`);
  }
});
