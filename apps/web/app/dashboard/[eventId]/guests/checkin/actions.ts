'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { getCurrentUser } from '@/lib/auth';
import { eventWordsForEvent } from '@/app/[slug]/_lib/event-words';
import { createAdminClient } from '@/lib/supabase/admin';
import { doorVerdict } from '@/lib/request-key';
import { limitedHelperRefusal } from '@/lib/host-gate';
import { readDeskViewer } from '@/lib/checkin-desk.server';
import { parseDeskAccess, serializeDeskAccess, type DeskAccess, type DeskPart } from '@/lib/checkin-desk';

/**
 * How a guest was checked in — `guest_checkins.method`, CHECKed in the DB
 * (migration 20271234853164 added 'nfc_tap'). The desk sets it from the path
 * that found the guest.
 */
export type CheckinMethod = 'qr_scan' | 'nfc_tap' | 'manual_search';

export type CheckinActionResult =
  /** `already` — this guest was checked in before this call (another phone, or an earlier send); `checkedInAt` is
   *  that earlier time, which stands. The offline queue turns it into a note (EV3: "double claims surfaced"). */
  | { ok: true; checkedInAt: string; already?: true }
  /** `refused` — a NO that will not change by trying again (not on the list, not confirmed, not door crew); without
   *  it the failure is a transient one the offline queue retries. */
  | { ok: false; error: string; refused?: true };

/** How far back a scan made with no signal may be dated: the event day and the night after, never the future. */
const SCANNED_AT_WINDOW_MS = 36 * 60 * 60 * 1000;

/** A door-side scan time from the offline queue, if it is a believable one; else null (the server's own now). */
function scannedAtOrNull(at: string | undefined, nowMs: number = Date.now()): string | null {
  if (typeof at !== 'string') return null;
  const ms = Date.parse(at);
  if (!Number.isFinite(ms) || ms > nowMs + 2 * 60_000 || ms < nowMs - SCANNED_AT_WINDOW_MS) return null;
  return new Date(Math.min(ms, nowMs)).toISOString();
}

export type UndoActionResult = { ok: true } | { ok: false; error: string };

/**
 * The words for a read that did not answer — said at the door, and never marked
 * `refused`, so the offline queue sends the scan again instead of filing it as a
 * NO (reads-are-honest, 2026-11-05).
 */
const COULD_NOT_CHECK = 'Couldn’t check that guest just now — try again.';

/** The crew check itself could not be READ (a refused or failed read) — never "not door crew". */
class DoorCrewUnread extends Error {
  constructor() {
    super('door-crew-unread');
  }
}

/**
 * Throw unless the caller is a couple OR coordinator member of this event —
 * the two roles that run the door on the day (mirrors the RLS policy on
 * guest_checkins, so this is the friendly-error layer, not the security layer).
 *
 * 🔌 A REFUSED membership read throws `DoorCrewUnread`, not 'forbidden': the
 * couple at their own door was told "Only the couple or a coordinator can check
 * guests in" — permanently, so the queue dropped the scan — on a blip.
 */
async function assertDoorCrew(eventId: string) {
  return doorCrewFrom(readDoorCrew(eventId));
}

type DoorCrewRead = { user: NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>; data: unknown; error: unknown } | null;

/** The membership read alone, so the door can start it beside the helper gate (`checkInGuest`). A throw here is read
 *  as a try-again by `doorCrewFrom`, never as a sign-out or a refusal. */
async function readDoorCrew(eventId: string): Promise<DoorCrewRead> {
  const user = await getCurrentUser();
  if (!user) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('event_members')
    .select('member_type')
    .eq('event_id', eventId)
    .eq('user_id', user.id)
    .in('member_type', ['couple', 'coordinator'])
    .maybeSingle();
  return { user, data, error };
}

/** The same verdict `assertDoorCrew` always gave, from a read that may have started earlier. */
async function doorCrewFrom(pending: Promise<DoorCrewRead>) {
  const read = await pending.catch(() => 'unread' as const);
  if (read === 'unread' || (read && read.error)) throw new DoorCrewUnread();
  if (!read) throw new Error('unauthenticated');
  const { user, data } = read;
  if (!data) throw new Error('forbidden');
  return { ...user, memberType: (data as { member_type: string }).member_type };
}

