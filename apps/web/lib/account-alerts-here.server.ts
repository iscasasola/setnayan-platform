import 'server-only';
import type { createAdminClient } from '@/lib/supabase/admin';

type Admin = ReturnType<typeof createAdminClient>;

/** A shop's row keeps the browser's whole subscription as JSON (`registerPushToken`). */
function addressIn(token: string): string | null {
  try {
    const endpoint = (JSON.parse(token) as { endpoint?: unknown }).endpoint;
    return typeof endpoint === 'string' ? endpoint : null;
  } catch {
    return token;
  }
}

/**
 * 🔕 The alerts these accounts get at ONE device address end (`lib/account-alerts-end.ts` sends it with the sign-out). Only
 * rows of the accounts that are leaving: another account's row for the same device stays, and so do their other devices.
 * Never throws — a sign-out is never held up by it.
 */
export async function endAccountAlertsAt(admin: Admin, address: unknown, userIds: readonly string[]): Promise<void> {
  if (typeof address !== 'string' || !address || address.length > 2048 || userIds.length === 0) return;
  try {
    const ids = [...userIds];
    const { error } = await admin.from('push_subscriptions').delete().eq('endpoint', address).in('user_id', ids);
    if (error) console.error('[supabase-error] lib/account-alerts-here.server.ts · from:push_subscriptions.delete', error);
    const { data: shops, error: readError } = await admin.from('vendor_push_tokens').select('id, token').in('user_id', ids).eq('is_active', true);
    if (readError) console.error('[supabase-error] lib/account-alerts-here.server.ts · from:vendor_push_tokens', readError);
    const here = ((shops ?? []) as { id: number; token: string }[]).filter((r) => addressIn(r.token) === address).map((r) => r.id);
    if (here.length === 0) return;
    const { error: offError } = await admin.from('vendor_push_tokens').update({ is_active: false }).in('id', here);
    if (offError) console.error('[supabase-error] lib/account-alerts-here.server.ts · from:vendor_push_tokens.update', offError);
  } catch (e) {
    console.error('[sign-out] this device’s alerts could not be ended', e instanceof Error ? e.message : 'unknown');
  }
}
