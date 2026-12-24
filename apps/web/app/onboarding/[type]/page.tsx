/**
 * /onboarding/[type] — the GENERIC (non-wedding) onboarding flow (0053 Phase 3,
 * PR2). A thin Server Component; all interactivity lives in the GenericOnboarding
 * client shell. Wedding keeps its own dedicated wizard at /onboarding/wedding —
 * this route refuses 'wedding'.
 *
 * DARK until go-live: the whole route 404s unless NEXT_PUBLIC_EXPERIENCE_QUIZ_ENABLED
 * is on (the owner's go-live switch). Until then the create-event picker keeps its
 * inline name-form for non-wedding types (PR3 wires the picker to this route).
 *
 * ── VENDOR-FREE TYPES (owner 2026-09-25, "simple event ... only for our own
 * services") ──────────────────────────────────────────────────────────────
 * This route used to render the FULL wizard — vendor-category tiles, the
 * "How much do you want to do?" effort question, the "We'll line up" reveal —
 * for ANY non-wedding type reached here, including one whose profile says
 * `marketplaceEnabled: false` (event-type-profile.ts). A Simple Event has no
 * vendor marketplace at all (Explore is hidden on its dashboard), so asking it
 * to size vendor categories was a live defect, not a variant. Gated on the
 * profile flag — never on `type === 'simple_event'` — so any future
 * vendor-free type is covered without a second edit here:
 *   - a type with its OWN clean onboarding page (its `onboarding_href`, e.g.
 *     Simple Event's `/onboarding/simple`) is redirected there;
 *   - a vendor-free type with no dedicated page falls through with `tiles=[]`
 *     and `vendorFree=true`, which drops the effort question + vendor reveal
 *     inside `GenericOnboarding` and saves no `interested_categories`.
 */
import { startGuestsForSize } from '@/lib/event-size';
import { viewerIsInternal } from '@/lib/view-as-free.server';
import type { Metadata } from 'next';
import { gateGenericOnboarding } from './gate';
import { getCurrentUser, safeNext } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { profileSetup } from '@/lib/event-type-profile';
import { CREATION_ASKS, resolveOnboardingFlow, resolveSetupSteps } from '@/lib/onboarding/flow-config';
import { setupViewForProfile } from '@/lib/onboarding/setup-view';
import { getOnboardingSpec } from '@/lib/onboarding/onboarding-db';
import { getOnboardingTiles } from '@/lib/onboarding-refinements';
import { manilaToday } from '@/lib/std-views';
import { anonOnboardingEnabled } from '@/lib/anon-onboarding';
import { onboardingV2BriefEnabled } from '@/lib/onboarding-v2-brief-flag';
import { getSelfPersonalization } from '@/lib/self-personalization';
import { nextBirthday } from '@/lib/event-anchor';
import { draftOwnerOf } from '@/lib/onboarding/draft';
import { deriveOnboardingPrefill, EMPTY_PREFILL } from '@/lib/onboarding/prefill';
import { onboardingServicesStepEnabled } from '@/lib/onboarding/services-step-flag';
import { readServicesStepView } from '@/lib/onboarding/services-step-server';
import { SetnayanAiValue } from '@/app/dashboard/[eventId]/studio/setnayan-ai/_components/setnayan-ai-value';
import { isGatedLifeType } from '@/lib/life-event-gate';
import { getBlockingLifeEvent } from '@/app/dashboard/(account)/create-event/life-event-guard';
import { GenericOnboarding } from './_components/generic-onboarding';
import { isStoreShellRequest } from '@/lib/request-platform';
import { logQueryError } from '@/lib/supabase/error-detect';
import { HOST_MEMBER_TYPES } from '@/app/[slug]/_lib/host-scope';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Plan your event',
  description:
    "A few quick questions and we'll shape a plan made for your event.",
  robots: { index: false, follow: false },
};

