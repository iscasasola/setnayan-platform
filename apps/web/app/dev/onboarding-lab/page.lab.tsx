/**
 * /dev/onboarding-lab — "WHAT DO YOU NEED?" (Level 1, owner 2026-10-08) for any of the twenty types,
 * on fixtures: no sign-in, no database. DEV-ONLY: production builds 404 it, the same kill-switch as
 * `/dev/home-lab`.
 *
 * It mounts the REAL wizard (`GenericOnboarding`) and the REAL Get-together form (`SimpleSetupFlow`)
 * with the type admitted to the setup engine — exactly what migration 20271276545380 does for the
 * fifteen types still on yesterday's quiz in production — so the needs screen and every card after it
 * can be walked before that migration is applied. The words, presets and rows are the shipped ones
 * (`lib/event-needs.ts`); only the profile is a code fallback. Never press "Make the event" here: the
 * button calls the real commit.
 *
 *   ?type=<event_type>   one of the twenty (default: hangout)
 *   ?services=1          also mount the services step (Papic · Setnayan AI) on a FIXTURE view, so the
 *                        Setnayan AI card can be seen following the needs screen's Suppliers row (owner
 *                        2026-10-26, `setnayanAiOffered`). ⚠ Its peso figure is a lab placeholder, NOT a
 *                        price — the real card reads `readServicesStepView` (the catalogue).
 *   ?self=<name>         the signed-in account's display name (owner 2026-11-08, "for me" locks the celebrant).
 *                        Seed the create grid's carry in sessionStorage before load to walk For · You / someone
 *                        else: `setnayan_create_honoree_v1` = {"s":1,"t":<now>} (you) or {"n":"Maria","t":<now>}.
 *   ?type=wedding        the wedding's own wizard (`OnboardingShell`) on an empty catalogue — to walk the
 *                        names step's own-slot prefill. Never press its final create here either.
 *   ?flow=approved       with ?type=wedding: the APPROVED card flow production weddings run (`w_names` first,
 *                        "Which one is you?" — owner 2026-11-08), on the same wedding profile fixture.
 *   ?run=1               any other type on the guided first login (DECISION_LOG 2026-12-07): a brand-new account's
 *                        three questions — who or what · when · where — as Steps 3–5 of 5, ending on "Create my event".
 *   ?type=simple_event   the Get-together's form with the draft it keeps: `&save=refused` or `&save=broken` picks how the
 *                        pretend save answers (default: made), `&engine=0` the plain two-box form.
 *   ?owner=<any>         the signed-in account, on every flow: whose draft it is. `owner=out` is a signed-out visitor
 *                        (not the Get-together, which is signed-in only); `&resume=1` is the return from the flow's sign-in.
 */
import { notFound } from 'next/navigation';
import { GenericOnboarding } from '@/app/onboarding/[type]/_components/generic-onboarding';
import { OnboardingShell } from '@/app/onboarding/wedding/_components/onboarding-shell';
import type { OnboardingPricing } from '@/app/onboarding/wedding/_components/onboarding-pricing';
import { CarriedHonoreeFields } from '@/app/onboarding/simple/_components/carried-honoree-fields';
import { PapicStepFields } from '@/app/onboarding/simple/_components/papic-step-fields';
import { SubmitButton } from '@/app/_components/submit-button';
import { SimpleLabForm } from './simple-lab-form';
import { SimpleSetupFlow } from '@/app/onboarding/simple/_components/simple-setup-flow';
import { toProfile, type ProfileRow } from '@/lib/event-type-profile';
import { CREATION_ASKS, resolveOnboardingFlow, resolveSetupSteps } from '@/lib/onboarding/flow-config';
import { setupViewForProfile } from '@/lib/onboarding/setup-view';
import { DEFAULT_PRESET_BY_TYPE } from '@/lib/event-needs';
import { manilaToday } from '@/lib/std-views';
import { buildServicesStepView } from '@/lib/onboarding/services-step-data';

export const dynamic = 'force-dynamic';

/** The wedding wizard on NO catalogue: nothing priced exists here, so no figure can be drawn. */
const EMPTY_CATALOGUE: OnboardingPricing = { svc: {}, bundles: { essentials: null, complete: null }, setnayanAi: null, promo: 0 };

/** The twenty labels as production's `event_type_vocab` names them (measured 2026-10-18). */
const LABEL: Record<string, { label: string; emoji: string }> = {
  wedding: { label: 'Wedding', emoji: '💍' },
  debut: { label: 'Debut', emoji: '👑' },
  gender_reveal: { label: 'Gender Reveal', emoji: '🎈' },
  birthday: { label: 'Birthday', emoji: '🎂' },
  celebration: { label: 'Celebration', emoji: '🥂' },
  travel: { label: 'Travel', emoji: '✈️' },
  corporate: { label: 'Corporate', emoji: '🏢' },
  tournament: { label: 'Tournament', emoji: '🏆' },
  christening: { label: 'Christening', emoji: '🕯️' },
  anniversary: { label: 'Anniversary', emoji: '💞' },
  graduation: { label: 'Graduation', emoji: '🎓' },
  reunion: { label: 'Reunion', emoji: '🤝' },
  gala_night: { label: 'Gala Night', emoji: '🌟' },
  simple_event: { label: 'Get-together', emoji: '📅' },
  date: { label: 'Date', emoji: '💕' },
  hangout: { label: 'Hangout', emoji: '🍿' },
  wake: { label: 'Wake', emoji: '🕊️' },
  concert: { label: 'Concert', emoji: '🎤' },
  open_house: { label: 'Open house', emoji: '🏡' },
  grand_opening: { label: 'Grand opening', emoji: '🎀' },
};

