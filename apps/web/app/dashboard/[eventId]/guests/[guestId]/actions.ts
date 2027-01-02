'use server';

import { guestCardErrorCopy } from '../_components/guest-card-error-copy';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { checkExtraSeats, syncExtraSeats } from '@/lib/extra-seats-sync';
import { plusOneNameSave, seatNameAsTyped } from '@/lib/extra-seats';

import { everyCopyIsNowStale } from '@/lib/a-withdrawal-reaches-every-copy.server';
import { after } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getCurrentUser } from '@/lib/auth';
import { executeCleanupDelete } from '@/lib/cleanup-delete';
import { planFaceSelfieDelete } from '@/lib/face-data-retention-core';
import { sendEventAccountMagicLink } from '@/lib/event-account-link';
import { unlinkSeatFromAccount } from '@/lib/seat-unlink';
import { setGuestInvitationSent } from '../../invitation/actions';
import {
  INVITED_TO_BLOCKS,
  isKnownRole,
  SINGLETON_GUEST_ROLES,
  singletonRoleDuplicateMessage,
  singletonRoleFromIndexError,
  type GuestGroupCategory,
  type GuestRole,
  type GuestSide,
  type GuestAttire,
  type InvitedToBlock,
  type MealPreference,
  type RsvpStatus,
} from '@/lib/guests';
import { resolveRoleSetForEvent } from '@/lib/event-type-profile';
import { parsePersonName } from '@/lib/person-name-parse';
import { parseTitleKey } from '@/lib/guest-title';
import { FORMAL_NAME_FIELDS, profileFormalName } from '@/lib/formal-name';
import { resolveSubmittedSide } from '@/lib/guest-side-question';
import { applyReconcileForEvent } from '@/lib/seating-reconcile';
import { peopleConnectionsEnabled } from '@/lib/people-connections';
import { generateEventConnections } from '@/app/dashboard/(account)/people/actions';
import { isSafeNext } from '@/lib/safe-next';
import { readGuestNotes, saveGuestNote } from '@/lib/guest-private-note.server';
import { GUEST_CARD_COMPARED_COLUMNS, MERGE_BASE_FIELD, guestCardMerge, guestColumnWritten } from '@/lib/guest-card-merge';
import { needsNoSeat, seatedChapterIds } from '@/lib/invitation-chapters';
import { onlyInvitationChapters } from '@/lib/invitation-chapters.server';
import { NOT_COUNTED_FIELD, NOT_COUNTED_POSTED, parseNotCounted } from '@/lib/guest-not-counted';
import { syncCardNotCounted } from '@/lib/guest-not-counted.server';
import { HOST_NOTE_MAX } from '@/lib/guest-host-note';
import { refuseLimitedHelper } from '@/lib/host-gate';
import { placedByCouple } from '@/lib/seat-why';
import { lockedSeatGuests } from '@/lib/seat-lock.server';
import { manilaTodayISO } from '@/lib/event-board';
import { letInFirstRefusal } from '@/lib/let-in-first.server';

// Iteration 0053 P2: the valid role set is per event type (resolveRoleSetForEvent).
// SIDE_VALUES retired here — the shared resolver (lib/guest-side-question.ts)
// owns which sides are valid, and for which event types.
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
  return result;
}

/**
 * The card's Groups checkmark dropdown → this guest's memberships, as a DIFF:
 * only the groups that changed are written, and only groups of THIS event are
 * touched (`guest_group_memberships` has no event_id, so a bare group id from
 * the form is checked against the event's own groups first — the same gate
 * `addGuestToGroup` keeps). Best-effort per row, like the bulk group actions:
 * the rest of the card's save has already landed.
 */
/** 👥 The groups the card started with, from its posted base (`group_ids` in the autosave's spelling). */
function baseGroupIds(rawBase: FormDataEntryValue | null): string[] {
  try {
    const base = JSON.parse(typeof rawBase === 'string' ? rawBase : '{}') as Record<string, unknown>;
    const values = JSON.parse(typeof base.group_ids === 'string' ? base.group_ids : '[]') as unknown;
    return Array.isArray(values)
      ? values.flatMap((v) => (typeof v === 'string' ? v.split(',') : [])).map((v) => v.trim()).filter(Boolean)
      : [];
  } catch {
    return [];
  }
}

/** 🍽 The services the card started with, from its posted base (`not_counted_for` in the autosave's spelling). */
function baseNotCounted(rawBase: FormDataEntryValue | null): string[] {
  try {
    const base = JSON.parse(typeof rawBase === 'string' ? rawBase : '{}') as Record<string, unknown>;
    const values = JSON.parse(typeof base[NOT_COUNTED_FIELD] === 'string' ? (base[NOT_COUNTED_FIELD] as string) : '[]') as unknown;
    return Array.isArray(values) ? values.flatMap((v) => (typeof v === 'string' ? parseNotCounted(v) : [])) : [];
  } catch {
    return [];
  }
}

async function syncCardGroups(
  supabase: Awaited<ReturnType<typeof createClient>>,
  eventId: string,
  guestId: string,
  pickedIds: string[],
  /** 👥 The groups the card started with: then only ITS change is made — a group another screen added stays. */
  baseIds?: string[],
): Promise<void> {
  const { data: eventGroups, error: groupsErr } = await supabase
    .from('guest_groups')
    .select('group_id')
    .eq('event_id', eventId);
  if (groupsErr) {
    console.error('updateGuest: groups read failed — memberships left as they were', eventId, guestId, groupsErr.message);
    return;
  }
  const ours = new Set((eventGroups ?? []).map((g) => g.group_id as string));
  const want = new Set(pickedIds.filter((id) => ours.has(id)));
  const { data: rows, error: rowsErr } = await supabase
    .from('guest_group_memberships')
    .select('group_id')
    .eq('guest_id', guestId);
  if (rowsErr) {
    console.error('updateGuest: memberships read failed — left as they were', eventId, guestId, rowsErr.message);
    return;
  }
  const have = new Set((rows ?? []).map((r) => r.group_id as string).filter((id) => ours.has(id)));
  if (baseIds) {
    const was = new Set(baseIds);
    const picked = new Set(pickedIds);
    want.clear();
    for (const id of have) if (!(was.has(id) && !picked.has(id))) want.add(id);
    for (const id of picked) if (!was.has(id) && ours.has(id)) want.add(id);
  }
  const add = [...want].filter((id) => !have.has(id));
  const drop = [...have].filter((id) => !want.has(id));
  if (add.length > 0) {
    const { error } = await supabase
      .from('guest_group_memberships')
      .upsert(add.map((group_id) => ({ group_id, guest_id: guestId })), {
        onConflict: 'group_id,guest_id',
        ignoreDuplicates: true,
      });
    if (error) console.error('updateGuest: group add failed', eventId, guestId, error.message);
  }
  if (drop.length > 0) {
    const { error } = await supabase
      .from('guest_group_memberships')
      .delete()
      .eq('guest_id', guestId)
      .in('group_id', drop);
    if (error) console.error('updateGuest: group remove failed', eventId, guestId, error.message);
  }
}

/** ✉ The chapters the card started with ticked, from its posted base (`invited_chapters`, the autosave's spelling). */
function baseChapterIds(rawBase: FormDataEntryValue | null): string[] {
  try {
    const base = JSON.parse(typeof rawBase === 'string' ? rawBase : '{}') as Record<string, unknown>;
    const values = JSON.parse(typeof base.invited_chapters === 'string' ? base.invited_chapters : '[]') as unknown;
    return Array.isArray(values)
      ? values.flatMap((v) => (typeof v === 'string' ? v.split(',') : [])).map((v) => v.trim()).filter(Boolean)
      : [];
  } catch {
    return [];
  }
}

/**
 * ✉ "INVITED TO ▾" BY CHAPTER (owner 2026-11-02, DECISION_LOG "PER-GUEST "INVITED TO" CHAPTERS") → this guest's
 * exceptions (`guest_chapter_not_invited`, 20271302948959): a chapter on the invitation and NOT ticked is a row; a ticked
 * one has none. Only chapters ON THIS EVENT'S INVITATION are touched — read here, never taken from the form. With a base
 * (the autosave), only THIS screen's change is made (a chapter another host unticked meanwhile stays unticked).
 *
 * The database drops the guest's answer to a chapter they are taken off (so its count stops counting them) and refuses
 * one later; 🪑 taken off every SEATED chapter ("after party only") gives their chair back (`needsNoSeat`).
 * Returns a refusal code, or null when it landed.
 */
