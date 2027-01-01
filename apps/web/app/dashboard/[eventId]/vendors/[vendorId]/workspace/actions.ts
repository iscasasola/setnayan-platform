'use server';

// ============================================================================
// /dashboard/[eventId]/vendors/[vendorId]/workspace/actions.ts
//
// Server actions for the per-service workspace page.
//
// 🔗 createAutoShareInviteAction is GONE (2026-11-02): the claim link's one door is the supplier's row on
//   Suppliers › Booked › Team (`ClaimDoor`, booked-row.tsx), whose Share asks the one idempotent link writer
//   (`createManualVendorInvite` → `ensureAutoShareInvite`, gated on `canInviteSupplier`).
//
// (The previous advanceWorkspaceStatus / advanceWorkspaceStatusForm exports were
//  removed — they had zero callers and the status stepper is driven off the
//  vendor_status enum, so workspace_status was never written.)
//
// ============================================================================

import { fieldChanged } from '@/lib/field-changed';
import { DETAILS_START_FIELD, KEEPS_MOVING, PAY_WAYS_START_FIELD, SHEET_RELOAD, isBoxes, mergedLines, mergedWays, readJson } from '@/lib/record-save';
import { sameValue } from '@/lib/merge-from-base';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { tellIfThePlacesChange, tellIfThisBookingIsAPlace } from '@/lib/place-moved.server';
import { PLAN_GROUPS } from '@/lib/wedding-plan-groups';
import { getTaxonomy } from '@/lib/taxonomy-db';
import { COVER_TILE_PREFIX, tileForCover } from '@/lib/shortlist-taxonomy';
import { restoreTileToPlan } from '../../category-decision-actions';
import { createAdminClient } from '@/lib/supabase/admin';
import { planSupplierMove } from '@/lib/move-supplier-category';
import { logQueryError } from '@/lib/supabase/error-detect';
import {
  WORKING_NOTE_BODY_MAX,
  isCoordinatorVendorNotesEnabled,
  isWorkingNoteVisibility,
  workingNoteAuthorRole,
  type WorkingNoteViewer,
} from '@/lib/vendor-working-notes';
import { checkManualVenueAddress } from '@/lib/manual-venue-address';
import { PAY_WAYS_MAX, PAY_WAYS_PRESENT_FIELD, parsePostedPayWays } from '@/lib/self-added-pay-ways';
import { budgetPaymentProofPolicy, parseClientRef } from '@/lib/r2-client-ref';
import { refuseLimitedHelper, limitedHelperRefusal } from '@/lib/host-gate';

// ============================================================================
// updateHostServiceDetails (2026-06-11 · dual-path DIY parity, owner doctrine:
// "add information about their order… place… what's included on their
// service. link other services to it as well.")
//
// The host describes a MANUAL (off-platform) vendor's package: free-text
// inclusion lines + "also covers" plan-group links. Marketplace rows keep
// their vendor-authored sources (vendor_package_items / vendor_service_links)
// — the update is hard-scoped to manual rows so there are never two sources
// of truth on a connected vendor. RLS scopes the write to the host's own
// event; the extra predicates here just make the manual-only rule explicit.
// ============================================================================

const MAX_INCLUSIONS = 20;
const MAX_INCLUSION_LEN = 120;

/** A list of words as Postgres writes one, to say "only if it still reads like this". */
const pgList = (xs: readonly string[]) => `{${xs.map((x) => `"${x.replace(/[\\"]/g, (c) => `\\${c}`)}"`).join(',')}}`;

/** A reason to give is an ANSWER: a thrown one reaches the browser without its words. */
type SaidRefusal = { status: 'error'; message: string };
const said = (message: string): SaidRefusal => ({ status: 'error', message });

