'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { logQueryError } from '@/lib/supabase/error-detect';
import { syncExtraSeats } from '@/lib/extra-seats-sync';
import { createClient } from '@/lib/supabase/server';
import { guestEditsLocked } from '@/lib/pax';
import { applyReconcileForEvent } from '@/lib/seating-reconcile';
import { createAdminClient } from '@/lib/supabase/admin';
import { maybeAutoSurfaceEventForGuest } from '@/lib/account-autosurface';
import {
  INVITED_TO_BLOCKS,
  SINGLETON_GUEST_ROLES,
  singletonRoleFromIndexError,
  type GuestGroupCategory,
  type GuestRole,
  type GuestSide,
  type InvitedToBlock,
  type MealPreference,
  type RsvpStatus,
} from '@/lib/guests';
import { normalizeGuestName } from '@/lib/guest-name';
import { parseTitleKey } from '@/lib/guest-title';
import { resolveRoleSetForEvent } from '@/lib/event-type-profile';
import { resolveSubmittedSide } from '@/lib/guest-side-question';
import { HOST_NOTE_MAX } from '@/lib/guest-host-note';
import { refuseLimitedHelper } from '@/lib/host-gate';
import { saveGuestNote } from '@/lib/guest-private-note.server';

// Iteration 0053 P2: the valid role set is per event type (resolveRoleSetForEvent).
// The SIDE list + the "is a side meaningful here?" decision live in
// lib/guest-side-question.ts, which is pure and test-executed.
const GROUP_VALUES: GuestGroupCategory[] = [
  'family',
  'friends',
  'work',
  'school',
  'officiant',
  'other',
];
const MEAL_VALUES: MealPreference[] = [
  'beef',
  'chicken',
  'fish',
  'vegetarian',
  'vegan',
  'kids',
  'no_preference',
];
const RSVP_VALUES: RsvpStatus[] = ['pending', 'attending', 'declined', 'maybe'];

function clean(value: FormDataEntryValue | null): string {
  return value ? String(value).trim() : '';
}

function parseTags(raw: string): string[] {
  return raw
    .split(/[\n,]/)
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 50);
}

function parseInvitedToBlocks(formData: FormData): InvitedToBlock[] {
  const result: InvitedToBlock[] = [];
  for (const block of INVITED_TO_BLOCKS) {
    if (formData.get(`invited_${block}`) === 'on') {
      result.push(block);
    }
  }
  if (result.length === 0) return ['ceremony', 'reception'];
  return result;
}