async function syncInvitedChapters(
  supabase: Awaited<ReturnType<typeof createClient>>,
  eventId: string,
  guestId: string,
  pickedIds: string[],
  baseIds?: string[],
): Promise<'invited_to_none' | 'invited_to_failed' | null> {
  const [chaptersRes, haveRes] = await Promise.all([
    onlyInvitationChapters(supabase.from('event_schedule_blocks').select('block_id, label, block_type').eq('event_id', eventId)),
    supabase.from('guest_chapter_not_invited').select('block_id').eq('guest_id', guestId),
  ]);
  if (chaptersRes.error || haveRes.error) {
    console.error('updateGuest: invited-to read failed — left as it was', eventId, guestId, (chaptersRes.error ?? haveRes.error)?.message);
    return 'invited_to_failed';
  }
  const chapters = (chaptersRes.data ?? []) as { block_id: string; label: string; block_type: string | null }[];
  const ours = new Set(chapters.map((c) => c.block_id));
  if (ours.size === 0) return null;
  const off = new Set(((haveRes.data ?? []) as { block_id: string }[]).map((r) => r.block_id).filter((id) => ours.has(id)));
  const picked = new Set(pickedIds.filter((id) => ours.has(id)));
  const wantOff = new Set<string>();
  if (baseIds) {
    const was = new Set(baseIds);
    for (const id of ours) {
      const tickedNow = picked.has(id);
      const tickedBefore = was.has(id);
      if (tickedNow === tickedBefore) {
        if (off.has(id)) wantOff.add(id);
      } else if (!tickedNow) wantOff.add(id);
    }
  } else {
    for (const id of ours) if (!picked.has(id)) wantOff.add(id);
  }
  if (wantOff.size >= ours.size) return 'invited_to_none';
  const add = [...wantOff].filter((id) => !off.has(id));
  const drop = [...off].filter((id) => !wantOff.has(id));
  if (add.length > 0) {
    const { error } = await supabase
      .from('guest_chapter_not_invited')
      // event_id is replaced by the database from the chapter; sent only because the column is NOT NULL.
      .upsert(add.map((block_id) => ({ guest_id: guestId, block_id, event_id: eventId })), { onConflict: 'guest_id,block_id', ignoreDuplicates: true });
    if (error) {
      console.error('updateGuest: invited-to remove failed', eventId, guestId, error.message);
      return 'invited_to_failed';
    }
  }
  if (drop.length > 0) {
    const { error } = await supabase.from('guest_chapter_not_invited').delete().eq('guest_id', guestId).in('block_id', drop);
    if (error) {
      console.error('updateGuest: invited-to add failed', eventId, guestId, error.message);
      return 'invited_to_failed';
    }
  }
  // 🪑 Off every seated chapter now (and was not before) → their chair goes back, as a guest who passed away's does.
  const seated = seatedChapterIds(chapters);
  if (add.length > 0 && needsNoSeat(seated, wantOff) && !needsNoSeat(seated, off)) {
    const { error } = await supabase.from('event_seat_assignments').delete().eq('event_id', eventId).eq('guest_id', guestId);
    if (error) console.error('updateGuest: invited-to seat release failed', eventId, guestId, error.message);
  }
  return null;
}

/**
 * The card's Table dropdown → this guest's seat. Written ONLY when the table
 * actually changed: the card autosaves every field on every pause, and
 * re-writing an unchanged seat would throw away the chair number the seat plan
 * chose. A move keeps no chair (the plan places them at the new table); "Not
 * seated" frees it. The table must be one of THIS event's (RLS on the seat row
 * scopes the event, not the table — `restoreGuestRsvpAndSeat` keeps the same
 * check).
 */
async function syncCardTable(
  supabase: Awaited<ReturnType<typeof createClient>>,
  eventId: string,
  guestId: string,
  tableId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { data: current, error: readErr } = await supabase
    .from('event_seat_assignments')
    .select('table_id')
    .eq('event_id', eventId)
    .eq('guest_id', guestId)
    .maybeSingle();
  // Unread is left alone — moving a seat we could not see is worse than not moving it.
  if (readErr) return { ok: false, error: 'seat_failed' };
  const now = (current?.table_id as string | null | undefined) ?? '';
  if (now === tableId) return { ok: true };
  // 🔒 #17: the card's Table pick never moves (or frees) a locked seat.
  try {
    if ((await lockedSeatGuests(supabase, eventId, [guestId])).length > 0) return { ok: false, error: 'seat_locked' };
  } catch {
    return { ok: false, error: 'seat_failed' };
  }
  if (!tableId) {
    const { error } = await supabase
      .from('event_seat_assignments')
      .delete()
      .eq('event_id', eventId)
      .eq('guest_id', guestId);
    return error ? { ok: false, error: 'seat_failed' } : { ok: true };
  }
  const { data: table } = await supabase
    .from('event_tables')
    .select('event_id')
    .eq('table_id', tableId)
    .maybeSingle();
  if (!table || table.event_id !== eventId) return { ok: false, error: 'seat_failed' };
  const { error } = await supabase
    .from('event_seat_assignments')
    .upsert(
      // 🪑 The card's Table pick — placed by hand (lib/seat-why.ts).
      { event_id: eventId, guest_id: guestId, table_id: tableId, seat_number: null, ...placedByCouple() },
      { onConflict: 'event_id,guest_id' },
    );
  return error ? { ok: false, error: 'seat_failed' } : { ok: true };
}

/** A refused seat press is an ANSWER: the card says it under its button and keeps what was typed (`SafeForm`). */
type SeatAnswer = { status: 'error'; message: string } | void;
const seatRefused = (code: string): { status: 'error'; message: string } => ({ status: 'error', message: guestCardErrorCopy(code) });

/**
 * ✉ Since 2026-09-30 (owner, the Fable guest card: "no email to guests") this is
 * offered ONLY on the bride's and groom's own rows — the one way the partner's
 * couple seat can be claimed by their account (`sentByCouple`, below;
 * lib/seat-link-approval.ts). No guest row offers it.
 *
 * Host-initiated email invite (Invite/Join v2). The couple emails this guest a
 * passwordless sign-in link; on click the event is connected to their Setnayan
 * account (via connectEventForUser's email-match). Reuses the exact same
 * machinery as the guest-initiated path — this is just the couple's trigger.
 *
 * Authorized explicitly (couple membership) because sendEventAccountMagicLink
 * uses the service-role client (RLS bypass). The guest must already have an
 * email saved on their row.
 */
export async function inviteGuestByEmailAction(eventId: string, guestId: string) {
  await refuseLimitedHelper(eventId, 'guest_list');
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const backTo = `/dashboard/${eventId}/guests/${guestId}`;
  // Anon-draft boundary: emailing a guest a passwordless sign-in link reaches a
  // third party — a native anonymous principal must secure their plan first.
  if (user.is_anonymous) redirect(`/signup?next=${encodeURIComponent(backTo)}`);

  const supabase = await createClient();
  const { data: membership } = await supabase
    .from('event_members')
    .select('member_type')
    .eq('event_id', eventId)
    .eq('user_id', user.id)
    .eq('member_type', 'couple')
    .maybeSingle();
  if (!membership) return redirect(`/dashboard/${eventId}`);

  const admin = createAdminClient();
  const asking = await letInFirstRefusal(admin, eventId, [guestId], 'send them the link');
  if (asking) return seatRefused(asking);
  const { data: guest } = await admin
    .from('guests')
    .select('email, deleted_at, passed_away')
    .eq('guest_id', guestId)
    .eq('event_id', eventId)
    .maybeSingle();

  // 🕯 Never sent to a guest the couple marked "Passed away" (the card says so).
  if (guest?.passed_away === true) {
    return redirect(`${backTo}?invite=passed_away`);
  }
  const email = (guest?.email as string | null)?.trim();
  if (!guest || guest.deleted_at || !email) {
    return redirect(`${backTo}?invite=no_email`);
  }

  // `sentByCouple`: this is the couple's own door, so the return is signed — the
  // one way a couple seat (the partner's own bride / groom row) can be kept by
  // the account this address belongs to (lib/seat-link-approval.ts).
  const { ok } = await sendEventAccountMagicLink({ eventId, guestId, email, sentByCouple: true });
  revalidatePath(backTo);
  return redirect(`${backTo}?invite=${ok ? 'sent' : 'failed'}`);
}

