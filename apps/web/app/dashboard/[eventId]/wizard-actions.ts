/**
 * Concierge Active Wizard · server actions.
 *
 * Iteration 0016 · Phase 1 ships the first card-completion action:
 * `completeSetWeddingDateTask`. Future Phases (2-5) add their card-specific
 * actions to this same file so they share validation patterns + the
 * wizard_state merge helper.
 *
 * All wizard actions follow the same shape:
 *   1. Authenticate the host (server-only)
 *   2. Read current event row (vendor-lock gate, ceremony_type, etc.)
 *   3. Compute any derived state (e.g. auspicious reasons from the date)
 *   4. Atomically update events.* domain columns + merge new entry into
 *      events.wizard_state JSONB (so the wizard resolver moves to the
 *      next task on the next render)
 *   5. revalidatePath('/dashboard/[eventId]') · NO redirect (the host
 *      stays on event home; the wizard transitions in-place)
 *
 * Per [[feedback_setnayan_orphan_prevention]] every action is consumed by
 * an entry point — `completeSetWeddingDateTask` is consumed by the inline
 * SetWeddingDateCard's <form> action.
 *
 * Per [[feedback_setnayan_document_changes_with_why]] every action carries
 * an inline WHY block linking back to the canonical decision-log row.
 *
 * ── SEC-2b (migration 20271008731642) · WHY THE READS SAY `events_host` ─────
 * events.wizard_state is SELECT-denied to the `authenticated` role. It is not
 * a bag of completion flags: every card stamps its payload in — the wedding
 * and prenup dates, the budget figure, pax and guest-list counts, monogram
 * initials (derived from both partners' names), the site slug, per-task vendor
 * ids — plus markTaskDone's (and the former markTaskInFlight's) unbounded `meta_*` passthrough,
 * whose intended contents are PSA/CENOMAR reference numbers. A wedding GUEST
 * holds the same `authenticated` role as the couple and is admitted to the
 * events row by current_event_ids(), so all of that was one PostgREST call
 * away with the public anon key.
 *
 * So the 17 read-modify-write cycles below READ through public.events_host —
 * the couple/moderator-scoped definer view — and still WRITE to public.events,
 * which is unchanged: UPDATE privileges were never revoked and
 * couple_can_update_event already scopes the write to member_type='couple'.
 * Do not "simplify" a read back to .from('events'): it will 42501.
 */

'use server';

// `revalidatePath(path, 'layout')` is used for every wizard action below
// (not the default 'page' mode) so the dashboard LAYOUT invalidates too.
// The event-scoped sidebar chrome (EventSwitcher monogram + AccountSwitcher)
// reads `monogram_text` + `monogram_color` from the layout's events fetch;
// without the 'layout' flag, the chrome monogram stays stale after Card 11
// save (owner-reported
// 2026-05-24). Same principle protects any future layout-cached field
// (event name, primary flag, etc.) from silent staleness — the flag is
// harmless when an action doesn't touch layout data, and load-bearing
// when it does.
import { keepsDateReasons } from '@/lib/date-reasons.server';
import { eventDateFloorRefusal } from '@/lib/event-date-floor';
import { eventDateFloorExempt } from '@/lib/event-date-floor.server';
import { updateJsonColumn, type JsonColumnClient } from '@/lib/update-json-column';
import { revalidatePath } from 'next/cache';
import { parsePersonName } from '@/lib/person-name-parse';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { tellIfThePlacesChange } from '@/lib/place-moved.server';
import { createAdminClient } from '@/lib/supabase/admin';
import { workedOurEventFirst } from '@/lib/work-credits.server';
import { openTheCoordinatorsSeatForBooking } from '@/lib/coordinator-grant';
import { uploadPublicAsset } from '@/lib/storage';
import {
  computeAuspiciousReasons,
  isCeremonyType,
  type CeremonyType,
  type MeaningfulDate,
  type MeaningfulDateKind,
} from '@/lib/auspicious-date';
import { isChineseWedding } from '@/lib/chinese-wedding';
import { CONFIRMED_VENDOR_STATUSES } from '@/lib/events';
import { isLockHandshakeEnabled } from '@/lib/lock-handshake-flag';
import { isMarketplaceVendorBookable } from '@/lib/vendor-verification';
import { CLOSED_DAY_COUPLE_MESSAGE, closedDayRefusal } from '@/lib/closed-day.server';
import { couplesWordsForBookingRefusal } from '@/lib/closed-day';
import { bookingWindowRefusal } from '@/lib/booking-window.server';
import { areBookingsOpen } from '@/lib/bookings-open.server';
import { BOOKINGS_CLOSED_COUPLE_MESSAGE } from '@/lib/bookings-open';
import { isMoodboardSlotPosition, MOODBOARD_SLOT_POSITIONS } from '@/lib/moodboard-slots';
import { isInspirationPartKey } from '@/lib/inspiration-parts';
import { getInspirationParts } from '@/lib/inspiration-parts-db';
import {
  parseWizardState,
  WIZARD_TASKS,
  type WizardState,
  type WizardTaskId,
} from '@/lib/wizard';

/** Runtime WizardTaskId validator · derives from the canonical WIZARD_TASKS
 *  array so adding a new task in lib/wizard.ts automatically widens the
 *  accepted set. */
const VALID_WIZARD_TASK_IDS = new Set<string>(WIZARD_TASKS.map((t) => t.id));
function isValidWizardTaskId(value: unknown): value is WizardTaskId {
  return typeof value === 'string' && VALID_WIZARD_TASK_IDS.has(value);
}

/* Runtime CeremonyType validation is `isCeremonyType`, imported from
 * lib/auspicious-date.ts (which now DOES export the canonical runtime array,
 * `CEREMONY_TYPES`, derived from the union).
 *
 * The comment that stood here claimed the local list "matches the union in
 * auspicious-date.ts" and "matches …/date-selection/actions.ts line 50" —
 * both halves were false: the local list was 8 members, the union is 16, and
 * the write path's list was 16. That silent subset is the whole defect. */

/**
 * Helper · merge a single task entry into the wizard_state JSONB and return
 * the new shape. Used by every wizard action that completes a task. App-
 * merge is safe here because (a) the same host typically owns one event at
 * a time, (b) wizard transitions are sequential by design, (c) the worst
 * case of a race is the loser's entry being overwritten which the resolver
 * recovers from on the next render.
 */
function setTaskComplete(
  prior: WizardState,
  taskId: WizardTaskId,
  extra: Record<string, unknown> = {},
): WizardState {
  // Preserve any prior in_flight_since (audit trail) but stamp completed_at.
  const priorEntry = prior[taskId] ?? {};
  return {
    ...prior,
    [taskId]: {
      ...priorEntry,
      ...extra,
      completed_at: new Date().toISOString(),
    },
  };
}

/**
 * Mark a task as in_flight — host has signaled the process is running
 * externally (PSA submitted · Pre-Cana scheduled · STD render queued ·
 * etc.) but hasn't marked done yet. The resolver skips in-flight tasks
 * so the host can keep working in parallel; the IN-FLIGHT TRAY surface
 * gives one-click access to mark done when ready.
 *
 * Preserves any prior completion / metadata · stamping in_flight_since
 * on top of completed_at is harmless (isTaskInFlight returns FALSE when
 * completed_at is set), but normally you'd only call this on a task
 * that's currently pending.
 */
function setTaskInFlight(
  prior: WizardState,
  taskId: WizardTaskId,
  extra: Record<string, unknown> = {},
): WizardState {
  const priorEntry = prior[taskId] ?? {};
  return {
    ...prior,
    [taskId]: {
      ...priorEntry,
      ...extra,
      in_flight_since: new Date().toISOString(),
    },
  };
}

