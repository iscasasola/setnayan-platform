/**
 * 🔒 Only the shop a re-booking is addressed to, acting through someone who manages it, may re-price or decline it.
 *
 * Drives `resolveReuseActingShop` with doubles of its three reads, and pins the server actions to the gate so the
 * request row's own `vendor_profile_id` is never again taken as the actor.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { VendorTeamRole } from '@/lib/vendor-team';
import { resolveManagedOwnShop, resolveReuseActingShop, type ReuseShopGateDeps } from './reusable-bookings-vendor-gate';

const SHOP_A = 'S89V-AAAAAAAAAA';
const SHOP_B = 'S89V-BBBBBBBBBB';
const REQ_FOR_A = 'req-a';

function deps(opts: { ownShop: string | null; role: VendorTeamRole | null }): ReuseShopGateDeps & { roleReads: string[] } {
  const roleReads: string[] = [];
  return {
    roleReads,
    async ownShopId() {
      return opts.ownShop;
    },
    async roleIn(shop) {
      roleReads.push(shop);
      return shop === opts.ownShop ? opts.role : null;
    },
    async requestShopId(requestId) {
      return requestId === REQ_FOR_A ? SHOP_A : null;
    },
  };
}

test('the couple who asked for the re-booking (no shop of their own) cannot act on it', async () => {
  assert.deepEqual(await resolveReuseActingShop(deps({ ownShop: null, role: null }), REQ_FOR_A), { ok: false });
});

test('a different shop cannot act on a request addressed to another shop', async () => {
  assert.deepEqual(await resolveReuseActingShop(deps({ ownShop: SHOP_B, role: 'owner' }), REQ_FOR_A), { ok: false });
});

test('a viewer or agent of the right shop cannot re-price it', async () => {
  for (const role of ['viewer', 'agent'] as const) {
    assert.deepEqual(await resolveReuseActingShop(deps({ ownShop: SHOP_A, role }), REQ_FOR_A), { ok: false }, role);
  }
});

test('an unknown request is refused', async () => {
  assert.deepEqual(await resolveReuseActingShop(deps({ ownShop: SHOP_A, role: 'owner' }), 'missing'), { ok: false });
});

test('the owner or admin of the addressed shop acts as that shop', async () => {
  for (const role of ['owner', 'admin'] as const) {
    assert.deepEqual(
      await resolveReuseActingShop(deps({ ownShop: SHOP_A, role }), REQ_FOR_A),
      { ok: true, vendorProfileId: SHOP_A },
      role,
    );
  }
});

test('the role is read for the caller’s own shop, never for the request’s shop', async () => {
  const d = deps({ ownShop: SHOP_B, role: 'owner' });
  await resolveReuseActingShop(d, REQ_FOR_A);
  assert.deepEqual(d.roleReads, [SHOP_B]);
});

test('the inbox list is scoped to a shop only its manager stands in', async () => {
  assert.equal(await resolveManagedOwnShop(deps({ ownShop: null, role: null })), null);
  assert.equal(await resolveManagedOwnShop(deps({ ownShop: SHOP_A, role: 'viewer' })), null);
  assert.equal(await resolveManagedOwnShop(deps({ ownShop: SHOP_A, role: 'admin' })), SHOP_A);
});

test('the supplier re-booking actions resolve the actor through the gate, not from the request row', () => {
  const src = readFileSync(join(process.cwd(), 'app/vendor-dashboard/proposals/reuse-actions.ts'), 'utf8');
  assert.equal(src.includes('ownedRequestVendorProfileId'), false, 'the old row-derived actor helper is gone');
  assert.equal((src.match(/actingShopForRequest\(requestId\)/g) ?? []).length, 2, 'quote and decline both use the gate');
  assert.match(src, /resolveReuseActingShop\(/);
  assert.match(src, /\.eq\('vendor_profile_id', shop\)/, 'the inbox list is scoped to the caller’s own shop');
  assert.equal(/\.select\('vendor_profile_id'\)/.test(src), false, 'no session read of the request’s shop decides the actor');
});