/**
 * 🛂 WHO RUNS THE DESK (owner 16 Nov 2026): the hosts choose which parts the coordinator, helpers and the supplier at
 * the door may open (lib/checkin-desk.ts). The page draws only those parts; this is the same answer asked again at the
 * write, so a part the hosts turned Off cannot be worked from an old tab. A couple member is a host and holds every
 * part, so the door's fastest path asks nothing more. A refused read answers try-again (`unread`), never "not allowed".
 */
async function deskPartRefusal(
  eventId: string,
  user: { id: string; memberType: string },
  part: DeskPart,
): Promise<{ error: string; refused: boolean } | null> {
  if (user.memberType === 'couple') return null;
  const supabase = await createClient();
  const desk = await readDeskViewer(supabase, eventId, user.id, {
    isCouple: false,
    isCoordinatorMember: user.memberType === 'coordinator',
  });
  // Unread FIRST (opus review 2026-11-18): an unread `checkin_desk_access` parses to the DEFAULTS (helpers get
  // Guests), so checking `parts` first let a helper the hosts switched Off check guests in whenever that read failed.
  if (desk.unread) return { error: COULD_NOT_CHECK, refused: false };
  if (desk.parts.includes(part)) return null;
  return { error: 'The hosts haven’t given you this part of the desk.', refused: true };
}

/**
 * "Only the couple or a coordinator…" named a couple at a birthday's door. The
 * refusal names THIS event's organizer word (EventWords — 'the couple' on a
 * wedding, byte-identical; 'the celebrant', 'the family'… elsewhere).
 */
async function onlyOrganizerOrCoordinator(eventId: string, can: string): Promise<string> {
  const who = (await eventWordsForEvent(eventId).catch(() => null))?.theOrganizer ?? 'the host';
  return `Only ${who} or a coordinator can ${can}.`;
}

/**
 * Check a guest in. Idempotent — a second call reports the existing time (`already`).
 * `scannedAt` — a scan made with no signal, sent later by the offline queue (EV3): the guest arrived THEN, not when
 * the signal came back. Believed only inside the last 36 hours and never in the future; otherwise the server's now.
 */
export async function checkInGuest(
  eventId: string,
  guestId: string,
  method: CheckinMethod,
  scannedAt?: string,
): Promise<CheckinActionResult> {
  // ⚡ ONE SCAN, FEWER ROUND TRIPS (day-of hardening, 13 Dec 2026). The membership read and the guest read do not
  // depend on the helper gate, so they START beside it; every verdict is still READ in the same order as before
  // (gate → door crew → desk part → the guest), so no refusal changes. Both reads go through the caller's own session
  // (RLS), and a read whose verdict is never reached is simply dropped. At a 300-guest door this is two fewer trips a scan.
  const ahead: DoorReadsAhead = { crew: readDoorCrew(eventId), guest: readDoorGuest(eventId, guestId) };
  // Nothing may reject unobserved while the gate is being asked.
  ahead.crew.catch(() => {});
  ahead.guest.catch(() => {});
  const helperRefusal = await limitedHelperRefusal(eventId, 'guest_list');
  if (helperRefusal) {
    return (await theDoorSupplierHolds(eventId, 'guests'))
      ? checkInAtTheDesk(eventId, guestId, method, scannedAt, ahead)
      : { ok: false, error: helperRefusal, refused: true };
  }
  return checkInAtTheDesk(eventId, guestId, method, scannedAt, ahead);
}

type DoorGuestRead = { data: unknown; error: unknown };
type DoorReadsAhead = { crew: Promise<DoorCrewRead>; guest: Promise<DoorGuestRead> };

/**
 * Belongs-to-event guard (RLS + the composite FK also enforce this; this exists to return a friendly message instead
 * of a constraint error). Started early by `checkInGuest`; its answer is only looked at once the caller is cleared.
 */
async function readDoorGuest(eventId: string, guestId: string): Promise<DoorGuestRead> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('guests')
    .select('guest_id, entry_source, deleted_at, custom_tags')
    .eq('guest_id', guestId)
    .eq('event_id', eventId)
    .is('deleted_at', null)
    .maybeSingle();
  return { data, error };
}

/**
 * 🛂 THE SUPPLIER AT THE DOOR (owner 16 Nov 2026, "Yes, as drawn": *"the coordinator, helpers and one supplier at the
 * door each get the parts you choose"*). A booked supplier who is not the coordinator proposes and never writes through
 * the hosts' screens (8 Nov) — so the helper gate refuses them. The ONE exception is the supplier the HOSTS picked for
 * the door in ⚙ Who runs the desk, for the part the hosts gave them: that pick is the hosts' own yes. Asked only after
 * the gate said no; a read that does not answer is a no (`deskPartsFor` gives nothing on an unread). The database
 * already admits the write (guest_checkins_member_manage: any couple or coordinator member; the supplier's seat is one).
 */