export async function updateHostServiceDetails(formData: FormData): Promise<void | SaidRefusal> {
  await refuseLimitedHelper(formData.get('event_id'), 'vendors');
  const eventId = formData.get('event_id');
  const vendorId = formData.get('vendor_id');
  if (
    typeof eventId !== 'string' ||
    eventId.length === 0 ||
    typeof vendorId !== 'string' ||
    vendorId.length === 0
  ) {
    throw new Error('Invalid input');
  }

  // "What's included" — one line per inclusion, trimmed, deduped, capped.
  const rawInclusions = formData.get('inclusions');
  const inclusions = [
    ...new Set(
      (typeof rawInclusions === 'string' ? rawInclusions : '')
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
        .map((l) => l.slice(0, MAX_INCLUSION_LEN)),
    ),
  ].slice(0, MAX_INCLUSIONS);

  // "Also covers" — the Suppliers page's rows (2026-10-20, `coverKeyForTile`):
  // a plan-group id, or `tile:<id>` for a row no plan group opens on. Each is
  // validated against its OWN registry so the column never stores an
  // off-registry key — a plan group against PLAN_GROUPS, a row against the
  // taxonomy snapshot the Suppliers page draws its rows from.
  const validGroups = new Set<string>(PLAN_GROUPS.map((g) => g.id as string));
  const knownTiles = (await getTaxonomy()).tileLabel as Record<string, string>;
  const isValidCover = (c: string) =>
    validGroups.has(c) ||
    (c.startsWith(COVER_TILE_PREFIX) && typeof knownTiles[c.slice(COVER_TILE_PREFIX.length)] === 'string');
  const covers = [
    ...new Set(
      formData
        .getAll('covers')
        .filter((c): c is string => typeof c === 'string' && isValidCover(c)),
    ),
  ];

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  // Off-platform only: a marketplace supplier authors their own package, and
  // the host must not overwrite it.
  //
  // ⚠ THIS ALSO CARRIED `.not('manual_vendor_id', 'is', null)` until
  // 2026-09-03 — the same wrong half as the invite gate. For the 43 of 45
  // production suppliers with both ids NULL it matched no row, and an UPDATE
  // that matches nothing returns NO ERROR: the host pressed save, nothing
  // happened, and nothing said so. The render gate above hid the form from
  // those suppliers too, so the two failures concealed each other.
  // 🔀 What the form started from (`lib/record-save.ts`): the save is worked out line by line over what stands now, and
  // written only if nothing moved since that look. A page that does not say is told to reload.
  const start = readJson(formData.get(DETAILS_START_FIELD)) as { was?: unknown; base?: unknown } | null;
  if (!start || !isBoxes(start.was) || !isBoxes(start.base)) return said(SHEET_RELOAD);
  const { was, base } = start;
  let coveredBefore = new Set<string>();
  let coversNow: string[] = covers;
  for (let attempt = 0; ; attempt += 1) {
    if (attempt === 4) return said(KEEPS_MOVING);
    // What it covered BEFORE this save — so a row ticked just now can be put on
    // the event (below) without re-adding every row on each save.
    const { data: before, error: beforeErr } = await supabase
      .from('event_vendors')
      .select('host_inclusions, covers_plan_groups')
      .eq('vendor_id', vendorId)
      .eq('event_id', eventId)
      .is('marketplace_vendor_id', null)
      .maybeSingle();
    if (beforeErr) throw new Error(beforeErr.message);
    if (!before) return said('Could not save — refresh and try again.');
    const row = before as { host_inclusions: string[] | null; covers_plan_groups: string[] | null };
    const stands = { inclusions: row.host_inclusions ?? [], covers: row.covers_plan_groups ?? [] };
    coveredBefore = new Set(stands.covers);
    // Nobody else moved the list: it is saved as this form has it.
    const kept = (key: 'inclusions' | 'covers', mine: string[]) =>
      sameValue(was[key] ?? [], stands[key]) ? mine : mergedLines(base[key] ?? [], mine, stands[key]);
    coversNow = kept('covers', covers);

    const { data: written, error } = await supabase
      .from('event_vendors')
      .update({ host_inclusions: kept('inclusions', inclusions).slice(0, MAX_INCLUSIONS), covers_plan_groups: coversNow })
      .eq('vendor_id', vendorId)
      .eq('event_id', eventId)
      .is('marketplace_vendor_id', null)
      .filter('host_inclusions', 'eq', pgList(stands.inclusions))
      .filter('covers_plan_groups', 'eq', pgList(stands.covers))
      .select('vendor_id');
    if (error) throw new Error(error.message);
    if (written && written.length > 0) break;
  }

  // A ROW TICKED HERE IS ON THE EVENT (owner 2026-10-20: ticking one the plan
  // does not have yet "adds it the same way the Suppliers page adds a row").
  // The SAME action as the page's "＋ Add to your event" — `restoreTileToPlan`
  // clears a removal and records the row in `added_categories` — so there is no
  // second writer of "which rows this event has". Its refusal (flag off, not a
  // host) is not this save's failure: the covers above are already stored, and
  // the card still draws under the row whenever the page shows it.
  for (const key of coversNow) {
    if (coveredBefore.has(key)) continue;
    const tile = tileForCover(key);
    if (!tile) continue;
    await restoreTileToPlan({ eventId, tile });
  }

  // 'layout' on /vendors so the Shortlist card chips + Compare inclusions
  // pick up the new covers/inclusions on the next paint.
  revalidatePath(`/dashboard/${eventId}/vendors`, 'layout');
  revalidatePath(`/dashboard/${eventId}/vendors/${vendorId}/workspace`);
}

