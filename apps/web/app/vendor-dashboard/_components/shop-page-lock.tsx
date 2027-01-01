import type { ReactNode } from 'react';
import { getCurrentUser } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { dutyMay, type VendorCapability } from '@/lib/vendor-duties';
import { resolveVendorStanding } from '@/lib/vendor-role';
import { RoleLock } from './role-lock';

/**
 * 🔒 THE SHOP'S OWN PAGES — its details, cards, photos, page, songs and menu — for a teammate whose role reads (a Helper,
 * Event Crew). Their bottom bar has no door to them; an old link or a typed address reads who opens it, in place of fields
 * and buttons that refuse. An Account or Branch Manager keeps what these pages give them today.
 *
 * Null = draw the page. So does a role that could not be read: every save asks for itself. The role is the layout's own
 * read (`resolveVendorStanding`, one per request).
 */
export async function shopPageLock(title: string, capability: VendorCapability = 'shop_page'): Promise<ReactNode | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  const standing = await resolveVendorStanding(await createClient(), user.id).catch(() => null);
  if (!standing || standing.role !== 'viewer' || dutyMay(standing.duty, capability)) return null;
  return (
    <section className="mx-auto w-full max-w-xl px-4 pb-32 pt-6 sm:px-6" data-role-locked-page={capability}>
      <h1 className="sn-h1">{title}</h1>
      <RoleLock duty={standing.duty} capability={capability} className="mt-4" />
    </section>
  );
}