/**
 * Phase 1 · Card 01 Set Wedding Date.
 *
 * Inline-completion action for the wheel-spinner D/M/Y picker. Receives the
 * three numeric components separately from the wheel-spinner client + the
 * event_id. Composes ISO YYYY-MM-DD + delegates the rest to the existing
 * date-lock data layer (vendor-lock gate, auspicious-reason computation,
 * date_status='locked' write). Then merges set_wedding_date into
 * wizard_state so the resolver advances to Card 02 (Reception Venue) on the
 * next render.
 *
 * WHY a wizard-specific action vs reusing lockEventDate from
 * /date-selection/actions.ts: that action redirects to
 * `/dashboard/[eventId]?date_locked=1` which would yank the host off the
 * focus card mid-flow. The wizard pattern keeps the host on event home and
 * transitions in-place. Same data-layer logic · different post-write
 * navigation. The two actions can share the auspicious-reason computation
 * + the vendor-lock gate via copy-paste convergence in V1 · a Phase 2 PR
 * may extract a shared helper if more wizard-vs-page surfaces appear.
 *
 * Cross-references:
 *   - Phase 0 framework PR #466 · CLAUDE.md Sixth 2026-05-23 row
 *   - [[feedback_setnayan_concierge_wizard_ux]] · UX locks
 *   - /date-selection/actions.ts `lockEventDate` (sibling action for the
 *     full date-selection page flow that this wizard inline variant
 *     supersedes for hosts who just want a quick D/M/Y pick)
 */

/**
 * Split a wizard first/last pair through the one shared parser and return the
 * columns to spread onto a `guests` insert.
 *
 * The wizard collects two boxes, but hosts routinely type a whole name into
 * the first one — that is how prod ended up with 30 guests whose first name
 * was a bare title. Re-parsing the pair as one line fixes that while leaving a
 * plain "Bob" + "Casasola" untouched. Optional parts are OMITTED when absent,
 * never written as '', so the row matches a pre-2026-09-14 insert exactly.
 *
 * Falls back to the raw values when the parser yields nothing — `first_name`
 * and `last_name` are NOT NULL and the wizard must never fail on a mononym.
 */
function namePartsOf(first: string, last: string) {
  const p = parsePersonName(`${first ?? ''} ${last ?? ''}`.trim());
  return {
    first_name: p.firstName || first,
    last_name: p.lastName || last,
    ...(p.prefix ? { name_prefix: p.prefix } : {}),
    ...(p.middleName ? { middle_name: p.middleName } : {}),
    ...(p.suffix ? { name_suffix: p.suffix } : {}),
  };
}

async function completeSetWeddingDateTask(
  formData: FormData,
): Promise<void> {
  const eventIdRaw = formData.get('event_id');
  const dayRaw = formData.get('day');
  const monthRaw = formData.get('month');
  const yearRaw = formData.get('year');

  if (typeof eventIdRaw !== 'string' || eventIdRaw.length === 0) {
    throw new Error('event_id required');
  }
  if (
    typeof dayRaw !== 'string' ||
    typeof monthRaw !== 'string' ||
    typeof yearRaw !== 'string'
  ) {
    throw new Error('Pick day, month, and year before saving');
  }

  const day = Number.parseInt(dayRaw, 10);
  const month = Number.parseInt(monthRaw, 10);
  const year = Number.parseInt(yearRaw, 10);

  if (!Number.isFinite(day) || day < 1 || day > 31) {
    throw new Error('Day must be between 1 and 31');
  }
  if (!Number.isFinite(month) || month < 1 || month > 12) {
    throw new Error('Month must be between 1 and 12');
  }
  // 6-year window matches the wheel-spinner options. Hosts planning >5
  // years out are rare enough that a future Card 01 enhancement can widen
  // this if usage data shows demand.
  const currentYear = new Date().getFullYear();
  if (!Number.isFinite(year) || year < currentYear || year > currentYear + 5) {
    throw new Error(`Year must be between ${currentYear} and ${currentYear + 5}`);
  }

  // Validate the composed date is real (catches Feb 30 / Apr 31 / etc.).
  // The wheel-spinner client clamps day-of-month based on the picked
  // month + year, but server-side defense-in-depth keeps direct form
  // submissions honest.
  const composed = new Date(year, month - 1, day);
  if (
    composed.getFullYear() !== year ||
    composed.getMonth() !== month - 1 ||
    composed.getDate() !== day
  ) {
    throw new Error('Invalid date — pick a real calendar day');
  }

  // Format as YYYY-MM-DD for events.event_date (existing column shape).
  const isoDate = `${year.toString().padStart(4, '0')}-${month
    .toString()
    .padStart(2, '0')}-${day.toString().padStart(2, '0')}`;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  // Read prior event state for the vendor-lock gate + ceremony_type +
  // current wizard_state (needed for the merge below).
  const { data: priorRow, error: priorErr } = await supabase
    .from('events_host')
    .select('event_date, ceremony_type, secondary_ceremony_type, wizard_state')
    .eq('event_id', eventIdRaw)
    .maybeSingle();
  if (priorErr) throw new Error(priorErr.message);
  if (!priorRow) throw new Error('Event not found');

  const priorDate = (priorRow as { event_date?: string | null }).event_date ?? null;
  const dateChanged = Boolean(priorDate) && priorDate !== isoDate;

  // 💍 No event before December 19, 2026 (owner 2026-11-01, lib/event-date-floor.ts).
  const floorRefusal = eventDateFloorRefusal({
    date: isoDate,
    precision: 'day',
    prior: priorDate ? { date: priorDate, precision: 'day' } : null,
    exempt: await eventDateFloorExempt(supabase, { eventId: eventIdRaw }),
  });
  if (floorRefusal) throw new Error(floorRefusal);

  // Vendor-lock gate · same rule as lockEventDate. Once 1+ confirmed
  // vendors exist on the event the date moves only through the date sheet on Suppliers.
  if (dateChanged) {
    const { count } = await supabase
      .from('event_vendors')
      .select('vendor_id', { count: 'exact', head: true })
      .eq('event_id', eventIdRaw)
      .in('status', CONFIRMED_VENDOR_STATUSES as unknown as string[]);
    if ((count ?? 0) > 0) {
      throw new Error(
        `Your date is set — ${count} confirmed supplier${count === 1 ? ' is' : 's are'} booked on it. To move it, open Suppliers and tap your date.`,
      );
    }
  }

  // Pull meaningful dates so the auspicious-reason computation can
  // include host-personal resonance. Admin client to bypass RLS for this
  // server-side read · the action is already auth-gated above.
  const adminClient = createAdminClient();
  const { data: meaningfulRows } = await adminClient
    .from('event_meaningful_dates')
    .select('meaningful_date, kind, note')
    .eq('event_id', eventIdRaw);

  const ceremonyType: CeremonyType | null = isCeremonyType(priorRow.ceremony_type)
    ? (priorRow.ceremony_type as CeremonyType)
    : null;

  const meaningfulDates: MeaningfulDate[] = (meaningfulRows ?? []).map((r) => ({
    date: r.meaningful_date as string,
    kind: r.kind as MeaningfulDateKind,
    note: (r.note as string | null) ?? null,
  }));

  const reasons = !(await keepsDateReasons(eventIdRaw)) ? [] : computeAuspiciousReasons(
    composed,
    ceremonyType,
    meaningfulDates,
    isChineseWedding(priorRow),
  );

  // Merge wizard_state.set_wedding_date task entry · the resolver will
  // skip this task on the next render and move to Card 02 Reception Venue.
  const priorWizardState = parseWizardState(priorRow.wizard_state);
  const newWizardState = setTaskComplete(priorWizardState, 'set_wedding_date', {
    date: isoDate,
    reasons_count: reasons.length,
  });

  // Atomic update · event_date + precision + status + reasons + wizard_state
  // all written in one row update so the resolver and the auspicious chip
  // see consistent state.
  const { error: updateErr } = await supabase
    .from('events')
    .update({
      event_date: isoDate,
      event_date_precision: 'day',
      date_status: 'locked',
      auspicious_reasons: reasons,
      wizard_state: newWizardState,
    })
    .eq('event_id', eventIdRaw);
  if (updateErr) throw new Error(updateErr.message);

  // revalidatePath · NOT redirect. The host stays on event home and the
  // WizardHero re-renders to show the next focus card (Reception Venue
  // until Phase 2 lands its inline UI · placeholder card until then).
  revalidatePath(`/dashboard/${eventIdRaw}`, 'layout');
}

