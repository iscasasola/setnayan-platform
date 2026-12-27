/**
 * entourage-write.ts — the Wedding March's shared read and write.
 *
 * ⚠ NO `import 'server-only'`, DELIBERATELY. It would be true — this file
 * builds a Supabase server client and nothing else may — but it is not
 * importable from `tsx --test`, and tests reach the two action files that
 * import it (the walking-order panel that first needed this was retired on
 * 2026-10-06; adding the import now is its own change, with its own run of the
 * suite). `lib/capture-credit-pure.ts` records the same trade in the other
 * direction. The boundary is held by construction instead: the
 * only importers are the two `'use server'` action files, and this module's
 * exports take a Supabase client, which no client component can produce.
 *
 * ⛔ NOT A `'use server'` FILE, AND THAT IS THE POINT. Every exported function
 * in a `'use server'` module becomes a callable HTTP endpoint. These helpers
 * take a Supabase client and a list of lines — arguments no endpoint could
 * accept and nobody outside this server should be handing us. They live here
 * so `entourage-order-actions.ts` and `march-actions.ts` can share them while
 * the action surface stays exactly the moves a couple can make.
 *
 * ── ONE ROUND TRIP, NOT FIFTY (owner 2026-09-23: "feels laggy") ────────────
 * The order write used to be one `UPDATE` per person, awaited in a loop. The
 * group is rewritten whole on every move by design — so for this couple's
 * Principal Sponsors that was 50 sequential round trips from a Vercel lambda
 * to Supabase Singapore for one tap of Move ↑. Measured in production on
 * 2026-09-23: `POST …/guests 303` at 05:51:33, the page's GETs at 05:51:36-37.
 *
 * 🔑 THE ROW COUNT WAS NEVER THE PROBLEM — THE ROUND TRIPS WERE. What is
 * written is unchanged (the whole group, 0..n-1, both halves of a pair sharing
 * a number). Only the number of times we ask changed.
 *
 * ⛔ TOUCHES NO CHAIR. The walk (`march_walks.walk_no`) is the line in the
 * aisle; `event_seat_assignments` + `seating_priority` are the chair.
 *
 * 🚶 THE MARCH IS ITS OWN TABLE (owner 2026-10-01, DECISION_LOG "THE WEDDING
 * MARCH IS ITS OWN ENTITY"). Every write here goes to `march_walks` through
 * its SQL functions and touches no guest row.
 */

import { revalidatePath } from 'next/cache';
import { readWhole } from '@/lib/read-whole';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import {
  MARCH_GUEST_FIELDS,
  MARCH_GROUP_KEYS,
  isOwnMarchGroup,
  marchSectionLines,
  marchOrderKeys,
  type EntourageGuestRow,
  type EntourageRow,
} from '@/lib/entourage';
import type { MarchResult } from '@/lib/march-result';
import { logQueryError } from '@/lib/supabase/error-detect';

export type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export const MARCH_READ_FAILED =
  'The Wedding March could not be read just now, so nothing was changed.';
export const MARCH_WRITE_FAILED =
  'The Wedding March could not be saved just now, so nothing was changed.';
export const MARCH_STALE =
  'This list moved while you were arranging it — reload and try again.';

/** Tell the invitation and the dashboard that the processional moved. */
export async function revalidateMarch(eventId: string): Promise<void> {
  revalidatePath(`/dashboard/${eventId}/guests`);
  revalidatePath('/[slug]', 'layout');
}

/** Read one group's lines fresh — never trust what the client thinks it saw. */
export async function readMarchLines(
  eventId: string,
  groupKey: string,
): Promise<
  | { ok: true; supabase: SupabaseServerClient; lines: EntourageRow[] }
  | { ok: false; reason: string }
> {
  // 🚶 The march's own sections too (the couple's sides, owner 2026-10-06) — every key `entourageLines` knows — and 🏷 the
  // couple's own groups (owner 2026-10-29), whose walkers `marchSectionLines` reads off their walk rows.
  if (!MARCH_GROUP_KEYS.includes(groupKey) && !isOwnMarchGroup(groupKey)) {
    return { ok: false, reason: 'That part of the entourage does not exist.' };
  }
  const supabase = await createClient();
  const [{ data, error }, tray] = await Promise.all([
    readWhole(() => supabase.from('guests').select(MARCH_GUEST_FIELDS, { count: 'exact' }).eq('event_id', eventId).is('deleted_at', null).order('guest_id')),
    readNotWalking(supabase, eventId),
  ]);
  // 🚶 Unread "Not walking" is NOT "nobody is out": a move against a march that
  // might hold people who do not walk is refused, never guessed.
  if (error || !tray) return { ok: false, reason: MARCH_READ_FAILED };
  return {
    ok: true,
    supabase,
    lines: marchSectionLines(walkersOf((data ?? []) as EntourageGuestRow[], tray), groupKey),
  };
}

/**
 * 🚶 THE SECTION ORDER'S FRESH READ — `full`: every march section in the saved order (the couple's own groups in their
 * place, `marchOrderKeys`); `visible`: the ones a section move steps over — the printed groups with someone walking in
 * them (read as the march reads them, `marchSectionLines`, so a section emptied into an own group is not a step) and every own
 * group, even empty. Shared by `moveEntourageSection` (march-actions.ts) and the own-group writes
 * (guests/march-group-step.ts) — one read, so the maker's prediction and the server's step can never disagree.
 */
