/** The door follows the database's answer, and a declined, used or withdrawn link says so. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import type { SupabaseClient } from '@supabase/supabase-js';
import { acceptEventInvitation } from './accept-host-invite';

const INVITE = { moderator_id: 'invite' };
/** `rpc` answers as given; `event_moderators` seats one row when `seats` is true, and every filter asked for is kept. */
function admin(answer: { data?: unknown; error?: { code: string; message: string } }, seats = true) {
  const asked: string[] = [];
  const q = {
    update: () => q,
    eq: (k: string) => (asked.push(k), q),
    is: (k: string) => (asked.push(k), q),
    select: async () => ({ data: seats ? [{}] : [], error: null }),
  };
  const client = {
    rpc: async () => ({ data: answer.data ?? null, error: answer.error ?? null }),
    from: () => (asked.push('wrote'), q),
  };
  return { asked, client: client as unknown as SupabaseClient };
}

test('the database’s answer is the answer', async () => {
  for (const data of ['accepted', 'already', 'withdrawn', 'spent', 'expired', 'wrong_account'] as const) {
    const a = admin({ data });
    assert.equal(await acceptEventInvitation(a.client, INVITE, 't', 'u'), data);
    assert.deepEqual(a.asked, [], 'and nothing else is written');
  }
  assert.equal(await acceptEventInvitation(admin({ data: 'something new' }).client, INVITE, 't', 'u'), 'refused');
});

test('a refused call opens nothing; only a function that is not there yet falls back to the unused link', async () => {
  const refused = admin({ error: { code: '42501', message: 'no' } });
  assert.equal(await acceptEventInvitation(refused.client, INVITE, 't', 'u'), 'refused');
  assert.deepEqual(refused.asked, []);
  const early = admin({ error: { code: 'PGRST202', message: 'not found' } });
  assert.equal(await acceptEventInvitation(early.client, INVITE, 't', 'u'), 'accepted');
  assert.deepEqual(early.asked, ['wrote', 'moderator_id', 'invitation_token', 'accepted_at', 'removed_at']);
  assert.equal(await acceptEventInvitation(admin({ error: { code: 'PGRST202', message: 'x' } }, false).client, INVITE, 't', 'u'), 'refused');
});

test('a declined, used or withdrawn link says so in plain words', () => {
  const page = readFileSync(join(process.cwd(), 'app/host/accept/[token]/page.tsx'), 'utf8');
  const missing = page.slice(page.indexOf('if (!inviteRaw) {'), page.indexOf('const invite = inviteRaw'));
  assert.match(missing, /search\.declined === '1'/, 'declining clears the token, so this is answered before the row is needed');
  assert.match(missing, /This link has been used, or it was withdrawn\./);
  assert.match(page, /invite\.removed_at \|\| search\.error === 'revoked'/);
});