async function theDoorSupplierHolds(eventId: string, part: DeskPart): Promise<boolean> {
  const user = await getCurrentUser();
  if (!user || typeof eventId !== 'string' || !/^[0-9a-f-]{36}$/i.test(eventId)) return false;
  const supabase = await createClient();
  const desk = await readDeskViewer(supabase, eventId, user.id, { isCouple: false, isCoordinatorMember: true });
  return !desk.unread && desk.role === 'supplier' && desk.parts.includes(part);
}

/** The check-in itself, once the helper gate (or the hosts' door pick) has said yes. */
async function checkInAtTheDesk(
  eventId: string,
  guestId: string,
  method: CheckinMethod,
  scannedAt: string | undefined,
  ahead: DoorReadsAhead,
): Promise<CheckinActionResult> {
  let user;
  try {
    user = await doorCrewFrom(ahead.crew);
  } catch (e) {
    if (e instanceof DoorCrewUnread) return { ok: false, error: COULD_NOT_CHECK };
    return { ok: false, error: await onlyOrganizerOrCoordinator(eventId, 'check guests in'), refused: true };
  }
  const deskRefusal = await deskPartRefusal(eventId, user, 'guests');
  if (deskRefusal) return { ok: false, error: deskRefusal.error, ...(deskRefusal.refused ? { refused: true as const } : {}) };

  const supabase = await createClient();

  const { data: guest, error: guestError } = await ahead.guest.catch(
    (): DoorGuestRead => ({ data: null, error: 'unread' }),
  );
  // 🔌 A REFUSED READ IS NOT "NOT ON THE LIST" (2026-11-05). Door staff were told
  // a guest standing in front of them was "not on this event's list" — and the
  // `refused` flag made the offline queue drop the scan for good. Said first, as
  // a try-again the queue retries.
  if (guestError) return { ok: false, error: COULD_NOT_CHECK };
  if (!guest) return { ok: false, error: 'That guest is not on this event’s list.', refused: true };
  // 🔓 A request the couple has not accepted admits nobody — asked here, live,
  // not only by the desk's screen (owner 2026-09-29, frame H2).
  if (doorVerdict(guest as never).kind !== 'valid') {
    return { ok: false, error: 'Not confirmed yet — the couple hasn’t accepted this request.', refused: true };
  }

  const at = scannedAtOrNull(scannedAt);
  const { data: inserted, error } = await supabase
    .from('guest_checkins')
    .insert({
      event_id: eventId,
      guest_id: guestId,
      checked_in_by_user_id: user.id,
      method,
      ...(at ? { checked_in_at: at } : {}),
    })
    .select('checked_in_at')
    .single();

  if (error) {
    // 23505 = already checked in (unique guest_id) — treat as success and
    // surface the original time so a double-scan at the door is a no-op.
    if ((error as { code?: string }).code === '23505') {
      const { data: existing } = await supabase
        .from('guest_checkins')
        .select('checked_in_at')
        .eq('guest_id', guestId)
        .maybeSingle();
      if (existing) {
        return { ok: true, checkedInAt: existing.checked_in_at, already: true };
      }
    }
    return { ok: false, error: 'Couldn’t check that guest in — try again.' };
  }

  revalidatePath(`/dashboard/${eventId}/guests/checkin`);
  revalidatePath(`/dashboard/${eventId}/guests`);
  return { ok: true, checkedInAt: inserted.checked_in_at };
}

/** Undo a check-in (mis-scan at the door). Reached through `changeDesk` (below), which asks the helper gate first. */
async function undoCheckIn(
  eventId: string,
  guestId: string,
): Promise<UndoActionResult> {
  let crew;
  try {
    crew = await assertDoorCrew(eventId);
  } catch (e) {
    if (e instanceof DoorCrewUnread) return { ok: false, error: 'Couldn’t undo that check-in — try again.' };
    return { ok: false, error: await onlyOrganizerOrCoordinator(eventId, 'undo a check-in') };
  }
  const deskRefusal = await deskPartRefusal(eventId, crew, 'guests');
  if (deskRefusal) return { ok: false, error: deskRefusal.error };

  const supabase = await createClient();
  const { error } = await supabase
    .from('guest_checkins')
    .delete()
    .eq('event_id', eventId)
    .eq('guest_id', guestId);

  if (error) return { ok: false, error: 'Couldn’t undo that check-in — try again.' };

  revalidatePath(`/dashboard/${eventId}/guests/checkin`);
  revalidatePath(`/dashboard/${eventId}/guests`);
  return { ok: true };
}

