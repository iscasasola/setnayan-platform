'use server';

import { redirect } from 'next/navigation';
import { bulkAssignableRolesFor } from '@/lib/bulk-role-vocabulary';
import { revalidatePath } from 'next/cache';
import { everyCopyIsNowStale } from '@/lib/a-withdrawal-reaches-every-copy.server';
import { createClient } from '@/lib/supabase/server';
import { makeGuestGroupOnce } from '@/lib/guest-group-made-once';
import { clashWords, groupNameClash } from '@/lib/group-name-clash';
import { carrySideToTheirPlusOnes, seatNumbersFollowTheRows } from '@/lib/extra-seats-sync';
import { seatReleaseRefusal } from '@/lib/extra-seats';
import { logQueryError } from '@/lib/supabase/error-detect';
import { resolveRoleSetForEvent } from '@/lib/event-type-profile';
import { applyReconcileForEvent } from '@/lib/seating-reconcile';
import {
  GUEST_GROUP_TEAM_SIDES,
  REQUEST_ENTRY_SOURCE,
  SINGLETON_GUEST_ROLES,
  singletonRoleDuplicateMessage,
  singletonRoleFromIndexError,
  type GuestGroupTeamSide,
  type GuestRole,
  type GuestSide,
} from '@/lib/guests';
import type { ReleasedSeat } from '@/lib/guest-optimistic';
import { refuseLimitedHelper, limitedHelperRefusal } from '@/lib/host-gate';
import { placedByCouple } from '@/lib/seat-why';
import { lockedSeatGuests } from '@/lib/seat-lock.server';
import { letInFirstWords } from '@/lib/let-in-first';
import { whoStillAsks } from '@/lib/let-in-first.server';

// Side enum values — owner directive 2026-05-23 added bulk Side
// assignment to the SelectionBar. Mirrors the existing per-guest side
// picker (GuestSide = 'bride' | 'groom' | 'both').
const SIDE_VALUES: GuestSide[] = ['bride', 'groom', 'both'];

// Iteration 0053 P4 Unit 5: the bulk-assignable role set is per event type,
// and comes from `lib/bulk-role-vocabulary.ts` — THE SAME export the picker
// renders from.
//
// 🪤 THIS COMMENT USED TO DESCRIBE THE BUG AS A FEATURE. It said the wedding
// list was kept "BYTE-IDENTICAL ... includes bride/groom but NOT the 4
// VIP-family roles; we preserve that exactly rather than widen it" — so the
// divergence from the picker was known, written down, and deliberately
// preserved. What it never said is that the picker OFFERS those four, which
// made "Bride's Parents" selectable and un-appliable (reported 2026-09-14).
// A quirk you can describe is still a defect if a host can hit it.

function clean(value: FormDataEntryValue | null): string {
  return value ? String(value).trim() : '';
}

function parseGuestIds(formData: FormData): string[] {
  // Hidden inputs from the client component come through as repeated
  // entries with name="guest_ids[]". We also accept a single
  // comma-separated "guest_ids" field as a fallback.
  const collected = new Set<string>();
  for (const entry of formData.getAll('guest_ids[]')) {
    const v = String(entry).trim();
    if (v) collected.add(v);
  }
  const fallback = clean(formData.get('guest_ids'));
  if (fallback) {
    for (const v of fallback.split(',')) {
      const t = v.trim();
      if (t) collected.add(t);
    }
  }
  return Array.from(collected);
}

/** Who was left out, by id: the list prints the names it holds itself, never the address bar's text. */
function leftOutParam(asking: readonly { id: string }[]): Record<string, string> {
  return asking.length > 0 ? { left_out: asking.map((a) => a.id).slice(0, 50).join(',') } : {};
}

function backToList(eventId: string, params: Record<string, string>): string {
  const q = new URLSearchParams(params);
  return `/dashboard/${eventId}/guests?${q.toString()}`;
}

// -----------------------------------------------------------------------
// `bulkAssignGuestRole` + `bulkAddGuestsToGroup` DELETED (2026-09-03).
//
// Both were folded into `bulkApplyRoleAndGroup` below on the owner's directive
// (2026-05-23 PM, verbatim): "apply and add button should be 1 only and at the
// last, Apply". That one action reads `role`, `group_id` AND `side` off the same
// FormData and no-ops on whichever is blank, so the two single-purpose halves
// have been callerless ever since — the live toolbar (the bulk bar in
// `_components/guests-screen.tsx`) binds only the combined one.
//
// Do not re-split them. One Apply button is the decision, not an accident.
// -----------------------------------------------------------------------