export async function createGuest(eventId: string, formData: FormData) {
  await refuseLimitedHelper(eventId, 'guest_list');
  const first_name = normalizeGuestName(clean(formData.get('first_name')));
  const last_name = normalizeGuestName(clean(formData.get('last_name')));
  // The three OPTIONAL parts (2026-09-14). The client island pre-fills them by
  // parsing what the host types, but they are plain editable inputs — whatever
  // the host leaves in the box is what is stored, and blank stores NULL.
  // 🪪 The Title dropdown posts "Atty.|woman" (lib/guest-title.ts) — the title that prints, and the gender that never does.
  const titled = parseTitleKey(formData.has('name_title') ? formData.get('name_title') : formData.get('name_prefix'));
  const name_prefix = normalizeGuestName(titled.name_prefix ?? '') || null;
  const gender = titled.gender;
  const middle_name = normalizeGuestName(clean(formData.get('middle_name'))) || null;
  const name_suffix = normalizeGuestName(clean(formData.get('name_suffix'))) || null;
  const submittedSide = clean(formData.get('side'));
  const group_category = clean(formData.get('group_category')) as GuestGroupCategory;
  const role = (clean(formData.get('role')) || 'guest') as GuestRole;
  const email = clean(formData.get('email')) || null;
  const mobile = clean(formData.get('mobile')) || null;
  const meal_preference =
    (clean(formData.get('meal_preference')) || null) as MealPreference | null;
  const rsvp_status = (clean(formData.get('rsvp_status')) || 'pending') as RsvpStatus;
  const photo_consent = clean(formData.get('photo_consent')) === 'on';
  const notes = clean(formData.get('notes')) || null;
  // 💌 The hosts' note TO this guest (owner 2026-10-20) — omitted when blank, so a row without one is byte-identical.
  const host_note_for_guest = clean(formData.get('host_note_for_guest')).slice(0, HOST_NOTE_MAX) || null;
  // Tea-ceremony serving order (Chinese / Tsinoy weddings) — both optional. A
  // free-text relationship label + an integer within-side serve order (lower
  // serves first). Parse seniority defensively — non-numeric / empty → null.
  const relation = clean(formData.get('relation')) || null;
  const seniorityRaw = clean(formData.get('seniority_rank'));
  const seniorityParsed = seniorityRaw ? Number.parseInt(seniorityRaw, 10) : NaN;
  const seniority_rank = Number.isFinite(seniorityParsed) ? seniorityParsed : null;
  // Custom tags RETIRED 2026-05-23 PM — owner directive: tags now
  // auto-derived from side/group/role/table at render time, host can't
  // pick free-text. Legacy column stays in schema (no migration) but
  // we no longer write from this action. New guests start with [].
  const custom_tags: string[] = [];
  const invited_to_blocks = parseInvitedToBlocks(formData);

  // Plus-one fields (sub-block, only meaningful when plus_one_allowed === true)
  // Extra seats, 0–4 (owner 2026-09-21). An old form's checkbox still counts as one.
  const rawPlus = Number(clean(formData.get('plus_one_count')) || Number.NaN);
  const plus_one_count =
    Number.isInteger(rawPlus) && rawPlus >= 0 && rawPlus <= 4
      ? rawPlus
      : clean(formData.get('plus_one_allowed')) === 'on' ? 1 : 0;
  const plus_one_allowed = plus_one_count > 0;
  const plus_one_first_name = normalizeGuestName(clean(formData.get('plus_one_first_name')));
  const plus_one_last_name = normalizeGuestName(clean(formData.get('plus_one_last_name')));
  const plus_one_mode_raw = clean(formData.get('plus_one_mode')) || 'full';
  const plus_one_mode = (plus_one_mode_raw === 'limited' ? 'limited' : 'full') as
    | 'full'
    | 'limited';

  if (!first_name || !last_name) {
    return redirect(`/dashboard/${eventId}/guests/new?error=missing_name`);
  }
  if (!GROUP_VALUES.includes(group_category)) {
    return redirect(`/dashboard/${eventId}/guests/new?error=missing_group`);
  }
  const roleSet = await resolveRoleSetForEvent(eventId);
  // Sides are a wedding idea. On an event type whose role set names no side
  // principals the form never asked, so store what quick-add stores instead of
  // refusing with "Pick a side first." A wedding is unchanged: still required.
  const sideResult = resolveSubmittedSide(roleSet, submittedSide);
  if (!sideResult.ok) {
    return redirect(`/dashboard/${eventId}/guests/new?error=${sideResult.error}`);
  }
  const side: GuestSide = sideResult.side;
  if (!roleSet.offeredRoles.includes(role)) {
    return redirect(`/dashboard/${eventId}/guests/new?error=invalid_role`);
  }
  /* 🎭 ONE Role dropdown, several ticked (owner 2026-10-20): the first ticked posts as `role`, the rest as `extra_roles` —
     the same rule `updateGuest` keeps: offered roles only, never the main one twice, never Guest, never a one-per-event role. */
  const extra_roles: GuestRole[] = [
    ...new Set(
      clean(formData.get('extra_roles'))
        .split(',')
        .map((v) => v.trim() as GuestRole)
        .filter((r) => r !== role && r !== 'guest' && roleSet.offeredRoles.includes(r) && !SINGLETON_GUEST_ROLES.includes(r)),
    ),
  ];
  /* 👥 ONE Group dropdown (owner 2026-10-20): the couple's own groups ticked here — joined after the insert, only groups of
     THIS event (the same gate the card's `syncCardGroups` keeps). */
  const groupIds = [...new Set(clean(formData.get('group_ids')).split(',').map((v) => v.trim()).filter(Boolean))];
  if (!RSVP_VALUES.includes(rsvp_status)) {
    return redirect(`/dashboard/${eventId}/guests/new?error=invalid_rsvp`);
  }
  if (meal_preference && !MEAL_VALUES.includes(meal_preference)) {
    return redirect(`/dashboard/${eventId}/guests/new?error=invalid_meal`);
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return redirect('/login');
  // Post-finalize guard (Adaptive Pax Pricing Phase 9) — friendly pre-check; the
  // guard_guest_edits_when_locked trigger is the backstop for every other path.
  if (await guestEditsLocked(supabase, eventId)) {
    return redirect(`/dashboard/${eventId}/guests/new?error=finalized`);
  }

  // Snapshot of the plus-one display name for UI hints on the primary's row.
  const plus_one_name = plus_one_allowed
    ? [plus_one_first_name, plus_one_last_name].filter(Boolean).join(' ') || 'TBA'
    : null;

  const { data: inserted, error } = await supabase
    .from('guests')
    .insert({
      event_id: eventId,
      first_name,
      last_name,
      // Optional: omitted entirely when blank, so the row is byte-identical to
      // a pre-2026-09-14 insert when the guest carries no title.
      ...(name_prefix ? { name_prefix } : {}),
      ...(gender ? { gender } : {}),
      ...(middle_name ? { middle_name } : {}),
      ...(name_suffix ? { name_suffix } : {}),
      side,
      group_category,
      role,
      ...(extra_roles.length ? { extra_roles } : {}),
      email,
      mobile,
      meal_preference,
      rsvp_status,
      photo_consent,
      ...(host_note_for_guest ? { host_note_for_guest } : {}),
      custom_tags,
      invited_to_blocks,
      plus_one_allowed,
      plus_one_count,
      plus_one_name,
      relation,
      seniority_rank,
    })
    .select('guest_id')
    .single();

  if (error || !inserted) {
    // 23505 from the partial unique indexes (bride/groom: migration
    // 20260531010000; Muslim wali/imam/wakil: 20270308998862) when setting a
    // second singleton. Friendlier copy than the raw constraint name.
    const dupRole =
      error && (error as { code?: string }).code === '23505'
        ? singletonRoleFromIndexError(error.message)
        : null;
    // A2-D7 (SW-RAWDB): a fixed key in the address — `dup_<role>` for a second singleton, else `save_failed`. The
    // page writes the sentence; the database's own message goes to the log only.
    if (!dupRole) logQueryError('NewGuest.insert', error, { eventId }, 'graceful_degrade');
    return redirect(`/dashboard/${eventId}/guests/new?error=${dupRole ? `dup_${dupRole}` : 'save_failed'}`);
  }

  // 🔒 The hosts' private note: a host's own, kept by the server (a form of anybody else's carries no box for it).
  const noteMissed = notes ? (await saveGuestNote(eventId, inserted.guest_id, notes)) === 'not_saved' : false;

  if (groupIds.length > 0) {
    const { data: ours, error: oursError } = await supabase.from('guest_groups').select('group_id').eq('event_id', eventId).in('group_id', groupIds);
    const rows = (ours ?? []).map((g) => ({ group_id: g.group_id as string, guest_id: inserted.guest_id }));
    const { error: joinError } = oursError || rows.length === 0
      ? { error: oursError }
      : await supabase.from('guest_group_memberships').upsert(rows, { onConflict: 'group_id,guest_id', ignoreDuplicates: true });
    // The guest is on the list; a group that did not take is SAID, never shown as joined.
    if (joinError) {
      return redirect(`/dashboard/${eventId}/guests?added=1&error=${encodeURIComponent('Added — but their groups could not be saved. Tick them on their card.')}`);
    }
  }

  // A NAMED plus-one (an older form that still posts the name fields) takes the
  // first of their seats. 🪑 The database minted those seats with the guest
  // (`a_plus_ones_count_is_their_rows`, owner 2026-10-21 "fix it"), so the name
  // NAMES the oldest "TBA" seat — a second row would be one +1 more than the
  // number. Only when no seat is waiting is a row inserted, as before.
  const namedPlusOne = plus_one_allowed && (plus_one_first_name || plus_one_last_name);
  const { data: waitingSeat } = namedPlusOne
    ? await supabase
        .from('guests')
        .select('guest_id')
        .eq('event_id', eventId)
        .eq('plus_one_of_guest_id', inserted.guest_id)
        .is('deleted_at', null)
        .is('plus_one_name_confirmed_at', null)
        .order('created_at', { ascending: true })
        .order('guest_id', { ascending: true })
        .limit(1)
        .maybeSingle()
    : { data: null };
  if (namedPlusOne && waitingSeat) {
    const { error: nameErr } = await supabase
      .from('guests')
      .update({
        first_name: plus_one_first_name || 'TBA',
        last_name: plus_one_last_name || '+1',
        display_name: null,
        plus_one_mode,
        plus_one_name_confirmed_at: new Date().toISOString(),
      })
      .eq('event_id', eventId)
      .eq('guest_id', (waitingSeat as { guest_id: string }).guest_id);
    if (nameErr) {
      logQueryError('NewGuest.plusOneName', nameErr, { eventId }, 'graceful_degrade');
      return redirect(`/dashboard/${eventId}/guests/new?error=plus_one_failed`);
    }
  } else if (namedPlusOne) {
    const { error: plusOneErr } = await supabase.from('guests').insert({
      event_id: eventId,
      first_name: plus_one_first_name || 'TBA',
      last_name: plus_one_last_name || '+1',
      side,
      group_category,
      role: 'guest',
      rsvp_status: 'pending',
      photo_consent: true,
      invited_to_blocks,
      plus_one_of_guest_id: inserted.guest_id,
      plus_one_mode,
      plus_one_name_confirmed_at: new Date().toISOString(),
    });

    if (plusOneErr) {
      logQueryError('NewGuest.plusOneInsert', plusOneErr, { eventId }, 'graceful_degrade');
      return redirect(`/dashboard/${eventId}/guests/new?error=plus_one_failed`);
    }
  }

  // ⚖ "+ will have seats beside the person invited" — one seat per extra seat.
  if (plus_one_count > 0) {
    const seats = await syncExtraSeats(supabase, eventId, inserted.guest_id);
    if (!seats.ok) {
      logQueryError('NewGuest.extraSeats', seats.error, { eventId }, 'graceful_degrade');
      return redirect(`/dashboard/${eventId}/guests/new?error=plus_one_failed`);
    }
  }

  // Smart seat-plan Phase 5: auto-place the new guest (+ any +1) into a
  // provisional seat. Best-effort — never blocks the add.
  await applyReconcileForEvent(supabase, eventId);

  // Account auto-surface (#7b) — flag-gated OFF; a no-op until counsel clears
  // FEATURE_ACCOUNT_AUTOSURFACE. Surfaces the event into the guest's own account
  // when their person resolves to an already-claimed account.
  await maybeAutoSurfaceEventForGuest(createAdminClient(), eventId, inserted.guest_id);

  revalidatePath(`/dashboard/${eventId}/guests`);
  if (noteMissed) {
    return redirect(`/dashboard/${eventId}/guests?added=1&error=${encodeURIComponent('Added, but your private note could not be saved. Write it again on their card.')}`);
  }
  return redirect(`/dashboard/${eventId}/guests?added=1`);
}
