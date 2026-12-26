/** A manager voted off a shop's team is signed out, the same as one taken off by hand. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';
import { stripComments } from '@/lib/strip-comments';
import { openRemovalVote, removedByVote } from './team-vote-removal';

type Answer = { data: unknown; error: { message: string } | null };
/** Answers every read with `a`, and keeps what was asked. */
function fake(a: Answer) {
  const asked: string[] = [];
  const q: Record<string, unknown> = {
    then: (ok: (v: Answer) => unknown) => Promise.resolve(a).then(ok),
    maybeSingle: () => Promise.resolve(a),
  };
  for (const k of ['select', 'eq']) q[k] = (...v: string[]) => (asked.push([k, ...v].join(' ')), q);
  return { asked, db: { from: (t: string) => (asked.push(t), q) } as unknown as SupabaseClient };
}
const team = (...ids: string[]) => fake({ data: ids.map((user_id) => ({ user_id })), error: null });
const vote = { shopId: 'shop', userId: 'them' };
/** What the database answers once the seat, and the vote with it, is gone. */
const EMPTY = { status: null };

test('a removal that passed is seen on the team, whatever the vote answered', async () => {
  const t = team('me');
  assert.equal(await removedByVote(t.db, vote, EMPTY), true);
  assert.deepEqual(t.asked, ['vendor_team_members', 'select user_id', 'eq vendor_profile_id shop']);
  assert.equal(await removedByVote(team('me').db, vote, null), true);
  assert.equal(await removedByVote(team('me').db, vote, { status: 'executed' }), true);
});

test('nobody is signed out while still on the team, by a vote still open or refused, or on a guess', async () => {
  assert.equal(await removedByVote(team('me', 'them').db, vote, EMPTY), false);
  assert.equal(await removedByVote(team('me').db, vote, { status: 'open' }), false);
  assert.equal(await removedByVote(team('me').db, vote, { status: 'rejected' }), false);
  assert.equal(await removedByVote(team().db, vote, EMPTY), false);
  assert.equal(await removedByVote(fake({ data: null, error: { message: 'no' } }).db, vote, EMPTY), false);
});

test('only a vote to remove somebody is a removal', async () => {
  const row = (kind: string) => fake({ data: { vendor_profile_id: 'shop', target_user_id: 'them', kind }, error: null });
  assert.deepEqual(await openRemovalVote(row('remove').db, 'm'), vote);
  assert.equal(await openRemovalVote(row('demote').db, 'm'), null);
  assert.equal(await openRemovalVote(fake({ data: null, error: { message: 'no' } }).db, 'm'), null);
});

test('both doors ask: starting a vote and casting one, and the vote is read before it is cast', () => {
  const src = stripComments(readFileSync(join(process.cwd(), 'app/vendor-dashboard/team/actions.ts'), 'utf8'));
  const body = (n: string) => src.slice(src.indexOf(`async function ${n}(`)).split('\nexport async function ')[0]!;
  assert.match(body('proposeAdminMotion'), /await signOutIfRemoved\(/);
  const cast = body('voteAdminMotion');
  const read = cast.indexOf('openRemovalVote(');
  assert.ok(read > 0 && read < cast.indexOf("rpc('vendor_vote_admin_motion'"));
  assert.match(cast, /await signOutIfRemoved\(supabase, removal, row\)/);
  assert.match(body('signOutIfRemoved'), /await removedByVote\([\s\S]*return false;\s*after\(\(\) => revokeAllSessions\(removal\.userId\)/);
});