// ============================================================================
// moveSupplierToCategory (owner 2026-10-20 — "Move to another category" → "okay")
//
// Moves the card's OWN row: Dunkin' Donuts, typed in under Everything else, is
// really a Food Truck. The plan is `planSupplierMove` (pure, shared with the
// guard): `category` = the enum label the rest of the app keys on,
// `category_key` = the row itself when the enum cannot name it, and "also
// covers" without the new home or the old one. Price, payments, notes and the
// contact card live on this same row, so they move with it.
//
// AUTH — THE SAME AS THE CARD'S OTHER EDITS (`updateHostServiceDetails`): a
// signed-in session, the write under RLS (the event's own couple / a writing
// coordinator), and off-platform rows only (`marketplace_vendor_id IS NULL`).
// A supplier with a shop of their own never shows this block: their card is
// theirs, and what they may see of the event is decided by this very column
// (`get_vendor_seat_plan` / `get_vendor_event_brief` key on
// `event_vendors.category`), so it is not moved from here.
//
// 🔑 A ZERO-ROW UPDATE IS NOT A MOVE. `.select()` reads the row back; nothing
// returned means RLS or the off-platform rule refused it, and the couple is
// told so instead of seeing "Moved".
//
// The supplier's claim link (`vendor_invites.service_category`, the category
// the claim files their shop under) is kept in step while it is pending or
// claimed-and-waiting-for-Approve — on the admin
// client, AFTER the session write above proved the caller may write this row,
// because a coordinator holds no RLS on `vendor_invites`.
// ============================================================================

export type MoveSupplierResult =
  | { ok: true; from: string | null; to: string; removedCovers: string[]; warning?: string }
  | { ok: false; error: string };