// ============================================================================
// Phase 2 · Cards 02-07 (Foundation vendor-pick tasks)
// ============================================================================
//
// Vendor-pick action backing Cards 02 · 03 · 04 · 05 · 07 (Reception ·
// Ceremony · Officiant · Photo+Video · Caterer). Card 06 Prenup is
// external_process and ships in its own action.
//
// The host either:
//   (a) Clicks [Lock this vendor] on one of the top-5 marketplace
//       recommendations → completeVendorPickFromMarketplace
//   (b) Fills the [Add custom vendor] form for an off-platform vendor →
//       completeVendorPickFromCustom
//
// Both actions follow the same shape: insert event_vendors with
// status='contracted' AND advance events.wizard_state.<taskId>.
// WizardTaskId is already imported alongside parseWizardState at the top
// of the file (Phase 1 lineage).

/** Map wizard task IDs to the event_vendors.category enum value used
 *  for that category. The category enum is V1-locked at 28 values per
 *  iteration 0006 · the wizard maps each foundation card to one of
 *  those 28. Custom vendor names are accepted; the category drives
 *  per-card data segregation — Card 02 Reception writes 'venue', Card
 *  03 Ceremony writes 'religious_venue' — distinct values mean per-card
 *  picks never collide. The wizard's serial resolver hides each locked
 *  card after one click; DB-layer hard-single uniqueness on
 *  (event_id, category) is NOT enforced (no trigger or unique index)
 *  and is tracked as a defense-in-depth follow-up per CLAUDE.md
 *  2026-05-28 row. */
const VENDOR_PICK_CATEGORY: Partial<Record<WizardTaskId, string>> = {
  reception_venue: 'venue',
  ceremony_venue: 'religious_venue',
  officiant: 'officiant',
  photography: 'photographer',
  catering: 'catering',
  // Phase 3 batch — 9 standard vendor-pick cards.
  stylist: 'reception_decor',
  lights_sound: 'lights_and_sound',
  music_entertainment: 'band_dj',
  // 2026-05-25 owner directive ("finding after party band/dj is gone").
  // Late-night after-party DJ · same legacy `band_dj` bucket as
  // music_entertainment but separately tracked via wizard_state.task_id
  // so both cards advance the wizard independently. Both inserts write
  // category='band_dj' to event_vendors — the rows are indistinguishable
  // at the table level until the planned source_task_id column lands
  // (see wedding-plan-groups.ts:484). Real canonical filter at card
  // level is `dj` only.
  after_party_music: 'band_dj',
  host_mc: 'host_emcee',
  // 2026-05-24 PR (b) stage 1 · `gown_designer` renamed to `bridal_gown`
  // per migration 20260621000000. Lock action writes the new canonical to
  // event_vendors.category. Stage 2 (multi-pick) will let host pick which
  // of the 6 sub-categories (bridal_gown / groom_suit / bridal_shoes /
  // groom_shoes / entourage_attire / parents_attire) the lock applies to
  // via a custom server action that doesn't auto-advance the wizard
  // until ≥2 sub-categories are locked.
  attire: 'bridal_gown',
  hair_makeup: 'makeup_artist',
  cake: 'cake_maker',
  accommodation: 'accommodation',
  bridal_car: 'transportation',
} as const;

const VENDOR_PICK_TASK_IDS: ReadonlyArray<WizardTaskId> = [
  'reception_venue',
  'ceremony_venue',
  'officiant',
  'photography',
  'catering',
  'stylist',
  'lights_sound',
  'music_entertainment',
  'after_party_music',
  'host_mc',
  'attire',
  'hair_makeup',
  'cake',
  'accommodation',
  'bridal_car',
];

function isVendorPickTaskId(value: unknown): value is WizardTaskId {
  return (
    typeof value === 'string' &&
    (VENDOR_PICK_TASK_IDS as readonly string[]).includes(value)
  );
}

/**
 * Lock a top-5 marketplace recommendation as the wizard's vendor-pick
 * task answer. Atomically inserts event_vendors row with
 * status='contracted' AND advances wizard_state.<taskId>.
 *
 * Uniqueness protection is UI-LAYER, NOT DB-layer. Once
 * wizard_state.<taskId>.completed_at is stamped, the WizardSequenceResolver
 * skips the task and the [Lock this vendor] button is no longer rendered.
 * `?card=<id>` URL state was retired 2026-05-23, so the host cannot
 * navigate back to a completed card. There is NO event_vendors trigger
 * enforcing one-row-per-(event_id, category) for hard-single categories;
 * the previous comment claiming a "PR #135 lineage" trigger was wrong
 * (PR #135 was multi-host event_moderators, not event_vendors). A
 * defense-in-depth BEFORE INSERT trigger is tracked as a follow-up
 * per CLAUDE.md 2026-05-28 row.
 */
