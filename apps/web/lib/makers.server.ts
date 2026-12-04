import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { readShopSpecialToolOpen } from '@/lib/paid-widget-open.server';
import type { Read } from '@/lib/cake-maker.server';
import { canOpenMaker, makerOf, type MakerKey } from '@/lib/makers';

/**
 * 🛠 Is this maker open for this SHOP — the one door every maker's shop-side gate goes through (`lib/makers.ts`).
 * The shop's Toolkit hold is read (`readShopSpecialToolOpen`, the one paid-widget answer) and handed to `canOpenMaker`.
 * This read is about the shop, never the person: a Setnayan admin opens the makers from Admin › Studio › Makers, and a
 * shop — whoever runs it — buys. A refused read stays `unread`, never "open".
 */
export async function readShopMakerOpen(admin: SupabaseClient, vendorProfileId: string, key: MakerKey, eventId: string | null = null): Promise<Read<boolean>> {
  const maker = makerOf(key);
  if (!maker.tool) return { status: 'ok', data: false };
  const held = await readShopSpecialToolOpen(admin, vendorProfileId, maker.tool, eventId);
  if (held.status !== 'ok') return held;
  return { status: 'ok', data: canOpenMaker({ setnayanAdmin: false, shopHolds: held.data }, maker) };
}