// -----------------------------------------------------------------------
// Combined bulk apply — single Apply button on the toolbar (owner
// directive 2026-05-23 PM: "apply and add button should be 1 only and
// at the last, Apply").
//
// Reads `role` AND `group_id` from the same FormData. Each is optional;
// the action no-ops on whichever is empty and applies the other. The
// host's UI gives one Apply button, the server does the right thing
// per which selects were touched.
// -----------------------------------------------------------------------

/**
 * SET TABLE ▾ for the ticked rows (owner 2026-09-30, the Fable rows' bulk bar:
 * "Invite selected · Set group ▾ · Set table ▾ · ⋯"). One table for every
 * ticked guest, or `null` for "No table".
 *
 * Only guests who can sit are moved: a guest who is not coming, passed away,
 * or whose seat is locked is left alone (and counted as skipped, never as seated);
 * one who still asks to join is left alone too, and handed back to be named. A
 * guest already at that table keeps their chair; a move keeps none (the seat
 * plan places them at the new table). The table must be THIS event's — RLS on
 * the seat row scopes the event, not the table (`restoreGuestRsvpAndSeat`).
 */
async function setTableForGuests(
  supabase: Awaited<ReturnType<typeof createClient>>,
  eventId: string,
  guestIds: string[],
  tableId: string | null,
): Promise<{ ok: true; moved: number; skipped: number; asking: { id: string }[] } | { ok: false; error: string }> {
  const ids = [...new Set(guestIds)].slice(0, 1000);
  if (tableId) {
    const { data: table } = await supabase.from('event_tables').select('event_id').eq('table_id', tableId).maybeSingle();
    if (!table || table.event_id !== eventId) return { ok: false, error: 'That table isn’t part of this event.' };
  }
  const { data: rows, error: readErr } = await supabase
    .from('guests')
    .select('guest_id, rsvp_status, passed_away, entry_source')
    .eq('event_id', eventId)
    .in('guest_id', ids)
    .is('deleted_at', null);
  if (readErr) return { ok: false, error: 'Couldn’t read those guests — nothing was moved.' };
  // 🔒 #17: a guest whose seat is locked is left alone too (counted as skipped) — Set table ▾ never moves a locked seat.
  let pinned: Set<string>;
  try {
    pinned = new Set(await lockedSeatGuests(supabase, eventId, ids));
  } catch {
    return { ok: false, error: 'Couldn’t read those guests — nothing was moved.' };
  }
  const canSit = (rows ?? [])
    .filter((r) => r.rsvp_status !== 'declined' && r.passed_away !== true && r.entry_source !== REQUEST_ENTRY_SOURCE && !pinned.has(r.guest_id as string))
    .map((r) => r.guest_id as string);
  const asking = (rows ?? []).filter((r) => r.entry_source === REQUEST_ENTRY_SOURCE).map((r) => ({ id: r.guest_id as string }));
  const skipped = ids.length - canSit.length - asking.length;
  if (canSit.length === 0) return { ok: true, moved: 0, skipped, asking };

  if (!tableId) {
    const { error } = await supabase.from('event_seat_assignments').delete().eq('event_id', eventId).in('guest_id', canSit);
    if (error) return { ok: false, error: 'The tables could not be cleared just now. Please try again.' };
    return { ok: true, moved: canSit.length, skipped, asking };
  }
  const { data: already } = await supabase
    .from('event_seat_assignments')
    .select('guest_id')
    .eq('event_id', eventId)
    .eq('table_id', tableId)
    .in('guest_id', canSit);
  const there = new Set((already ?? []).map((r) => r.guest_id as string));
  const move = canSit.filter((id) => !there.has(id));
  if (move.length > 0) {
    const { error } = await supabase
      .from('event_seat_assignments')
      .upsert(
        move.map((guest_id) => ({ event_id: eventId, guest_id, table_id: tableId, seat_number: null, ...placedByCouple() })),
        { onConflict: 'event_id,guest_id' },
      );
    if (error) return { ok: false, error: 'The table could not be set just now. Please try again.' };
  }
  return { ok: true, moved: canSit.length, skipped, asking };
}