export async function updateGuest(eventId: string, guestId: string, formData: FormData) {
  await refuseLimitedHelper(eventId, 'guest_list');
  const first_name = clean(formData.get('first_name'));
  const last_name = clean(formData.get('last_name'));
  // Optional name parts (2026-09-14). Editing is authoritative here: whatever
  // the host leaves in the box is stored, and CLEARING a box stores NULL —
  // this is the screen where a wrong auto-split gets corrected, so it must be
  // able to remove a title the parser added, not just add one.
  // 🪪 The card's Title posts ONE key, "Atty.|woman" (lib/guest-title.ts, owner 2026-10-17): the title that prints and
  // the gender that never does. A form without it (an older page) still posts a bare `name_prefix` and leaves the
  // stored gender alone — the database keeps a Mr. / Mrs.'s gender by trigger either way.
  const titled = formData.has('name_title') ? parseTitleKey(formData.get('name_title')) : null;
  const name_prefix = titled ? titled.name_prefix : clean(formData.get('name_prefix')) || null;
  const middle_name = clean(formData.get('middle_name')) || null;
  const name_suffix = clean(formData.get('name_suffix')) || null;
  const display_name = clean(formData.get('display_name')) || null;
  const side = clean(formData.get('side')) as GuestSide;
  let group_category = clean(formData.get('group_category')) as GuestGroupCategory;
  let role = (clean(formData.get('role')) || 'guest') as GuestRole;
  // What the guest wears on their 3D seat-plan avatar. Validate against the
  // closed set (DB CHECK enforces the same) rather than blindly casting.
  // 👗 2026-10-20: the guest card no longer posts it (their attire IS their role's dress code, `guestOutfitOf`), so
  // it is written ONLY when a form posts it — a save of the card must never reset a stored Gown / Suit to neutral.
  const attirePosted = formData.has('attire');
  const attireRaw = clean(formData.get('attire')) || 'neutral';
  const attire: GuestAttire = attireRaw === 'gown' || attireRaw === 'suit' ? attireRaw : 'neutral';
  const email = clean(formData.get('email')) || null;
  const mobile = clean(formData.get('mobile')) || null;
  const meal_preference =
    (clean(formData.get('meal_preference')) || null) as MealPreference | null;
  const dietary_restrictions = clean(formData.get('dietary_restrictions')) || null;
  // Tea-ceremony serving order (Chinese / Tsinoy weddings). Both optional: a
  // free-text relationship label + an integer within-side serve order (lower
  // serves first). Parse seniority defensively — non-numeric / empty → null.
  const relation = clean(formData.get('relation')) || null;
  const seniorityRaw = clean(formData.get('seniority_rank'));
  const seniorityParsed = seniorityRaw ? Number.parseInt(seniorityRaw, 10) : NaN;
  const seniority_rank = Number.isFinite(seniorityParsed) ? seniorityParsed : null;
  const rsvp_status = (clean(formData.get('rsvp_status')) || 'pending') as RsvpStatus;
  // Bride & groom are the foundation of the event — always Attending, never
  // Pending (owner directive 2026-06-03). Force it regardless of the submitted
  // value; the DB trigger (migration 20260725000000) enforces the same, this
  // keeps the action self-consistent.
  let effectiveRsvp: RsvpStatus =
    role === 'bride' || role === 'groom' ? 'attending' : rsvp_status;
  let photo_consent = clean(formData.get('photo_consent')) === 'on';
  // FaceBlock (Salamisim P2) — "blur my face on the Live Photo Wall". The
  // wall's read path reacts to this flag instantly (un-baked tiles hide,
  // fail-closed); the re-bake sweep below restores the newest tiles blurred.
  let faceblock_enabled = clean(formData.get('faceblock_enabled')) === 'on';
  // Minor safeguard (DPIA BV-8, 2026-07-05) — host marks a guest excluded from
  // face recognition (typically a minor). When ON, the guest is never enrolled
  // for auto-tagging and any existing enrolment is revoked below. Collects no age.
  let face_recognition_excluded = clean(formData.get('face_recognition_excluded')) === 'on';
  // 🕯 "Passed away" (owner 2026-09-25) — LISTED, never counted, seated or sent
  // to. The card offers it to everyone but the couple, and the couple can never
  // carry it: they are the event, always attending (see `effectiveRsvp`).
  let passed_away =
    role !== 'bride' && role !== 'groom' && clean(formData.get('passed_away')) === 'on';
  // Plus-one toggle · owner directive 2026-05-23 PM. Host approves
  // permission only; the +1's name + RSVP confirmation lands on the
  // public RSVP widget (PR B follow-up). Toggling OFF is non-
  // destructive — we unflag the primary but DO NOT soft-delete any
  // existing +1 guest row that's already linked via plus_one_of_guest_id.
  // That row stays on the list so the host can manually remove it if
  // they're sure (defends against accidental loss of a real RSVP'd +1
  // to a stray checkbox toggle).
  // Extra seats, 0–4 (owner 2026-09-21). A form rendered before the choice
  // replaced the checkbox still posts `plus_one_allowed` — honour it as one.
  const rawCount = clean(formData.get('plus_one_count'));
  const parsedCount = rawCount === '' ? Number.NaN : Number(rawCount);
  // Old forms write the BOOLEAN, so the DB trigger's "on again never shrinks
  // a +3" still protects them; a count is written only when one was chosen.
  const plusOneWrite =
    Number.isInteger(parsedCount) && parsedCount >= 0 && parsedCount <= 4
      ? { plus_one_count: parsedCount }
      : { plus_one_allowed: clean(formData.get('plus_one_allowed')) === 'on' };
  /* 🔒 The hosts' private note. Written by a host's save alone, and only when the form carries the box: a card without it
     (a helper's, a coordinator's, or one whose note could not be read) leaves what is stored exactly as it is. */
  const notes = clean(formData.get('notes')) || null;
  const noteRead = formData.has('notes') ? await readGuestNotes(eventId, [guestId]) : null;
  const notePosted = noteRead !== null && noteRead.state !== 'not_yours';
  /* 💌 The hosts' note TO this guest (owner 2026-10-20) — shown on their own Me page. Written ONLY when this form
     carries the box: a form without it (an older page, a stale tab) leaves what is stored exactly as it is, never
     nulls it. 500 characters, the column's own CHECK — cut here so a long paste never refuses the whole card. */
  const hostNotePosted = formData.has('host_note_for_guest');
  const host_note_for_guest = clean(formData.get('host_note_for_guest')).slice(0, HOST_NOTE_MAX) || null;
  // Custom tags RETIRED 2026-05-23 PM — owner directive: tags now
  // auto-derived from side/group/role/table at render time, host can't
  // pick free-text. Legacy column stays in schema (no migration) but
  // we no longer read or write from this update path. Existing rows'
  // custom_tags values are preserved (the column simply doesn't appear
  // in the .update() call below so it's left untouched).
  const invited_to_blocks = parseInvitedToBlocks(formData);
  /*
   * ✓ THREE FIELDS THE CARD NOW EDITS IN PLACE (owner 2026-09-30, the Fable
   * guest card: "Also serves as" and Groups as checkmark dropdowns, the Table a
   * dropdown right on the card). A multi-choice posts ONE comma-joined value
   * (`extra_roles`, `group_ids`), so the autosave's undo — which restores one
   * value per named input — puts it back whole. Each travels with a `*_posted` marker, because
   * a multi-choice with nothing ticked posts NOTHING — without the marker "the
   * host unticked every group" and "this form has no Groups control" (the
   * standalone route before this change, a stale tab) would be the same absence,
   * and the second would wipe every membership. No marker → the field is left
   * exactly as it is.
   */
  const extraRolesPosted = clean(formData.get('extra_roles_posted')) === '1';
  const groupsPosted = clean(formData.get('groups_posted')) === '1';
  // 🍽 "Not counted for ▾" (owner 2026-11-02) — the same marker rule: no marker, nothing changed (`lib/guest-not-counted.ts`).
  const notCountedPosted = clean(formData.get(NOT_COUNTED_POSTED)) === '1';
  const tablePosted = clean(formData.get('table_posted')) === '1';
  const invitedChaptersPosted = clean(formData.get('invited_chapters_posted')) === '1';
  const postedTableId = clean(formData.get('table_id'));
  // 🔢 The card's Priority (seat plan 2a): 1–4, or empty = their role's. Same marker rule as the Table.
  const priorityPosted = clean(formData.get('priority_posted')) === '1';
  const postedPriority = clean(formData.get('seating_priority'));

  /**
   * AUTOSAVE (2026-09-22). The guest card has no Save button — it posts this
   * same action, with this same full FormData, on a debounce. Two fields tell
   * us so:
   *
   *   `quiet`     — on SUCCESS, revalidate and RETURN instead of redirecting.
   *                 A redirect on every pause remounts the form and throws the
   *                 caret away mid-word. Errors still redirect, because an error
   *                 has to be seen, and losing focus to show it is the right
   *                 trade. Absent (the standalone route) = behave exactly as
   *                 before.
   *   `return_to` — where an error lands, so a failed save appears on the card
   *                 the host is looking at rather than on some other page.
   *
   * ⚠ `return_to` arrives from a form and is therefore untrusted: it is pinned
   * to this event's own guest routes, so it can never be turned into an open
   * redirect. Anything else falls back to the standalone detail route.
   */
  const quiet = clean(formData.get('quiet')) === '1';
  const detailRoute = `/dashboard/${eventId}/guests/${guestId}`;
  const requestedReturn = clean(formData.get('return_to'));
  const backTo =
    requestedReturn.startsWith(`/dashboard/${eventId}/guests`) &&
    isSafeNext(requestedReturn)
      ? requestedReturn
      : detailRoute;
  /* A refusal. Non-quiet: the redirect it always was, carrying `?error=`. QUIET (the autosave): RETURNED, not redirected — a redirect
     navigates the card away (blank for a second and a half, the app-wide error toast, the typed words gone); a returned refusal
     leaves the card, and what was typed, where it is, and the autosave says "Couldn’t save" once. Same codes, same sentences. */
  const refuse = (error: string) => (quiet ? { refused: error } : redirect(`${backTo}?error=${encodeURIComponent(error)}`));

  /* 🪪 A +1 SEAT MAY BE SAVED WITH ITS NAME BOXES EMPTY (owner 2026-10-21: "there is no last name yet until we type on
     it"). The card shows an unnamed seat's First and Last empty, so a save of its Mobile posts them empty — whether that is
     "keep the seat open" or a name cleared by accident is the ROW's to say, read below (`plusOneNameSave`) — the refusal
     decides it. The card says it drew a +1 seat (`plus_one_seat`); that only DEFERS the refusal to the row read below — a
     post that says so for a row that is not a seat is refused there, the same words. Anyone else is refused right here,
     first, before any read, exactly as before. */
  const namesMissing = !first_name || !last_name;
  if (namesMissing && clean(formData.get('plus_one_seat')) !== '1') {
    return refuse('missing_name');
  }
  // 🔑 THE FORM AND THE ACTION MUST ANSWER THIS THE SAME WAY. The Side control
  // is absent on an event whose role set names no side principals, so an action
  // that still REQUIRED one would refuse a save the screen had no way to
  // satisfy — a hidden field and a silent refusal, which is worse than asking.
  // Same helper as the form, so the two cannot drift.
  const sideResult = resolveSubmittedSide(await resolveRoleSetForEvent(eventId), side);
  if (!sideResult.ok) {
    return refuse(sideResult.error);
  }
  const resolvedSide = sideResult.side;
  if (!GROUP_VALUES.includes(group_category)) {
    return refuse('missing_group');
  }
  const roleSet = await resolveRoleSetForEvent(eventId);
  // 🧩 A role this copy of the app does not know yet may only be KEPT — held against the row below, once it is read.
  const keepsUnknownRole = !isKnownRole(role);
  if (!keepsUnknownRole && !roleSet.offeredRoles.includes(role)) {
    return refuse('invalid_role');
  }
  if (!RSVP_VALUES.includes(rsvp_status)) {
    return refuse('invalid_rsvp');
  }
  if (meal_preference && !MEAL_VALUES.includes(meal_preference)) {
    return refuse('invalid_meal');
  }
  // "Also serves as" — offered roles only, never the primary role twice, and
  // never a one-per-event role (the `guests_extra_roles_no_singletons` CHECK
  // would refuse the whole save; dropping it here keeps the rest of the save).
  const extra_roles: GuestRole[] = extraRolesPosted
    ? [
        ...new Set(
          clean(formData.get('extra_roles'))
            .split(',')
            .map((v) => v.trim() as GuestRole)
            .filter(
              (r) => r !== role && roleSet.offeredRoles.includes(r) && !SINGLETON_GUEST_ROLES.includes(r),
            ),
        ),
      ]
    : [];

  const supabase = await createClient();
  const asking = await letInFirstRefusal(supabase, eventId, [guestId], 'change their details');
  if (asking) return refuse(asking);
  // A finalized list refuses a seat change BEFORE anything on this form is
  // saved (owner 2026-09-21). Below the NAMED seats is allowed since 2026-09-29
  // — the named people are kept, never removed by a number.
  // 🚫 …and a +1 is refused ANY seat of their own (owner 2026-10-21) — the number, or an old form's on-box, which the
  // DB trigger turns into "at least one" (`guests_plus_one_count_sync`).
  if (typeof plusOneWrite.plus_one_count === 'number') {
    const check = await checkExtraSeats(supabase, eventId, guestId, plusOneWrite.plus_one_count);
    if (!check.ok) return refuse(check.error);
  } else if (plusOneWrite.plus_one_allowed) {
    const check = await checkExtraSeats(supabase, eventId, guestId, (now) => Math.max(1, now));
    if (!check.ok) return refuse(check.error);
  }
  // Smart seat-plan Phase 5: snapshot the tier-affecting fields before the write
  // so we only re-place the guest when role / group_category actually changed.
  // ── rsvp_status / rsvp_responded_at ride along on the SAME read, for the SAME
  // reason one field over: this form saves fifteen unrelated things, and only an
  // actual change of ANSWER may move the date attached to that answer.
  const { data: prevGuest } = await supabase
    .from('guests')
    // faceblock_enabled + the guest's own name and address ride along for owner
    // ruling 4 (2026-08-17): a guest must be TOLD when somebody else switches
    // their blur back off. Nobody should learn it by seeing their own face on a
    // screen at the venue.
    // ── photo_consent + face_recognition_excluded ride along for S14 (`04` §3):
    // this form is the ONLY writer of `photo_consent = false` in the product, and
    // a withdrawal has to reach the story, the recap, the keepsake and the share
    // card. Reading the old value is what lets us tell a real consent change from
    // a host correcting a phone number, so an ordinary edit does not throw four
    // public caches away.
    // 👥 …and every column the card compares (`GUEST_CARD_COMPARED_COLUMNS`), for the merge below.
    .select(
      [
        ...new Set([
          'role', 'group_category', 'rsvp_status', 'rsvp_responded_at', 'faceblock_enabled', 'photo_consent',
          'face_recognition_excluded', 'passed_away', 'name_prefix', 'plus_one_of_guest_id', 'plus_one_name_confirmed_at',
          ...GUEST_CARD_COMPARED_COLUMNS,
        ]),
      ].join(', '),
    )
    .eq('event_id', eventId)
    .eq('guest_id', guestId)
    .maybeSingle<Record<string, unknown> & {
      role: GuestRole; group_category: GuestGroupCategory; rsvp_status: RsvpStatus; rsvp_responded_at: string | null;
      faceblock_enabled: boolean; photo_consent: boolean; face_recognition_excluded: boolean; passed_away: boolean; name_prefix: string | null;
    }>();

  if (keepsUnknownRole && prevGuest?.role !== role) return refuse('invalid_role');
  // 🧩 An extra role this copy of the app does not know yet was never on the card, so this save keeps it.
  for (const r of (prevGuest?.extra_roles as string[] | null) ?? []) if (!isKnownRole(r)) extra_roles.push(r as GuestRole);

  /**
   * 👥 TWO HOSTS NEVER OVERWRITE EACH OTHER (owner 2026-10-18 — `lib/guest-card-merge.ts`). The card posts the card it
   * started from (`base`); only the columns whose fields THIS screen changed are written, every other column keeps what
   * the row holds now — another host's edit, or the guest's own answer from their phone. A post without a base (the
   * standalone route, an older page) is written whole, as before. Everything below that reads a value this save does
   * NOT write — consent, the blur, the role, the answer — reads the ROW's, never the stale card's.
   */
  /* 🪪 What this save does to a +1 seat's name (null for everyone else — written as before). The card drew the seat's
     stand-ins ("TBA" · "+1" · "+1 · TBA") as EMPTY boxes, so the row is compared in that same spelling: an empty box over a
     stand-in is "nobody changed it", never "another screen moved it". 🔒 lib/an-unnamed-plus-one-has-no-name.test.ts */
  const seatName = plusOneNameSave(
    (prevGuest as unknown as Parameters<typeof plusOneNameSave>[0]) ?? null,
    { first_name, last_name, display_name },
    new Date().toISOString(),
  );
  if ((namesMissing && !seatName) || seatName?.kind === 'missing') return refuse('missing_name');
  const cardRow = prevGuest && seatName
    ? (() => {
        const typed = seatNameAsTyped(prevGuest as unknown as Parameters<typeof seatNameAsTyped>[0]);
        return { ...prevGuest, first_name: typed.first_name, last_name: typed.last_name, display_name: typed.display_name };
      })()
    : (prevGuest ?? null);
  // 🔒 A host's card is compared with the note as it stands now; nobody else's card carries one.
  const comparedRow = cardRow && noteRead?.state === 'read' ? { ...cardRow, notes: noteRead.notes.get(guestId) ?? null } : cardRow;
  const merge = guestCardMerge(formData.get(MERGE_BASE_FIELD), formData, comparedRow);
  const writes = (column: string) =>
    guestColumnWritten(column, merge) || (seatName?.kind === 'named' && seatName.force.includes(column));
  if (merge.based && prevGuest) {
    if (!writes('role')) role = prevGuest.role;
    if (!writes('group_category')) group_category = prevGuest.group_category;
    if (!writes('rsvp_status')) effectiveRsvp = prevGuest.rsvp_status;
    if (!writes('photo_consent')) photo_consent = prevGuest.photo_consent;
    if (!writes('faceblock_enabled')) faceblock_enabled = prevGuest.faceblock_enabled;
    if (!writes('face_recognition_excluded')) face_recognition_excluded = prevGuest.face_recognition_excluded;
    if (!writes('passed_away')) passed_away = prevGuest.passed_away === true;
  }

  /**
   * 🔴 THE DATE MUST SURVIVE A SAVE THAT DID NOT TOUCH THE ANSWER.
   *
   * This payload used to write `now()` unconditionally whenever the answer was
   * attending or declined — so a host opening a guest in December to correct a
   * phone number moved a March reply to December. Nobody could see it until the
   * date was put on screen; a stamp that nothing reads cannot be caught lying.
   *
   * Three cases, and the third is the fix:
   *   · not attending/declined  → null. The stamp means "an answer is on record",
   *     and pending/maybe is not one. Unchanged behaviour, and the reason an
   *     absent value must never be rendered as "hasn't replied".
   *   · the answer CHANGED      → stamp now. That is what the column is for.
   *   · the answer is the SAME  → keep whatever was already there, INCLUDING null.
   *     Stamping an untouched answer invents a date; a row that never had one is
   *     honestly blank and must stay blank rather than gain today's.
   *
   * ⚖ IF THE READ FAILED we stamp — deliberately. `prevGuest` is null on a read
   * error, so the comparison reports "changed" and the old behaviour returns.
   * That is the safe direction: the alternative writes null and DESTROYS a
   * correct date because a SELECT failed. A stale date is wrong; a deleted one
   * is gone.
   */
  const answerIsOnRecord = ['attending', 'declined'].includes(effectiveRsvp);
  const answerChanged = prevGuest?.rsvp_status !== effectiveRsvp;
  const rsvp_responded_at = !answerIsOnRecord
    ? null
    : answerChanged
      ? new Date().toISOString()
      : ((prevGuest?.rsvp_responded_at as string | null) ?? null);
  /* 🔒 A LINKED PERSON KEEPS THEIR OWN NAME — a plus-one who linked (owner
     2026-09-29, DECISION_LOG "OWNER ANSWERS — TEN OPEN QUESTIONS" (10): *"if
     connected to an account, cannot change anymore"*), or any row whose linked
     account's profile holds a formal name (owner 2026-09-30). The host sees it
     read-only ("From their account"); this is the refusal behind that
     screen — the name keys are left OUT of the write, so what is stored stays. */
  const nameLocked = await linkedNameLocked(createAdminClient(), eventId, guestId);
  const wholeCard: Record<string, unknown> = {
      ...(nameLocked ? {} : { first_name, last_name, name_prefix, middle_name, name_suffix, display_name }),
      // The gender rides with the title. A linked person's title is theirs, so only its woman / man is written —
      // and only when the posted title IS the stored one (the card narrows their pick to it).
      ...(titled && (!nameLocked || titled.name_prefix === ((prevGuest?.name_prefix as string | null) ?? null))
        ? { gender: titled.gender }
        : {}),
      side: resolvedSide,
      group_category,
      role,
      ...(attirePosted ? { attire } : {}),
      email,
      mobile,
      meal_preference,
      dietary_restrictions,
      relation,
      seniority_rank,
      rsvp_status: effectiveRsvp,
      photo_consent,
      faceblock_enabled,
      face_recognition_excluded,
      passed_away,
      ...plusOneWrite,
      ...(hostNotePosted ? { host_note_for_guest } : {}),
      invited_to_blocks,
      ...(extraRolesPosted ? { extra_roles } : {}),
      rsvp_responded_at,
  };
  // 🪪 A +1 seat: its name columns are what `plusOneNameSave` decided — only what was typed, never a stand-in as a typed
  // name; an unnamed seat's stored stand-ins are left exactly as they are.
  if (!nameLocked && seatName) {
    delete wholeCard.first_name;
    delete wholeCard.last_name;
    delete wholeCard.display_name;
    Object.assign(wholeCard, seatName.columns);
  }
  // 🔒 The private note first: if it can't be kept, the card says so and nothing else of this save is written.
  if (notePosted && writes('notes') && (await saveGuestNote(eventId, guestId, notes)) === 'not_saved') return refuse('note_failed');
  const { data: updatedRows, error } = await supabase
    .from('guests')
    .update({
      // 👥 Only what this screen changed (every column when the post had no base).
      ...Object.fromEntries(Object.entries(wholeCard).filter(([column]) => writes(column))),
      // 🖐 MARKED BY YOU (owner 2026-10-21): a reply this card CHANGED is the host's — "Attending · Marked by you".
      // An untouched answer keeps whoever gave it (a guest's own yes stays theirs); "No reply" carries no mark.
      ...(writes('rsvp_status') && answerChanged ? { rsvp_set_by: effectiveRsvp === 'pending' ? null : 'host' } : {}),
      updated_at: new Date().toISOString(),
    })
    .eq('event_id', eventId)
    .eq('guest_id', guestId)
    .select('guest_id');

  if (error) {
    // The partial unique indexes (bride/groom: migration 20260531010000;
    // Muslim wali/imam/wakil: 20270308998862) raise 23505 (unique_violation)
    // when a second singleton is set. Rewrite the cryptic constraint name into
    // something the couple can act on; everything else falls through.
    const dupRole =
      (error as { code?: string }).code === '23505'
        ? singletonRoleFromIndexError(error.message)
        : null;
    const friendly = dupRole
      ? singletonRoleDuplicateMessage(dupRole)
      : error.message;
    return refuse(friendly);
  }

  // AUTHORIZATION GATE. The RLS-scoped UPDATE above is the edit-authorization
  // check, but a caller WITHOUT couple/coordinator-edit rights matches 0 rows
  // and returns NO error — so `!error` is not proof of authorization. The
  // service-role biometric mutations below (r2Delete + hard-delete of face
  // enrolments) bypass RLS, so they MUST NOT run unless the RLS UPDATE
  // actually touched the row. Require a returned row before proceeding;
  // otherwise an unauthorized caller could wipe an arbitrary guest's
  // biometrics/selfie via this action.
  if (!updatedRows || updatedRows.length === 0) {
    return refuse('not_authorized');
  }

  // RA 10173 governance — biometric withdrawal. Two host toggles reach here, and
  // they must be handled DIFFERENTLY (the old code merely set `revoked_at` for
  // both, which left `face_vector` + the full-res R2 selfie sitting in storage
  // indefinitely — the matcher ignored them, but the biometric data survived):
  //
  //  • photo_consent OFF → the selfie must go ENTIRELY. Delete the R2 selfie
  //    objects behind every enrolment for this guest (best-effort; deleting the
  //    row alone orphans the object), then HARD-DELETE the enrolment rows
  //    (destroying face_vector). The selfie display photo is nulled just below.
  //  • face_recognition_excluded, photo consent RETAINED → stop biometric
  //    processing only: revoke + NULL the face_vector, but KEEP the selfie image
  //    (it's still a consented display photo, and it shares the R2 object with
  //    the enrolment asset — deleting it would break the retained photo).
  //
  // Run the biometric mutations through the SERVICE-ROLE admin client, NOT the
  // user JWT. The guests UPDATE above is the edit-authorization gate — it only
  // succeeds for a couple (couple_writes_guest) OR a co-host/coordinator with
  // guest_list='edit' (guests_moderator_write is FOR ALL, migration
  // 20261129003000). But the ONLY write policy on guest_face_enrollments is
  // couple_writes_face_enrollment (couple/admin-only, migration 20260901000000)
  // — a coordinator's enrolment DELETE would silently match 0 rows under the
  // user JWT, leaving face_vector alive with revoked_at NULL (matcher still
  // treats it live) while r2Delete (not RLS-gated) already removed the selfie:
  // a dangling asset + a retained biometric — the exact RA 10173 gap this closes.
  // Mirrors how the account-deletion purge (admin/users/actions.ts) uses the
  // admin client. Gated on the already-succeeded, edit-authorized guests update;
  // still hard-scoped to (event_id, guest_id). Best-effort throughout.
  const bioAdmin = createAdminClient();
  if (!photo_consent) {
    const { data: enrols } = await bioAdmin
      .from('guest_face_enrollments')
      .select('id, asset_url')
      .eq('event_id', eventId)
      .eq('guest_id', guestId);
    // 🔒 ONLY THIS GUEST'S OWN SELFIE (2026-09-10) — see planFaceSelfieDelete.
    // A ref outside `events/<event>/guest-selfies/<guest>/` is NOT deleted, and
    // its row is not hard-deleted either (a cleared pointer to a file we kept
    // says nothing about whose it is): it is revoked with its vector nulled, so
    // the biometric still goes.
    const keptIds: number[] = [];
    for (const row of enrols ?? []) {
      const r = row as { id: number; asset_url?: string | null };
      const decision = planFaceSelfieDelete({
        event_id: eventId,
        guest_id: guestId,
        asset_url: r.asset_url ?? null,
      });
      if (!decision) continue;
      if (!decision.ok) {
        keptIds.push(r.id);
        console.warn('[guest-consent] REFUSED a selfie ref outside this guest’s own folder — kept', {
          eventId,
        });
        continue;
      }
      try {
        await executeCleanupDelete(decision.target);
      } catch {
        /* best-effort — a storage hiccup must not block consent withdrawal */
      }
    }
    if (keptIds.length > 0) {
      await bioAdmin
        .from('guest_face_enrollments')
        .update({ revoked_at: new Date().toISOString(), face_vector: null, vector_model: null })
        .in('id', keptIds);
    }
    let removeRows = bioAdmin
      .from('guest_face_enrollments')
      .delete()
      .eq('event_id', eventId)
      .eq('guest_id', guestId);
    if (keptIds.length > 0) removeRows = removeRows.not('id', 'in', `(${keptIds.join(',')})`);
    await removeRows;
  } else if (face_recognition_excluded) {
    await bioAdmin
      .from('guest_face_enrollments')
      .update({ revoked_at: new Date().toISOString(), face_vector: null, vector_model: null })
      .eq('event_id', eventId)
      .eq('guest_id', guestId)
      .is('revoked_at', null);
  }
  // Turning photo consent OFF additionally clears the selfie display photo (a
  // Gmail avatar, display-only + non-biometric, is left intact). A face-
  // recognition EXCLUSION does NOT delete the guest's photo — it only stops
  // biometric enrolment (handled above).
  if (!photo_consent) {
    await supabase
      .from('guests')
      .update({
        photo_url: null,
        photo_source: null,
        photo_updated_at: new Date().toISOString(),
      })
      .eq('event_id', eventId)
      .eq('guest_id', guestId)
      .eq('photo_source', 'selfie');
  }

  // FaceBlock ON ⇒ existing wall tiles without a baked blur derivative are
  // hidden from the projection at the next read (fail-closed, instant). The
  // bounded sweep re-bakes the NEWEST tiles in the background so the wall
  // doesn't go dark; already-baked rows short-circuit, so re-saving with the
  // box still checked is cheap.
  if (faceblock_enabled) {
    after(async () => {
      // Hide this guest as the PUBLIC author of every Kwento they wrote (P2
      // parity with the wall) — best-effort, must not block the wall re-bake.
      try {
        const { createAdminClient } = await import('@/lib/supabase/admin');
        await createAdminClient().rpc('set_guest_messages_hidden_by_faceblock', {
          p_guest_id: guestId,
        });
      } catch {
        /* message-hide is best-effort; the wall re-bake below is the priority */
      }
      const { rebakeWallForEvent } = await import('@/lib/face-blur');
      await rebakeWallForEvent(eventId);
    });
  }

  /**
   * FaceBlock switched OFF by somebody who is not the guest — NO EMAIL.
   *
   * Owner ruling 4 of 2026-08-17 had the guest told by email on the ON → OFF
   * transition. REMOVED 2026-10-02 (DECISION_LOG "FIVE AUDIT QUESTIONS
   * ANSWERED" #1, on top of 2026-09-29 "No email. Either use the qr and link
   * only"): the face-unblur notice to a guest is stopped, and the send code is
   * deleted rather than left dormant. The guest's own switch ("Blur my face on
   * the screens", on their invitation page) is unchanged and still reachable.
   */

  // Phase 2 (person-graph · flag-off in prod): naming a bride/groom may complete
  // the SPOUSE connection PROPOSAL (once both principals resolve to a person).
  // Idempotent + flag-guarded + host-authorized inside the action; runs after
  // the response so it never delays the save. No-ops until both sides link.
  if ((role === 'bride' || role === 'groom') && peopleConnectionsEnabled()) {
    after(async () => {
      try {
        await generateEventConnections(eventId);
      } catch {
        /* non-blocking — edges regenerate idempotently on the next role/roster edit */
      }
    });
  }

  // 🕯 MARKED "PASSED AWAY" → THEIR CHAIR IS GIVEN BACK. The seat plan reads the
  // living list (`fetchGuestsByEvent`), so a seat row left behind would be a
  // chair held for nobody that no screen can show. Only on the change itself;
  // un-marking hands them to the reconcile below like any returning guest.
  const passedAwayMoved = prevGuest != null && (prevGuest.passed_away === true) !== passed_away;
  if (passedAwayMoved && passed_away) {
    const { error: seatError } = await supabase
      .from('event_seat_assignments')
      .delete()
      .eq('event_id', eventId)
      .eq('guest_id', guestId);
    if (seatError) console.error('updateGuest: passed-away seat release failed', eventId, guestId, seatError.message);
  }

  // Smart seat-plan Phase 5: role + group_category drive the seating tier — re-place
  // this guest (and their +1) only when one of those actually changed on this save.
  if (
    prevGuest &&
    (prevGuest.role !== role || prevGuest.group_category !== group_category || (passedAwayMoved && !passed_away))
  ) {
    await applyReconcileForEvent(supabase, eventId, { reseatGuestIds: [guestId] });
  }
  // ✓ Groups and Table, as picked on the card (see the `*_posted` note above).
  // 👥 With a base: only when this screen changed them, and Groups as ITS change (added / taken off) on today's list.
  if (groupsPosted && (!merge.based || merge.changed.has('group_ids'))) {
    await syncCardGroups(
      supabase,
      eventId,
      guestId,
      clean(formData.get('group_ids'))
        .split(',')
        .map((v) => v.trim())
        .filter(Boolean),
      merge.based ? baseGroupIds(formData.get(MERGE_BASE_FIELD)) : undefined,
    );
  }
  // ✉ "Invited to ▾" by chapter (owner 2026-11-02) — with a base, only when this screen changed it.
  if (invitedChaptersPosted && (!merge.based || merge.changed.has('invited_chapters'))) {
    const refused = await syncInvitedChapters(
      supabase,
      eventId,
      guestId,
      clean(formData.get('invited_chapters'))
        .split(',')
        .map((v) => v.trim())
        .filter(Boolean),
      merge.based ? baseChapterIds(formData.get(MERGE_BASE_FIELD)) : undefined,
    );
    if (refused) return refuse(refused);
    revalidatePath(`/dashboard/${eventId}/seating`);
  }
  // 🍽 "Not counted for ▾", as ticked on the card — never for the couple (always counted), and with a base only as THIS
  // screen's change (a tick another host added stays).
  if (notCountedPosted && role !== 'bride' && role !== 'groom' && (!merge.based || merge.changed.has(NOT_COUNTED_FIELD))) {
    await syncCardNotCounted(
      supabase,
      eventId,
      guestId,
      parseNotCounted(clean(formData.get(NOT_COUNTED_FIELD))),
      merge.based ? baseNotCounted(formData.get(MERGE_BASE_FIELD)) : undefined,
    );
  }
  if (tablePosted && (!merge.based || merge.changed.has('table_id')) && !passed_away && effectiveRsvp !== 'declined') {
    const seated = await syncCardTable(supabase, eventId, guestId, postedTableId);
    if (!seated.ok) return refuse(seated.error);
  }
  if (priorityPosted && (!merge.based || merge.changed.has('seating_priority'))) {
    const value = ['1', '2', '3', '4'].includes(postedPriority) ? Number(postedPriority) : null;
    const { error: prioErr } = await supabase.from('guests').update({ seating_priority: value }).eq('guest_id', guestId).eq('event_id', eventId);
    if (prioErr) return refuse('seat_failed');
  }

  // ⚖ "+ will have seats beside the person invited" — one seat row per extra
  // seat, seated beside this guest (a no-op when the number did not change).
  await syncExtraSeats(supabase, eventId, guestId);

  revalidatePath(`/dashboard/${eventId}/guests`);
  if (tablePosted || priorityPosted) revalidatePath(`/dashboard/${eventId}/seating`);
  revalidatePath(backTo);

  /*
    ══ A WITHDRAWAL COMES DOWN EVERYWHERE (`04` §3 · `07` Q6 · 08 step 4.1) ═══

    🔴 THIS FORM IS THE ONLY WRITER OF `photo_consent = false` IN THE PRODUCT,
    and until now it revalidated the guest list and the page it came from — both
    of them host screens. Nothing public. So a guest who asked the couple to take
    their photograph out of the story stayed in it until whichever cache expired
    first, and the printable keepsake was the slowest of them.

    ⚖ ONLY WHEN A CONSENT FIELD ACTUALLY MOVED. This action saves fifteen
    unrelated things; bumping the story's version and dropping four public caches
    on every phone-number correction would move the share-card address for no
    reason, and on a big roster edit it would do it hundreds of times.

    ⚠ A FAILED READ COUNTS AS CHANGED, the same safe direction the RSVP stamp
    above takes: `prevGuest` is null when the SELECT was refused, and doing too
    much cache work is recoverable where leaving a withdrawn guest on a public
    page is not.
  */
  const consentMoved =
    !prevGuest ||
    prevGuest.photo_consent !== photo_consent ||
    prevGuest.faceblock_enabled !== faceblock_enabled ||
    prevGuest.face_recognition_excluded !== face_recognition_excluded;
  if (consentMoved) await everyCopyIsNowStale(eventId);

  // Autosave: the card stays open and the caret stays where it was. The paths
  // that matter were already revalidated above, so there is nothing left to do
  // but stop — and NOT redirect.
  if (quiet) return;

  // Owner directive 2026-05-22: when information is saved on guest,
  // it needs to return to guest list. The guests list page consumes
  // ?saved=1 to render a "Saved." flash banner.
  return redirect(`/dashboard/${eventId}/guests?saved=1`);
}