async function completeVendorPickFromMarketplace(
  formData: FormData,
): Promise<void> {
  const eventIdRaw = formData.get('event_id');
  const taskIdRaw = formData.get('task_id');
  const marketplaceVendorIdRaw = formData.get('marketplace_vendor_id');
  const vendorNameRaw = formData.get('vendor_name');

  if (typeof eventIdRaw !== 'string' || eventIdRaw.length === 0) {
    throw new Error('event_id required');
  }
  if (!isVendorPickTaskId(taskIdRaw)) {
    throw new Error('Unknown wizard task');
  }
  if (typeof marketplaceVendorIdRaw !== 'string' || marketplaceVendorIdRaw.length === 0) {
    throw new Error('marketplace_vendor_id required');
  }
  if (typeof vendorNameRaw !== 'string' || vendorNameRaw.length === 0) {
    throw new Error('vendor_name required');
  }

  const category = VENDOR_PICK_CATEGORY[taskIdRaw];
  if (!category) {
    throw new Error(`No category mapping for task ${taskIdRaw}`);
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  // Read prior wizard_state for the merge.
  const { data: priorRow, error: priorErr } = await supabase
    .from('events_host')
    .select('wizard_state')
    .eq('event_id', eventIdRaw)
    .maybeSingle();
  if (priorErr) throw new Error(priorErr.message);
  if (!priorRow) throw new Error('Event not found');

  // Booking requires a VERIFIED vendor (owner 2026-07-24) — this INSERT locks a
  // MARKETPLACE vendor (status='contracted'), so gate it the same as
  // finalizeVendor. The DB trigger is the hard guard; this friendly throw keeps
  // the wizard from producing a raw 23514. Admin read (verification_state is not
  // public-readable for non-verified profiles).
  // 🚪 DOOR 3 · BOOKINGS CLOSED (owner 2026-11-02, `lib/bookings-open.ts`). The trigger is the backstop.
  if (!(await areBookingsOpen())) {
    throw new Error(BOOKINGS_CLOSED_COUPLE_MESSAGE);
  }
  if (!(await isMarketplaceVendorBookable(createAdminClient(), marketplaceVendorIdRaw))) {
    throw new Error(
      "This supplier is completing verification and can't be booked just yet. You'll be able to book them once they're verified.",
    );
  }
  // 🧪 A real event never books a demo shop; a demo event books only demo shops (owner 2026-11-06,
  // lib/demo-scope.ts). The trigger `refuse_demo_cross_booking` is the backstop.
  {
    const demoRefusal = await demoBookingRefusal(createAdminClient(), {
      eventId: eventIdRaw,
      vendorProfileId: marketplaceVendorIdRaw,
    });
    if (demoRefusal) throw new Error(demoRefusal);
    // 🤝 After the last day: "They worked our event" first.
    const after = await workedOurEventFirst(createAdminClient(), eventIdRaw, marketplaceVendorIdRaw);
    if (after) throw new Error(after);
  }
  // ⬜ A day the supplier closed: no ask, no book (owner 2026-11-14, `lib/closed-day.server.ts`). The wizard names no
  // card, so the day must be closed for the shop as a whole. Day-precise events only; fails open.
  {
    const { data: dayRow } = await supabase
      .from('events')
      .select('event_date, event_date_precision')
      .eq('event_id', eventIdRaw)
      .maybeSingle();
    const d = dayRow as { event_date?: string | null; event_date_precision?: string | null } | null;
    // 📅 The shop's At least · At most — the same helper every booking door asks (`lib/booking-window.server.ts`).
    if (d?.event_date_precision === 'day') {
      const windowWords = await bookingWindowRefusal({ vendorProfileId: marketplaceVendorIdRaw, day: d.event_date });
      if (windowWords) throw new Error(windowWords);
    }
    if (
      d?.event_date_precision === 'day' &&
      (await closedDayRefusal({ vendorProfileId: marketplaceVendorIdRaw, serviceId: null, day: d.event_date })) === 'closed'
    ) {
      throw new Error(CLOSED_DAY_COUPLE_MESSAGE);
    }
  }

  // Insert event_vendors row with status='contracted' directly · the
  // wizard skips the considering→contracted two-step flow because the
  // host has already committed by clicking [Lock this vendor]. No DB
  // trigger enforces (event_id, category) uniqueness; the wizard's
  // serial resolver gates lock-twice at the UI layer (see action
  // docstring above for the full uniqueness story).
  //
  // ── PR-H · THE FOURTH LOCK PATH ─────────────────────────────────────────
  // 🔑 THIS ONE IS NOT IN ANY HANDSHAKE BRIEF. It was found by enumerating
  // every writer of `status='contracted'` rather than by working from the list
  // of paths somebody remembered, and it is a real one: the onboarding wizard's
  // [Lock this vendor] books a MARKETPLACE supplier outright, so a couple who
  // never leaves onboarding would book suppliers who were never asked, while the
  // same couple pressing Lock on the vendors page an hour later would only ask.
  // Assume there is a fifth and check by column, not by memory.
  //
  // The row is INSERTED rather than updated here, so the guard trigger's INSERT
  // arm applies: 'pending' is permitted (only agreed/declined/expired are
  // refused) and the trigger materializes the 7-day deadline on the way in.
  const handshakeAsk = isLockHandshakeEnabled();
  await tellIfThePlacesChange(eventIdRaw, category);
  const { data: inserted, error: insertErr } = await supabase
    .from('event_vendors')
    .insert({
      event_id: eventIdRaw,
      vendor_name: vendorNameRaw,
      category,
      status: handshakeAsk ? 'considering' : 'contracted',
      marketplace_vendor_id: marketplaceVendorIdRaw,
      // The wizard's own recommendation — Setnayan showed this shop (booking-fee
      // audit B6, owner "APPROVE ALL" 2026-10-12): it was stamped nothing, so a
      // recommended shop booked without a chat was waived forever.
      source: 'host_marketplace_search',
      ...(handshakeAsk
        ? {
            lock_request_state: 'pending',
            lock_requested_at: new Date().toISOString(),
            lock_requested_by_user_id: user.id,
          }
        : {}),
    })
    .select('vendor_id')
    .maybeSingle();
  if (insertErr) throw new Error(couplesWordsForBookingRefusal(insertErr.message));
  if (!inserted) throw new Error('Could not book supplier — try again');
  // 🚪 A coordinator booked from the wizard gets their seat (the one shared door; a no-op while the row only ASKS).
  await openTheCoordinatorsSeatForBooking(createAdminClient(), { eventVendorId: inserted.vendor_id, actorUserId: user.id });

  // Advance wizard_state.<taskId> · re-render moves to next task.
  const priorWizardState = parseWizardState(priorRow.wizard_state);
  const newWizardState = setTaskComplete(priorWizardState, taskIdRaw, {
    event_vendor_id: inserted.vendor_id,
    marketplace_vendor_id: marketplaceVendorIdRaw,
    kind: 'marketplace',
  });

  const { error: updateErr } = await supabase
    .from('events')
    .update({ wizard_state: newWizardState })
    .eq('event_id', eventIdRaw);
  if (updateErr) throw new Error(updateErr.message);

  revalidatePath(`/dashboard/${eventIdRaw}`, 'layout');
}

/**
 * Lock a custom (off-platform) vendor as the wizard's vendor-pick task
 * answer. Host typed the vendor's name into the [Add custom vendor]
 * form because their pick isn't on Setnayan (yet). Inserts an
 * event_vendors row WITHOUT marketplace_vendor_id (the row's vendor_name
 * is the source of truth) and advances wizard_state.
 *
 * Same UI-layer uniqueness protection + atomic-update shape as the
 * marketplace variant (no DB trigger — see that action's docstring).
 */
async function completeVendorPickFromCustom(
  formData: FormData,
): Promise<void> {
  const eventIdRaw = formData.get('event_id');
  const taskIdRaw = formData.get('task_id');
  const vendorNameRaw = formData.get('vendor_name');
  const contactPhoneRaw = formData.get('contact_phone');
  const contactEmailRaw = formData.get('contact_email');

  if (typeof eventIdRaw !== 'string' || eventIdRaw.length === 0) {
    throw new Error('event_id required');
  }
  if (!isVendorPickTaskId(taskIdRaw)) {
    throw new Error('Unknown wizard task');
  }
  if (
    typeof vendorNameRaw !== 'string' ||
    vendorNameRaw.trim().length === 0
  ) {
    throw new Error('Supplier name is required');
  }
  if (vendorNameRaw.length > 128) {
    throw new Error('Name must be 128 chars or fewer');
  }

  const trimmedName = vendorNameRaw.trim();
  const category = VENDOR_PICK_CATEGORY[taskIdRaw];
  if (!category) {
    throw new Error(`No category mapping for task ${taskIdRaw}`);
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: priorRow, error: priorErr } = await supabase
    .from('events_host')
    .select('wizard_state')
    .eq('event_id', eventIdRaw)
    .maybeSingle();
  if (priorErr) throw new Error(priorErr.message);
  if (!priorRow) throw new Error('Event not found');

  const insertPayload: Record<string, unknown> = {
    event_id: eventIdRaw,
    vendor_name: trimmedName,
    category,
    status: 'contracted',
  };
  if (typeof contactPhoneRaw === 'string' && contactPhoneRaw.trim().length > 0) {
    insertPayload.contact_phone = contactPhoneRaw.trim();
  }
  if (typeof contactEmailRaw === 'string' && contactEmailRaw.trim().length > 0) {
    insertPayload.contact_email = contactEmailRaw.trim();
  }

  await tellIfThePlacesChange(eventIdRaw, category);
  const { data: inserted, error: insertErr } = await supabase
    .from('event_vendors')
    .insert(insertPayload)
    .select('vendor_id')
    .maybeSingle();
  if (insertErr) throw new Error(insertErr.message);
  if (!inserted) throw new Error('Could not save your custom supplier — try again');
  // 🚪 The couple's own coordinator, typed here as already booked: the one shared door (a 7-day invite to the email
  // they gave, when they gave one).
  await openTheCoordinatorsSeatForBooking(createAdminClient(), { eventVendorId: inserted.vendor_id, actorUserId: user.id });

  const priorWizardState = parseWizardState(priorRow.wizard_state);
  const newWizardState = setTaskComplete(priorWizardState, taskIdRaw, {
    event_vendor_id: inserted.vendor_id,
    kind: 'custom',
  });

  const { error: updateErr } = await supabase
    .from('events')
    .update({ wizard_state: newWizardState })
    .eq('event_id', eventIdRaw);
  if (updateErr) throw new Error(updateErr.message);

  revalidatePath(`/dashboard/${eventIdRaw}`, 'layout');
}

// ============================================================================
// Generic in_flight + done helpers (used by paperwork cards + IN-FLIGHT TRAY)
// ============================================================================
//
// Per CLAUDE.md 2026-05-23 Sixth row + owner-2026-05-24 lock (option 2A):
// slow paperwork tasks (Cenomar PSA · Pre-Cana · Marriage License · STD
// video render · Paprint print run) shouldn't block the wizard while
// they process externally. The host marks the task as in_flight, the
// resolver skips it, and the IN-FLIGHT TRAY surface on the WizardHero
// gives one-click access to mark done when the paperwork lands.
//
// These two generic helpers cover EVERY card that follows the "submit
// to external process → wait → mark done" shape (cards 17 · 21 · 25 ·
// 26 · 27 · 28 · 33 · 35 · 36 · 37 · 38). Individual cards may layer
// per-task metadata (e.g., PSA reference number) on top via the
// optional formData fields.

/**
 * Mark any wizard task as done. Generic across cards · used both by
 * paperwork cards' [Mark done] CTA and by the IN-FLIGHT TRAY surface.
 *
 * `meta_*` formData prefix — cards stamp the
 * relevant per-card metadata at done time (e.g., paperwork reference
 * numbers · render output URLs).
 */
async function markTaskDone(formData: FormData): Promise<void> {
  const eventIdRaw = formData.get('event_id');
  const taskIdRaw = formData.get('task_id');

  if (typeof eventIdRaw !== 'string' || eventIdRaw.length === 0) {
    throw new Error('event_id required');
  }
  if (!isValidWizardTaskId(taskIdRaw)) {
    throw new Error('Unknown wizard task');
  }

  const meta: Record<string, string> = {};
  for (const [key, value] of formData.entries()) {
    if (key.startsWith('meta_') && typeof value === 'string' && value.length > 0) {
      meta[key.slice(5)] = value;
    }
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: priorRow, error: priorErr } = await supabase
    .from('events_host')
    .select('wizard_state')
    .eq('event_id', eventIdRaw)
    .maybeSingle();
  if (priorErr) throw new Error(priorErr.message);
  if (!priorRow) throw new Error('Event not found');

  const priorWizardState = parseWizardState(priorRow.wizard_state);
  const newWizardState = setTaskComplete(priorWizardState, taskIdRaw, {
    ...(Object.keys(meta).length > 0 ? { meta } : {}),
  });

  const { error: updateErr } = await supabase
    .from('events')
    .update({ wizard_state: newWizardState })
    .eq('event_id', eventIdRaw);
  if (updateErr) throw new Error(updateErr.message);

  revalidatePath(`/dashboard/${eventIdRaw}`, 'layout');
}

/* ────────────────────────────────────────────────────────────────────────
 * 2026-05-24 · VendorPickGridCard server actions
 *
 * Owner directive: Card 02 Reception Venue needs a visual grid with a
 * full-DB search bar (vs the legacy list+top-15-only VendorPickCard).
 * `searchVendorRecommendations` is a thin auth-gated wrapper around
 * fetchWizardVendorRecommendations that the client-side grid invokes
 * on every search submit · returns the same WizardVendorRec[] shape so
 * the grid can paginate the result client-side.
 *
 * Auth + event-membership are validated before hitting the recommendation
 * fetch so an unauthed visitor cannot scrape the DB through this action.
 *
 * Per [[feedback_setnayan_orphan_prevention]] this action is consumed by
 * `apps/web/app/dashboard/[eventId]/_components/wizard-cards/vendor-pick-grid-card.tsx`
 * (the search button's onSubmit handler).
 * ──────────────────────────────────────────────────────────────────────── */

import { fetchWizardVendorRecommendations } from '@/lib/wizard-recommendations';
import { demoScopeFor } from '@/lib/demo-scope';
import type { WizardVendorRec } from '@/lib/wizard-recommendations';
import { moodBoardPhotoChangeRefusal, refuseLimitedHelper } from '@/lib/host-gate';
import { demoBookingRefusal } from '@/lib/demo-scope';

export type SearchVendorsArgs = {
  eventId: string;
  canonicalServices: ReadonlyArray<string>;
  ceremonyType: string | null;
  venueSetting: string | null;
  excludeVendorIds: ReadonlyArray<string>;
  query: string;
  /** Cap on rows. Grid card uses 100 so its 15-per-page pagination has
   *  multiple pages to walk through for big result sets. */
  limit?: number;
};

async function searchVendorRecommendations(
  args: SearchVendorsArgs,
): Promise<WizardVendorRec[]> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  // Event membership · a member of this event may search recs against its
  // filters. Mirrors the auth-gate in every other wizard action above.
  //
  // ⚠ THE WORDS HERE SAID "hosts" AND THE CODE ADMITS ANY MEMBER — corrected to
  // say what it does, NOT narrowed. `event_members` is the event's people table
  // and `'guest'` is one of its types, so this is a membership gate, not a host
  // gate. Narrowing it is a product call, not a typo fix: the dashboard layout
  // itself admits any member, so tightening one search inside a dashboard the
  // same person may open would make the two disagree. Named here rather than
  // changed. (Prod holds zero non-host member rows today, so nothing turns on
  // it either way right now.)
  //
  // `user_id`, not `member_type`: the type was requested and never compared —
  // the shape `host-means-host.test.ts` sweeps for.
  const { data: membership, error: membershipErr } = await supabase
    .from('event_members')
    .select('user_id')
    .eq('event_id', args.eventId)
    .eq('user_id', user.id)
    .maybeSingle();
  if (membershipErr || !membership) {
    throw new Error('Not a member of this event.');
  }

  const admin = createAdminClient();
  // Leaf-match parity (2026-06-04): scope to the event's type + guest count.
  // (Region stays client-picker-driven on the grid; venue_type is onboarding-
  // only — the dashboard carries just the coarse venue_setting.)
  const { data: ev } = await admin
    .from('events')
    .select('event_type, estimated_pax')
    .eq('event_id', args.eventId)
    .maybeSingle();
  // 🧪 The event's own demo scope (owner 2026-11-06, `lib/demo-scope.ts`): a real event never lists a demo shop, a
  // demo event (`events.is_sample`) lists only demo shops.
  const demoScope = await demoScopeFor(admin, args.eventId);
  return fetchWizardVendorRecommendations(admin, {
    demoScope,
    canonicalServices: args.canonicalServices,
    ceremonyType: args.ceremonyType,
    venueSetting: args.venueSetting,
    eventType: (ev?.event_type as string | null) ?? null,
    pax: (ev?.estimated_pax as number | null) ?? null,
    excludeVendorIds: args.excludeVendorIds,
    searchQuery: args.query,
    matchEventId: args.eventId,
    limit: args.limit ?? 100,
  });
}

