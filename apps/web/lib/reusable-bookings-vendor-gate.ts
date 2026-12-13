import type { SupabaseClient } from '@supabase/supabase-js';
import { canManageVendor } from '@/lib/vendor-role';
import type { VendorTeamRole } from '@/lib/vendor-team';

/**
 * 🔒 WHO MAY RE-PRICE OR DECLINE A RE-BOOKING (Reusable Locked Bookings, the supplier's side).
 *
 * The acting shop is the CALLER'S OWN shop: the shop they are standing in (`fetchOwnVendorProfile`), where they hold
 * a managing role (`canManageVendor`: owner or admin). The request must name that same shop. A row the caller can
 * merely READ is not proof they run its shop: the couple who asked for the re-booking reads it too
 * (`vendor_reuse_requests_couple_read`), so the request's own `vendor_profile_id` is never taken as the actor.
 *
 * Pure over its reads, so the unit test drives it with doubles (lib/reusable-bookings-vendor-gate.test.ts).
 */
export type ReuseShopGateDeps = {
  /** The caller's active shop (`fetchOwnVendorProfile`), or null when they have none. */
  ownShopId(): Promise<string | null>;
  /** The caller's role in that shop (`resolveVendorRoleForProfile`). */
  roleIn(vendorProfileId: string): Promise<VendorTeamRole | null>;
  /** The request's shop, read with the service role so the answer does not depend on who can read the row. */
  requestShopId(requestId: string): Promise<string | null>;
};

export type ReuseShopGate = { ok: true; vendorProfileId: string } | { ok: false };

/** The caller's own shop when they manage it, else null. Used for both the actions and the inbox list. */
export async function resolveManagedOwnShop(deps: Pick<ReuseShopGateDeps, 'ownShopId' | 'roleIn'>): Promise<string | null> {
  const shop = await deps.ownShopId();
  if (!shop) return null;
  if (!canManageVendor(await deps.roleIn(shop))) return null;
  return shop;
}

export async function resolveReuseActingShop(deps: ReuseShopGateDeps, requestId: string): Promise<ReuseShopGate> {
  const shop = await resolveManagedOwnShop(deps);
  if (!shop) return { ok: false };
  const requestShop = await deps.requestShopId(requestId);
  if (!requestShop || requestShop !== shop) return { ok: false };
  return { ok: true, vendorProfileId: shop };
}

/** The production wiring: the session client for who the caller is, the service role for the request's shop. */
export function reuseShopGateDeps(session: SupabaseClient, admin: SupabaseClient, userId: string): ReuseShopGateDeps {
  return {
    async ownShopId() {
      const { fetchOwnVendorProfile } = await import('@/lib/vendor-profile');
      try {
        return (await fetchOwnVendorProfile(session, userId))?.vendor_profile_id ?? null;
      } catch {
        return null; // a refused shop read denies, never grants
      }
    },
    async roleIn(vendorProfileId) {
      const { resolveVendorRoleForProfile } = await import('@/lib/vendor-role');
      return resolveVendorRoleForProfile(session, userId, vendorProfileId);
    },
    async requestShopId(requestId) {
      const { data, error } = await admin
        .from('vendor_reuse_requests')
        .select('vendor_profile_id')
        .eq('request_id', requestId)
        .maybeSingle();
      if (error) {
        // A refused read denies (null), and says why — never a silent no.
        console.warn('[reuse-gate] request shop read failed; refusing:', requestId, error.message);
        return null;
      }
      return (data as { vendor_profile_id?: string } | null)?.vendor_profile_id ?? null;
    },
  };
}
