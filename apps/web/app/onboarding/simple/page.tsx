import Link from 'next/link';
import { FirstRunStepSeen } from '@/app/_components/first-run-beacon';
import { EVENT_DATE_FLOOR_MESSAGE, eventDateMinFor } from '@/lib/event-date-floor';
import { viewerIsInternal } from '@/lib/view-as-free.server';
import { manilaToday } from '@/lib/std-views';
import { SubmitButton } from '@/app/_components/submit-button';
import { onboardingServicesStepEnabled } from '@/lib/onboarding/services-step-flag';
import { readServicesStepView } from '@/lib/onboarding/services-step-server';
import { PapicStepFields } from './_components/papic-step-fields';
import { SimpleSetupFlow } from './_components/simple-setup-flow';
import { SimpleForm } from './_components/simple-form';
import { commitSimpleEvent } from './actions';
import { CarriedHonoreeFields } from './_components/carried-honoree-fields';
import { resolveProfile } from '@/lib/event-type-profile';
import { CREATION_ASKS, resolveSetupSteps } from '@/lib/onboarding/flow-config';
import { setupViewForProfile } from '@/lib/onboarding/setup-view';

// RW-65 / re-walk 14 Nov: the type's shown name is Get-together (the create tile, the page's own label).
export const metadata = { title: 'Create a Get-together' };

import { isStoreShellRequest } from '@/lib/request-platform';
import { FirstRunBrand } from '@/app/_components/first-run-brand';
import { gateSimpleOnboarding } from './gate';

const ERROR_COPY: Record<string, string> = {
  missing_name: 'Please give your event a name.',
  missing_date: 'Please pick a date for your event.',
  event_date_before_first_event: EVENT_DATE_FLOOR_MESSAGE,
  // Kept apart deliberately — see the same pair in the create-event picker.
  // `create_failed` = nothing survived, retrying is safe. `create_incomplete` =
  // a half-made event could not be rolled back, so "try again" would duplicate.
  create_failed:
    'We couldn’t create that event. Nothing was charged — please try again.',
  create_incomplete:
    'We couldn’t finish creating that event, and part of it may have been saved. Please contact us before trying again so we don’t make a duplicate.',
};

/** Anything we did not write copy for. NEVER the raw value — it was the
 *  database's own message, and this page used to print it to the customer. */
const GENERIC_ERROR =
  'We couldn’t create that event. Nothing was charged — please try again.';

/** What is answered on the first screen: a save refused for one of these comes back there, not to the last one. */
const FIRST_SCREEN_ERRORS = new Set(['missing_name', 'missing_date', 'event_date_before_first_event']);

type SearchParams = Promise<{ error?: string }>;

/**
 * /onboarding/simple — the lean, date-only onboarding for a Simple Event (owner
 * 2026-06-27). A Simple Event is vendor-free: the only things we ask are a name
 * and a date; everything after is the in-app Setnayan services. The create-event
 * picker jumps here via event_type_vocab.onboarding_href when "Simple Event" is
 * chosen. Login-required (the picker is an authed surface).
 */