export async function bulkApplyRoleAndGroup(
  eventId: string,
  formData: FormData,
): Promise<void> {
  await refuseLimitedHelper(eventId, 'guest_list');
  const rawRole = clean(formData.get('role'));
  const rawGroupId = clean(formData.get('group_id'));
  const rawSide = clean(formData.get('side'));
  // Set table ▾ (owner 2026-09-30, the Fable rows' bulk bar): a table id, or
  // `none` for "No table". Rides this one action (+0 server actions).
  const rawTable = clean(formData.get('table'));
  const askedIds = parseGuestIds(formData);

  if (askedIds.length === 0) {
    redirect(backToList(eventId, { error: 'no_selection' }));
  }
  if (rawTable) {
    const supabase = await createClient();
    const res = await setTableForGuests(supabase, eventId, askedIds, rawTable === 'none' ? null : rawTable);
    if (!res.ok) redirect(backToList(eventId, { error: encodeURIComponent(res.error) }));
    revalidatePath(`/dashboard/${eventId}/guests`);
    revalidatePath(`/dashboard/${eventId}/seating`);
    redirect(backToList(eventId, { bulk_seated: String(res.moved), ...(res.skipped > 0 ? { bulk_unseatable: String(res.skipped) } : {}), ...leftOutParam(res.asking) }));
  }
  if (!rawRole && !rawGroupId && !rawSide) {
    // Nothing to do — Apply was clicked with all three selects on
    // placeholder. Silent return rather than red-error since the host
    // might've meant to back out.
    redirect(backToList(eventId, {}));
  }

  const supabase = await createClient();
  // One who still asks to join never stops the others: they are left as they are, and the list names them.
  const picked = await whoStillAsks(supabase, eventId, askedIds);
  if (!picked.ok) redirect(backToList(eventId, { error: encodeURIComponent(picked.error) }));
  if (picked.may.length === 0) redirect(backToList(eventId, { error: encodeURIComponent(letInFirstWords(askedIds.length)) }));
  const guestIds = picked.may;
  let didRole = false;
  let didGroup = false;
  let didSide = false;

  // ---- Role half ----
  if (rawRole) {
    const role = rawRole as GuestRole;
    const roleSet = await resolveRoleSetForEvent(eventId);
    // Validate against EXACTLY what the picker offered — one derived list, not
    // a second hand-typed one. The previous literal rejected the four
    // VIP-family roles the picker shows (bride_parents / groom_parents /
    // bride_immediate_family / groom_immediate_family), so a host could pick
    // "Bride's Parents" and be bounced on Apply; it also ALLOWED bride/groom,
    // which the picker deliberately never offers. Both halves are fixed by
    // reading the same export.
    const allowedRoles = bulkAssignableRolesFor(roleSet.key);
    if (!allowedRoles.includes(role)) {
      redirect(backToList(eventId, { error: 'invalid_role' }));
    }
    if (SINGLETON_GUEST_ROLES.includes(role) && guestIds.length > 1) {
      const label = role === 'bride' ? 'Bride' : 'Groom';
      redirect(
        backToList(eventId, {
          error: encodeURIComponent(
            `Only one ${label} per event — pick a single guest for this role.`,
          ),
        }),
      );
    }
    const { error } = await supabase
      .from('guests')
      .update({ role, updated_at: new Date().toISOString() })
      .eq('event_id', eventId)
      .in('guest_id', guestIds);
    if (error) {
      const dupRole =
        (error as { code?: string }).code === '23505'
          ? singletonRoleFromIndexError(error.message)
          : null;
      const friendly = dupRole
        ? singletonRoleDuplicateMessage(dupRole)
        : error.message;
      redirect(backToList(eventId, { error: encodeURIComponent(friendly) }));
    }
    didRole = true;
  }

  // ---- Side half (owner directive 2026-05-23) ----
  if (rawSide) {
    const side = rawSide as GuestSide;
    if (!SIDE_VALUES.includes(side)) {
      redirect(backToList(eventId, { error: 'invalid_side' }));
    }
    const { error } = await supabase
      .from('guests')
      .update({ side, updated_at: new Date().toISOString() })
      .eq('event_id', eventId)
      .in('guest_id', guestIds);
    if (error) {
      redirect(backToList(eventId, { error: encodeURIComponent(error.message) }));
    }
    // 🤝 Their +1s take the same side (lib/extra-seats-sync.ts `carrySideToTheirPlusOnes`).
    const carried = await carrySideToTheirPlusOnes(supabase, eventId, guestIds, side);
    if (!carried.ok) {
      redirect(backToList(eventId, { error: encodeURIComponent(carried.error) }));
    }
    didSide = true;
  }

  // ---- Group half ----
  if (rawGroupId) {
    const { data: groupRow, error: groupErr } = await supabase
      .from('guest_groups')
      .select('event_id')
      .eq('group_id', rawGroupId)
      .maybeSingle();
    if (groupErr || !groupRow || groupRow.event_id !== eventId) {
      redirect(backToList(eventId, { error: 'invalid_group' }));
    }
    const rows = guestIds.map((guest_id) => ({
      group_id: rawGroupId,
      guest_id,
    }));
    const { error } = await supabase
      .from('guest_group_memberships')
      .upsert(rows, { onConflict: 'group_id,guest_id', ignoreDuplicates: true });
    if (error) {
      redirect(
        backToList(eventId, { error: encodeURIComponent(error.message) }),
      );
    }
    didGroup = true;
  }

  // Smart seat-plan Phase 5: re-place the changed guests when role or group moved
  // (a side-only change doesn't affect the seating tier, so it's skipped).
  if (didRole || didGroup) {
    await applyReconcileForEvent(supabase, eventId, { reseatGuestIds: guestIds });
  }

  revalidatePath(`/dashboard/${eventId}/guests`);
  redirect(
    backToList(eventId, {
      ...(didRole ? { bulk_assigned: String(guestIds.length) } : {}),
      ...(didGroup ? { bulk_grouped: String(guestIds.length) } : {}),
      ...(didSide ? { bulk_sided: String(guestIds.length) } : {}),
      ...leftOutParam(picked.asking),
    }),
  );
}