export async function readAllGroups(
  eventId: string,
): Promise<{ ok: true; full: string[]; visible: Set<string>; own: string[] } | { ok: false; reason: string }> {
  const admin = createAdminClient();
  const [{ data: ev, error: evErr }, { data: rows, error: rowsErr }, { data: groups, error: groupsErr }] = await Promise.all([
    admin.from('events').select('entourage_section_order').eq('event_id', eventId).maybeSingle(),
    readWhole(() => admin.from('guests').select(MARCH_GUEST_FIELDS, { count: 'exact' }).eq('event_id', eventId).is('deleted_at', null).order('guest_id')),
    admin.from('march_groups').select('group_key').eq('event_id', eventId),
  ]);
  if (evErr || rowsErr || groupsErr || !ev) return { ok: false, reason: MARCH_READ_FAILED };

  const saved = (ev as { entourage_section_order: string[] | null }).entourage_section_order;
  const all = (rows ?? []) as EntourageGuestRow[];
  const own = ((groups ?? []) as Array<{ group_key: string }>).map((g) => g.group_key);
  const full = marchOrderKeys(saved, own);
  return {
    ok: true,
    full,
    own,
    visible: new Set(full.filter((k) => isOwnMarchGroup(k) || marchSectionLines(all, k).length > 0)),
  };
}

/** The section order, written whole (the admin client — the column has no session UPDATE grant), its rows counted. */
export async function writeSectionOrder(eventId: string, order: string[] | null): Promise<MarchResult> {
  const admin = createAdminClient();
  // A zero-row UPDATE returns no error — count the rows, or "saved" is a guess.
  const { data, error } = await admin
    .from('events')
    .update({ entourage_section_order: order })
    .eq('event_id', eventId)
    .select('event_id');
  if (error || !data || data.length === 0) {
    return { ok: false, reason: 'The new section order was not saved — nothing was changed.' };
  }
  await revalidateMarch(eventId);
  return { ok: true, written: data.length };
}

/**
 * 🚶 The "Not walking" tray (owner 2026-10-06, `march_not_walking`): the guest
 * ids that do not walk, or null when the read failed (never an empty set — an
 * unread tray would put everyone back in the march).
 */
export async function readNotWalking(
  supabase: { from: SupabaseServerClient['from'] },
  eventId: string,
): Promise<Set<string> | null> {
  const { data, error } = await supabase.from('march_not_walking').select('guest_id').eq('event_id', eventId);
  if (error) {
    // Recorded, then refused by the caller in words (MARCH_READ_FAILED) — never read as "nobody".
    logQueryError('readNotWalking', error, { event_id: eventId }, 'graceful_degrade');
    return null;
  }
  return new Set(((data ?? []) as Array<{ guest_id: string }>).map((r) => r.guest_id));
}

/** The rows that walk — the WALKING ORDER's read; a print never filters (their role still prints). */
export function walkersOf<T extends { guest_id?: string | null }>(rows: readonly T[], out: ReadonlySet<string>): T[] {
  return out.size === 0 ? [...rows] : rows.filter((r) => !r.guest_id || !out.has(r.guest_id));
}

/**
 * Write a whole group's line order in ONE call — each person sent with their
 * line's index (0..n-1, both people of a walk sharing it).
 *
 * `set_entourage_order` turns that into walk numbers: the section's own walks
 * get their numbers back in the new order (reorder = renumber), a line with no
 * walk yet gets a fresh one, and no other section's walk moves.
 */
export async function writeLineOrder(
  supabase: SupabaseServerClient,
  eventId: string,
  lines: readonly EntourageRow[],
): Promise<MarchResult> {
  const ids: string[] = [];
  const orders: number[] = [];
  for (const [index, line] of lines.entries()) {
    for (const half of line) {
      if (!half?.id) continue;
      ids.push(half.id);
      orders.push(index);
    }
  }
  if (ids.length === 0) return { ok: true, written: 0 };

  const { data, error } = await supabase.rpc('set_entourage_order', {
    p_event_id: eventId,
    p_guest_ids: ids,
    p_orders: orders,
  });
  if (error) return { ok: false, reason: MARCH_WRITE_FAILED };
  // 🔑 A zero-row UPDATE is success-shaped — count the rows RLS let through,
  // or "saved" is a guess.
  const written = typeof data === 'number' ? data : 0;
  if (written === 0) return { ok: false, reason: MARCH_WRITE_FAILED };
  return { ok: true, written };
}

/**
 * Give every line a walk at the place it already appears, when any of them has
 * none (an entourage member added since the march was last arranged).
 *
 * A join or a swap moves a person into a WALK; somebody with no walk has none
 * to offer, and the SQL refuses rather than guess one. Pinning writes the order
 * the couple is LOOKING at, so it changes nothing on screen.
 */
export async function pinLineOrder(
  supabase: SupabaseServerClient,
  eventId: string,
  lines: readonly EntourageRow[],
): Promise<MarchResult> {
  const unplaced = lines.some((ln) => ln.every((h) => !h || typeof h.walk !== 'number'));
  if (!unplaced) return { ok: true, written: 0 };
  return writeLineOrder(supabase, eventId, lines);
}
