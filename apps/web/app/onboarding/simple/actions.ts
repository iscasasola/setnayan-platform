'use server';

import { eventDateFloorRefusal } from '@/lib/event-date-floor';
import { eventDateFloorExempt } from '@/lib/event-date-floor.server';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { generateUniqueSlug } from '@/lib/slugs';
import { mintOnboardingServiceOrders } from '@/lib/onboarding-services-orders';
import {
  PAPIC_FIELD_POOL_RUNG,
  AI_FIELD_SELECTED,
  HUB_PRO_FIELD_SELECTED,
} from './_components/papic-step-field-names';
import { getCreatableEventTypes } from '@/lib/event-types-db';
import { getBlockingLifeEvent } from '@/app/dashboard/(account)/create-event/life-event-guard';
import { accountMayNotCreateEvents } from '@/lib/vendor-event-creation';
import { resolveProfile } from '@/lib/event-type-profile';
import { sanitizeSetupAnswers, setupLanding } from '@/lib/onboarding/setup-answers';
import { setupViewForProfile } from '@/lib/onboarding/setup-view';
import { resolveEventHonoree } from '@/lib/honoree-dependent-link';
import { forWhomToStore } from '@/lib/event-for-whom';
import { setupColumns } from '@/lib/onboarding/event-insert';
import { SIMPLE_NEEDS_FIELD, SIMPLE_SETUP_FIELD } from './_components/simple-setup-field';
import { defaultNeedsFor, needsAreTheWholeOnboarding, needsColumns, sanitizeNeeds, applyNeedsToSetup } from '@/lib/event-needs';
import { setnayanAiOffered } from '@/lib/setnayan-ai';
import { recordFirstRunStepNow } from '@/lib/first-run-steps.server';

/** 📅 Q16: the posted rows are the Simple shape (the needs screen is the whole form), so "When" may stay empty. */
function simpleShapePosted(raw: FormDataEntryValue | null): boolean {
  const scope = { marketplace: false };
  let parsed: unknown = null;
  try {
    parsed = JSON.parse(String(raw ?? 'null'));
  } catch {
    parsed = null;
  }
  return needsAreTheWholeOnboarding(sanitizeNeeds(parsed, defaultNeedsFor('simple_event', scope), scope));
}

/**
 * commitSimpleEvent — the create commit for a SIMPLE EVENT (owner 2026-06-27).
 *
 * A Simple Event is a vendor-free event whose only purpose is to exercise
 * Setnayan's in-app services. Its onboarding asks for just two things: a name
 * and a date. Unlike the generic onboarding commit (which stashes the date in
 * `date_candidates` and leaves `event_date` NULL), we set `event_date` directly
 * with day precision — the date is the whole point, so it must show everywhere
 * the dashboard reads `events.event_date`.
 *
 * Mirrors createWeddingEvent's proven non-wedding branch: every wedding-only
 * CHECK column is NULL/false, satisfying events_wedding_fields_consistency. The
 * event_type FK + the enabled-roster check are the backstops against a stale
 * form posting a bad type. Login-required (reached from the authed picker).
 */