// -----------------------------------------------------------------------
// Create group · also accepts an optional preselected list of guest_ids
// to add at creation time (the multi-select bar "Add to NEW group…" path).
// -----------------------------------------------------------------------

export async function createGuestGroup(
  eventId: string,
  formData: FormData,
): Promise<void> {
  await refuseLimitedHelper(eventId, 'guest_list');
  const label = clean(formData.get('label'));
  const teamSideRaw = clean(formData.get('team_side')) || 'both';
  const teamSide = (
    GUEST_GROUP_TEAM_SIDES.includes(teamSideRaw as GuestGroupTeamSide)
      ? teamSideRaw
      : 'both'
  ) as GuestGroupTeamSide;
  const askedIds = parseGuestIds(formData);

  if (!label || label.length > 64) {
    redirect(backToList(eventId, { error: 'invalid_group_label' }));
  }

  const supabase = await createClient();
  // One who still asks to join never stops the others: they are left as they are, and the list names them.
  const picked = await whoStillAsks(supabase, eventId, askedIds);
  if (!picked.ok) redirect(backToList(eventId, { error: encodeURIComponent(picked.error) }));
  const guestIds = picked.may;
  // 👥 One name, one group (2026-10-21): a name already in this side's list IS that group — the preselected guests join
  // it instead of a twin being made (`makeGuestGroupOnce`, the one place an own group is written).
  const made = await makeGuestGroupOnce(supabase, eventId, label, teamSide);
  if (!made.ok) {
    // 23505 from the case-insensitive unique index — friendlier copy
    // than the raw constraint name.
    const friendly = made.code === '23505' ? 'A group with that name already exists for this event.' : made.error;
    redirect(backToList(eventId, { error: encodeURIComponent(friendly) }));
  }
  const inserted = made.group;

  // Auto-attach any preselected guests so a single submit covers both
  // "new group" + "add these guests to it".
  if (guestIds.length > 0) {
    const rows = guestIds.map((guest_id) => ({
      group_id: inserted.group_id,
      guest_id,
    }));
    await supabase
      .from('guest_group_memberships')
      .upsert(rows, { onConflict: 'group_id,guest_id', ignoreDuplicates: true });
  }

  revalidatePath(`/dashboard/${eventId}/guests`);
  redirect(
    backToList(eventId, {
      group: inserted.group_id,
      group_created: '1',
      ...leftOutParam(picked.asking),
    }),
  );
}

// -----------------------------------------------------------------------
// Edit / delete group · admin actions reachable from the sidebar kebab.
// -----------------------------------------------------------------------