// `softDeleteGuest` — the card's second remove path — is RETIRED (owner
// 2026-10-03, DECISION_LOG "A HOST CAN DELETE A GUEST WHO ALREADY ACCEPTED").
// It kept the "reset their RSVP first" rule the owner retired and had no Undo.
// Every delete now goes through `bulkSoftDeleteGuestsForUndo` (../groups-actions)
// via `useGuestRemoval` (../_components/guest-delete.tsx).


/**
 * 🔁 GIVE THIS SPOT TO SOMEONE ELSE (guest pathway, owner DECISION_LOG
 * 2026-09-26: *"if there is a person who never replied and we want to give the
 * seat to someone else, so they can be part of the list and replace the count
 * from the person who did not reply to them, like a reassign."* → *"correct."*).
 *
 * Reached through `releaseGuestClaim` when the form carries `swap_name` — the
 * same door, so the swap costs no new server-action export. The rules:
 *
 *   · ONLY a guest who has NOT replied (`rsvp_status = 'pending'`). A confirmed
 *     guest cannot be swapped this way — nor one who declined: they replied.
 *   · The new person takes the SAME row — table, seat, side, role, groups and
 *     place in the count all stay; nothing is re-counted.
 *   · A NEW KEY: `rotate_guest_qr_token` runs FIRST and its failure aborts —
 *     the old QR, the old link and any session minted from them stop working
 *     (`lib/guest-session.ts` checks the token on every read).
 *   · The old person is NOT notified, and everything that was theirs goes:
 *     their account's hold on the seat (`event_members`), their person link,
 *     email, mobile, photo and notes.
 *   · Allowed after the final-count lock (the count does not change) — up to
 *     the day, never after it.
 */