// ============================================================================
// Card 4b · Draft VIP Guest List · inline-completion action.
//
// 2026-05-24 owner directive · the wizard's first guest-list card seeds
// the four-role VIP scaffold (bride · groom · best man · maid of honor)
// plus any additional guests typed via the Continue-Adding chain. One
// submission · roles are tagged per row so seating, invitations, and
// entourage finalization downstream all see the canonical anchors.
//
// Separate from the generic Quick Add at /guests/quick (which inserts
// `role: 'guest'` only) — this action accepts VIP-role-tagged rows AND
// untagged guest rows in the same payload.
//
// Settles the task once a real scaffold lands: bride + groom + at least
// one entourage member. Below that we mark in_flight so the host can
// re-open the card to keep adding without losing wizard progress.
// ============================================================================

const DRAFT_VIP_ROLES = ['bride', 'groom', 'best_man', 'maid_of_honor'] as const;
type DraftVipRole = (typeof DRAFT_VIP_ROLES)[number];
const DRAFT_VIP_ROLES_SET: ReadonlySet<string> = new Set(DRAFT_VIP_ROLES);

function isDraftVipRole(value: unknown): value is DraftVipRole {
  return typeof value === 'string' && DRAFT_VIP_ROLES_SET.has(value);
}

type ParsedVip = { role: DraftVipRole; firstName: string; lastName: string };
type ParsedGuest = { firstName: string; lastName: string };