export async function updateGuestGroup(
  eventId: string,
  groupId: string,
  formData: FormData,
): Promise<void> {
  await refuseLimitedHelper(eventId, 'guest_list');
  const label = clean(formData.get('label'));
  const teamSideRaw = clean(formData.get('team_side')) || 'both';
  const teamSide = (
    GUEST_GROUP_TEAM_SIDES.includes(teamSideRaw as GuestGroupTeamSide)
      ? teamSideRaw
      : 'both'
  ) as GuestGroupTeamSide;

  if (!label || label.length > 64) {
    redirect(backToList(eventId, { error: 'invalid_group_label' }));
  }

  const supabase = await createClient();
  // 👥 One name, one group: a rename or a side move that would twin a group in the same list is refused, as the Group
  // dropdown's in-place rename is (`groupNameClash`). A refused read refuses the write.
  const { data: ownRows, error: ownErr } = await supabase.from('guest_groups').select('group_id, label, team_side').eq('event_id', eventId);
  if (ownErr) redirect(backToList(eventId, { error: encodeURIComponent('Couldn’t read your groups — nothing was changed.') }));
  const own = ((ownRows ?? []) as { group_id: string; label: string | null; team_side: string | null }[]).map((g) => ({
    groupId: g.group_id,
    label: g.label ?? '',
    teamSide: (g.team_side === 'bride' || g.team_side === 'groom' ? g.team_side : 'both') as GuestGroupTeamSide,
  }));
  const clash = groupNameClash(label, teamSide, [], own, groupId);
  if (clash) redirect(backToList(eventId, { error: encodeURIComponent(clashWords(clash)) }));
  const { error } = await supabase
    .from('guest_groups')
    .update({ label, team_side: teamSide })
    .eq('event_id', eventId)
    .eq('group_id', groupId);

  if (error) {
    const friendly =
      (error as { code?: string }).code === '23505'
        ? 'A group with that name already exists for this event.'
        : error.message;
    redirect(backToList(eventId, { error: encodeURIComponent(friendly) }));
  }

  revalidatePath(`/dashboard/${eventId}/guests`);
  redirect(
    backToList(eventId, {
      group: groupId,
      group_saved: '1',
    }),
  );
}

export async function deleteGuestGroup(
  eventId: string,
  groupId: string,
  _formData: FormData,
): Promise<void> {
  await refuseLimitedHelper(eventId, 'guest_list');
  const supabase = await createClient();
  const { error } = await supabase
    .from('guest_groups')
    .delete()
    .eq('event_id', eventId)
    .eq('group_id', groupId);

  if (error) {
    redirect(backToList(eventId, { error: encodeURIComponent(error.message) }));
  }

  revalidatePath(`/dashboard/${eventId}/guests`);
  redirect(backToList(eventId, { group_deleted: '1' }));
}

// -----------------------------------------------------------------------
// Living Roster P1 · optimistic delete + undo. THE ONLY WAY THIS PAGE REMOVES
// A GUEST (2026-09-06 — the redirect-based `bulkSoftDeleteGuests` that used to
// sit above this was deleted; see "why there is only one" below).
//
// It hides the rows optimistically and drops a 6s undo snackbar, so it needs
// actions that RETURN a result rather than redirect: this pair returns
// `{ ok, removedIds, releasedSeats }`. `restoreDeletedGuests` is the inverse —
// it un-soft-deletes and re-inserts those seats.
//
// ── THE GATE ──────────────────────────────────────────────────────────────
// The couple is blocked outright — they are the foundation of the event.
// ⚖ The 2026-05-23 RSVP gate ("reset their RSVP to Pending first") is RETIRED
// (owner 2026-10-03, DECISION_LOG "A HOST CAN DELETE A GUEST WHO ALREADY
// ACCEPTED"): any reply state may be deleted, behind one in-page warning that
// says what goes with them. Their +1 goes in the same soft-delete.
//
// ── WHY THE SEAT IS DELETED EXPLICITLY ──────────────────────────────────────
// `event_seat_assignments` has a FK to `guests` with ON DELETE CASCADE — but we
// SOFT delete (set `deleted_at`), so the cascade never fires. The assignment
// rows are deleted explicitly to match the cascade's intent and free the chair.
// Safe against a guest with no seat: the DELETE just affects 0 rows.
//
// ── WHY THERE IS ONLY ONE OF THESE ──────────────────────────────────────────
// There were two. `bulkSoftDeleteGuests` (FormData → redirect) backed the phone
// swipe and released the seat WITHOUT capturing it; this one captures it first.
// So the same act, from a phone, permanently lost the guest's chair and offered
// no undo, while the desktop bulk bar could take it back in full — and from the
// roster the two looked identical. The swipe was moved onto this action, which
// left the other with no callers at all, and a dead lossy delete is just a
// waiting re-wire. It is gone. Its gates were byte-equivalent to these; nothing
// was lost but the duplication.
//
// RLS: `couple_writes_guest` is FOR ALL and NOT gated on `deleted_at IS NULL`
// (only the SELECT read policy is), so a couple can flip `deleted_at` back to
// NULL. `event_seat_assignments` accepts couple upserts (the seat editor writes
// under the user client). Seat restore is best-effort — if the exact chair was
// re-taken during the undo window, the guest is still restored (just unseated),
// never a hard failure.
// -----------------------------------------------------------------------