async function giveSpotToSomeoneElse(eventId: string, guestId: string, newName: string): Promise<SeatAnswer> {
  // Authorisation is RLS: a caller who is not a host of this event reads nothing.
  const supabase = await createClient();
  const { data: row, error: readErr } = await supabase
    .from('guests')
    .select('guest_id, rsvp_status')
    .eq('event_id', eventId)
    .eq('guest_id', guestId)
    .is('deleted_at', null)
    .maybeSingle();
  if (readErr || !row) return seatRefused('swap_failed');
  if ((row as { rsvp_status: string }).rsvp_status !== 'pending') return seatRefused('swap_replied');

  const parsed = parsePersonName(newName);
  if (!parsed.firstName) return seatRefused('swap_needs_name');

  const admin = createAdminClient();
  const { data: ev } = await admin.from('events').select('event_date').eq('event_id', eventId).maybeSingle();
  const day = ((ev?.event_date as string | null) ?? '').slice(0, 10);
  if (day && manilaTodayISO() > day) return seatRefused('swap_after_day');

  // 1. A NEW KEY FIRST. If this fails nothing else happens.
  const { data: rpcData, error: rpcError } = await supabase.rpc('rotate_guest_qr_token', { p_guest_id: guestId });
  const rotated = rpcData as { ok?: boolean; qr_token?: string } | null;
  if (rpcError || !rotated?.ok || typeof rotated.qr_token !== 'string') return seatRefused('swap_failed');

  // 2. The old person's account lets go of the seat.
  const { error: memberErr } = await admin
    .from('event_members')
    .delete()
    .eq('event_id', eventId)
    .eq('guest_id', guestId)
    .eq('member_type', 'guest');
  if (memberErr) return seatRefused('swap_half');

  // 3. The row becomes the new person's. Seat, table, side, role, groups and
  //    count are untouched; everything that was the old person's is cleared.
  const { data: given, error: updErr } = await admin
    .from('guests')
    .update({
      first_name: parsed.firstName,
      last_name: parsed.lastName || '—',
      name_prefix: parsed.prefix || null,
      middle_name: parsed.middleName || null,
      name_suffix: parsed.suffix || null,
      // The old person's woman / man is not the new person's (a "Mr." / "Mrs." sets it again by trigger).
      gender: null,
      display_name: null,
      person_id: null,
      email: null,
      mobile: null,
      photo_url: null,
      photo_source: null,
      photo_updated_at: null,
      photo_set_by_user_id: null,
      plus_one_name: null,
      dietary_restrictions: null,
      guest_note: null,
      // 💌 The hosts' note was written to the OLD person — the new one never reads it (owner 2026-10-20).
      host_note_for_guest: null,
      meal_preference: 'no_preference',
      rsvp_responded_at: null,
      invitation_sent_at: null,
      updated_at: new Date().toISOString(),
    })
    .eq('guest_id', guestId)
    .eq('event_id', eventId)
    .eq('rsvp_status', 'pending')
    .select('guest_id');
  if (updErr || !given?.length) return seatRefused('swap_half');

  revalidatePath(`/dashboard/${eventId}/guests/${guestId}`);
  revalidatePath(`/dashboard/${eventId}/guests`);
  redirect(`/dashboard/${eventId}/guests/${guestId}?swapped=1`);
}