export async function moveSupplierToCategory(input: {
  eventId: string;
  vendorId: string;
  tile: string;
  /** Undo only: "also covers" keys the move took off, put back. Validated like a save. */
  restoreCovers?: string[];
}): Promise<MoveSupplierResult> {
  const helperRefusal = await limitedHelperRefusal(input.eventId, 'vendors');
  if (helperRefusal) return { ok: false, error: helperRefusal };
  const eventId = typeof input?.eventId === 'string' ? input.eventId : '';
  const vendorId = typeof input?.vendorId === 'string' ? input.vendorId : '';
  const tile = typeof input?.tile === 'string' ? input.tile.trim() : '';
  if (!eventId || !vendorId || !tile) return { ok: false, error: 'Invalid input' };

  // The target must be a row the Suppliers page can draw — the same snapshot
  // the page and the picker are built from.
  const knownTiles = (await getTaxonomy()).tileLabel as Record<string, string>;
  if (typeof knownTiles[tile] !== 'string') return { ok: false, error: 'That category is not on the list.' };
  const validGroups = new Set<string>(PLAN_GROUPS.map((g) => g.id as string));
  const restore = (Array.isArray(input.restoreCovers) ? input.restoreCovers : []).filter(
    (c): c is string =>
      typeof c === 'string' &&
      (validGroups.has(c) ||
        (c.startsWith(COVER_TILE_PREFIX) && typeof knownTiles[c.slice(COVER_TILE_PREFIX.length)] === 'string')),
  );

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: 'Please sign in again.' };

  // Under the caller's own RLS — the read is the ownership check.
  const { data: row, error: readErr } = await supabase
    .from('event_vendors')
    .select('vendor_id, vendor_name, category, category_key, covers_plan_groups, marketplace_vendor_id')
    .eq('event_id', eventId)
    .eq('vendor_id', vendorId)
    .maybeSingle();
  if (readErr) {
    logQueryError('moveSupplierToCategory.read', readErr, { event_id: eventId, vendor_id: vendorId });
    return { ok: false, error: 'That did not load. Please try again.' };
  }
  if (!row) return { ok: false, error: 'Supplier not found.' };
  const name = typeof row.vendor_name === 'string' && row.vendor_name.trim() ? row.vendor_name.trim() : 'This supplier';
  if (row.marketplace_vendor_id) {
    return { ok: false, error: `${name} is on Setnayan now — their card can’t be moved from here.` };
  }

  const plan = planSupplierMove(
    {
      category: row.category as string,
      category_key: (row.category_key as string | null) ?? null,
      covers_plan_groups: (row.covers_plan_groups as string[] | null) ?? [],
    },
    tile,
    restore,
  );
  if ('refused' in plan) return { ok: false, error: `${name} is already in that category.` };

  await tellIfThePlacesChange(eventId, row.category as string, plan.category);
  const { data: moved, error: moveErr } = await supabase
    .from('event_vendors')
    .update({ category: plan.category, category_key: plan.category_key, covers_plan_groups: plan.covers })
    .eq('event_id', eventId)
    .eq('vendor_id', vendorId)
    .is('marketplace_vendor_id', null)
    .select('vendor_id');
  if (moveErr) {
    logQueryError('moveSupplierToCategory.update', moveErr, { event_id: eventId, vendor_id: vendorId, tile });
    // 23505: a category that holds one booked supplier only already has one.
    return {
      ok: false,
      error:
        moveErr.code === '23505'
          ? `${knownTiles[tile]} already has a booked supplier, so ${name} can’t move there.`
          : `${name} did not move. Please try again.`,
    };
  }
  if (!moved || moved.length === 0) return { ok: false, error: `${name} did not move. Please try again.` };

  const warnings: string[] = [];
  const { error: inviteErr } = await createAdminClient()
    .from('vendor_invites')
    .update({ service_category: plan.category })
    .eq('vendor_id', vendorId)
    // 'claimed' too: since #6709 a claim waits for the couple's Approve with the
    // record still unlinked (this row passed `marketplace_vendor_id IS NULL`),
    // and the claim's own service registration checks this category.
    .in('status', ['pending', 'claimed']);
  if (inviteErr) {
    logQueryError('moveSupplierToCategory.invite', inviteErr, { event_id: eventId, vendor_id: vendorId });
    warnings.push('their sign-up link still names the old category');
  }

  // A row the event does not have yet is put on it the way "Also covers" and
  // "＋ Add to your event" do — the one writer of which rows an event has. Its
  // refusal is not the move's failure: a row holding a supplier always draws.
  await restoreTileToPlan({ eventId, tile }).catch(() => null);

  revalidatePath(`/dashboard/${eventId}/vendors`, 'layout');
  revalidatePath(`/dashboard/${eventId}/vendors/${vendorId}/workspace`);
  revalidatePath(`/dashboard/${eventId}/budget`);
  return {
    ok: true,
    from: plan.from,
    to: plan.to,
    removedCovers: plan.removedCovers,
    ...(warnings.length > 0 ? { warning: `Moved — but ${warnings.join(' and ')}.` } : {}),
  };
}

// ============================================================================
// Working-folder notes (Coordinator P4 · 2026-07-20 · flag-gated).
//
// Per-vendor note stream with the private-vs-shared split: a coordinator
// writes at either visibility; the couple writes 'shared' only and never sees
// 'coordinator_private' rows. RLS on event_vendor_working_notes (migration
// 20270825279091) is the real wall — the session-client insert/delete below
// cannot exceed it. The role probe here only decides which author_role to
// stamp (the RLS WITH CHECK verifies the claim).
//
// Behind NEXT_PUBLIC_COORDINATOR_VENDOR_NOTES_ENABLED (default OFF): flag off
// ⇒ the actions no-op, matching the panel not rendering at all.
// ============================================================================

async function resolveWorkingNoteViewer(
  supabase: Awaited<ReturnType<typeof createClient>>,
  eventId: string,
  userId: string,
): Promise<WorkingNoteViewer> {
  const [{ data: member }, { data: moderator }] = await Promise.all([
    supabase
      .from('event_members')
      .select('member_type')
      .eq('event_id', eventId)
      .eq('user_id', userId)
      .eq('member_type', 'couple')
      .maybeSingle(),
    supabase
      .from('event_moderators')
      .select('moderator_id')
      .eq('event_id', eventId)
      .eq('user_id', userId)
      .not('accepted_at', 'is', null)
      .neq('role_subtype', 'viewer') // a limited helper views, never edits (owner 2026-09-28)
      .is('removed_at', null)
      .maybeSingle(),
  ]);
  return { isCouple: Boolean(member), isCoordinator: Boolean(moderator) };
}

