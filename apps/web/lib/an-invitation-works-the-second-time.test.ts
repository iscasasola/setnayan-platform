/** The door follows the database's answer, and a declined, used or withdrawn link says so. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import type { SupabaseClient } from '@supabase/supabase-js';
import { acceptEventInvitation } from './accept-host-invite';

const INVITE = { moderator_id: 'invite' };
/** `rpc` answers as given; any other write is kept in `asked`. */
function admin(answer: { data?: unknown; error?: { code: string; message: string } }) {
  const asked: string[] = [];
  const client = {
    rpc: async () => ({ data: answer.data ?? null, error: answer.error ?? null }),
    from: (t: string) => asked.push(t),
  };
  return { asked, client: client as unknown as SupabaseClient };
}

test('the database’s answer is the answer', async () => {
  for (const data of ['accepted', 'already', 'withdrawn', 'spent', 'expired', 'wrong_account', 'someone_else'] as const) {
    const a = admin({ data });
    assert.equal(await acceptEventInvitation(a.client, INVITE, 't', 'u'), data);
    assert.deepEqual(a.asked, [], 'and nothing else is written');
  }
  assert.equal(await acceptEventInvitation(admin({ data: 'something new' }).client, INVITE, 't', 'u'), 'refused');
});

test('a call that is refused or not there opens nothing, and nothing else is written', async () => {
  for (const code of ['42501', 'PGRST202', '42883']) {
    const a = admin({ error: { code, message: 'no' } });
    assert.equal(await acceptEventInvitation(a.client, INVITE, 't', 'u'), 'refused');
    assert.deepEqual(a.asked, [], code);
  }
});

test('a declined, used or withdrawn link says so in plain words', () => {
  const page = readFileSync(join(process.cwd(), 'app/host/accept/[token]/page.tsx'), 'utf8');
  const missing = page.slice(page.indexOf('if (!inviteRaw) {'), page.indexOf('const invite = inviteRaw'));
  assert.match(missing, /search\.declined === '1'/, 'declining clears the token, so this is answered before the row is needed');
  assert.match(missing, /This link has been used, or it was withdrawn\./);
  assert.match(page, /invite\.removed_at \|\| search\.error === 'revoked'/);
});
