import 'server-only';
import { cookies } from 'next/headers';
import { ACCOUNTS_LIST_COOKIE, decodeParkedList, encodeParkedList, isUid } from '@/lib/account-jars';
import { createAdminClient } from '@/lib/supabase/admin';

type Admin = ReturnType<typeof createAdminClient>;
type BrowserAddress = { kind: 'web'; endpoint: string; p256dh: string; auth: string };
export type DeviceAddress = BrowserAddress | { kind: 'apns'; endpoint: string };
type On = { admin?: Admin; parked?: string[] | null };

/**
 * 📱 A DEVICE'S ALERTS GO TO THE PEOPLE WHO ARE ON IT (27 Dec 2026). `push_subscriptions` keeps one row per device
 * address, and the database lets nobody overwrite another account's row — so on a device whose last person never signed
 * out, the next one could not turn alerts on and the last one's went on arriving.
 *
 * Only the two saves call this, for exactly the address being saved. The proof that the device is in hand is the address
 * itself: a browser's WHOLE subscription (address and both keys) must equal the stored one; an iPhone's token is the
 * address. Anything else matches no row and changes nothing. The caller learns nothing about another account, and no line
 * in the log names one.
 */
const failed = (what: string, error: { code?: string } | null) => {
  if (error) console.error(`[supabase-error] lib/device-alerts-move.server.ts · from:${what}`, error.code);
};

/** The accounts parked on this device, or null when its cookie does not read back whole: then nobody is known to be gone. */
export function parkedHere(cookie: string | undefined): string[] | null {
  if (!cookie) return [];
  const list = decodeParkedList(cookie);
  return encodeParkedList(list) === cookie ? list.map((a) => a.uid) : null;
}

const notOf = (ids: readonly string[]) => `(${ids.join(',')})`;

/** Personal alerts at this address end for every account but `keep`. */
async function freeAddress(admin: Admin, address: DeviceAddress, keep: readonly string[]): Promise<void> {
  let rows = admin.from('push_subscriptions').delete().eq('endpoint', address.endpoint).eq('kind', address.kind).not('user_id', 'in', notOf(keep));
  if (address.kind === 'web') rows = rows.eq('p256dh', address.p256dh).eq('auth', address.auth);
  failed('push_subscriptions.delete', (await rows).error);
}

/** A shop's row keeps the browser's whole subscription as JSON. */
function browserAddressIn(token: string): BrowserAddress | null {
  try {
    const t = JSON.parse(token) as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
    const { endpoint } = t;
    const { p256dh, auth } = t.keys ?? {};
    return typeof endpoint === 'string' && endpoint && typeof p256dh === 'string' && p256dh && typeof auth === 'string' && auth ? { kind: 'web', endpoint, p256dh, auth } : null;
  } catch {
    return null;
  }
}

/** Shops' alerts at this browser end for accounts not here. Every shop of an account that is here stays, and so does a row
 *  that never said whose device it is. */
async function endShopsOfThoseGone(admin: Admin, a: BrowserAddress, here: readonly string[]): Promise<void> {
  const like = `%${a.endpoint.replace(/[\\%_]/g, '\\$&')}%`;
  const { data, error } = await admin.from('vendor_push_tokens').select('id, token').like('token', like).eq('is_active', true).not('user_id', 'in', notOf(here));
  failed('vendor_push_tokens', error);
  const gone = ((data ?? []) as { id: number; token: string }[]).filter(({ token }) => {
    const b = browserAddressIn(token);
    return b?.endpoint === a.endpoint && b.p256dh === a.p256dh && b.auth === a.auth;
  });
  if (gone.length > 0) failed('vendor_push_tokens.update', (await admin.from('vendor_push_tokens').update({ is_active: false }).in('id', gone.map((r) => r.id))).error);
}

/** Before a person's save is asked again: the address is theirs alone (the newest one who turned alerts on has them). */
export async function freeAddressFor(address: DeviceAddress, userId: string, on: On = {}): Promise<void> {
  if (!isUid(userId)) return;
  await freeAddress(on.admin ?? createAdminClient(), address, [userId]);
}

/** After a save by `userId` (a person's, or a shop's): what accounts no longer on this device still had here ends. */
export async function endAlertsOfThoseGone(saved: DeviceAddress | string, userId: string, on: On = {}): Promise<void> {
  const address = typeof saved === 'string' ? browserAddressIn(saved) : saved;
  if (address?.kind !== 'web') return;
  try {
    const parked = on.parked === undefined ? parkedHere((await cookies()).get(ACCOUNTS_LIST_COOKIE)?.value) : on.parked;
    const here = [userId, ...(parked ?? [])];
    if (!parked || !here.every(isUid)) return;
    const admin = on.admin ?? createAdminClient();
    if (typeof saved === 'string') await freeAddress(admin, address, here);
    await endShopsOfThoseGone(admin, address, here);
  } catch {
    /* the save itself went through; the next one asks again */
  }
}
