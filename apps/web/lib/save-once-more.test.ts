import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { saveOnceMore, type SavedRows } from './save-once-more';

const ROW: SavedRows = { data: [{ user_id: 'u' }], error: null };
const NONE: SavedRows = { data: [], error: null };
const REFUSED: SavedRows = { data: null, error: { message: 'refused' } };

async function run(answers: (SavedRows | Error)[], opts: { noRowIsFine?: boolean } = {}) {
  let tries = 0;
  const result = await saveOnceMore(async () => {
    const a = answers[tries++]!;
    if (a instanceof Error) throw a;
    return a;
  }, { ...opts, pause: async () => {} });
  return { tries, result };
}

test('a save that lands is made once', async () => {
  assert.deepEqual(await run([ROW]), { tries: 1, result: ROW });
});

test('a save that was refused, threw or found no row is tried once more, and only once', async () => {
  for (const miss of [REFUSED, NONE, new Error('network')]) {
    assert.deepEqual(await run([miss, ROW, ROW]), { tries: 2, result: ROW });
    const twice = await run([miss, miss, ROW]);
    assert.equal(twice.tries, 2);
    assert.ok(twice.result.error, 'the caller is told it did not land');
  }
});

test('where no row is a right answer, only an error is tried again', async () => {
  assert.deepEqual(await run([NONE], { noRowIsFine: true }), { tries: 1, result: NONE });
  assert.equal((await run([REFUSED, NONE], { noRowIsFine: true })).tries, 2);
});

// SABOTAGE: write the agreement at any door without saveOnceMore → RED.
test('every door that records the sign-up agreement goes through it', () => {
  const doors: [string, number][] = [
    // the third (30 Dec 2026): a plan made before its account, agreed to on the day its email is given
    ['app/signup/actions.ts', 3],
    ['lib/open-shop-account.server.ts', 1],
    ['app/auth/callback/route.ts', 1],
    ['lib/event-account-link.ts', 1],
  ];
  for (const [path, n] of doors) {
    const src = readFileSync(join(process.cwd(), path), 'utf8');
    const saves = [...src.matchAll(/terms_accepted_at: (?:new Date|terms\.)/g)];
    assert.equal(saves.length, n, path);
    for (const m of saves) {
      assert.match(src.slice(Math.max(0, m.index! - 1200), m.index), /saveOnceMore\((?:(?!\n {0,10}\);)[\s\S])*$/, path);
    }
  }
});