export async function commitSimpleEvent(formData: FormData) {
  const display_name = String(formData.get('display_name') ?? '').trim();
  const event_date = String(formData.get('event_date') ?? '').trim();

  if (!display_name) {
    return redirect('/onboarding/simple?error=missing_name');
  }
  // YYYY-MM-DD from <input type="date">. Reject anything else so a hand-crafted
  // post can't write garbage into the date column.
  // 🚪 With "What do you need?" posted (owner 2026-10-08, Level 1) the date is
  // "When (optional)" — frame 3 — so an EMPTY date is an answer; anything else
  // that is not a date is still refused.
  // 📅 ONLY ON THE SIMPLE SHAPE (Phase 8 Q16, owner 8 Dec 2026: "Ask When is it? for every type. Only the simple
  // shape may skip it"). Any other preset (a guest list or Event Hub details on) must carry a date: an event with no
  // date shows nothing on Today, the countdown or the calendar. Read from the same rows the commit keeps below
  // (`sanitizeNeeds`); the Suppliers row never decides the shape, so its scope does not matter here.
  const needsPosted = formData.get(SIMPLE_NEEDS_FIELD) !== null;
  const dated = /^\d{4}-\d{2}-\d{2}$/.test(event_date);
  const undatedAllowed = needsPosted && event_date === '' && simpleShapePosted(formData.get(SIMPLE_NEEDS_FIELD));
  if (!dated && !undatedAllowed) {
    return redirect('/onboarding/simple?error=missing_date');
  }

  // 💍 No event before December 19, 2026 (owner 2026-11-01, lib/event-date-floor.ts) — said
  // beside the date on the page this redirect lands on.
  if (dated && eventDateFloorRefusal({ date: event_date, exempt: await eventDateFloorExempt(null) })) {
    return redirect('/onboarding/simple?error=event_date_before_first_event');
  }

  // The type must be in the enabled create-roster (same gate as the picker).
  const creatable = await getCreatableEventTypes();
  if (!creatable.some((t) => t.key === 'simple_event')) {
    return redirect('/dashboard/create-event?error=invalid_type');
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return redirect('/login?next=/onboarding/simple');
  }

  // The one creation gate (lib/vendor-event-creation.ts). This path lives
  // OUTSIDE /dashboard, which is why the rule sits on the doors, not a layout.
  // Owner 2026-10-22: one account is both, so nobody is refused today.
  if (await accountMayNotCreateEvents(supabase, user.id)) {
    return redirect('/onboarding/simple?error=create_failed');
  }

  // Life-event gate (2026-07-17): simple_event is LIFESTYLE class so this
  // returns null immediately (zero rules, unlimited — owner-verbatim). The
  // call stands anyway: every events-insert path runs the guard so the
  // lib/life-event-gate.test.ts insert-path scan holds as an invariant.
  const blockingLifeEvent = await getBlockingLifeEvent(supabase, user.id, {
    eventType: 'simple_event',
  });
  if (blockingLifeEvent) {
    return redirect(
      `/dashboard/create-event?error=life_event_exists&existing=${encodeURIComponent(blockingLifeEvent.eventId)}`,
    );
  }

  // Both writes go through the admin client because the user-scoped JWT can be
  // stale / resolve to anon at the edge — RLS would then reject the insert even
  // though the action already authenticated the user (same as createWeddingEvent).
  const admin = createAdminClient();
  const slug = await generateUniqueSlug(admin, display_name);

  // WHO IT IS FOR (owner 2026-10-22, "yes"): a SHOP picked in "For ▾" is linked
  // on every event created for it — this one included. The same
  // `resolveEventHonoree` the other two doors call: the posted id is a claim,
  // re-read under `owner_user_id = you`, and kept only for the caller's own
  // business (a person carried here is dropped, label and all).
  const { honoreeLabel: honoree_label, honoreeDependentId: honoree_dependent_id } =
    await resolveEventHonoree(() => admin, {
      userId: user.id,
      eventType: 'simple_event',
      honoreeLabel: String(formData.get('honoree_label') ?? ''),
      dependentId: formData.get('honoree_dependent_id'),
    });

  // 🎟 The setup cards (G1) — read only once the seed has admitted this type,
  // and re-read key by key against its own view (the wire is never trusted).
  // Each answer lands in its real home, the same columns the generic commit
  // writes (`setupColumns`, lib/onboarding/event-insert.ts).
  const profile = await resolveProfile('simple_event');
  let setupRaw: unknown = null;
  try {
    setupRaw = JSON.parse(String(formData.get(SIMPLE_SETUP_FIELD) ?? 'null'));
  } catch {
    setupRaw = null;
  }
  const sanitizedSetup = profile.onboardingEngine
    ? sanitizeSetupAnswers(setupRaw, setupViewForProfile(profile))
    : null;
  // 🚪 What the event needs — re-read against the type (a vendor-free type can
  // never switch Suppliers on); the answers that already have a home follow it,
  // exactly as `commitOnboardingEvent` does.
  const needsScope = { marketplace: profile.marketplaceEnabled === true };
  let needsRaw: unknown = undefined;
  try {
    needsRaw = needsPosted ? JSON.parse(String(formData.get(SIMPLE_NEEDS_FIELD) ?? 'null')) : undefined;
  } catch {
    needsRaw = null;
  }
  const needs =
    profile.onboardingEngine && needsPosted
      ? sanitizeNeeds(needsRaw, defaultNeedsFor('simple_event', needsScope), needsScope)
      : null;
  const setupAnswers = sanitizedSetup && needs ? applyNeedsToSetup(sanitizedSetup, needs) : sanitizedSetup;
  const setup = setupAnswers ? setupColumns(setupAnswers) : null;

  const { data: insertedEvent, error: insertError } = await admin
    .from('events')
    .insert({
      event_type: 'simple_event',
      display_name,
      honoree_label,
      honoree_dependent_id,
      // ⚖ Who it is for (owner 2026-11-23): only 'self' lets a booking fee be waived; locked once a supplier joins.
      for_whom: forWhomToStore({
        claimed: formData.get('for_whom'),
        honoreeLabel: honoree_label,
        honoreeDependentId: honoree_dependent_id,
      }),
      // We have an exact date → day precision (the column DEFAULTs to 'year').
      // No date ("When" is optional on the needs screen) → an undated event,
      // the generic commit's shape.
      ...(dated ? { event_date, event_date_precision: 'day' } : {}),
      ...(needs ? needsColumns(needs) : {}),
      venue_name: setup?.venue_name ?? null,
      venue_address: null,
      ...(setup ? { invite_theme: setup.invite_theme, style_preferences: { setup: setup.setup } } : {}),
      ...(setup?.rsvp_ask_config ? { rsvp_ask_config: setup.rsvp_ask_config } : {}),
      // 🗂 Papic · gifts · logo · photo — each to its one column (Your info).
      ...(setup ? setup.answers : {}),
      slug,
      is_primary: true,
      // Wedding-only CHECK columns: NULL/false for a non-wedding type
      // (events_wedding_fields_consistency requires this).
      ceremony_type: null,
      venue_setting: null,
      ceremony_sub_type: null,
      is_mixed_ceremony: false,
      secondary_ceremony_type: null,
      ceremony_type_locked_at: null,
      ceremony_type_locked_by: null,
      bride_name: null,
      groom_name: null,
    })
    .select('event_id')
    .single();

  if (insertError || !insertedEvent) {
    // A stable code out, the real message to the server log. Identical rule to
    // the create-event path: the query string is not a private channel, and an
    // unrecognised code used to render to the customer verbatim.
    console.error('[simple-event] insert failed', insertError);
    return redirect('/onboarding/simple?error=create_failed');
  }

  // 🎁 No free first-event Papic grant (owner 16 Nov 2026, DECISION_LOG "Free 50 Papic credits REMOVED"):
  // every booking carries a Setnayan gift instead, so nothing is armed here. Credits already granted stay.

  const { error: memberError } = await admin.from('event_members').insert({
    event_id: insertedEvent.event_id,
    user_id: user.id,
    member_type: 'couple', // the canonical "organizer" member_type (event-agnostic)
    joined_via: 'created_event',
  });
  if (memberError) {
    // The event exists and nobody owns it. Roll it back so retrying is safe —
    // otherwise "try again" quietly mints a second unreachable event. See the
    // create-event path for the full reasoning.
    console.error('[simple-event] member link failed', memberError);
    const { error: rollbackError } = await admin
      .from('events')
      .delete()
      .eq('event_id', insertedEvent.event_id);
    if (rollbackError) {
      console.error(
        '[simple-event] ORPHANED EVENT — rollback failed',
        insertedEvent.event_id,
        rollbackError,
      );
      return redirect('/onboarding/simple?error=create_incomplete');
    }
    return redirect('/onboarding/simple?error=create_failed');
  }
  // 👣 First-run step record (lib/first-run-steps.ts): AWAITED, so Home (the next page) reads it — it never fails the
  // commit (`recordFirstRunStepNow` logs and goes on).
  await recordFirstRunStepNow(user, { step: 'event_created', eventId: insertedEvent.event_id, eventType: 'simple_event' });

  // ── what they picked on the Papic step (owner 2026-08-11) ────────────────
  // LAST, after the event, its ownership row and both free grants are committed,
  // so nothing here can cost them their event. Never throws: a rung that went
  // inactive mid-flow or a failed insert comes back as `paymentPath: null` and
  // they land on the ordinary dashboard with a working, free Papic and no
  // charge. Nothing is granted here — the order is minted `submitted` and the
  // shots appear only when an admin approves the payment, which is why this
  // cannot gate the finish (reconciliation is manual, up to a day).
  //
  // The three fields come from <PapicStepFields>, and carry service_codes + a
  // count and NO amount; mintOnboardingServiceOrders re-parses and re-prices them.
  const papic = await mintOnboardingServiceOrders(admin, {
    eventId: insertedEvent.event_id,
    userId: user.id,
    rawSelection: {
      poolRungKey: formData.get(PAPIC_FIELD_POOL_RUNG),
      // Arrives as the STRING 'true'/'false' — parseServicesStepSelection
      // accepts only a genuine yes, because Boolean('false') is true.
      // 🧭 Suppliers off on "What do you need?" ⇒ Setnayan AI was not offered (`setnayanAiOffered`, owner
      // 2026-10-26) — a 'true' the form still posts is dropped, never charged.
      ai: needs && !setnayanAiOffered(needs) ? 'false' : formData.get(AI_FIELD_SELECTED),
      // Event Pro — the same STRING yes/no, the same parse rule.
      hubPro: formData.get(HUB_PRO_FIELD_SELECTED),
    },
  });

  // The guests card picks the landing (`setupLanding`); no engine → Home.
  return redirect(papic.paymentPath ?? setupLanding(insertedEvent.event_id, setupAnswers));
}
