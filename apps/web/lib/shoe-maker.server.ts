import 'server-only';
/**
 * 👟 THE SHOE MAKER — the reads (rules in ./shoe-maker.ts and ./shoe-config.ts). Owner, 21 Dec 2026: *"make ring maker
 * and other makers live"* (specs SHOE_MAKER_PLAN_2026-12-12 S3).
 *
 * Every read is HONEST, as the Cake Maker's are (`lib/cake-maker.server.ts`): a refused read is `{ status: 'unread' }`,
 * never "off" and never "on". The gate is the one maker door, `readShopMakerOpen` (lib/makers.server.ts).
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { readShopMakerOpen } from '@/lib/makers.server';
import type { Read } from '@/lib/cake-maker.server';

/** The Shoe Maker's gate — the one answer (held in the Toolkit AND on Pro or Ultra) for `shoe_tool`. */
export function readShopShoeToolOpen(admin: SupabaseClient, vendorProfileId: string, eventId: string | null = null): Promise<Read<boolean>> {
  return readShopMakerOpen(admin, vendorProfileId, 'shoe', eventId);
}

/** Is "Design shoes" offered in a chat with this shop? Open now. `unread` → show nothing new. */
export async function readShoeMakerOn(admin: SupabaseClient, vendorProfileId: string): Promise<Read<boolean>> {
  const allowed = await readShopShoeToolOpen(admin, vendorProfileId);
  if (allowed.status === 'unread') return { status: 'unread' };
  return { status: 'ok', data: allowed.status === 'ok' && allowed.data };
}