export type SoftDeleteForUndoResult =
  | { ok: true; removedIds: string[]; releasedSeats: ReleasedSeat[] }
  | { ok: false; error: string };

/**
 * 🪑 `release` — RELEASE SEAT (owner 2026-10-21: *"so we can alot the seat to another person in case they said no or they
 * will not add a +1 anymore"*). The same soft delete, the same Undo (`restoreDeletedGuests` brings back the SAME row —
 * guest_id, ticket, chair — and gives the seat back to their guest's "+N"), in this ONE action (+0 server actions), with
 * one gate first: every guest asked about must be a +1 with NO NAME YET (`seatReleaseRefusal`, lib/extra-seats.ts). A named
 * +1 is a person — refused here, whatever a crafted post says; they leave only by the shipped Remove and its warning.
 * The bringer's "+N" drops by exactly the seats released (`seatNumbersFollowTheRows`, below).
 * 🔒 guests/_components/a-seat-with-no-name-can-be-released.test.ts
 */
export type SoftDeleteOptions = { release?: boolean };

export async function bulkSoftDeleteGuestsForUndo(
  eventId: string,
  guestIds: string[],
  opts: SoftDeleteOptions = {},
): Promise<SoftDeleteForUndoResult> {
  const helperRefusal = await limitedHelperRefusal(eventId, 'guest_list');
  if (helperRefusal) return { ok: false, error: helperRefusal };
  const release = opts.release === true;
  const ids = Array.from(
    new Set((guestIds ?? []).map((s) => String(s).trim()).filter(Boolean)),
  );
  if (ids.length === 0) return { ok: false, error: 'Nothing selected.' };

  const supabase = await createClient();

  // Pre-flight for the gates: RSVP status + names + role. RLS scopes the read
  // to the couple's own event.
  const { data: rows, error: readErr } = await supabase
    .from('guests')
    .select('guest_id, role, rsvp_status, first_name, last_name, display_name, plus_one_of_guest_id, plus_one_name_confirmed_at')
    .eq('event_id', eventId)
    .in('guest_id', ids)
    .is('deleted_at', null);

  if (readErr) return { ok: false, error: readErr.message };
  if (!rows || rows.length === 0) return { ok: false, error: 'Nothing selected.' };

  // 🪑 Release seat: every one asked about is a +1 with no name yet — or nothing at all is touched.
  if (release) {
    const refused = seatReleaseRefusal(
      rows.map((r) => ({
        guest_id: r.guest_id as string,
        plus_one_of_guest_id: (r.plus_one_of_guest_id as string | null) ?? null,
        first_name: (r.first_name as string | null) ?? null,
        last_name: (r.last_name as string | null) ?? null,
        plus_one_name_confirmed_at: (r.plus_one_name_confirmed_at as string | null) ?? null,
      })),
    );
    if (refused) return { ok: false, error: refused };
  }

  // Couple gate — bride & groom are never removable.
  if (rows.some((r) => r.role === 'bride' || r.role === 'groom')) {
    return {
      ok: false,
      error:
        "The bride and groom can't be removed — they're the foundation of the event.",
    };
  }

  // ⚖ NO RSVP GATE (owner 2026-10-03, DECISION_LOG "A HOST CAN DELETE A GUEST
  // WHO ALREADY ACCEPTED"): *"add a way to delete someone even if they accepted
  // just note that deleting them will automatically remove their decisions and
  // everything with it"*. The 2026-05-23 "reset their RSVP to Pending first"
  // rule is retired — in the live test it refused an attending guest and the
  // row silently came back. The warning the host confirms now says what goes
  // with them (`deleteWarningText`, _components/guest-delete.tsx).

  // THEIR +1 GOES WITH THEM — the warning says so, so it must be true. A named
  // +1 is its own row pointing at its bringer (`plus_one_of_guest_id`); left
  // behind it would be a guest nobody invited. Taken in the same soft-delete,
  // so the same Undo brings them back together.
  const { data: plusOneRows, error: plusOneErr } = await supabase
    .from('guests')
    .select('guest_id')
    .eq('event_id', eventId)
    .in('plus_one_of_guest_id', rows.map((r) => r.guest_id as string))
    .is('deleted_at', null);
  if (plusOneErr) return { ok: false, error: plusOneErr.message };
  const removedIds = Array.from(
    new Set([...rows.map((r) => r.guest_id as string), ...(plusOneRows ?? []).map((r) => r.guest_id as string)]),
  );

  // Capture seat placements BEFORE releasing them, so an undo can re-place the
  // guest on the exact same table/chair. This read IS the undo — without it the
  // chair is simply gone, which is what the deleted sibling action did.
  const { data: seatRows } = await supabase
    .from('event_seat_assignments')
    .select('guest_id, table_id, seat_number, locked')
    .eq('event_id', eventId)
    .in('guest_id', removedIds);

  const releasedSeats: ReleasedSeat[] = (seatRows ?? []).map((s) => ({
    guest_id: s.guest_id as string,
    table_id: s.table_id as string,
    seat_number: (s.seat_number as number | null) ?? null,
    locked: (s.locked as boolean | null) ?? false,
  }));

  // Soft-delete. The RETURNING list is the guests that were REALLY deleted —
  // RLS decides that, so it is what everything below acts on.
  const softDelete = supabase
    .from('guests')
    .update({ deleted_at: new Date().toISOString() })
    .eq('event_id', eventId)
    .in('guest_id', removedIds);
  // 🪑 A release takes only a seat STILL unnamed at the write: a name given in between (the reply stamps it) keeps the row.
  const { data: deletedRows, error: updateErr } = await (release ? softDelete.is('plus_one_name_confirmed_at', null) : softDelete)
    .select('guest_id');

  if (updateErr) return { ok: false, error: updateErr.message };
  const deletedIds = (deletedRows ?? []).map((r) => r.guest_id as string);
  if (release && deletedIds.length === 0) return { ok: false, error: 'That seat was just given a name — nothing was released.' };

  // Release their chairs (matches the ON DELETE CASCADE intent for a soft-delete) — only the guests really deleted,
  // so a row that stayed keeps its chair.
  if (deletedIds.length > 0) {
    await supabase
      .from('event_seat_assignments')
      .delete()
      .eq('event_id', eventId)
      .in('guest_id', deletedIds);
  }

  // 🪑 A +1 removed without their guest takes the seat with them: the guest's "+N" drops by it
  // (lib/extra-seats.ts `seatNumbersAfter`) — never a "+1" over a seat that is gone. Logged, not fatal: the rows are gone.
  const seatNumbers = await seatNumbersFollowTheRows(supabase, eventId, deletedIds, 'removed');
  if (!seatNumbers.ok) {
    logQueryError('bulkSoftDeleteGuestsForUndo (seatNumbersFollowTheRows)', { message: seatNumbers.error }, { event_id: eventId }, 'graceful_degrade');
  }

  // ⚖ THEIR SONG REQUEST GOES WITH THEM — the warning the host confirmed says
  // so (`deleteWarningText`), so it must be true (owner 2026-10-03, DECISION_LOG
  // "A HOST CAN DELETE A GUEST WHO ALREADY ACCEPTED"). A soft delete leaves the
  // guest's row in place, and with it their `event_song_requests` (its FK only
  // acts on a HARD delete) — the act would still see the request of somebody
  // who is no longer on the list, and the song's one-per-event slot would stay
  // taken by them.
  // 🔒 THE DATABASE KEEPS THEM, NEVER THE BROWSER (2026-10-04 review of #6311):
  // `release_deleted_guest_song_requests` MOVES the requests of guests that
  // are really soft-deleted into a service-only pen, attribution and all, and
  // the Undo's `restore_deleted_guests` reads them back from there. Nothing
  // about a song request travels to the client, so nothing can be forged on
  // the way back (which supplier decided it, and when).
  if (deletedIds.length > 0) {
    const { error: songErr } = await supabase.rpc('release_deleted_guest_song_requests', {
      p_event_id: eventId,
      p_guest_ids: deletedIds,
    });
    if (songErr) {
      logQueryError('bulkSoftDeleteGuestsForUndo (release_deleted_guest_song_requests)', songErr, { event_id: eventId }, 'graceful_degrade');
    }
  }

  revalidatePath(`/dashboard/${eventId}/guests`);
  // 🔑 Carried over from the retired `softDeleteGuest`: the story's consent veto
  // is built from guests who opted out AND are not deleted, so a delete can
  // lift a veto — the cached public surfaces must hear about it now.
  await everyCopyIsNowStale(eventId);
  // A release says only what it really took (a seat named in between stayed, with its chair).
  if (release) {
    const took = new Set(deletedIds);
    return { ok: true, removedIds: deletedIds, releasedSeats: releasedSeats.filter((x) => took.has(x.guest_id)) };
  }
  return { ok: true, removedIds, releasedSeats };
}

