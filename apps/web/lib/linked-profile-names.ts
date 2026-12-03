import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { askedOnce, LINKED_GUEST_MEMBERS } from '@/lib/request-once';
import { FORMAL_NAME_FIELDS, profileFormalName, type FormalName } from '@/lib/formal-name';

/**
 * linked-profile-names.ts — a guest row linked to an account wears the name on
 * that account's profile.
 *
 * ⚖ Owner 2026-09-30, on his own groom row (DECISION_LOG "A GUEST ROW LINKED TO
 * AN ACCOUNT SHOWS THE ACCOUNT PROFILE'S DETAILS"): *"my details should be fixed
 * on my account profile as well"*. The list and the card must show the SAME
 * formal name, read-only, edited only on the person's own profile.
 *
 * ── WHEN THE PROFILE WINS ──────────────────────────────────────────────────
 * Only when the profile HAS a formal name — a first AND a last name. An account
 * that has never filled its name leaves the row as the couple typed it (and
 * editable): locking a name to an empty profile would leave nobody able to fix
 * it. The person is offered the row's name on their own profile instead
 * (`lib/formal-name-from-guest-list.ts`, one tap, never silent).
 *
 * ── THE GATE (the same shape as lib/guest-account-photos.ts) ───────────────
 *  1. The membership read runs as the CALLER — RLS decides whether they may see
 *     this event's members at all. Refused or not a member → no ids → the admin
 *     client is never asked anything.
 *  2. The admin read is keyed to exactly those ids and selects the key and the
 *     five name parts. No email, no photo, no preference.
 *  3. Nothing leaves but `guest_id → { name, userId }`.
 */

export type LinkedProfileName = { name: FormalName; userId: string };

export async function accountNamesByGuest(
  supabase: SupabaseClient,
  eventId: string,
): Promise<Record<string, LinkedProfileName>> {
  // 👥 ONE READ PER RENDER: `accountPhotoRefsByGuest` (lib/guest-account-photos.ts) asks this same
  // question of the same client — `askedOnce` hands both the one answer (lib/request-once.ts).
  const { data: members, error: memberErr } = await askedOnce(supabase, LINKED_GUEST_MEMBERS, [eventId], async () =>
    supabase
      .from('event_members')
      .select('guest_id, user_id')
      .eq('event_id', eventId)
      .not('guest_id', 'is', null)
      .not('user_id', 'is', null),
  );
  if (memberErr) {
    // Degrades to the row's own name — what every screen showed before this.
    logQueryError('linked-profile-names: event_members', memberErr, { eventId }, 'graceful_degrade');
    return {};
  }
  const rows = (members ?? []) as Array<{ guest_id: string; user_id: string }>;
  if (rows.length === 0) return {};

  const { data: users, error: userErr } = await createAdminClient()
    .from('users')
    .select(`user_id, ${FORMAL_NAME_FIELDS.join(', ')}`)
    .in('user_id', [...new Set(rows.map((r) => r.user_id))])
    .not('first_name', 'is', null)
    .not('last_name', 'is', null);
  if (userErr) {
    logQueryError('linked-profile-names: users', userErr, { eventId }, 'graceful_degrade');
    return {};
  }

  const byUser = new Map<string, FormalName>();
  for (const u of (users ?? []) as unknown as Array<FormalName & { user_id: string }>) {
    const name = profileFormalName(u);
    if (name) byUser.set(u.user_id, name);
  }
  const out: Record<string, LinkedProfileName> = {};
  for (const row of rows) {
    const name = byUser.get(row.user_id);
    if (name && !out[row.guest_id]) out[row.guest_id] = { name, userId: row.user_id };
  }
  return out;
}

/**
 * 🪪 THE SAME ANSWER FOR THE PAGES A GUEST SEES (owner 2026-12-03, on his own seat at another couple's wedding:
 * *"it shouldn't be read as Fred anymore … Fred can be a nickname only, but the real name is still the profile."*).
 *
 * `accountNamesByGuest` asks the membership question AS THE CALLER, which is right for the host's guest list and is
 * empty for a guest on the Event Hub (a guest reads no `event_members`). So the Event Hub, the seat pages and Papic
 * showed the name the couple typed for a seat its own person had already linked — "Not Fred? Switch account" to the
 * account that IS that seat. This asks with the service role, scoped to ONE event the page has already resolved.
 *
 * 🔒 WHAT IT DISCLOSES: nothing a guest page did not already print. Every caller draws a NAME for a guest row it
 * already reads; the answer only swaps the couple's typing for the person's own five parts — the 2026-09-30 rule
 * that a linked row wears its profile's name. No email, no photo, no id leaves this function (the userId is kept
 * server-side for the "is this you?" test and never rendered).
 *
 * Same fall-back as its twin: a failed read degrades to the row's own name, exactly what every screen showed before.
 */
export async function linkedProfileNamesForEvent(
  admin: SupabaseClient,
  eventId: string,
): Promise<Record<string, LinkedProfileName>> {
  const { data: members, error: memberErr } = await admin
    .from('event_members')
    .select('guest_id, user_id')
    .eq('event_id', eventId)
    .not('guest_id', 'is', null)
    .not('user_id', 'is', null);
  if (memberErr) {
    logQueryError('linked-profile-names: event_members (event)', memberErr, { eventId }, 'graceful_degrade');
    return {};
  }
  const rows = (members ?? []) as Array<{ guest_id: string; user_id: string }>;
  if (rows.length === 0) return {};
  const { data: users, error: userErr } = await admin
    .from('users')
    .select(`user_id, ${FORMAL_NAME_FIELDS.join(', ')}`)
    .in('user_id', [...new Set(rows.map((r) => r.user_id))])
    .not('first_name', 'is', null)
    .not('last_name', 'is', null);
  if (userErr) {
    logQueryError('linked-profile-names: users (event)', userErr, { eventId }, 'graceful_degrade');
    return {};
  }
  const byUser = new Map<string, FormalName>();
  for (const u of (users ?? []) as unknown as Array<FormalName & { user_id: string }>) {
    const name = profileFormalName(u);
    if (name) byUser.set(u.user_id, name);
  }
  const out: Record<string, LinkedProfileName> = {};
  for (const row of rows) {
    const name = byUser.get(row.user_id);
    if (name && !out[row.guest_id]) out[row.guest_id] = { name, userId: row.user_id };
  }
  return out;
}