/**
 * UNLINK — the seat stays, the wrong account lets go of it. Couple rows too:
 * that is how the owner takes his own groom row back (2026-09-30).
 */
/**
 * ▦ NEW QR — the card's ⋯ › New QR, after "Make a new QR for …?" (frame E).
 * The old QR and link stop working; the guest, their reply, their seat and the
 * account holding the row all stay. Only the key moves — through the audited
 * `rotate_guest_qr_token` RPC every rotation uses (its 3-per-24h limit
 * included). Then the Sent ✓ goes back to "Not sent", through the column's ONE
 * writer, because what they were sent no longer opens: "Send them the new one".
 */
async function newGuestQr(eventId: string, guestId: string, requestedReturn: string): Promise<SeatAnswer> {
  const back =
    requestedReturn.startsWith(`/dashboard/${eventId}/guests`) && isSafeNext(requestedReturn)
      ? requestedReturn
      : `/dashboard/${eventId}/guests/${guestId}`;
  const join = back.includes('?') ? '&' : '?';
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('rotate_guest_qr_token', { p_guest_id: guestId });
  const rotated = data as { ok?: boolean; reason?: string } | null;
  if (error || !rotated?.ok) {
    return seatRefused(rotated?.reason === 'rate_limited' ? 'new_qr_rate_limited' : 'new_qr_failed');
  }
  await setGuestInvitationSent(eventId, guestId, false);
  revalidatePath(`/dashboard/${eventId}/guests`);
  revalidatePath(`/dashboard/${eventId}/invitation`);
  redirect(`${back}${join}new_qr=1`);
}