export type DraftGuestListResult =
  | { ok: true; addedVips: number; addedGuests: number; skipped: number }
  | { ok: false; error: string };

// ============================================================================
// Card 15 · Set inspiration mood board · 13-SLOT UPLOAD actions.
//
// Owner directive 2026-05-25 (verbatim): "Make the upload. you keep deferring
// this. We want upload photo. no url. just upload up to photos 2 for each."
//
// 18 named slots × 2 photos each = 34 upload slots total (widened 2026-09-02/03,
// Mood Board redesign, to close 4 real gaps: no wall/backdrop slot existed
// despite reception_design having a backdrop zone, no flowers slot existed at
// all, no cocktail-hour slot existed, and — the asymmetry that made the list
// read wrong — the ONE venue slot (`venue`, labelled "Ceremony venue") had no
// reception counterpart, though six of its siblings are reception elements:
//   Location feel (11): venue · reception_venue · backdrop · tunnel · stage ·
//                       table · ceiling · flowers · cocktail · cake · overall
// ⚠ `venue` is NOT renamed to `ceremony_venue` — real rows carry that key from
// onboarding Card 15 (20260627000000) and a rename orphans every one.
//   Palette       (1): palette
//   Dress codes   (6): groom · bride · principal_sponsor · entourage ·
//                       parents · guests
//
// This SUPERSEDES the URL-paste + free-form upload UX shipped in PR #543.
// The schema migration 20260627000000 nuked any leftover free-form rows
// and added NOT NULL slot_key + slot_position columns with a partial
// UNIQUE(event_id, slot_key, slot_position) WHERE removed_at IS NULL —
// so each (slot, position) is single-row, and removing a photo frees
// the slot for a fresh upload.
//
// Anchors:
//   - CLAUDE.md 2026-05-25 row "Mood Board · 13-slot upload UX (supersedes
//     PR #543's URL-paste + free-form upload)" — this row.
//   - CLAUDE.md 2026-05-21 row "Moodboard expanded · 3 pillars" — the 3
//     pillars (Palette · Location feel · Dress codes) the 13 slots map to.
//   - 0010 § "Visual preview pillars" — canonical pillar lock.
// ============================================================================

const HEX_RE = /^#[0-9a-fA-F]{6}$/;

// The 18-slot vocabulary moved to `lib/moodboard-slots.ts` (MB2) so the derived
// render-part registry can read it without importing a 'use server' module.
// Still ONE list — this file consumes it rather than restating it.

// The per-slot PHOTO CAP moved to `lib/moodboard-slots.ts` alongside the slot
// keys (MB10), for the reason documented there: this is a `'use server'` module
// and Next refuses to build when another server module imports a non-function
// value out of one. Still ONE list — this file consumes it.

/** Human-readable list for error copy — "1, 2 or 3", derived, never typed out. */
const SLOT_POSITION_HINT = MOODBOARD_SLOT_POSITIONS.slice(0, -1).join(', ') +
  ` or ${MOODBOARD_SLOT_POSITIONS[MOODBOARD_SLOT_POSITIONS.length - 1]}`;

function validatePalette6(raw: unknown): string[] {
  if (!Array.isArray(raw) || raw.length !== 6) {
    throw new Error("Couldn't read the palette — try a different photo.");
  }
  const out: string[] = [];
  for (const v of raw) {
    if (typeof v !== 'string' || !HEX_RE.test(v)) {
      throw new Error("Couldn't read the palette — try a different photo.");
    }
    out.push(v.toUpperCase());
  }
  return out;
}

/**
 * Upload a photo to a specific (event, slot_key, slot_position). Hands the
 * file to uploadPublicAsset (R2 with Supabase Storage fallback) and inserts
 * an event_inspiration_assets row. If an active row already exists at the
 * same (event, slot_key, slot_position), it's first soft-deleted so the
 * partial UNIQUE constraint permits the new row — gives us "replace in
 * place" semantics without needing UPSERT.
 *
 * Client-side has already extracted the 6-color palette via Canvas API.
 */