export default async function SimpleOnboardingPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  // Sign-in and "type not live" were decided by ./layout.tsx before streaming; same request, same answer.
  const { supabase, typeRow, user } = await gateSimpleOnboarding();

  const params = await searchParams;
  // 💍 The date rule's message is said beside the date (below), never twice.
  const errorMessage =
    params.error && params.error !== 'event_date_before_first_event' ? (ERROR_COPY[params.error] ?? GENERIC_ERROR) : null;
  // 💾 A refused save gives back everything typed, at the screen that can fix it (`simple-form.tsx`).
  const refused = params.error !== undefined;
  const fixOnFirst = refused && FIRST_SCREEN_ERRORS.has(params.error!);
  const dateExempt = await viewerIsInternal().catch(() => false);

  // The services step. This route is NOT a wizard — it is one form — so "adding
  // the step" means adding the card beneath the form, not inserting a screen.
  //
  // It is a ONE-card step here and that is not a special case: `simple_event` is
  // `marketplaceEnabled = false`, so the vendor-free gate inside
  // readServicesStepView returns `ai: null` and the assistant card never
  // renders. Derived, never named by type — the same house rule as
  // lib/papic-event-access.ts. The page's own promise ("everything else is
  // Setnayan's in-app services") finally has something behind it.
  // 🔒 Never in the App Store / Play Store shell — the step prices paid
  // features (guideline 3.1.1; lib/store-shell.ts). Null drops the step.
  const servicesStepView =
    onboardingServicesStepEnabled() && !(await isStoreShellRequest())
      ? await readServicesStepView(supabase, 'simple_event')
      : null;

  // 🎟 THE SETUP ENGINE (G1) — only once the seed has admitted simple_event
  // (`profile.onboardingEngine`, migration 20271258536791). This form already
  // asks the name and the date (`CREATION_ASKS.simple`), so the cards are the
  // rest, between those two fields and the Papic picks. Off → the form is
  // exactly yesterday's.
  const profile = await resolveProfile('simple_event');
  const setupView = profile.onboardingEngine ? setupViewForProfile(profile) : null;
  const setupSteps = setupView ? resolveSetupSteps(setupView, CREATION_ASKS.simple) : [];

  return (
    <div className="mx-auto w-full max-w-xl px-4 py-10 sm:px-6 lg:px-8">
      <header className={setupView ? 'mb-4 space-y-2' : 'mb-8 space-y-2'}>
        {/* The brand line (owner 2026-10-21, "make sure there is Setnayan") — the same one every first-run screen carries. */}
        <FirstRunBrand color="rgb(var(--color-ink))" size={13} className="pb-1" />
        {/* 👣 First-run step record (lib/first-run-steps.ts): the type they picked, once the page has drawn. */}
        <FirstRunStepSeen step="type_picked" detail="simple_event" eventType="simple_event" />
        <Link
          href="/dashboard/create-event"
          className="font-mono text-xs uppercase tracking-[0.2em] text-ink/50 hover:text-terracotta"
        >
          ‹ Back
        </Link>
        {/* 🚪 With the engine on, "What do you need?" carries its own title (owner 2026-10-08, frame 3). */}
        {setupView ? null : (
          <>
            <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
              Let’s set the date.
            </h1>
            <p className="text-base text-ink/60">
              A name and a date are all we need — everything else is Setnayan’s in-app services.
            </p>
          </>
        )}
      </header>

      {errorMessage ? (
        <p
          role="alert"
          className="mb-6 rounded-md border border-terracotta/30 bg-terracotta/10 px-4 py-3 text-sm text-terracotta-700"
        >
          {errorMessage}
        </p>
      ) : null}

      <SimpleForm action={commitSimpleEvent} owner={user.id} refused={refused} className="space-y-6">
        {/* The shop "For ▾" named, when it named one (owner 2026-10-22). */}
        <CarriedHonoreeFields />
        {/* Paced by the setup engine when the type is admitted; with `view` null
            it renders the two halves exactly as before, one plain form. */}
        <SimpleSetupFlow
          view={setupView}
          steps={setupSteps}
          label={typeRow?.label ?? 'Get-together'}
          marketplace={profile.marketplaceEnabled === true}
          dateExempt={dateExempt}
          openAtFirst={fixOnFirst}
          start={
            <>
              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-ink" htmlFor="display_name">
                  Event name <span className="text-terracotta">*</span>
                </label>
                <input
                  autoComplete="off"
                  autoFocus
                  className="input-field"
                  id="display_name"
                  name="display_name"
                  placeholder="Our event"
                  required
                  type="text"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-ink" htmlFor="event_date">
                  Date <span className="text-terracotta">*</span>
                </label>
                <input
                  className="input-field"
                  id="event_date"
                  min={eventDateMinFor(manilaToday(), dateExempt)}
                  name="event_date"
                  required
                  type="date"
                />
                {/* 💍 The first-event-day rule, said beside the date (lib/event-date-floor.ts). */}
                {params.error === 'event_date_before_first_event' ? (
                  <p role="alert" className="text-xs text-danger-700">
                    {EVENT_DATE_FLOOR_MESSAGE}
                  </p>
                ) : null}
                <p className="text-xs text-ink/50">You can change this later in event settings.</p>
              </div>
            </>
          }
          finish={
            <>
              {/* The Papic picker (owner 2026-08-11). INSIDE the form on purpose — it
                  posts its picks as hidden inputs, which commitSimpleEvent reads. It
                  sits ABOVE the submit button because it is now a question being
                  asked, not a note being left after the decision. */}
              {servicesStepView ? (
                <PapicStepFields className="pt-2" view={servicesStepView} keepPicks={refused && !fixOnFirst} />
              ) : null}

              <div className="flex flex-col gap-3 sm:flex-row">
                <SubmitButton className="button-primary w-full sm:w-auto" pendingLabel="Creating event…">
                  Create event
                </SubmitButton>
                <Link className="button-secondary w-full sm:w-auto" href="/dashboard">
                  Cancel
                </Link>
              </div>
            </>
          }
        />
      </SimpleForm>
    </div>
  );
}