/**
 * 🎟 THE DOOR CHECKS LIVE (owner 2026-09-29, DECISION_LOG "A REQUESTER GETS THEIR
 * QR AT ONCE": *"The door scanner checks status LIVE — a pending or declined QR
 * is refused even as a screenshot"*; prototype guest_ticket_flow_2026-09-29.html
 * frames H1–H3). Every scanned code is asked HERE, at the moment of scanning,
 * against the row — never against the picture, and never against the list the
 * desk loaded an hour ago:
 *
 *   valid    — on the list now (an accepted request included, and a Linked one
 *              resolves to the guest it was joined to);
 *   pending  — "Not confirmed yet": the couple has not accepted this request;
 *   declined — "Not approved": this code admits nobody;
 *   unknown  — not a guest of this event.
 *
 * The decision is `doorVerdict` (lib/request-key.ts, pure and tested); this only
 * reads the row, with removed rows included so a declined key can be named.
 */
export type TicketCheck =
  | { verdict: 'valid'; guestId: string; name: string; checkedAt: string }
  | { verdict: 'pending' | 'declined'; name: string; checkedAt: string }
  | { verdict: 'unknown'; checkedAt: string }
  /** 🔌 The list could not be READ (a refused or failed read) — never "not a guest". The desk falls back to the list
   *  saved on the phone, exactly as with no signal (reads-are-honest, 2026-11-02 audit #5). */
  | { verdict: 'unreadable'; checkedAt: string };

export async function checkTicketLive(eventId: string, qrToken: string): Promise<TicketCheck> {
  const checkedAt = new Date().toISOString();
  // Only the desk calls this, and the desk's own page admits couple and
  // coordinator only — so a caller refused here is not door crew, and `unknown`
  // tells them nothing about any ticket. A crew read that was REFUSED is not
  // that: it is `unreadable`, and the desk decides from its saved list, never
  // calling a real ticket "not a guest" (2026-11-05).
  try {
    await assertDoorCrew(eventId);
  } catch (e) {
    if (e instanceof DoorCrewUnread) return { verdict: 'unreadable', checkedAt };
    return { verdict: 'unknown', checkedAt };
  }
  const token = String(qrToken ?? '').trim().toLowerCase();
  if (!/^[0-9a-f]{32}$/.test(token)) return { verdict: 'unknown', checkedAt };
  const admin = createAdminClient();
  const { data: row, error: rowError } = await admin
    .from('guests')
    .select('guest_id, event_id, first_name, last_name, display_name, entry_source, deleted_at, custom_tags')
    .eq('qr_token', token)
    .maybeSingle();
  if (rowError) return { verdict: 'unreadable', checkedAt };
  if (!row || row.event_id !== eventId) return { verdict: 'unknown', checkedAt };
  const nameOf = (r: { display_name?: string | null; first_name?: string | null; last_name?: string | null }) =>
    (r.display_name ?? '').trim() || `${r.first_name ?? ''} ${(r.last_name ?? '').replace(/^—$/, '')}`.trim() || 'Guest';
  const v = doorVerdict(row as never);
  if (v.kind === 'pending' || v.kind === 'declined') return { verdict: v.kind, name: nameOf(row), checkedAt };
  if (v.kind !== 'valid') return { verdict: 'unknown', checkedAt };
  if (v.guestId === row.guest_id) return { verdict: 'valid', guestId: v.guestId, name: nameOf(row), checkedAt };
  const { data: joined, error: joinedError } = await admin
    .from('guests')
    .select('guest_id, first_name, last_name, display_name')
    .eq('guest_id', v.guestId)
    .eq('event_id', eventId)
    .is('deleted_at', null)
    .maybeSingle();
  if (joinedError) return { verdict: 'unreadable', checkedAt };
  return joined
    ? { verdict: 'valid', guestId: joined.guest_id as string, name: nameOf(joined), checkedAt }
    : { verdict: 'unknown', checkedAt };
}

export type SaveDeskAccessResult = { ok: true; access: DeskAccess } | { ok: false; error: string };