/** `warning`: the guests came back, but something that went with them did not. */
export type RestoreResult = { ok: boolean; error?: string; warning?: string };

export async function restoreDeletedGuests(
  eventId: string,
  guestIds: string[],
  seats: ReleasedSeat[],
): Promise<RestoreResult> {
  const helperRefusal = await limitedHelperRefusal(eventId, 'guest_list');
  if (helperRefusal) return { ok: false, error: helperRefusal };
  const ids = Array.from(
    new Set((guestIds ?? []).map((s) => String(s).trim()).filter(Boolean)),
  );
  if (ids.length === 0) return { ok: true };

  const supabase = await createClient();

  // 🔒 The SET to restore is decided by the database, never by this list
  // (2026-10-04 review of #6311). `restore_deleted_guests` un-deletes only
  // guests that ARE soft-deleted on this event — a live guest's id in the list
  // changes nothing — and puts back only the song requests the delete held for
  // exactly those guests, as stored (status, which supplier decided, when).
  // It takes no song data from here at all. Its caller check is the guests
  // table's own writers (couple · guest-list moderator · admin).
  const { data: restoredRows, error: undeleteErr } = await supabase.rpc('restore_deleted_guests', {
    p_event_id: eventId,
    p_guest_ids: ids,
  });

  if (undeleteErr) return { ok: false, error: undeleteErr.message };
  const restored = (Array.isArray(restoredRows) ? restoredRows[0] : restoredRows) as
    | { restored_guest_ids: string[] | null; songs_restored: number; songs_not_restored: number }
    | null
    | undefined;
  const restoredIds = new Set((restored?.restored_guest_ids ?? []).map(String));

  // 🪑 …and the Undo gives the seat back to their guest's "+N".
  const seatNumbers = await seatNumbersFollowTheRows(supabase, eventId, [...restoredIds], 'restored');
  if (!seatNumbers.ok) {
    logQueryError('restoreDeletedGuests (seatNumbersFollowTheRows)', { message: seatNumbers.error }, { event_id: eventId }, 'graceful_degrade');
  }

  // A song somebody else asked for during the Undo window keeps their request
  // (one per song per event) — said where the host pressed Undo.
  const warning =
    (restored?.songs_not_restored ?? 0) > 0
      ? 'They are back, but a song they requested was asked for by someone else meanwhile.'
      : undefined;

  // Re-place seats — best-effort. Only the guests we just restored, scoped to
  // this event. Upsert on (event_id, guest_id) so a retry is idempotent; a
  // physical-chair collision (someone took the seat during the undo window)
  // leaves the guest restored-but-unseated rather than failing the whole undo.
  const seatRows = (seats ?? [])
    .filter((s) => s && restoredIds.has(s.guest_id))
    .map((s) => ({
      event_id: eventId,
      guest_id: s.guest_id,
      table_id: s.table_id,
      seat_number: s.seat_number,
      locked: s.locked,
    }));

  if (seatRows.length > 0) {
    await supabase
      .from('event_seat_assignments')
      .upsert(seatRows, { onConflict: 'event_id,guest_id' });
  }

  revalidatePath(`/dashboard/${eventId}/guests`);
  // An undo can put a consent veto back — same reason as the delete above.
  await everyCopyIsNowStale(eventId);
  return { ok: true, warning };
}
