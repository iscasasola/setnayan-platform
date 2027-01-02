'use client';

import { SafeForm } from '@/app/dashboard/[eventId]/_components/safe-form';
import { withArticle } from '@/lib/a-sample-says-what-it-is';
import { NOT_HEARD_BACK } from '../error-copy';
import { manilaTodayISO } from '@/lib/event-board';
import { typeInASentence } from '@/lib/onboarding/asked-once';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { SubmitButton } from '@/app/_components/submit-button';
import { experienceQuizEnabled } from '@/lib/experience-quiz';
import { bandRangePhp } from '@/lib/budget-band-money';

/** ₱1.2M / ₱900K — the grain the onboarding's own band pills print, so the two
 *  doors read the same as well as store the same. */
function pesoShort(n: number): string {
  return n >= 1_000_000
    ? `₱${(n / 1_000_000).toFixed(2).replace(/\.?0+$/, '')}M`
    : `₱${Math.round(n / 1000)}K`;
}
import { createWeddingEvent } from '../actions';
import { onboardingRouteFor, type EventTypeKey, type EventTypeRow } from './event-types';
import { EventTypePhotoPicker } from './event-type-photo-picker';
import { CreateDatePicker } from './create-date-picker';
import { inPlanningWeddingNames } from '../wedding-guard';
import { CreateLocationPicker } from './create-location-picker';
import { type BudgetBand } from '@/lib/budget-bands-shared';
import { ANCHOR_ORIGINS, ANCHOR_ORIGIN_LABELS, canToggleRecur } from '@/lib/event-anchor';
import { beyondHorizon, horizonDaysFor, isGatedLifeType } from '@/lib/life-event-gate';
import { pickerAsksHonoree } from '@/lib/honoree-dependent-link';
import {
  gridHiddenTypes,
  subjectHonoreeDependentId,
  subjectHonoreeLabel,
  forMenuGroup,
  forMenuHint,
  forMenuLabel,
  forMenuSubjects,
  forTriggerHint,
  forWhomHiddenTypes,
  forWhomModeOf,
  groupHiddenTypes,
  isForYourself,
  openingSubject,
  selfCelebrantName,
  subjectCommunityId,
  subjectMayShowAll,
  type CreateSubject,
} from '@/lib/create-subjects';
import { AskForEventType } from './ask-for-event-type';
import { ArrowRight, ChevronDown, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { PostedPick } from '@/app/dashboard/[eventId]/_components/posted-pick';
import { InfoTip } from '@/app/_components/info-tip';
import { PickMenu } from '@/app/dashboard/[eventId]/website/editor/_components/pick-menu';
import { pickArrowClass } from '@/app/dashboard/[eventId]/website/editor/_components/pick-menu-place';
import { forgetOnboardingDraft, markNewStart, onboardingDraftKey } from '@/lib/onboarding/draft';
import { stashHonoree } from '@/lib/onboarding/honoree-handoff';
import { SelfCelebrantLock } from '@/app/_components/self-celebrant-lock';
import { stashCouple, type CoupleCarry } from '@/lib/onboarding/couple-handoff';
import { formatCount } from '@/lib/format-number';

/* Retired 2026-05-28 V2 cutover — the DIY / Concierge ₱2,499 / 3-day-trial
   choice card is gone. Every new event lands in DIY; the action decides that
   itself, so no `concierge_choice` field is posted (it was read and thrown
   away — Root map wave 1). */

/**
 * Create-event surface — a GRID of "feel photo" tiles (owner 2026-07-10: "just
 * show a grid of the different events — maximize screen space for both mobile
 * and desktop"; supersedes the 2026-06-04 swipe-carousel picker). Selecting a
 * type jumps STRAIGHT into that event's own onboarding when one exists
 * (`onboardingHref`); otherwise it falls back to the inline name form so the
 * event still creates today.
 *
 * Wedding → /onboarding/wedding (the 15-screen guided flow). The other eight
 * types route into their tailored onboarding as it lands (Debut next); until
 * then they use the inline form, which createWeddingEvent commits with NULL
 * wedding-specific columns.
 *
 * The old per-surface WeddingTypePicker / wedding_type_launch_status path was
 * already dead (Wedding showed a "Continue →" card, never this form). The orphaned
 * wedding-type-picker.tsx component was deleted 2026-06-15 — the tailored
 * /onboarding/wedding flow is the one and only wedding onboarding now.
 */
export function EventTypePicker({
  types,
  budgetBands,
  next,
  preselect,
  inPlanningWedding = null,
  samahanCommunityId,
  hiddenTypeKeys,
  subjects,
  todayISO,
  notice,
  couple = null,
  groupTypeKeys,
  initialSubjectId,
  dateExempt = false,
  firstRun = false,
}: {
  /** 🧭 A brand-new account's first pick — Step 2 of the guided first login: the subtitle is cut (drawing § Step 2). */
  firstRun?: boolean;
  types: EventTypeRow[];
  /** Budget feel-bands for the optional budget picker on the inline (non-wedding)
   *  create form. Server-fetched (getBudgetBands) so it matches onboarding. */
  budgetBands: BudgetBand[];
  next?: string;
  /** A QR-provided event type (Locked/Shortlist fast-lane): auto-advance past
   *  the type carousel so the couple never re-picks what the QR already knows. */
  preselect?: string;
  /** Wedding cardinality (owner-locked 2026-07-12 · flow-check reconciled):
   *  non-null = the user has a wedding still IN PLANNING, so selecting Wedding
   *  shows the guided router (edit same-marriage / vow renewal / new marriage)
   *  instead of the form. A settled wedding (archived/completed) is null → no
   *  block, so remarriage works. */
  inPlanningWedding?: { eventId: string; displayName: string; eventDate: string | null; allNames: string[] } | null;
  /** Samahan context (plan §7 · PR-3): set = the event is being planned FOR a
   *  community (the page already verified the viewer is an organizer and
   *  filtered `types` to community_eligible). The pick always lands on the
   *  inline form (never the tailored-onboarding routes — they don't carry the
   *  community context; context flows one way, from the community's Events
   *  tab), and the form posts a hidden `community_id`. */
  samahanCommunityId?: string;
  /** Measured life types the page decided to HIDE from the grid (owner
   *  2026-07-17: hide what doesn't concern the account — debut/christening when
   *  no one in the People layer approaches that moment). Hidden ≠ locked: the
   *  "show all" expander below the grid always reveals them (wayfinding lock —
   *  a self-planning debutante or a niece's aunt has no dependent record). */
  hiddenTypeKeys?: string[];
  /** Who this account could be celebrating — "You", each alaga, "Someone else".
   *  Server-built from real records (lib/create-subjects). Empty / absent = the
   *  who step is skipped and this component behaves exactly as it did before. */
  subjects?: CreateSubject[];
  /** Manila today, so the per-subject measurement matches the server's clock. */
  todayISO?: string;
  /** 💍 The founders' (is_internal) account: its date pickers start today, not on
   *  December 19, 2026 (lib/event-date-floor.ts). */
  dateExempt?: boolean;
  /** The page's samahan banner / error alert. Rendered by this component (not
   *  the page) purely so it keeps sitting UNDER the heading now that the
   *  heading is step-dependent — the question changes between "who" and "what". */
  notice?: React.ReactNode;
  /** "Plan an event together" from People (owner 2026-09-29): the two first
   *  names of a couple who confirmed each other. Carried into the wedding's
   *  name screen through sessionStorage — never the URL — and seated there
   *  only once the person says whether they are the bride or the groom. */
  couple?: CoupleCarry | null;
  /** 👥 The types a GROUP may hold (`event_class = 'community_eligible'`, the shipped samahan rule) — what the grid
   *  narrows to when "For ▾" is one of the account's groups (owner 2026-10-28). Absent = no groups on the roster. */
  groupTypeKeys?: string[];
  /** Open on this "For ▾" row instead of "You" — the dev lab's `?for=` (and a render test). Unknown id → "You". */
  initialSubjectId?: string;
}) {
  const router = useRouter();
  const [selectedKey, setSelectedKey] = useState<EventTypeKey | null>(null);
  const [showAllTypes, setShowAllTypes] = useState(false);
  // WHO sorts WHAT — but is no longer a screen of its own (owner 2026-10-22, "Yes to all": Host 3 option B,
  // prototype journey_fixes_2026-10-22.html). The grid OPENS sorted for "You" (`openingSubject`); a loved one on
  // file turns the who into the "For · You ▾" dropdown above the grid. Null = no roster (samahan, the QR
  // fast-lane) — the household reading, exactly as before. The subject still pre-answers "who are we
  // celebrating?" downstream.
  const [subject, setSubject] = useState<CreateSubject | null>(() =>
    !samahanCommunityId && !preselect
      ? ((initialSubjectId ? subjects?.find((s) => s.id === initialSubjectId) : undefined) ?? openingSubject(subjects))
      : null,
  );
  // 👥 The group a picked "For ▾" row makes the event belong to — or the page's own `?samahan=` group. Either way the
  // event is created by the SAME shipped path: the inline form posting `community_id`, organizer-checked server-side.
  const communityId = samahanCommunityId ?? subjectCommunityId(subject);
  // Soft planning-horizon advisory (council § 5 card 2 — never a block): set
  // when the typed party date sits beyond the selected life type's horizon.
  const [farHorizon, setFarHorizon] = useState(false);
  // 💰 THE COUPLE SEES THE NUMBER BEFORE WE SAVE IT (owner 2026-08-29).
  // This form used to take a budget feel and a guest count, show no figure at
  // all, and store one — a different one from the wedding flow, about a fifth
  // apart for the same two answers. Now the range appears as they type and what
  // is stored is its top, which is exactly what the wedding flow stores.
  const [budgetBandDraft, setBudgetBandDraft] = useState('');
  const [paxDraft, setPaxDraft] = useState('');
  /** The band's range for the guest count typed so far — null until BOTH are
   *  answered, because a range needs both and half an answer is not a number.
   *  `no_limit` carries no median and correctly yields null: a couple with no
   *  ceiling has no range to be shown. */
  const budgetRange = (() => {
    const med = budgetBands.find((b) => b.value === budgetBandDraft)?.med ?? null;
    const pax = Number.parseInt(paxDraft, 10);
    return bandRangePhp(med, Number.isFinite(pax) ? pax : null);
  })();
  const formRef = useRef<HTMLFormElement | null>(null);
  const autoAdvanced = useRef(false);

  const selected = selectedKey
    ? (types.find((t) => t.key === selectedKey) ?? null)
    : null;

  // Inline name-form fallback (types without their own onboarding, exp-quiz
  // flag off) mounts BELOW the photo grid — on a phone that's past the fold, so
  // the tap looked dead ("the picker isn't clickable"). Bring the form into view
  // and focus its field the moment a type is chosen, so every tap is visibly
  // acknowledged. (owner bug 2026-06-28)
  useEffect(() => {
    setFarHorizon(false); // advisory is per-selection; recomputed on form change
    if (!selectedKey) return;
    const form = formRef.current;
    if (!form) return;
    form.scrollIntoView({ behavior: 'smooth', block: 'center' });
    form.querySelector<HTMLInputElement>('#display_name')?.focus({ preventScroll: true });
  }, [selectedKey]);

  // Carry an internal return path (vendor-invite claim loop) THROUGH the tailored
  // onboarding routes, so a 0-event couple who picks Wedding here lands back on
  // /vendor-invite/[slug] after committing. The inline name form below already
  // threads `next` via a hidden field; this covers the onboardingHref branch.
  function withNext(href: string): string {
    if (!next) return href;
    return `${href}${href.includes('?') ? '&' : '?'}next=${encodeURIComponent(next)}`;
  }

  /** "Change who it's for" on the inline form: bring the For ▾ row into view and open it. */
  function openForMenu() {
    const row = document.querySelector<HTMLElement>('[data-create-for-row]');
    row?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    row?.querySelector<HTMLButtonElement>('[data-create-for]')?.click();
  }

  function handleSelect(type: EventTypeRow) {
    if (!type.enabled) return;
    // Wedding cardinality grey-out (owner-locked 2026-07-12 rule, 2026-09-11
    // ruling: "they shouldn't even allow the creation/step 1 of clicking the
    // wedding event"). Caught HERE, before the onboardingHref redirect below —
    // otherwise a signed-in account with a wedding in planning would already be
    // inside /onboarding/wedding step 1 before anything could stop them. Set
    // selectedKey instead of navigating so the guided-router block further down
    // this component (same one used for the samahan/no-onboardingHref path)
    // renders in place of the form.
    if (type.key === 'wedding' && inPlanningWedding) {
      setSelectedKey(type.key);
      return;
    }
    // Carry the already-answered celebrant across the route hop into
    // /onboarding/[type], which asks the same question one screen later. It
    // rides in sessionStorage, NOT the URL: it is a person's first name, and a
    // query param would put it in history, the Referer header and access logs.
    // The alaga's record id travels with it so the onboarding path can key the
    // cap on WHO, not on a spelling — the server re-verifies it before writing.
    // "For · You" carries the answer itself, so the wizard says "This one's yours"
    // with their name instead of asking (owner 2026-10-26).
    stashHonoree(subjectHonoreeLabel(subject), subjectHonoreeDependentId(subject), {
      forSelf: isForYourself(type, subject),
    });
    // Only a wedding has a slot for each of the two names; anything else clears.
    stashCouple(type.key === 'wedding' ? couple : null);
    // Samahan context: community events ALWAYS use the inline form below —
    // it carries the hidden community_id; the tailored onboarding routes
    // don't know about communities (plan §7).
    if (communityId) {
      setSelectedKey(type.key);
      return;
    }
    // The type's own onboarding page, else (Iteration 0053 Phase 3) the generic
    // experience onboarding /onboarding/[type] while the experience-quiz flag is
    // on — with it off that route 404s, so we fall back to the inline name form.
    // ONE rule, shared with the public `/start` picker (`onboardingRouteFor`).
    const route = onboardingRouteFor(type, experienceQuizEnabled());
    if (route) {
      // Picking a type here starts a new one: a form keeps its draft for a refresh, not for this.
      // The wedding's opens where the couple left it: one wedding is in planning at a time.
      if (type.key === 'simple_event') forgetOnboardingDraft(onboardingDraftKey(type.key));
      else if (type.key !== 'wedding') markNewStart(type.key);
      // REPLACE (not push) so this legacy event-type picker never lingers in history
      // as a Back target behind the tailored onboarding — backing out of onboarding at
      // its first screen returns to the dashboard, never "the old onboarding page".
      // (owner bug 2026-06-15)
      router.replace(withNext(route));
      return;
    }
    setSelectedKey(type.key);
  }

  // QR fast-lane: once, on mount, jump straight to the pre-selected type's flow
  // (wedding → its onboarding, non-wedding → inline / experience) so the grid
  // is skipped. handleSelect is hoisted; safe to call from the effect.
  useEffect(() => {
    if (autoAdvanced.current || !preselect) return;
    const type = types.find((t) => t.key === preselect);
    if (!type || !type.enabled) return;
    autoAdvanced.current = true;
    handleSelect(type);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preselect]);

  // Measured-type hiding (owner 2026-07-17). The grid shows what concerns the
  // account; the expander is the always-present doorway to everything else. A
  // QR-preselected hidden type still auto-advances (handleSelect works off the
  // full roster), so fast-lanes never dead-end.
  //
  // With the who step answered, the chosen subject's OWN measurement replaces
  // the household one (a named alaga is strictly more precise); "You" and
  // "Someone else" carry no data, so they keep today's household set and the
  // grid stays byte-identical to before this change.
  //
  // WHO A TYPE CAN BE FOR (owner 2026-10-26) folds on top: `event_type_vocab.for_whom`, the admin-edited rule on
  // each row — never a list in this file. "For you" drops a christening and a wake; "A business" keeps only what a
  // business throws; "Someone who passed away" keeps only an anniversary and a wake.
  const hidden = [
    ...new Set([
      ...gridHiddenTypes(subject, hiddenTypeKeys ?? [], todayISO ?? ''),
      ...forWhomHiddenTypes(types, subject),
      // 👥 A group holds only what a group may (owner 2026-10-28) — the profile's class, never a list in this file.
      ...groupHiddenTypes(types, subject, groupTypeKeys),
    ]),
  ];
  // "Show all event types" is a person's doorway; a business and a group see only their own (owner 2026-10-28,
  // "business types only") and get "Can't find yours? Ask us to add it" instead.
  const mayShowAll = subjectMayShowAll(subject);
  const gridTypes =
    (showAllTypes && mayShowAll) || hidden.length === 0
      ? types
      : types.filter((t) => !hidden.includes(t.key));
  const hiddenCount = types.length - gridTypes.length;

  // The "For · You ▾" dropdown — only when there is a real choice (a loved one on file) and no other context has
  // already settled the celebrant: a samahan event belongs to a community, not a person, and a QR fast-lane
  // already knows the type. `forMenuSubjects` returns null when there is nothing to choose → nothing is drawn.
  const forMenu = !samahanCommunityId && !preselect ? forMenuSubjects(subjects) : null;

  // Soft horizon advisory — recompute from the form's date inputs on any form
  // change. Reads the CreateDatePicker's own field names (date_candidate /
  // date_window_start); purely advisory, never blocks submission.
  function refreshHorizonAdvisory() {
    const form = formRef.current;
    const key = selectedKey;
    if (!form || !key || !isGatedLifeType(key)) {
      setFarHorizon(false);
      return;
    }
    const dates: string[] = [];
    form
      .querySelectorAll<HTMLInputElement>(
        'input[name="date_candidate"], input[name="date_window_start"]',
      )
      .forEach((el) => {
        if (el.value) dates.push(el.value);
      });
    const earliest = dates.sort()[0];
    if (!earliest) {
      setFarHorizon(false);
      return;
    }
    const today = manilaTodayISO();
    setFarHorizon(beyondHorizon(key, earliest, today) === true);
  }

  const horizonMonths = selectedKey
    ? Math.round((horizonDaysFor(selectedKey) ?? 0) / 30.44)
    : 0;

  const heading = (
    <header className="mb-8 space-y-2">
      <h1 className="sn-h1">What kind of event are you planning?</h1>
      {/* 🧭 In the guided first login the line is cut: it repeats the title (drawing § Step 2). */}
      {firstRun ? null : <p className="text-base text-ink/75">Tap a type to begin.</p>}
    </header>
  );

  return (
    <>
      <section aria-label="Event type">
        {heading}
        {notice}
        {forMenu && subject ? (
          /* WHO IT'S FOR — the first line above the grid (owner 2026-10-26, "also fix how for dropdown is
             presented"). One dropdown, never a row of pills (owner 2026-09-28): a full-width 44-px row on a
             phone reading "For  You ▾" with its one short line beneath, the details inside the ⓘ. Picking a row
             re-sorts the grid IN PLACE — no reload, nothing else on the screen resets. */
          <div className="mb-5 max-w-md scroll-mt-24" id="who-for" data-create-for-row>
            <InfoTip
              label="Who is it for?"
              labelAs="p"
              labelClassName="text-sm font-medium text-ink"
              align="start"
            >
              We show only the events that fit who it’s for — a christening is never your own, a wake is only for
              someone who passed away, a business sees only business events, and a group sees what a group holds.
              Can’t find yours? Ask us to add it — we add it with the suppliers it needs.
            </InfoTip>
            <div className="mt-2">
              <PickMenu
                label="Who this event is for"
                value={subject.id}
                buttonText={`For · ${forMenuLabel(subject)}`}
                dataAttr="data-create-for"
                className={/* no-card-ok: this is PickMenu's own <button> (the `trigger` row), a pressable */ "sn-press sn-press-ring flex min-h-11 w-full items-center gap-3 rounded-xl border border-ink/12 bg-white/70 px-4 py-2 text-left transition-colors hover:bg-white dark:border-ink/15 dark:bg-raised"}
                trigger={
                  <>
                    <span className="shrink-0 text-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--sn-ink-500)]">For</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-semibold text-ink">{forMenuLabel(subject)}</span>
                      <span className="block truncate text-xs text-ink/75">{forTriggerHint(subject)}</span>
                    </span>
                    <ChevronDown aria-hidden className={pickArrowClass(false)} strokeWidth={2} />
                  </>
                }
                options={forMenu.map((s) => ({ key: s.id, label: forMenuLabel(s), hint: forMenuHint(s), group: forMenuGroup(s) }))}
                onPick={(key) => {
                  const next = forMenu.find((s) => s.id === key);
                  if (!next) return;
                  setSubject(next);
                  setSelectedKey(null);
                  setShowAllTypes(false);
                }}
              />
            </div>
          </div>
        ) : null}
        <EventTypePhotoPicker
          types={gridTypes}
          onSelect={handleSelect}
          unavailableReasons={
            inPlanningWedding ? { wedding: `Already planning ${inPlanningWeddingNames(inPlanningWedding)}` } : undefined
          }
        />
        {hiddenCount > 0 && !showAllTypes && mayShowAll ? (
          <button
            className="mt-4 flex min-h-14 w-full items-center gap-1 border-y border-ink/10 py-3 text-left text-sm text-ink/75 transition-colors hover:text-ink"
            onClick={() => setShowAllTypes(true)}
            type="button"
          >
            {subject?.kind === 'self' ? 'Planning for someone else? ' : 'Not here? '}
            <span className="font-semibold text-sn-accent">Show all event types</span>
            <ChevronRight aria-hidden className="h-4 w-4 text-sn-accent" strokeWidth={1.75} />
          </button>
        ) : null}
        {/* ➕ THE LAST ROW (owner 2026-10-28, prototype who_is_it_for_2026-10-28 frame D): every type is specific,
            so a missing one is asked for, never typed in as "Other". In-app only — no email. */}
        {forMenu ? <AskForEventType /> : null}
      </section>

      {selected && selected.key === 'wedding' && inPlanningWedding ? (
        <div className="mt-10 max-w-lg space-y-4">
          <div className="rounded-card bg-[color:var(--m-paper-2)] p-4">
            <p className="font-sans text-xl font-semibold text-ink">You’re already planning a wedding</p>
            <p className="mt-2 text-sm leading-relaxed text-ink/70">
              You have <span className="font-medium text-ink">{inPlanningWedding.displayName}</span> in
              planning. What is this one?
            </p>
          </div>

          {/* Same marriage → add the church ceremony to the existing wedding. */}
          <ul className="divide-y divide-ink/10 border-y border-ink/10">
          <li>
          <Link
            className="flex min-h-14 items-center gap-3 py-3 transition-colors hover:bg-ink/[0.03]"
            href={`/dashboard/${inPlanningWedding.eventId}`}
          >
            <span className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-ink">The church (or civil) ceremony of the same marriage</p>
            <p className="mt-1 text-xs text-ink/75">
              One wedding can have two ceremonies — add it to {inPlanningWedding.displayName} instead of
              starting over.
            </p>
            </span>
            <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-sn-accent" strokeWidth={1.75} />
          </Link>
          </li>

          {/* Vow renewal / anniversary → route to the Anniversary type in this picker. */}
          {types.some((t) => t.key === 'anniversary') ? (
            <li>
            <button
              className="flex min-h-14 w-full items-center gap-3 py-3 text-left transition-colors hover:bg-ink/[0.03]"
              onClick={() => setSelectedKey('anniversary' as EventTypeKey)}
              type="button"
            >
              <span className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-ink">A vow renewal or anniversary event</p>
              <p className="mt-1 text-xs text-ink/75">
                Silver, golden, or any year — this is an Anniversary, on full wedding rails.
              </p>
              </span>
              <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-sn-accent" strokeWidth={1.75} />
            </button>
            </li>
          ) : null}

          {/* New marriage → blocked while one is in planning (finish/archive first). */}
          <li className="border-l-2 border-[color:var(--sn-gold-700)] py-3 pl-3">
            <InfoTip
              label="A different, new marriage"
              labelClassName="text-sm font-semibold text-ink"
              align="start"
            >
              You can only plan one wedding at a time. Finish {inPlanningWedding.displayName} first, or put it away —
              once its day has passed or it’s put away, you can start a new one.
            </InfoTip>
            <p className="mt-1 text-xs text-ink/75">You can only plan one wedding at a time.</p>
            <div className="mt-3">
              <ActionButton
                href={`/dashboard/${inPlanningWedding.eventId}/details`}
                tone="brand"
                main
                icon={ArrowRight}
                label={`Go to ${inPlanningWedding.displayName}`}
              />
            </div>
          </li>
          </ul>

          <ActionButton
            type="button"
            tone="neutral"
            icon={ChevronLeft}
            label="Pick a different type"
            onClick={() => setSelectedKey(null)}
          />
        </div>
      ) : selected ? (
        <SafeForm
          ref={formRef}
          action={createWeddingEvent}
          notSaved={NOT_HEARD_BACK}
          className="mt-10 max-w-lg space-y-6"
          onChange={refreshHorizonAdvisory}
        >
          <input type="hidden" name="event_type" value={selected.key} />
          {communityId ? <input type="hidden" name="community_id" value={communityId} /> : null}
          {/* ⚖ The "For ▾" answer travels with the event (owner 2026-11-23): only "For you" lets a booking fee be
              waived, and it locks once a supplier joins. The server re-checks it against the honoree it writes. */}
          {subject ? <input type="hidden" name="for_whom" value={forWhomModeOf(subject)} /> : null}
          {next ? <input type="hidden" name="next" value={next} /> : null}

          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-ink" htmlFor="display_name">
              Event name <span className="text-[color:var(--sn-gold-700)]">*</span>
            </label>
            <input
              autoComplete="off"
              className="input-field"
              id="display_name"
              name="display_name"
              placeholder="Our event"
              required
              type="text"
            />
            <p className="text-xs text-ink/75">
              Just the name to start — add the details below now, or anytime later.
            </p>
          </div>

          {/* Life-event honoree ("For whom?" — "Para kanino?" until 2026-10-22, the 7 Oct English ruling) — the cardinality key (council
              verdict 2026-07-17 § 2). OPTIONAL, first name only, ordinary PI:
              one in-planning celebration per celebrant per type, and typing a
              different name opens a new slot. Never asks a birthdate.

              WIDENED 2026-08-31 to the two BUSINESS-subject types (corporate ·
              gala_night), which are routinely thrown BY a company and had no
              way to name it. They carry NO cap — `blocksLifeEventCreation`
              still keys on `isGatedLifeType` — so the footnote below says
              something different for them rather than promising a rule that
              does not apply to them. A wedding is in neither list.

              WIDENED 2026-10-22 (owner "yes"): when "For ▾" is a SHOP's business
              alaga, the field is drawn on EVERY type offered for it
              (`pickerAsksHonoree`), so a celebration or a trip for the shop
              posts the shop's record and is filed under it. A person picked for
              those types still draws nothing, as before. */}
          {/* "For · You": the celebrant IS the account holder (owner 2026-10-26, "if it is for you, the name of
              the celebrant should automatically be me … only time it needs to be identified is when you picked for
              someone else"). Said, not asked — and the posted label stays blank, the account holder's own slot. */}
          {isForYourself(selected, subject) && pickerAsksHonoree(selected.key, 'self') && !communityId ? (
            /* 🔒 Locked to their own name (owner 2026-11-08) — the shared part every create path draws. The
               way out re-opens the For ▾ row above, the one control that names someone else or links a person. */
            <SelfCelebrantLock
              inputClassName="input-field mt-1.5"
              label="For whom?"
              name={selfCelebrantName(subject)}
              onChange={openForMenu}
            />
          ) : pickerAsksHonoree(selected.key, subject?.kind) && !communityId ? (
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-ink" htmlFor="honoree_label">
                {isGatedLifeType(selected.key) ? 'For whom?' : 'Which business is this for?'}{' '}
                <span className="font-normal text-ink/70">— optional</span>
              </label>
              {/* Pre-answered by the who step when a NAMED alaga was picked.
                  "You" deliberately leaves this blank: the unlabeled slot has
                  always meant the account holder, and stamping your own name
                  here would open a second slot beside every unlabeled event you
                  already have. `key` remounts it when the subject changes. */}
              <input
                autoComplete="off"
                className="input-field"
                defaultValue={subjectHonoreeLabel(subject)}
                id="honoree_label"
                key={subject?.id ?? 'no-subject'}
                name="honoree_label"
                maxLength={80}
                placeholder={
                  isGatedLifeType(selected.key)
                    ? 'First name'
                    : 'Business name'
                }
                type="text"
              />
              {/* WHICH alaga this is, when the who step named one. A link to a
                  RECORD outlives a spelling: renaming the alaga no longer moves
                  the event to a different slot, and two alaga called "Maria"
                  stop sharing one. Empty for "You" / "Someone else", i.e. for
                  every account without a People roster — unchanged behaviour.
                  A CLAIM only: the server re-reads the row under
                  `owner_user_id = you` and drops anything else. */}
              <input
                name="honoree_dependent_id"
                type="hidden"
                value={subjectHonoreeDependentId(subject) ?? ''}
              />
              {isGatedLifeType(selected.key) ? (
                <p className="text-xs text-ink/75">
                  {`The celebrant’s first name keeps their events tidy — one ${selected.label.toLowerCase()} in planning per person at a time.`}
                </p>
              ) : (
                <InfoTip
                  label="Naming the business files this on its own page and timeline."
                  labelAs="p"
                  labelClassName="text-xs text-ink/75"
                  align="start"
                >
                  It sets no limit — you can plan as many as you like.
                </InfoTip>
              )}
            </div>
          ) : null}

          {/* Date-anchor model — the anniversary anchor question (PR-A). An
              anniversary is any yearly memorable date: a typed origin + the
              date it commemorates. Positive origins only (no memorial). Both
              optional — add now or later. It recurs every year automatically. */}
          {selected.key === 'anniversary' ? (
            <fieldset className="space-y-4 border-t border-ink/10 pt-4">
              <legend className="text-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--sn-ink-500)]">
                What are you celebrating?
              </legend>
              <div className="space-y-1.5">
                <span className="block text-sm font-medium text-ink">What does this celebrate?</span>
                <PostedPick
                  name="anniversary_origin"
                  label="What does this celebrate?"
                  initial="wedding"
                  options={ANCHOR_ORIGINS.map((o) => ({ key: o, label: ANCHOR_ORIGIN_LABELS[o] }))}
                  className="block"
                />
              </div>
              <div className="space-y-1.5">
                <label
                  className="block text-sm font-medium text-ink"
                  htmlFor="anniversary_date"
                >
                  What date is it?
                </label>
                <input
                  className="input-field sm:max-w-[14rem]"
                  id="anniversary_date"
                  name="anniversary_date"
                  type="date"
                />
                <p className="text-xs text-ink/75">
                  We’ll bring it back every year — quietly, unless you throw a party for it.
                </p>
              </div>
            </fieldset>
          ) : null}

          {/* Optional committing-core capture (owner 2026-07-12 relaxed the
              name-only lock). All optional — seed them to light up your planning
              checklist's deadlines + budget guidance, or skip and add later. */}
          <fieldset className="space-y-4 border-t border-ink/10 pt-4">
            <legend className="text-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--sn-ink-500)]">
              A few details — optional
            </legend>
            <div className="space-y-1.5">
              <span className="block text-sm font-medium text-ink">When</span>
              <CreateDatePicker dateExempt={dateExempt} />
            </div>
            <div className="space-y-1.5">
              <span className="block text-sm font-medium text-ink">Where</span>
              <CreateLocationPicker />
            </div>
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-ink" htmlFor="estimated_pax">
                Guest count
              </label>
              <input
                autoComplete="off"
                className="input-field sm:max-w-[12rem]"
                id="estimated_pax"
                inputMode="numeric"
                max={9999}
                min={1}
                name="estimated_pax"
                onChange={(e) => setPaxDraft(e.target.value)}
                type="number"
                value={paxDraft}
              />
            </div>
            <div className="space-y-1.5">
              <span className="block text-sm font-medium text-ink">Budget feel</span>
              <input type="hidden" name="budget_band" value={budgetBandDraft} />
              <PickMenu
                label="Budget feel"
                value={budgetBandDraft}
                options={[
                  { key: '', label: 'Not sure yet' },
                  ...budgetBands.map((b) => ({ key: b.value, label: `${b.label} — ${b.tag}` })),
                ]}
                onPick={setBudgetBandDraft}
                dataAttr="data-create-budget-band"
                className="w-full !min-h-12"
              />
              {/* The figure itself, live. It replaces "we'll estimate a starting
                  budget" — a promise about a number the couple never saw, made on
                  the screen that was about to store it. */}
              {budgetRange ? (
                <p className="text-xs text-ink/70">
                  About{' '}
                  <span className="font-medium text-ink">
                    {pesoShort(budgetRange.lowPhp)} – {pesoShort(budgetRange.highPhp)}
                  </span>{' '}
                  for {formatCount(Number.parseInt(paxDraft, 10))} guests. We’ll start you at the top of that and you can
                  change it any time.
                </p>
              ) : (
                <p className="text-xs text-ink/75">
                  A rough feel — add your guest count and we’ll show you the range.
                </p>
              )}
            </div>
          </fieldset>

          {/* Soft planning-horizon advisory (council § 5 card 2, owner-locked
              per-type prep-months table 2026-07-17). NEVER a block — the form
              submits regardless; this is the "malayo pa 'yan" whisper with the
              proceed-anyway built in. */}
          {farHorizon ? (
            <div className="border-l-2 border-[color:var(--sn-gold-700)] py-1 pl-3 text-sm text-ink/75">
              <InfoTip label="Malayo pa ’yan!" labelClassName="font-semibold text-ink" align="start">
                Game ka na ba? Tuloy lang — or adjust the date if it was a typo.
              </InfoTip>
              <p>
                Planning for {withArticle(typeInASentence(selected.key, selected.label))} usually opens about {horizonMonths} months out.
              </p>
            </div>
          ) : null}

          {/* Date-anchor model (PR-E): the "yearly?" toggle for recurring-
              eligible types (travel/corporate/gala/celebration/reunion/tournament).
              recurs=true → the moment returns on the couple's Year view each year;
              never auto-creates an event. Anniversary/birthday recur by nature. */}
          {canToggleRecur(selected.key) ? (
            <label className="flex min-h-14 cursor-pointer items-start gap-3 border-y border-ink/10 py-3 text-sm">
              <input
                type="checkbox"
                name="recurs"
                value="on"
                className="mt-0.5 h-4 w-4 cursor-pointer accent-gold"
              />
              <span>
                <span className="block font-medium text-ink">Make it a yearly thing</span>
                <span className="block text-xs text-ink/75">
                  We’ll bring it back on your year every year — quietly, so you never miss it.
                </span>
              </span>
            </label>
          ) : null}

          <div className="flex flex-col gap-3 sm:flex-row">
            <SubmitButton
              className="button-primary w-full sm:w-auto"
              pendingLabel="Creating event…"
            >
              Create {selected.label.toLowerCase()} event
            </SubmitButton>
            {/* `?hub=1` for the same reason as the page's back chip: a bare
                /dashboard auto-jumps a one-event couple INTO their wedding, so
                Cancel would land them somewhere they did not ask for. */}
            <ActionButton href="/dashboard?hub=1" tone="neutral" icon={X} label="Cancel" />
          </div>
        </SafeForm>
      ) : null}
    </>
  );
}
