import 'server-only';

/**
 * 🔒 FEATURING YOUR SHOTS — ASKED ONCE (owner 5 Dec 2026, approved prototype
 * `papic_share_permission_first_2026-12-05_fable.html`). The ONE reader and the ONE writer of a guest's answer to
 * "Can the hosts feature your shots on their event page?" (`papic_guest_share_choices`, append-only; the newest row is
 * the answer, none = never asked).
 *
 * Both run with the service role and are pinned to the cookie session's guest by their callers (the camera page and
 * POST /api/papic/guest-share-choice) — never a guest id from the client.
 */

import type { SupabaseClient } from '@supabase/supabase-js';

/** `true` may feature · `false` private · `null` never answered · `'unread'` the read failed (never shown as an answer). */
export type ShareChoiceRead = boolean | null | 'unread';

export async function readGuestShareChoice(admin: SupabaseClient, guestId: string): Promise<ShareChoiceRead> {
  const { data, error } = await admin
    .from('papic_guest_share_choices')
    .select('share_publicly')
    .eq('guest_id', guestId)
    .order('answered_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) {
    console.error('[supabase-error] lib/papic-share-choice.ts · papic_guest_share_choices.select', error);
    return 'unread';
  }
  return data ? data.share_publicly === true : null;
}

export type ShareChoiceWrite = { ok: true; share: boolean; takenDown: number } | { ok: false; error: string };

export async function writeGuestShareChoice(
  admin: SupabaseClient,
  input: { guestId: string; share: boolean; via: 'ask' | 'settings'; userId: string | null },
): Promise<ShareChoiceWrite> {
  const { data, error } = await admin.rpc('papic_set_guest_share_choice', {
    p_guest_id: input.guestId,
    p_share: input.share,
    p_via: input.via,
    p_user: input.userId,
  });
  if (error) {
    console.error('[supabase-error] lib/papic-share-choice.ts · rpc:papic_set_guest_share_choice', error);
    return { ok: false, error: 'save_failed' };
  }
  const r = (data ?? {}) as { status?: string; share?: boolean; taken_down?: number };
  if (r.status !== 'ok') return { ok: false, error: r.status ?? 'save_failed' };
  return { ok: true, share: r.share === true, takenDown: Number(r.taken_down) || 0 };
}