export default async function GenericOnboardingPage({
  params,
  searchParams,
}: {
  params: Promise<{ type: string }>;
  searchParams: Promise<{ resume?: string; next?: string }>;
}) {
  const { type } = await params;
  const sp = await searchParams;
  // Optional vendor-invite return path (2026-06-30): a 0-event couple sent here
  // from /vendor-invite/[slug] to create their first (non-wedding) event is
  // returned to it after the commit so they can finish shortlisting the vendor.
  // The create-event picker threads `next` via withNext() (#2452); the wedding
  // route already honors it — this closes the gap for the generic flow.
  // safeNext() keeps it to internal paths only.
  const nextPath = safeNext(sp.next);

  // The flag, the type's validity and the vendor-free hand-off were decided by ./layout.tsx before streaming (same
  // request, same answer — see ./gate.ts).
  const { row, profile, vendorFree } = await gateGenericOnboarding(type);
  const flow = resolveOnboardingFlow(profile);
  // 🎟 THE SETUP ENGINE (G1) — only for a type its seed has admitted
  // (`profile.onboardingEngine`, migration 20271258536791). Its cards are the
  // essentials this route did not already ask (`CREATION_ASKS.generic`).
  const setupView = profile.onboardingEngine ? setupViewForProfile(profile) : null;
  const setupSteps = setupView ? resolveSetupSteps(setupView, CREATION_ASKS.generic) : [];

  // ── VENDOR-FREE GATE (owner 2026-09-25) ─────────────────────────────────
  // `marketplaceEnabled` — not the type's name — decides whether this generic
  // wizard may ask about vendor categories at all. A type with its own clean
  // onboarding page (row.onboardingHref, e.g. Simple Event's
  // `/onboarding/simple`) is sent there instead of rendering the full wizard
  // under a second URL; a vendor-free type with no dedicated page (none
  // exist today, but a future admin-created one might) falls through with no
  // tiles, so the wizard below drops every vendor-sizing screen on its own. The hand-off itself is in ./gate.ts.

  const supabase = await createClient();
  // The type's applicable taxonomy categories (PR3) drive the experience-quiz's
  // derived starter plan; getOnboardingTiles scopes to the type + degrades to [].
  // Skipped for a vendor-free type reaching this fallback: there is no vendor
  // marketplace to size categories for, so the tiles list is empty rather than
  // fetched and then ignored.
  // getOnboardingSpec resolves the admin-editable content (questions / plan /
  // reveal / intro) for this type — DB override OR the TS default (0053 2026-06-28).
  const [user, tiles, spec] = await Promise.all([
    // The request's one account read (`lib/auth.ts`), shared with the layout above.
    getCurrentUser(),
    vendorFree ? Promise.resolve([]) : getOnboardingTiles(type),
    // The register rides along so a wake's quiz + reveal are solemn on EVERY
    // path, including the two where the override read fails (solemn-content.ts).
    getOnboardingSpec(type, flow.personaPackKey, profile.terminology.register),
  ]);

  // ── ENTRANCE GREY-OUT (owner ruling 2026-09-11, DECISION_LOG.md — "same
  // treatment for any other one-at-a-time event type"). PR #5447 did this for
  // wedding: a signed-in account already blocked is told BEFORE it walks the
  // whole wizard, not at the last screen (PR #5446 fixed the end-of-flow dead
  // end; this closes the entrance gap for the generic onboarding).
  //
  // Only the five gated life types (life-event-gate.ts: debut · christening ·
  // birthday · graduation · gender_reveal) cap at one in-planning per honoree —
  // isGatedLifeType() guards the read so every other type never spends it.
  //
  // ⚠ UNLIKE WEDDING, THIS IS A NOTICE, NOT A DEAD END. The wedding cap is
  // unconditional; this one is keyed on honoree_label/honoree_dependent_id
  // (life-event-gate.ts blocksLifeEventCreation), which the wizard does not ask
  // until the 'honoree' screen — a couple of screens past this one. So the
  // check here runs with the DEFAULT candidate (no honoree named yet, exactly
  // what a blank honoree has always meant — "for myself"): it tells the account
  // it is CURRENTLY blocked for that default, with a way to the existing event,
  // while the flow keeps going — naming a different celebrant on the honoree
  // screen still opens a new slot, exactly as it does today. This is why the
  // create-event picker's tile is deliberately NOT greyed for these five types
  // (see event-type-picker.tsx / event-type-photo-picker.tsx, unchanged): the
  // rule depends on an answer the tile is tapped before asking.
  //
  // Read failures fail OPEN here (unlike the commit-time gate, which must fail
  // closed): this is a courtesy heads-up, not the enforcement point — the real
  // cap is still enforced by commitOnboardingEvent on every submit regardless
  // of whether this notice rendered.
  let entranceBlocking: { eventId: string; displayName: string } | null = null;
  if (user && isGatedLifeType(type)) {
    try {
      entranceBlocking = await getBlockingLifeEvent(supabase, user.id, {
        eventType: type,
        honoreeLabel: null,
        honoreeDependentId: null,
      });
    } catch {
      entranceBlocking = null;
    }
  }

  // Profile prefill (onboarding_v2_brief · owner 2026-07-13): read the four
  // self-consented facts (religion/civil status/birthdate/gender) and derive the
  // per-type answers they already settle, so onboarding pre-fills those and only
  // asks what's missing. Flag OFF (default) → EMPTY_PREFILL → the flow is
  // byte-identical. SELF facts only; RLS scopes the read to this user.
  // 🧭 THE GUIDED FIRST LOGIN (DECISION_LOG 2026-12-07; drawing `guided_first_login_2026-12-07` § Other types): a
  // signed-in account with no event yet is on its first run, so this wizard asks three questions — who or what ·
  // when · where — as Steps 3–5 of 5, and the last one makes the event. "No event" = no HOST membership
  // (`HOST_MEMBER_TYPES`, the same rule resume keeps in `lib/first-run-resume.server.ts`): a guest row from an RSVP
  // is not an event of theirs. A refused count is not a first run: the shipped wizard is drawn, never a guess.
  const [self, firstRun] = await Promise.all([
    getSelfPersonalization(),
    user
      ? supabase
          .from('event_members')
          .select('event_id', { count: 'exact', head: true })
          .eq('user_id', user.id)
          .in('member_type', [...HOST_MEMBER_TYPES])
          .then(({ count, error }) => {
            if (error) logQueryError('GenericOnboardingPage.eventCount', error, { user_id: user.id }, 'graceful_degrade');
            return !error && (count ?? 0) === 0;
          })
      : Promise.resolve(false),
  ]);
  const prefill = onboardingV2BriefEnabled()
    ? deriveOnboardingPrefill(type, self)
    : EMPTY_PREFILL;

  // ── THE AGE OF THE PERSON SIGNED IN, WHEN THIS IS A BIRTHDAY ──────────────
  //
  // Owner, 2026-08-20: "since we already know it is for his birthday, then it
  // is not a question of what type of party." A birthday with no celebrant name
  // on it IS the account holder's — blank has always meant "mine" — so the
  // party-type question answers itself from a date already on their profile.
  //
  // 🔑 DELIBERATELY NOT ROUTED THROUGH `prefill`. That seam is gated by
  // `onboardingV2BriefEnabled()`, which is fail-closed and OFF, so a fix built
  // behind it would ship switched off — and the flag exists to hold back a
  // WIDER brief, not this one fact.
  //
  // 🔒 It is the reader's OWN age, derived from their OWN row (RLS-scoped, self
  // facts only), handed to their OWN wizard: nothing is disclosed that the
  // person on the screen does not already know about themselves. The AGE
  // crosses, never the birth date — the smaller of the two facts, and the only
  // one the question needs.
  const selfBirthdayAge =
    type === 'birthday' && self.birthdate
      ? (nextBirthday(self.birthdate, manilaToday())?.age ?? null)
      : null;

  // The services step (Papic + Setnayan AI). Flag OFF ⇒ null ⇒ the wizard drops
  // the screen from its sequence and the flow is byte-identical to today.
  //
  // Both halves are resolved HERE, on the server: the wizard is a client
  // component, so the live catalog + the vendor-free AI gate cannot be read
  // where the cards are shown. `aiValue` is the type-aware capability list
  // rendered as a Server Component and passed down as a node — its own copy is
  // owned by #3865 and is never re-authored in onboarding.
  // 🔒 Never in the App Store / Play Store shell — the step prices paid
  // features (guideline 3.1.1; lib/store-shell.ts). Null drops the step.
  const servicesStepView =
    onboardingServicesStepEnabled() && !(await isStoreShellRequest())
      ? await readServicesStepView(supabase, type)
      : null;
  const aiValueNode =
    servicesStepView?.ai != null ? (
      <SetnayanAiValue
        mode="preview"
        terms={{
          eventWord: profile.terminology.eventWord,
          organizerNoun: profile.terminology.organizerNoun,
          hasStatutoryPaperwork: profile.statutoryPackKey != null,
        }}
      />
    ) : null;

  return (
    <GenericOnboarding
      servicesStepView={servicesStepView}
      servicesStepAiValue={aiValueNode}
      eventType={type}
      label={row.label}
      emoji={row.emoji ?? '🎉'}
      organizerNoun={profile.terminology.organizerNoun}
      eventWord={profile.terminology.eventWord}
      flowKey={flow.flowKey}
      personaPackKey={flow.personaPackKey}
      tiles={tiles}
      vendorFree={vendorFree}
      intro={spec.intro}
      questions={spec.questions}
      personaPack={spec.personaPack}
      register={spec.register}
      revealByPersona={spec.revealByPersona}
      quizAxes={spec.axes}
      authed={!!user}
      draftOwner={draftOwnerOf(user)}
      anonEnabled={anonOnboardingEnabled()}
      resume={sp.resume === '1'}
      firstRun={firstRun}
      nextPath={nextPath !== '/' ? nextPath : null}
      prefill={prefill}
      selfBirthdayAge={selfBirthdayAge}
      selfSex={self.gender}
      entranceBlocking={entranceBlocking}
      // Their own name, for the celebrant field on their own birthday. Same
      // scope as the age: a self fact, handed to their own wizard.
      selfName={self.displayName}
      // Manila today, so the anchor's next return is computed off the server's
      // clock rather than the visitor's device timezone.
      todayISO={manilaToday()}
      dateExempt={await viewerIsInternal().catch(() => false)}
      maxDays={profile.maxDays}
      // 👥 The type's size (Admin › Categories) → the guest step's start number; unset → none (owner 2026-11-17).
      startGuests={startGuestsForSize(profileSetup(profile).eventSize)}
      setupView={setupView}
      setupSteps={setupSteps}
    />
  );
}