export async function uploadMoodboardSlot(formData: FormData): Promise<{
  status: 'ok' | 'error';
  inspiration_id?: string;
  image_url?: string;
  palette?: string[];
  message?: string;
}> {
  await refuseLimitedHelper(formData.get('event_id'), 'mood_board');
  // 🖼 The hosts, and whoever they set to Mood Board Edit (owner 2026-10-30) — said in words, never an empty success.
  // ⏱ For anyone but an owner this also opens the change the owners are told about and may Undo for 24 hours.
  const photosRefusal = await moodBoardPhotoChangeRefusal(formData.get('event_id'), 'upload', formData.get('slot_key'));
  if (photosRefusal) return { status: 'error', message: photosRefusal };
  const eventIdRaw = formData.get('event_id');
  const slotKeyRaw = formData.get('slot_key');
  const slotPositionRaw = formData.get('slot_position');
  const fileEntry = formData.get('file');
  const paletteRaw = formData.get('palette_json');

  if (typeof eventIdRaw !== 'string' || !eventIdRaw) {
    return { status: 'error', message: 'event_id required' };
  }
  if (!isInspirationPartKey(await getInspirationParts(), slotKeyRaw)) {
    return { status: 'error', message: 'slot_key invalid' };
  }
  const slotPosition = Number(slotPositionRaw);
  if (!isMoodboardSlotPosition(slotPosition)) {
    return { status: 'error', message: `slot_position must be ${SLOT_POSITION_HINT}` };
  }
  if (!(fileEntry instanceof File) || fileEntry.size === 0) {
    return { status: 'error', message: 'Drop a photo or click to choose.' };
  }
  if (fileEntry.size > 5 * 1024 * 1024) {
    return { status: 'error', message: 'Photo must be 5MB or smaller.' };
  }
  const acceptedTypes = ['image/png', 'image/jpeg', 'image/webp'];
  if (!acceptedTypes.includes(fileEntry.type)) {
    return {
      status: 'error',
      message: 'Use a PNG, JPG, or WebP photo.',
    };
  }
  if (typeof paletteRaw !== 'string') {
    return { status: 'error', message: 'Palette extraction failed — try again.' };
  }

  let paletteParsed: unknown;
  try {
    paletteParsed = JSON.parse(paletteRaw);
  } catch {
    return { status: 'error', message: 'Palette extraction failed — try again.' };
  }

  let palette: string[];
  try {
    palette = validatePalette6(paletteParsed);
  } catch (err) {
    return {
      status: 'error',
      message: err instanceof Error ? err.message : 'Palette invalid',
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { status: 'error', message: 'Sign back in to keep uploading.' };
  }

  // Replace-in-place: soft-delete any existing active row at this slot so
  // the UNIQUE(event_id, slot_key, slot_position) WHERE removed_at IS NULL
  // partial index lets the new row insert cleanly.
  await supabase
    .from('event_inspiration_assets')
    .update({ removed_at: new Date().toISOString() })
    .eq('event_id', eventIdRaw)
    .eq('slot_key', slotKeyRaw)
    .eq('slot_position', slotPosition)
    .is('removed_at', null);

  const uploadResult = await uploadPublicAsset({
    pathPrefix: `inspiration/${eventIdRaw}/${slotKeyRaw}`,
    file: fileEntry,
  });
  if (!uploadResult.ok) {
    return { status: 'error', message: uploadResult.error };
  }

  const { data: inserted, error } = await supabase
    .from('event_inspiration_assets')
    .insert({
      event_id: eventIdRaw,
      added_by_user_id: user.id,
      slot_key: slotKeyRaw,
      slot_position: slotPosition,
      source_kind: 'file_upload',
      image_url: uploadResult.publicUrl,
      r2_key: uploadResult.key ?? null,
      sampled_hex_1: palette[0],
      sampled_hex_2: palette[1],
      sampled_hex_3: palette[2],
      sampled_hex_4: palette[3],
      sampled_hex_5: palette[4],
      sampled_hex_6: palette[5],
    })
    .select('inspiration_id, image_url')
    .maybeSingle();
  if (error) {
    return { status: 'error', message: error.message };
  }
  if (!inserted) {
    return { status: 'error', message: 'Save failed — try again.' };
  }

  // If this is the palette slot, also write the extracted 6-color palette
  // to events.role_palette.wizard_default so downstream cards (Save-the-Date,
  // Invitation widgets, Paprint) consume the host's chosen palette without
  // an explicit finalize step. The host still clicks "Finish mood board"
  // to settle the wizard task — but the palette is live the moment they
  // upload to the palette slot. Per owner: "as soon as ANY photo uploads
  // to the Palette slot, run the Canvas-API palette extractor on it and
  // save the 6-color result to events.role_palette."
  if (slotKeyRaw === 'palette') {
    /* 👥 TWO HOSTS NEVER OVERWRITE EACH OTHER (owner 2026-10-18, round 3): the board's colour sets live in this same
       column — the other host's painted roles must survive this write, so it is a compare-and-set on the value as read
       (`updateJsonColumn`): a palette that moved in between is read again and built on again. Best-effort, as before. */
    await updateJsonColumn<Record<string, unknown> | null>(supabase as unknown as JsonColumnClient, { table: 'events', row: { event_id: eventIdRaw }, column: 'role_palette', what: 'The palette' }, (prior) => ({
      next: {
        ...(prior && typeof prior === 'object' ? prior : {}),
        wizard_default: {
          colors: palette,
          name: null,
          picked_at: new Date().toISOString(),
        },
      },
    })).catch((e: unknown) => console.error('[wizard] the palette slot could not be written:', e instanceof Error ? e.message : e));
  }

  // Auto-promote wizard task to in-flight on first upload across any slot.
  // The "Finish mood board" button is what settles to done.
  const { data: stateRow } = await supabase
    .from('events_host')
    .select('wizard_state')
    .eq('event_id', eventIdRaw)
    .maybeSingle();
  if (stateRow) {
    const priorWizardState = parseWizardState(stateRow.wizard_state);
    const prior = priorWizardState.mood_board;
    // Only promote to in_flight if the task is genuinely not started yet
    // (no prior entry, or entry exists but no in_flight_since AND no
    // completed_at). Don't clobber a completed_at if the host already
    // finished + came back to swap photos.
    if (!prior || (!prior.in_flight_since && !prior.completed_at)) {
      const nextWizardState = setTaskInFlight(priorWizardState, 'mood_board');
      await supabase
        .from('events')
        .update({ wizard_state: nextWizardState })
        .eq('event_id', eventIdRaw);
    }
  }

  revalidatePath(`/dashboard/${eventIdRaw}`, 'layout');
  return {
    status: 'ok',
    inspiration_id: inserted.inspiration_id,
    image_url: inserted.image_url,
    palette,
  };
}

/**
 * Soft-delete the active row at (event, slot_key, slot_position). Hosts
 * can remove + re-upload at will; we leave the row history in place via
 * removed_at for audit.
 */
export async function removeMoodboardSlot(formData: FormData): Promise<{
  status: 'ok' | 'error';
  message?: string;
}> {
  await refuseLimitedHelper(formData.get('event_id'), 'mood_board');
  // 🖼 The hosts, and whoever they set to Mood Board Edit (owner 2026-10-30) — said in words, never an empty success.
  // ⏱ For anyone but an owner this also opens the change the owners are told about and may Undo for 24 hours.
  const photosRefusal = await moodBoardPhotoChangeRefusal(formData.get('event_id'), 'remove', formData.get('slot_key'));
  if (photosRefusal) return { status: 'error', message: photosRefusal };
  const eventIdRaw = formData.get('event_id');
  const slotKeyRaw = formData.get('slot_key');
  const slotPositionRaw = formData.get('slot_position');

  if (typeof eventIdRaw !== 'string' || !eventIdRaw) {
    return { status: 'error', message: 'event_id required' };
  }
  if (!isInspirationPartKey(await getInspirationParts(), slotKeyRaw)) {
    return { status: 'error', message: 'slot_key invalid' };
  }
  const slotPosition = Number(slotPositionRaw);
  if (!isMoodboardSlotPosition(slotPosition)) {
    return { status: 'error', message: `slot_position must be ${SLOT_POSITION_HINT}` };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from('event_inspiration_assets')
    .update({ removed_at: new Date().toISOString() })
    .eq('event_id', eventIdRaw)
    .eq('slot_key', slotKeyRaw)
    .eq('slot_position', slotPosition)
    .is('removed_at', null);
  if (error) {
    return { status: 'error', message: error.message };
  }

  // If the removed slot was the palette slot AND no other active palette
  // photo remains (both positions cleared), drop wizard_default from
  // events.role_palette so we don't keep stale colors live.
  if (slotKeyRaw === 'palette') {
    const { data: stillActive } = await supabase
      .from('event_inspiration_assets')
      .select('inspiration_id')
      .eq('event_id', eventIdRaw)
      .eq('slot_key', 'palette')
      .is('removed_at', null)
      .limit(1)
      .maybeSingle();
    if (!stillActive) {
      // 👥 The same compare-and-set — taking `wizard_default` out never writes back a palette another host just painted.
      await updateJsonColumn<Record<string, unknown> | null>(supabase as unknown as JsonColumnClient, { table: 'events', row: { event_id: eventIdRaw }, column: 'role_palette', what: 'The palette' }, (prior) => {
        if (!prior || typeof prior !== 'object' || !('wizard_default' in prior)) return null;
        const next = { ...prior };
        delete next.wizard_default;
        return { next };
      }).catch((e: unknown) => console.error('[wizard] the palette slot could not be cleared:', e instanceof Error ? e.message : e));
    }
  }

  revalidatePath(`/dashboard/${eventIdRaw}`, 'layout');
  return { status: 'ok' };
}

// ============================================================================
// DIY (Free) tier · Foundation cards 02 · 03 · 09 (2026-05-30)
// ============================================================================
//
// Owner directive 2026-05-30 verbatim · 9-card DIY Foundation locked.
// These 4 actions back the 3 new DIY-tier cards landed in this PR:
//
//   - setEstimatedPax           → SetEstimatedPaxCard (Card 02)
//   - (setEstimatedBudget — deleted 2026-09-30, unreferenced)
//   - addToAddACategory         → AddACategoryCard (Card 09) · adds a pick
//   - removeFromAddACategory    → AddACategoryCard (Card 09) · removes a pick
//
// The "Done adding categories" CTA on Card 09 reuses the existing
// `markTaskDone` action above (validates against WizardTaskId which now
// includes 'add_a_category' per Agent A PR #675).
//
// Each action mirrors the auth + parse + DB-update + revalidatePath
// shape from `completeSetWeddingDateTask` · keeps the layout-mode
// revalidate so chrome stays fresh.

/**
 * Card 02 (DIY) · Save estimated guest count.
 *
 * Persists to events.estimated_pax (INT 1..9999, NULL allowed; check
 * constraint enforces the range). Stamps wizard_state
 * .set_estimated_pax.completed_at so the resolver advances to Card 03
 * on the next render.
 */
async function setEstimatedPax(formData: FormData): Promise<void> {
  const eventIdRaw = formData.get('event_id');
  const paxRaw = formData.get('pax');

  if (typeof eventIdRaw !== 'string' || eventIdRaw.length === 0) {
    throw new Error('event_id required');
  }
  if (typeof paxRaw !== 'string') {
    throw new Error('Pick a guest count before saving');
  }
  const pax = Number.parseInt(paxRaw, 10);
  if (!Number.isFinite(pax) || pax < 1 || pax > 9999) {
    throw new Error('Guest count must be between 1 and 9,999');
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: priorRow, error: priorErr } = await supabase
    .from('events_host')
    .select('wizard_state')
    .eq('event_id', eventIdRaw)
    .maybeSingle();
  if (priorErr) throw new Error(priorErr.message);
  if (!priorRow) throw new Error('Event not found');

  const priorWizardState = parseWizardState(priorRow.wizard_state);
  const newWizardState = setTaskComplete(priorWizardState, 'set_estimated_pax', {
    pax,
  });

  const { error: updateErr } = await supabase
    .from('events')
    .update({
      estimated_pax: pax,
      wizard_state: newWizardState,
    })
    .eq('event_id', eventIdRaw);
  if (updateErr) throw new Error(updateErr.message);

  revalidatePath(`/dashboard/${eventIdRaw}`, 'layout');
}

// Card 03's `setEstimatedBudget` was deleted 2026-09-30: nothing imported it
// (its card is gone), and each exported server action is one Vercel route under
// a hard ceiling (scripts/lint-server-action-budget.mjs). Its slot went to the
// guest list's Finalize / Reopen (guests/finalize-actions.ts).

/**
 * Card 09 (DIY) · Add a canonical_service to the host's Add A Category
 * picks list.
 *
 * Persists into events.wizard_state.add_a_category.picks (TEXT[] of
 * canonical_service keys per lib/wizard.ts lines 1407 + 1665
 * getBaseSequenceForTier custom-task spawning logic). Each pick spawns
 * a `custom_<canonical>` task at order 9.5+ that surfaces AFTER the 9
 * baseline DIY cards.
 *
 * Validation: canonical must match the kebab/snake_case ASCII shape used
 * across TAXONOMY_MAP keys. NOT cross-referenced against TAXONOMY_MAP
 * itself · the canonical taxonomy is extensible without code edits
 * here.
 *
 * Idempotent · already-in-list = no-op.
 */
async function addToAddACategory(formData: FormData): Promise<void> {
  const eventIdRaw = formData.get('event_id');
  const canonicalRaw = formData.get('canonical');

  if (typeof eventIdRaw !== 'string' || eventIdRaw.length === 0) {
    throw new Error('event_id required');
  }
  if (typeof canonicalRaw !== 'string' || canonicalRaw.length === 0) {
    throw new Error('canonical required');
  }
  if (!/^[a-z][a-z0-9_]{1,80}$/.test(canonicalRaw)) {
    throw new Error('Invalid canonical service key');
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: priorRow, error: priorErr } = await supabase
    .from('events_host')
    .select('wizard_state')
    .eq('event_id', eventIdRaw)
    .maybeSingle();
  if (priorErr) throw new Error(priorErr.message);
  if (!priorRow) throw new Error('Event not found');

  const priorWizardState = parseWizardState(priorRow.wizard_state);
  const priorEntry =
    (priorWizardState.add_a_category as
      | { picks?: unknown; [k: string]: unknown }
      | undefined) ?? {};
  const priorPicksRaw = priorEntry.picks;
  const priorPicks: string[] = Array.isArray(priorPicksRaw)
    ? priorPicksRaw.filter((p): p is string => typeof p === 'string')
    : [];
  if (priorPicks.includes(canonicalRaw)) return;
  const nextPicks = [...priorPicks, canonicalRaw];

  const newWizardState: WizardState = {
    ...priorWizardState,
    add_a_category: {
      ...priorEntry,
      picks: nextPicks,
    },
  };

  const { error: updateErr } = await supabase
    .from('events')
    .update({ wizard_state: newWizardState })
    .eq('event_id', eventIdRaw);
  if (updateErr) throw new Error(updateErr.message);

  revalidatePath(`/dashboard/${eventIdRaw}`, 'layout');
}

/**
 * Card 09 (DIY) · Remove a canonical_service from the host's Add A
 * Category picks list.
 *
 * Removes ALL occurrences (defensive). Does NOT clear
 * wizard_state.add_a_category.completed_at · if the host marked the
 * card done then later removed a pick, the card stays settled · the
 * spawned custom_<canonical> task disappears from the carousel on next
 * render (per getBaseSequenceForTier).
 *
 * Idempotent · removing a non-present canonical is a no-op.
 */
async function removeFromAddACategory(
  formData: FormData,
): Promise<void> {
  const eventIdRaw = formData.get('event_id');
  const canonicalRaw = formData.get('canonical');

  if (typeof eventIdRaw !== 'string' || eventIdRaw.length === 0) {
    throw new Error('event_id required');
  }
  if (typeof canonicalRaw !== 'string' || canonicalRaw.length === 0) {
    throw new Error('canonical required');
  }
  if (!/^[a-z][a-z0-9_]{1,80}$/.test(canonicalRaw)) {
    throw new Error('Invalid canonical service key');
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: priorRow, error: priorErr } = await supabase
    .from('events_host')
    .select('wizard_state')
    .eq('event_id', eventIdRaw)
    .maybeSingle();
  if (priorErr) throw new Error(priorErr.message);
  if (!priorRow) throw new Error('Event not found');

  const priorWizardState = parseWizardState(priorRow.wizard_state);
  const priorEntry =
    (priorWizardState.add_a_category as
      | { picks?: unknown; [k: string]: unknown }
      | undefined) ?? {};
  const priorPicksRaw = priorEntry.picks;
  const priorPicks: string[] = Array.isArray(priorPicksRaw)
    ? priorPicksRaw.filter((p): p is string => typeof p === 'string')
    : [];
  if (!priorPicks.includes(canonicalRaw)) return;
  const nextPicks = priorPicks.filter((p) => p !== canonicalRaw);

  const newWizardState: WizardState = {
    ...priorWizardState,
    add_a_category: {
      ...priorEntry,
      picks: nextPicks,
    },
  };

  const { error: updateErr } = await supabase
    .from('events')
    .update({ wizard_state: newWizardState })
    .eq('event_id', eventIdRaw);
  if (updateErr) throw new Error(updateErr.message);

  revalidatePath(`/dashboard/${eventIdRaw}`, 'layout');
}