export default async function OnboardingLabPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string; services?: string; self?: string; flow?: string; run?: string; save?: string; owner?: string; engine?: string; error?: string; resume?: string }>;
}) {
  if (process.env.NODE_ENV === 'production') notFound();
  const sp = await searchParams;
  const draftOwner = sp.owner === 'out' ? null : (sp.owner ?? 'lab-one');
  const selfName = sp.self?.trim().slice(0, 80) || null;
  // The wedding is its own wizard (matrix §3) — mounted as itself, on an empty catalogue.
  if (sp.type === 'wedding') {
    // ?flow=approved — the card flow (`w_names` …) that production weddings run once the engine is on.
    const weddingView =
      sp.flow === 'approved'
        ? setupViewForProfile(
            toProfile({
              event_type: 'wedding',
              terminology: null,
              enabled_surfaces: null,
              marketplace_enabled: true,
              look_set: ['house', 'galeriya', 'cyber'],
              camera_default: 'on',
            } as unknown as ProfileRow),
          )
        : null;
    return (
      <OnboardingShell
        authed={draftOwner !== null}
        draftOwner={draftOwner}
        resume={sp.resume === '1'}
        pricing={EMPTY_CATALOGUE}
        selfName={selfName}
        setupView={weddingView}
        setupSteps={weddingView ? resolveSetupSteps(weddingView, CREATION_ASKS.wedding) : []}
      />
    );
  }
  const type = sp.type && sp.type in DEFAULT_PRESET_BY_TYPE ? sp.type : 'hangout';
  // The real reader over a row shaped like the seed (a look set admits the type to the engine); every
  // other field takes the type's own code fallback (a wake stays solemn). A vendor-free kind stays
  // vendor-free; everything else has a marketplace (prod, measured 2026-10-18).
  const profile = toProfile({
    event_type: type,
    terminology: null,
    enabled_surfaces: null,
    marketplace_enabled: type !== 'simple_event',
    look_set: type === 'wake' ? ['vintage', 'galeriya', 'house'] : ['house', 'galeriya', 'cyber'],
    camera_default: type === 'wake' ? 'quiet' : 'on',
  } as unknown as ProfileRow);
  const view = setupViewForProfile(profile);
  const row = LABEL[type]!;

  const servicesView =
    sp.services === '1'
      ? buildServicesStepView({
          eventWord: profile.terminology.eventWord,
          poolTiers: [],
          oneTiers: [],
          pricePhpByCode: new Map(),
          freeOnePoints: 0,
          // Lab placeholder only (never a price): the card needs a figure to draw at all.
          aiPricePhp: profile.marketplaceEnabled ? 999 : null,
          hubPro: null,
        })
      : null;

  if (type === 'simple_event') {
    return (
      <div className="mx-auto w-full max-w-xl px-4 py-10 sm:px-6 lg:px-8" data-onboarding-lab="simple">
        {/* A pretend save — nothing is created here. */}
        <SimpleLabForm save={sp.save ?? 'made'} owner={sp.owner ?? 'lab-one'} refused={sp.error !== undefined}>
          <CarriedHonoreeFields />
          <SimpleSetupFlow
            view={sp.engine === '0' ? null : view}
            steps={resolveSetupSteps(view, CREATION_ASKS.simple)}
            label={row.label}
            marketplace={false}
            openAtFirst={sp.error === 'missing_date'}
            start={
              <>
                <input className="input-field" name="display_name" aria-label="Event name" /* field-ok: the plain form's own box (onboarding/simple/page.tsx) */ />
                <input className="input-field" name="event_date" type="date" aria-label="Date" />
              </>
            }
            finish={
              <>
                {servicesView ? <PapicStepFields view={servicesView} keepPicks={sp.error !== undefined && sp.error !== 'missing_date'} /> : null}
                <SubmitButton className="button-primary w-full" pendingLabel="Creating event…">
                  Create event
                </SubmitButton>
              </>
            }
          />
        </SimpleLabForm>
      </div>
    );
  }

  const flow = resolveOnboardingFlow(profile);
  return (
    <GenericOnboarding
      eventType={type}
      label={row.label}
      emoji={row.emoji}
      organizerNoun={profile.terminology.organizerNoun}
      eventWord={profile.terminology.eventWord}
      flowKey={flow.flowKey}
      personaPackKey={flow.personaPackKey}
      tiles={[]}
      vendorFree={!profile.marketplaceEnabled}
      intro={null}
      questions={[]}
      personaPack={null}
      register={profile.terminology.register}
      revealByPersona={{}}
      quizAxes={[]}
      authed={draftOwner !== null}
      draftOwner={draftOwner}
      anonEnabled={false}
      resume={sp.resume === '1'}
      firstRun={sp.run === '1'}
      nextPath={null}
      selfName={selfName}
      todayISO={manilaToday()}
      setupView={view}
      setupSteps={resolveSetupSteps(view, CREATION_ASKS.generic)}
      servicesStepView={servicesView}
    />
  );
}