/**
 * 🪪 "THIS IS ME" (owner 2026-10-04) — the event's creator attaches their own
 * membership to an unlinked bride / groom row. Every check lives in the
 * database (`claim_my_couple_row`: the creator of this event, holding no row; a
 * live couple row of this event nobody holds and no other account's person
 * owns), called AS the session so `auth.uid()` is the person who tapped.
 * A refusal comes back as a word and lands on the card as a sentence.
 */
async function thisIsMe(eventId: string, guestId: string, requestedReturn: string): Promise<SeatAnswer> {
  const back =
    requestedReturn.startsWith(`/dashboard/${eventId}/guests`) && isSafeNext(requestedReturn)
      ? requestedReturn
      : `/dashboard/${eventId}/guests/${guestId}`;
  const join = back.includes('?') ? '&' : '?';
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('claim_my_couple_row', { p_event_id: eventId, p_guest_id: guestId });
  const word = typeof data === 'string' ? data : null;
  revalidatePath(`/dashboard/${eventId}/guests`);
  revalidatePath(`/dashboard/${eventId}/guests/${guestId}`);
  revalidatePath(`/dashboard/${eventId}/details`);
  revalidatePath(`/dashboard/${eventId}`);
  if (error || !word) {
    if (error) console.error('[supabase-error] guests/[guestId]/actions.ts · rpc:claim_my_couple_row', error);
    return seatRefused('this_is_me_failed');
  }
  if (word !== 'linked' && word !== 'already_yours') return seatRefused(`this_is_me_${word}`);
  redirect(back);
}

