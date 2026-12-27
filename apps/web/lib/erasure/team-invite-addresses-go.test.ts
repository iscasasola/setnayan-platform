/**
 * An invited email address goes with the account (migration 20271407231904). A shop's row is kept as a shell when its
 * owner deletes their account, so no database cascade does this: purge.ts has to.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { purgeUserOwnedRecords, type ErasureAdminClient } from './purge';

type Invite = { id: string; vendor_profile_id: string; email: string; invited_by: string | null; answered_by: string | null };
const invite = (id: string, shop: string, email: string, over: Partial<Invite> = {}): Invite => ({ id, vendor_profile_id: shop, email, invited_by: 'someone', answered_by: null, ...over });

/** Just enough of the client: filters, updates and deletes really apply to the invites; every other table is empty. */
function makeAdmin(rows: Invite[], ownShop: string | null): { admin: ErasureAdminClient; left: () => string[] } {
  let invites = rows;
  const query = (table: string) => {
    const tests: Array<(r: Record<string, unknown>) => boolean> = [];
    let op: 'select' | 'delete' | 'update' = 'select';
    let patch: Record<string, unknown> = {};
    const run = (single: boolean) => {
      const hit = (r: Invite) => tests.every((t) => t(r as unknown as Record<string, unknown>));
      if (table === 'vendor_team_invites' && op === 'delete') invites = invites.filter((r) => !hit(r));
      if (table === 'vendor_team_invites' && op === 'update') invites = invites.map((r) => (hit(r) ? { ...r, ...patch } : r));
      if (single) return { data: table === 'vendor_profiles' && ownShop ? { vendor_profile_id: ownShop } : null, error: null };
      return { data: [], error: null };
    };
    const q: unknown = new Proxy({}, {
      get(_t, prop) {
        if (prop === 'then') return (ok: (v: unknown) => unknown) => Promise.resolve(run(false)).then(ok);
        return (...args: unknown[]) => {
          if (prop === 'delete') op = 'delete';
          if (prop === 'update') { op = 'update'; patch = args[0] as Record<string, unknown>; }
          if (prop === 'eq') tests.push((r) => r[args[0] as string] === args[1]);
          else if (prop === 'in') tests.push((r) => (args[1] as unknown[]).includes(r[args[0] as string]));
          else if (!['select', 'delete', 'update', 'insert', 'upsert', 'order', 'limit', 'maybeSingle', 'single'].includes(String(prop))) tests.push(() => false);
          return prop === 'maybeSingle' || prop === 'single' ? Promise.resolve(run(true)) : q;
        };
      },
    });
    return q;
  };
  return {
    admin: { from: query, rpc: async () => ({ data: null, error: null }) } as unknown as ErasureAdminClient,
    left: () => invites.map((r) => r.id).sort(),
  };
}

test('the invited person deletes their account: every invite to them goes, waiting or answered', async () => {
  const { admin, left } = makeAdmin([
    invite('waiting', 'shop-a', 'ana@example.test'),
    invite('answered', 'shop-b', 'ana@example.test', { answered_by: 'ana' }),
    invite('answered-under-an-old-address', 'shop-c', 'ana.old@example.test', { answered_by: 'ana' }),
    invite('somebody-else', 'shop-a', 'ben@example.test'),
  ], null);
  // The account may spell the address with capitals; an invite never does.
  await purgeUserOwnedRecords(admin, 'ana', 'ana', { originalEmail: 'Ana@Example.test', now: new Date() });
  assert.deepEqual(left(), ['somebody-else']);
});

test('the owner deletes their account and the shop closes: the addresses the shop typed go too', async () => {
  const { admin, left } = makeAdmin([
    invite('waiting', 'own-shop', 'cat@example.test', { invited_by: 'owner' }),
    invite('answered', 'own-shop', 'dan@example.test', { invited_by: 'owner', answered_by: 'dan' }),
    invite('another-shop', 'shop-z', 'cat@example.test'),
  ], 'own-shop');
  await purgeUserOwnedRecords(admin, 'owner', 'owner', { originalEmail: 'owner@example.test', now: new Date() });
  assert.deepEqual(left(), ['another-shop']);
});