/**
 * ⚙ WHO RUNS THE DESK — the hosts' one save (owner 16 Nov 2026, "Yes, as drawn"). Hosts always run every part, so
 * only the coordinator's, the helpers' and the door supplier's parts are stored. HOSTS ONLY: the caller must be a
 * couple member or a full co-host seat (`readDeskViewer` → role `host`). The supplier at the door must hold a live
 * supplier seat (`wedding_planner_external`) on THIS event — a typed or stale account id is refused, never stored.
 * Written through the service role (the column has no user grant — migration 20271357880360). The sheet updates in
 * place from what comes back; nothing reloads. Reached through `changeDesk` (below), which asks the helper gate first.
 */
async function saveDeskAccess(eventId: string, next: unknown): Promise<SaveDeskAccessResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: 'Sign in again to change who runs the desk.' };
  if (typeof eventId !== 'string' || !/^[0-9a-f-]{36}$/i.test(eventId)) return { ok: false, error: 'That event could not be found.' };
  const supabase = await createClient();
  const { data: member, error: memberError } = await supabase
    .from('event_members')
    .select('member_type')
    .eq('event_id', eventId)
    .eq('user_id', user.id)
    .in('member_type', ['couple', 'coordinator'])
    .maybeSingle();
  if (memberError) return { ok: false, error: 'Couldn’t save that just now — try again.' };
  const memberType = (member as { member_type?: string } | null)?.member_type ?? null;
  const desk = await readDeskViewer(supabase, eventId, user.id, {
    isCouple: memberType === 'couple',
    isCoordinatorMember: memberType === 'coordinator',
  });
  if (desk.role !== 'host') {
    return desk.unread
      ? { ok: false, error: 'Couldn’t save that just now — try again.' }
      : { ok: false, error: 'Only a host can change who runs the desk.' };
  }

  // The wire shape is the stored shape; parsing it drops every unknown part and a malformed door.
  const access = parseDeskAccess(next);
  const admin = createAdminClient();
  if (access.door) {
    const { data: seat, error: seatError } = await admin
      .from('event_moderators')
      .select('user_id')
      .eq('event_id', eventId)
      .eq('user_id', access.door.userId)
      .eq('role_subtype', 'wedding_planner_external')
      .is('removed_at', null)
      // The same seat readDeskViewer honours: an invite never accepted opens no desk, so it cannot be picked either.
      .not('accepted_at', 'is', null)
      // …and never a limited helper (owner 2026-09-28: "may view but may not edit"). The supplier pin above already
      // rules one out; saying it here keeps that true if the pin ever widens. 🔒 lib/a-limited-helper-views-never-edits.test.ts
      .neq('role_subtype', 'viewer')
      .maybeSingle();
    if (seatError) return { ok: false, error: 'Couldn’t save that just now — try again.' };
    if (!seat) return { ok: false, error: 'That supplier no longer has access to this event.' };
  }
  const { error } = await admin
    .from('events')
    .update({ checkin_desk_access: serializeDeskAccess(access) })
    .eq('event_id', eventId);
  if (error) return { ok: false, error: 'Couldn’t save that just now — try again.' };
  return { ok: true, access };
}

/**
 * ONE door for the desk's two writes besides a check-in (owner 16 Nov 2026): `undo` a mis-scan, and the hosts' ⚙ `access`
 * save. One export, not two — every exported server action is a Vercel route and the count sits at its ceiling
 * (scripts/lint-server-action-budget.mjs, "fold, never raise"). Both are guest-list writes, so the limited-helper gate is
 * asked once, here, before either runs.
 */
export type DeskChange = { kind: 'undo'; guestId: string } | { kind: 'access'; next: unknown };
type DeskChangeAnswer<C> = C extends { kind: 'access' } ? SaveDeskAccessResult : UndoActionResult;

export async function changeDesk<C extends DeskChange>(eventId: string, change: C): Promise<DeskChangeAnswer<C>> {
  const helperRefusal = await limitedHelperRefusal(eventId, 'guest_list');
  if (helperRefusal) {
    // The door supplier may undo a mis-scan on the part the hosts gave them; ⚙ stays the hosts' (saveDeskAccess asks).
    return (change?.kind === 'undo' && (await theDoorSupplierHolds(eventId, 'guests'))
      ? await undoCheckIn(eventId, String(change.guestId ?? ''))
      : { ok: false, error: helperRefusal }) as DeskChangeAnswer<C>;
  }
  const answer = change?.kind === 'access' ? await saveDeskAccess(eventId, change.next)
    : change?.kind === 'undo' ? await undoCheckIn(eventId, String(change.guestId ?? ''))
    : ({ ok: false, error: 'That change isn’t one the desk knows.' } as const);
  return answer as DeskChangeAnswer<C>;
}