async function unlinkSeatAccount(eventId: string, guestId: string): Promise<SeatAnswer> {
  const supabase = await createClient();
  const result = await unlinkSeatFromAccount(supabase, { eventId, guestId });
  revalidatePath(`/dashboard/${eventId}/guests/${guestId}`);
  revalidatePath(`/dashboard/${eventId}/guests`);
  if (!result.ok) {
    return seatRefused(`unlink_${result.reason}`);
  }
  redirect(`/dashboard/${eventId}/guests/${guestId}?unlinked=1`);
}

/**
 * RELEASE A CLAIMED SEAT — the couple's undo for a forwarded invitation.
 *
 * Owner ruling 2026-08-06: *"the couple has full control of their guests."*
 *
 * THE PROBLEM. A personal invitation link is a bearer credential: whoever opens
 * it IS that guest. Forward it to the family group chat and the first person
 * through can attach that seat to their own email account permanently. Before
 * this action there was no undo anywhere in the product, and re-issuing the QR
 * did not help — see below, which is the whole point of this function.
 *
 * 🔑 NEVER SEPARATE THE UNCLAIM FROM THE ROTATION.
 * This repo has already paid for this lesson once, on Papic seats: nulling the
 * claimer WITHOUT rotating the token hands the seat straight back to whoever is
 * still holding the old link — they simply open it again and re-claim. Rotation
 * is the PRECONDITION, not a tidy-up afterwards. So the rotation happens FIRST
 * and its failure ABORTS the release; there is no path through this function
 * that detaches a person while leaving the old QR live.
 *
 * What it does, in this order:
 *   1. rotate `qr_token` (via the existing rotate_guest_qr_token RPC — the same
 *      one the guest's own self-rotate uses; not a second mechanism)
 *   2. detach `person_id`, which is what carries the claim
 *   3. clear `email`, because the claimer overwrote the couple's own record of
 *      how to reach that guest
 *
 * What it deliberately does NOT do: delete the guest, their RSVP, their seat or
 * their photos. The seat is the couple's; the person who wrongly claimed it just
 * stops owning it.
 */
export async function releaseGuestClaim(
  eventId: string,
  guestId: string,
  formData: FormData,
): Promise<SeatAnswer> {
  await refuseLimitedHelper(eventId, 'guest_list');
  const asking = await letInFirstRefusal(await createClient(), eventId, [guestId]);
  if (asking) return seatRefused(asking);
  // "Give this spot to someone else" rides this door (+0 exports): a release
  // that also hands the seat to a named new person. See giveSpotToSomeoneElse.
  const swapName = String(formData.get('swap_name') ?? '').trim().slice(0, 120);
  if (swapName) return giveSpotToSomeoneElse(eventId, guestId, swapName);
  // 🔗 "This invitation is linked to <account> — Unlink" (2026-09-30) rides this
  // door too (+0 exports): rotate the key, delete that ONE guest membership,
  // undo only what that account wrote. lib/seat-unlink.ts.
  if (formData.get('unlink_account') === '1') return unlinkSeatAccount(eventId, guestId);
  // ▦ "New QR" from the card's ⋯ (owner 2026-09-30, frame E): rides this door
  // too (+0 exports) — rotate the key ONLY; the guest stays linked.
  if (formData.get('new_qr') === '1') return newGuestQr(eventId, guestId, String(formData.get('return_to') ?? ''));
  // 🪪 "This is me" on the creator's own unlinked bride / groom row (owner
  // 2026-10-04) rides this door too (+0 exports) — claim_my_couple_row.
  if (formData.get('this_is_me') === '1') return thisIsMe(eventId, guestId, String(formData.get('return_to') ?? ''));

  // Authorisation is RLS, exactly as softDeleteGuest does it: read the guest
  // through the SESSION client first. A caller who is not a host of this event
  // reads nothing and we stop. Only then does the admin client write.
  const supabase = await createClient();
  const { data: row, error: readErr } = await supabase
    .from('guests')
    .select('guest_id')
    .eq('event_id', eventId)
    .eq('guest_id', guestId)
    .is('deleted_at', null)
    .maybeSingle();

  if (readErr || !row) {
    return seatRefused('release_failed');
  }

  const admin = createAdminClient();

  // 1. ROTATE FIRST. If this fails we stop — a detached seat whose old QR still
  //    works is worse than no change at all.
  const { data: rpcData, error: rpcError } = await supabase.rpc('rotate_guest_qr_token', {
    p_guest_id: guestId,
  });
  const rotated = rpcData as { ok?: boolean; qr_token?: string } | null;
  if (rpcError || !rotated?.ok || typeof rotated.qr_token !== 'string') {
    return seatRefused('release_failed');
  }

  // 2 + 3. Only now detach the claim. One statement, scoped to this event.
  const { error } = await admin
    .from('guests')
    .update({ person_id: null, email: null, updated_at: new Date().toISOString() })
    .eq('guest_id', guestId)
    .eq('event_id', eventId);

  if (error) {
    return seatRefused('release_half');
  }

  revalidatePath(`/dashboard/${eventId}/guests/${guestId}`);
  revalidatePath(`/dashboard/${eventId}/guests`);
  redirect(`/dashboard/${eventId}/guests/${guestId}?released=1`);
}

/**
 * Is this row's name the linked person's to keep? Two cases lock it:
 *   · a plus-one whose person linked their OWN account (owner 2026-09-29);
 *   · any row linked to an account whose PROFILE holds a formal name (owner
 *     2026-09-30) — the card shows that profile name read-only, and this is the
 *     refusal behind that screen.
 * Unread is treated as locked — refusing a rename is recoverable, overwriting a
 * person's own name is not.
 */
async function linkedNameLocked(
  admin: ReturnType<typeof createAdminClient>,
  eventId: string,
  guestId: string,
): Promise<boolean> {
  const { data: row, error } = await admin
    .from('guests')
    .select('plus_one_of_guest_id')
    .eq('guest_id', guestId)
    .eq('event_id', eventId)
    .maybeSingle();
  if (error) return true;
  const { data: member, error: mErr } = await admin
    .from('event_members')
    .select('user_id')
    .eq('event_id', eventId)
    .eq('guest_id', guestId)
    .limit(1)
    .maybeSingle();
  if (mErr) {
    console.error('linkedNameLocked: event_members read failed — treating as locked', eventId, guestId, mErr.message);
    return true;
  }
  if (!member) return false;
  if (row?.plus_one_of_guest_id) return true;
  if (!member.user_id) return false;
  const { data: profile, error: pErr } = await admin
    .from('users')
    .select(FORMAL_NAME_FIELDS.join(', '))
    .eq('user_id', member.user_id as string)
    .maybeSingle();
  if (pErr) {
    console.error('linkedNameLocked: users read failed — treating as locked', eventId, guestId, pErr.message);
    return true;
  }
  return Boolean(profile && profileFormalName(profile as unknown as Record<string, string | null>));
}