/** Append one working-folder note. Form-only; silent no-op on bad input. */
export async function addWorkingNoteAction(formData: FormData): Promise<void> {
  await refuseLimitedHelper(formData.get('event_id'), 'vendors');
  if (!isCoordinatorVendorNotesEnabled()) return;

  const eventId = formData.get('event_id');
  const vendorId = formData.get('vendor_id');
  const rawBody = formData.get('body');
  const rawVisibility = formData.get('visibility');
  if (
    typeof eventId !== 'string' ||
    eventId.length === 0 ||
    typeof vendorId !== 'string' ||
    vendorId.length === 0 ||
    typeof rawBody !== 'string'
  ) {
    return;
  }
  const body = rawBody.trim().slice(0, WORKING_NOTE_BODY_MAX);
  if (body.length === 0) return;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const viewer = await resolveWorkingNoteViewer(supabase, eventId, user.id);
  const authorRole = workingNoteAuthorRole(viewer);
  if (!authorRole) return;

  // Couple submissions are forced to 'shared' (their form has no toggle; the
  // DB CHECK + RLS WITH CHECK back this up). Coordinators pick either value;
  // anything unrecognized falls back to the safe default: private.
  const visibility =
    authorRole === 'couple'
      ? 'shared'
      : isWorkingNoteVisibility(rawVisibility)
        ? rawVisibility
        : 'coordinator_private';

  const { error } = await supabase.from('event_vendor_working_notes').insert({
    event_id: eventId,
    event_vendor_id: vendorId,
    author_user_id: user.id,
    author_role: authorRole,
    visibility,
    body,
  });
  if (error) throw new Error(error.message);

  revalidatePath(`/dashboard/${eventId}/vendors/${vendorId}/workspace`);
}

/** Remove the caller's OWN note (author safety valve — RLS enforces author). */
export async function deleteWorkingNoteAction(formData: FormData): Promise<void> {
  await refuseLimitedHelper(formData.get('event_id'), 'vendors');
  if (!isCoordinatorVendorNotesEnabled()) return;

  const eventId = formData.get('event_id');
  const vendorId = formData.get('vendor_id');
  const noteId = formData.get('note_id');
  if (
    typeof eventId !== 'string' ||
    eventId.length === 0 ||
    typeof vendorId !== 'string' ||
    vendorId.length === 0 ||
    typeof noteId !== 'string' ||
    noteId.length === 0
  ) {
    return;
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { error } = await supabase
    .from('event_vendor_working_notes')
    .delete()
    .eq('note_id', noteId)
    .eq('author_user_id', user.id);
  if (error) throw new Error(error.message);

  revalidatePath(`/dashboard/${eventId}/vendors/${vendorId}/workspace`);
}


// ============================================================================
// saveSelfAddedServiceCard (2026-09-20)
//
// THE ONE WRITE BEHIND THE COUPLE'S SERVICE CARD for a supplier they added
// themselves: contact person, contact number, exact address, and two free-text
// payment notes.
//
// Owner, across one sitting:
//   · "the ceremony and reception venues to lock needs an exact address if
//      added manually … they will be used for the event itself"
//   · "payment method and payment option can be entered manually. but this is
//      just manual … no connection to the user's event."
//   · "payment options doesn't need to be a qr. just a note so the user can
//      rely on the payment method."
//
// ── IT CREATES THE ROW WHEN THERE ISN'T ONE ───────────────────────────────
// An earlier draft of this action refused with "remove and re-add them" when
// the booking had no `event_manual_vendors` row. That is a real state: two
// production rows with `source = 'host_manual'` carry no contact card
// (2026-09-15 and 2026-06-18), created before or outside the Add-a-contact
// modal's two-step. Telling a couple to delete a booking to record its address
// is not a fix, so this upserts instead.
//
// ⚠ AND THAT IS WHY contact_person / contact_number ARE WRITTEN HERE TOO. They
// are NOT NULL on the table, so the row cannot be created without them — the
// card collects all three or none. The alternative (address-only, refusing the
// two rows above) is the behaviour this replaces.
//
// ── WHAT IT DELIBERATELY DOES NOT DO ──────────────────────────────────────
// The payment METHOD note reaches no payment machinery: no
// `event_vendor_payment_plan` row, no `event_vendor_payments`, no schedule, no
// rail, no notification. It is the GCash number the couple wrote down, and
// `the-payment-note-is-inert.test.ts` fails CI if a writer of those tables
// ever learns to read it.
//
// ⚖ THE PAYMENT PLAN IS A DIFFERENT ANIMAL AND IS NOT WRITTEN HERE. Owner
// 2026-09-20: "Payment Plan Must set date for until the payment is fully paid.
// just like on our quote maker." A plan with due dates IS the event's money —
// it belongs in `event_vendor_payment_plan` through `computePlanInstances`,
// not in a text column beside a phone number.
//
// Auth: the couple's session client throughout. RLS
// (`event_manual_vendors_host_all`) is the wall; the event_id equalities are
// defence in depth. A marketplace-linked booking is refused outright — their
// address and payment methods are theirs to publish.
// ============================================================================

/** Caps. Generous, and only here so one paste cannot fill a column. */
const PAYMENT_NOTE_MAX = 400;
const CONTACT_PERSON_MAX = 128;
const CONTACT_NUMBER_MAX = 32;

function readNote(formData: FormData, key: string, max: number): string | null {
  const raw = formData.get(key);
  if (typeof raw !== 'string') return null;
  const t = raw.trim();
  if (t.length === 0) return null;
  return t.slice(0, max);
}

export async function saveSelfAddedServiceCard(formData: FormData): Promise<void | SaidRefusal> {
  await refuseLimitedHelper(formData.get('event_id'), 'vendors');
  const eventId = formData.get('event_id');
  const vendorId = formData.get('vendor_id');
  if (
    typeof eventId !== 'string' ||
    eventId.length === 0 ||
    typeof vendorId !== 'string' ||
    vendorId.length === 0
  ) {
    throw new Error('Invalid input');
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  // The booking carries the CATEGORY — the only thing that decides whether an
  // address is owed — plus the link to the contact row and the account fact.
  const { data: booking, error: bookingErr } = await supabase
    .from('event_vendors')
    .select('category, vendor_name, manual_vendor_id, marketplace_vendor_id')
    .eq('vendor_id', vendorId)
    .eq('event_id', eventId)
    .maybeSingle();
  if (bookingErr) throw new Error(bookingErr.message);
  if (!booking) throw new Error('Booking not found');

  const row = booking as {
    category: string | null;
    vendor_name: string | null;
    manual_vendor_id: string | null;
    marketplace_vendor_id: string | null;
  };

  // Fails closed rather than writing over somebody else's record.
  if (row.marketplace_vendor_id) {
    return said(
      'This supplier is on Setnayan now, so their address and payment details come from their own listing.',
    );
  }

  const address = checkManualVenueAddress(row.category, formData.get('address'));
  if (!address.ok) return said(address.message);

  const paymentMethodNote = readNote(formData, 'payment_method_note', PAYMENT_NOTE_MAX);
  const contactPerson = readNote(formData, 'contact_person', CONTACT_PERSON_MAX);
  const contactNumber = readNote(formData, 'contact_number', CONTACT_NUMBER_MAX);
  const businessName = readNote(formData, 'business_name', 128);
  // 🔀 A form that holds the name or the contact says what each read before, so only what was changed is written. A page
  // from before that is told to reload: it would put an old number back.
  if (['business_name', 'contact_person', 'contact_number'].some((k) => formData.has(k) && !formData.has(`${k}_was`))) return said(SHEET_RELOAD);

  // ── TWO FORMS WRITE THIS ROW, AND NEITHER OWNS EVERY COLUMN (2026-09-21) ──
  // The workspace card posts the payment METHOD note but no map pin; the
  // Details sheet posts a pin and a name but no method note. A column is
  // therefore written only when the posting form ACTUALLY CARRIES it. Writing
  // `payment_method_note` unconditionally — as this did — meant saving the
  // Details sheet would have silently erased the GCash number the couple wrote
  // on the workspace. Same class of bug as the crew reset in updateVendorCosts.
  const carriesMethodNote = formData.has('payment_method_note');
  // "How to pay them" (the record card, 2026-10-29) — the same rule: written only when the posting form carried the
  // editor, and REFUSED, before anything is written, when a way cannot be kept as typed (a QR that is not this
  // event's own private object). Inert words and a picture: nothing here reads or writes a money table.
  const carriesPayWays = formData.get(PAY_WAYS_PRESENT_FIELD) === '1';
  const payWays = carriesPayWays
    ? parsePostedPayWays(formData, (ref) => parseClientRef(ref, budgetPaymentProofPolicy(eventId)) != null)
    : null;
  if (payWays && !payWays.ok) return said(payWays.message);
  // A pin is BOTH-OR-NEITHER (the table CHECKs it) and only posted once placed,
  // so absence means "this form did not set one" — never "clear it".
  const pinLat = Number(formData.get('address_latitude'));
  const pinLng = Number(formData.get('address_longitude'));
  const carriesPin =
    formData.has('address_latitude') &&
    formData.has('address_longitude') &&
    Number.isFinite(pinLat) &&
    Number.isFinite(pinLng) &&
    Math.abs(pinLat) <= 90 &&
    Math.abs(pinLng) <= 180;

  await tellIfThisBookingIsAPlace(vendorId);
  if (row.manual_vendor_id) {
    // 🔑 `.select()` AND A ROW COUNT. A zero-row UPDATE returns no error, so an
    // RLS refusal would otherwise be indistinguishable from a save and the card
    // would print "Saved" over unchanged text.
    const update: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    // A7-22 (final check 25 Nov): a field is written only when it CHANGED from what the posting form read. The
    // workspace card posts what it read (`address_was`, `payment_method_note_was`); a form that posts no `_was` keeps
    // today's behaviour. So a save can never write a blank over a value the page did not show.
    if (fieldChanged(formData, 'address_was', address.value)) update.address = address.value;
    if (carriesMethodNote && fieldChanged(formData, 'payment_method_note_was', paymentMethodNote)) {
      update.payment_method_note = paymentMethodNote;
    }
    // An address and its pin are one place: the pin goes with an address changed here, or when it was moved itself.
    if (carriesPin && (update.address !== undefined || fieldChanged(formData, 'address_latitude_was', String(pinLat)) || fieldChanged(formData, 'address_longitude_was', String(pinLng)))) {
      update.address_latitude = pinLat;
      update.address_longitude = pinLng;
    }
    if (businessName && fieldChanged(formData, 'business_name_was', businessName)) update.business_name = businessName;
    // NOT NULL columns: only overwritten when the card actually sent a value,
    // so clearing the input cannot violate the constraint or wipe a contact.
    if (contactPerson && fieldChanged(formData, 'contact_person_was', contactPerson)) update.contact_person = contactPerson;
    if (contactNumber && fieldChanged(formData, 'contact_number_was', contactNumber)) update.contact_number = contactNumber;

    // Ways to pay are kept way by way over what stands, and written only if the card did not move since that look.
    const waysStart = payWays?.ok ? (readJson(formData.get(PAY_WAYS_START_FIELD)) as { was?: unknown; base?: unknown } | null) : null;
    if (payWays?.ok && !(waysStart && Array.isArray(waysStart.was) && isBoxes(waysStart.base))) return said(SHEET_RELOAD);
    const waysWas = (waysStart?.was ?? []) as object[];
    const waysBoxes = (waysStart?.base ?? {}) as Record<string, string[]>;
    const startedWith = parsePostedPayWays({ getAll: (k: string) => waysBoxes[k] ?? [] }, () => true);
    const waysTouched = payWays?.ok && !(startedWith.ok && sameValue(startedWith.ways, payWays.ways));
    for (let attempt = 0; ; attempt += 1) {
      if (attempt === 4) return said(KEEPS_MOVING);
      let write = supabase.from('event_manual_vendors').update(update).eq('manual_vendor_id', row.manual_vendor_id).eq('event_id', eventId);
      if (payWays?.ok && waysTouched) {
        const { data: card, error: cardErr } = await supabase
          .from('event_manual_vendors')
          .select('pay_ways, updated_at')
          .eq('manual_vendor_id', row.manual_vendor_id)
          .eq('event_id', eventId)
          .maybeSingle();
        if (cardErr) throw new Error(cardErr.message);
        if (!card) return said('Could not save — refresh and try again.');
        const stands = Array.isArray(card.pay_ways) ? (card.pay_ways as typeof payWays.ways) : [];
        const ways = mergedWays(waysWas, startedWith.ok ? startedWith.ways : [], payWays.ways, stands);
        if (ways.length > PAY_WAYS_MAX) return said(`A record can hold at most ${PAY_WAYS_MAX} ways to pay, and some were just added on another screen. Open the record again.`);
        update.pay_ways = ways;
        write = write.eq('updated_at', card.updated_at as string);
      }
      const { data: written, error } = await write.select('manual_vendor_id');
      if (error) throw new Error(error.message);
      if (written && written.length > 0) break;
      if (update.pay_ways === undefined) return said('Could not save — refresh and try again.');
    }
  } else {
    // No contact card yet. Create one, then link the booking to it.
    if (!contactPerson || !contactNumber) {
      return said(
        'Add a contact person and number as well — this supplier has no contact card yet.',
      );
    }
    const { data: created, error: createErr } = await supabase
      .from('event_manual_vendors')
      .insert({
        event_id: eventId,
        business_name: businessName ?? ((row.vendor_name ?? '').trim() || 'Supplier'),
        address_latitude: carriesPin ? pinLat : null,
        address_longitude: carriesPin ? pinLng : null,
        contact_person: contactPerson,
        contact_number: contactNumber,
        address: address.value,
        payment_method_note: paymentMethodNote,
        ...(payWays?.ok ? { pay_ways: payWays.ways } : {}),
          created_by_user_id: user.id,
      })
      .select('manual_vendor_id')
      .single();
    if (createErr || !created) {
      throw new Error(createErr?.message ?? 'Could not create the contact card.');
    }

    // ⚠ THE LINK IS THE HALF THAT CAN BE LOST. Without it the row exists and
    // the card still renders empty on the next paint — a save that looks like a
    // failure. Row count checked for the same reason as the UPDATE above.
    const { data: linked, error: linkErr } = await supabase
      .from('event_vendors')
      .update({ manual_vendor_id: created.manual_vendor_id })
      .eq('vendor_id', vendorId)
      .eq('event_id', eventId)
      .is('marketplace_vendor_id', null)
      .select('vendor_id');
    if (linkErr) throw new Error(linkErr.message);
    if (!linked || linked.length === 0) {
      return said('Saved the details but could not attach them — refresh and try again.');
    }
  }

  revalidatePath(`/dashboard/${eventId}/vendors`, 'layout');
  revalidatePath(`/dashboard/${eventId}/vendors/${vendorId}/workspace`);
}

// ============================================================================
// saveManualVenuePin (2026-10-22) — a manual venue's pin, from Studio › Info,
// the Suppliers place sheet and Details › Venues.
//
// Owner, 2026-10-22: *"manual entry venues can set pin"* · *"manual is the
// manual added suppliers."* ONE VALUE, TWO DOORS: the pin of a supplier the
// couple added by hand lives on its contact card, and the card's own writer
// (`saveSelfAddedServiceCard`, above) is the ONLY thing that writes it — this is
// that writer with the address and the pin posted, answering in words instead
// of throwing (an editor saving as you type has no form to throw at). The
// writer still refuses a booking linked to a Setnayan shop ("their address …
// come from their own listing"): a shop's pin is the shop's (`lib/venue-pin-door.ts`).
// ============================================================================

export type ManualVenuePinResult = { ok: true } | { ok: false; error: string };

export async function saveManualVenuePin(input: {
  eventId: string;
  vendorId: string;
  address: string;
  pin: { lat: number; lng: number } | null;
}): Promise<ManualVenuePinResult> {
  const helperRefusal = await limitedHelperRefusal(input.eventId, 'vendors');
  if (helperRefusal) return { ok: false, error: helperRefusal };
  const fd = new FormData();
  fd.set('event_id', input.eventId);
  fd.set('vendor_id', input.vendorId);
  fd.set('address', input.address);
  if (input.pin) {
    fd.set('address_latitude', String(input.pin.lat));
    fd.set('address_longitude', String(input.pin.lng));
  }
  try {
    const refusal = await saveSelfAddedServiceCard(fd);
    if (refusal) return { ok: false, error: refusal.message };
  } catch (e) {
    /* `redirect('/login')` is thrown, not returned — let it through. */
    if (e && typeof e === 'object' && 'digest' in e && String((e as { digest?: unknown }).digest).startsWith('NEXT_REDIRECT')) throw e;
    const msg = e instanceof Error ? e.message : '';
    return { ok: false, error: msg || 'That did not save. Nothing changed — please try again.' };
  }
  return { ok: true };
}
