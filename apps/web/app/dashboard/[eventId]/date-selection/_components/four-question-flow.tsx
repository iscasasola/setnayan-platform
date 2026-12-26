'use client';

/**
 * Phase 0 Date Selection — 4-question guided flow (client component).
 *
 * Per CLAUDE.md 2026-05-22 owner directive: when the host picks "Help me
 * pick a meaningful one", we walk them through four skippable questions:
 *
 *   1. Religious tradition — already on event (events.ceremony_type from
 *      iteration 0043). We re-confirm here in case the host wants to
 *      change it. This is a soft prompt; the canonical wedding-type chip
 *      on event home owns the lock/edit semantics.
 *   2. Indoor or outdoor preference — drives sensitive-reframe weight
 *      (the typhoon-season reframe applies more strongly outdoor).
 *   3. Meaningful dates — honor / anniversary / birthday / avoid. Bulk-
 *      replaces event_meaningful_dates rows for this event.
 *   4. Sibling sukob awareness — surfaces the Filipino tradition without
 *      blocking; the library reframes positively either way.
 *
 * After the 4 questions, the flow suggests 5 dates (suggestMeaningfulDates).
 * The host picks one or skips to the direct calendar. All questions are
 * skippable.
 *
 * Brand voice rules per [[feedback_setnayan_no_dev_text_post_launch]]:
 * editorial restraint, soft language, no exclamation marks. Tagalog texture
 * where it lands naturally.
 */

import { useState, useTransition } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Heart,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { lockEventDate, setMeaningfulDates, setCeremonyTypeFromFlow } from '../actions';
import { isChineseWedding } from '@/lib/chinese-wedding';
import {
  computeAuspiciousReasons,
  suggestMeaningfulDates,
  formatAuspiciousDate,
  dayOfWeekLabel,
  type CeremonyType,
  type MeaningfulDate,
  type MeaningfulDateKind,
  type DateSuggestion,
} from '@/lib/auspicious-date';
import { plainDateSuggestions, type DatePageVoice } from '@/lib/date-page-voice';
import { manilaDayKey } from '@/lib/manila-clock';
import { ceremonyChoicesFor } from '@/lib/ceremony-choices';
import { PickMenu } from '@/app/dashboard/[eventId]/website/editor/_components/pick-menu';
import { isNextControlFlow } from '@/lib/safe-form';
import { thrownWords } from '@/lib/thrown-words';

type Props = {
  /** A wedding is asked four questions; any other event only for its special dates (`lib/date-page-voice.ts`). */
  voice?: DatePageVoice;
  eventId: string;
  initialCeremonyType: CeremonyType | null;
  /**
   * Secondary/overlay ceremony — threaded so the guided flow's Chinese
   * advisory layer fires for the common church-primary + Chinese-secondary
   * case, mirroring the direct DatePicker path. Optional + safe default →
   * non-Chinese suggestions stay byte-identical.
   */
  secondaryCeremonyType?: string | null;
  initialMeaningfulDates: MeaningfulDate[];
  backHref: string;
  /** The live rites (`fetchActiveCeremonyTypes`); null = the read failed → all. */
  activeCeremonies?: readonly string[] | null;
};

type MeaningfulDateDraft = {
  date: string;
  kind: MeaningfulDateKind;
  note: string;
};

/** 3 asks for the special dates; the others are a wedding's own questions. */
type Step = 1 | 2 | 3 | 4 | 'suggestions';
const WEDDING_STEPS: readonly Step[] = [1, 2, 3, 4, 'suggestions'];
const PLAIN_STEPS: readonly Step[] = [3, 'suggestions'];

type IndoorOutdoor = 'indoor' | 'outdoor' | 'mixed' | 'undecided';

/**
 * Ceremony choices, keyed so TypeScript ENFORCES coverage.
 *
 * 🔴 This was a hand-typed array of 16 faiths while `CeremonyType` already had
 * all 18. A SUBSET of a union is a perfectly legal `Array<{ value: CeremonyType }>`,
 * so the compiler could not see the gap — the same blind spot the 2026-07-27
 * ceremony-type guard exists for, one layer up: that guard pinned four runtime
 * GUARDS and never looked at a UI list.
 *
 * A Born Again or Jewish couple reached the date wizard and their own faith was
 * simply not offered. As a `Record<>`, a missing faith is a COMPILE ERROR.
 */
const CEREMONY_CHOICES: Record<
  CeremonyType | 'undecided',
  { label: string; hint: string }
> = {
  catholic: { label: 'Catholic', hint: 'Sacrament with parish paperwork' },
  civil: { label: 'Civil', hint: 'Judge officiating, paperwork-first' },
  inc: { label: 'INC', hint: 'Iglesia ni Cristo' },
  christian: { label: 'Christian', hint: 'Born-again, evangelical, others' },
  muslim: { label: 'Muslim', hint: 'Akad nikah with walimah' },
  cultural: { label: 'Cultural', hint: 'Filipino tribal or other traditions' },
  chinese: { label: 'Chinese', hint: 'Tea ceremony and Chinese customs, often with a church or civil rite' },
  aglipayan: { label: 'Aglipayan (IFI)', hint: 'Aglipayan rite at an IFI parish' },
  lds: { label: 'LDS (Latter-day Saints)', hint: 'Latter-day Saint chapel ceremony' },
  sda: { label: 'Seventh-day Adventist', hint: 'Adventist ceremony with a pastor' },
  jw: { label: 'Jehovah’s Witnesses', hint: 'Kingdom Hall ceremony' },
  hindu: { label: 'Hindu', hint: 'Pandit, mandap, and pheras' },
  sikh: { label: 'Sikh', hint: 'Anand Karaj at the gurdwara' },
  buddhist: { label: 'Buddhist', hint: 'Blessing ceremony with monks' },
  orthodox: { label: 'Orthodox Christian', hint: 'Crowning rite at an Orthodox church' },
  born_again: { label: 'Born Again', hint: 'Born-again Christian church, praise and worship led' },
  jewish: { label: 'Jewish', hint: 'Ketubah, chuppah, and the seven blessings' },
  mixed: { label: 'Mixed', hint: 'Two traditions woven together' },
  undecided: { label: 'Skip for now', hint: 'We’ll show you broad suggestions' },
};

/** Ordered for display; `undecided` always last. */
const CEREMONY_ORDER: Array<CeremonyType | 'undecided'> = [
  ...(Object.keys(CEREMONY_CHOICES) as Array<CeremonyType | 'undecided'>).filter(
    (k) => k !== 'undecided',
  ),
  'undecided',
];


const CEREMONY_OPTIONS: Array<{
  value: CeremonyType | 'undecided';
  label: string;
  hint: string;
}> = CEREMONY_ORDER.map((value) => ({ value, ...CEREMONY_CHOICES[value] }));

const INDOOR_OUTDOOR_OPTIONS: Array<{ value: IndoorOutdoor; label: string; hint: string }> = [
  { value: 'indoor', label: 'Indoor', hint: 'Hotel ballroom, hacienda, church-only' },
  { value: 'outdoor', label: 'Outdoor', hint: 'Garden, beach, tent — weather plays a role' },
  { value: 'mixed', label: 'Mix of both', hint: 'Indoor ceremony + outdoor reception, or vice versa' },
  { value: 'undecided', label: 'Not decided yet', hint: 'That’s okay — we’ll suggest broadly' },
];

const KIND_LABEL: Record<MeaningfulDateKind, string> = {
  honor: 'We’d love to be near this date',
  anniversary: 'Family anniversary',
  birthday: 'Birthday of someone meaningful',
  avoid: 'We’d prefer not this date',
  other: 'Other',
};

const SUKOB_OPTIONS = [
  {
    value: 'no_siblings_marrying',
    label: 'No siblings getting married soon',
    hint: 'Sukob isn’t a concern',
  },
  {
    value: 'compound_joy',
    label: 'Yes — and we’re compounding the joy',
    hint: 'Some families celebrate both weddings in the same year',
  },
  {
    value: 'spacing_out',
    label: 'Yes — we’re spacing them out',
    hint: 'Other families prefer different years for separate celebrations',
  },
  {
    value: 'undecided',
    label: 'Skip for now',
    hint: 'We’ll let your meaningful dates guide the suggestions',
  },
];

export function FourQuestionFlow({
  voice = 'wedding',
  eventId,
  initialCeremonyType,
  secondaryCeremonyType = null,
  initialMeaningfulDates,
  backHref,
  activeCeremonies = null,
}: Props) {
  // The launch gate (lib/ceremony-choices.ts): a coming-soon rite is not offered.
  const offered = new Set<string>(ceremonyChoicesFor(CEREMONY_ORDER, activeCeremonies, initialCeremonyType));
  const steps: readonly Step[] = voice === 'wedding' ? WEDDING_STEPS : PLAIN_STEPS;
  const [step, setStep] = useState<Step>(steps[0]!);
  const stepLine = `Step ${steps.indexOf(step) + 1} of ${steps.length}`;
  const goBy = (by: 1 | -1) => setStep(steps[steps.indexOf(step) + by] ?? step);
  const [ceremonyChoice, setCeremonyChoice] = useState<CeremonyType | 'undecided' | null>(
    initialCeremonyType,
  );
  const [indoorOutdoor, setIndoorOutdoor] = useState<IndoorOutdoor | null>(null);
  const [drafts, setDrafts] = useState<MeaningfulDateDraft[]>(
    initialMeaningfulDates.length > 0
      ? initialMeaningfulDates.map((m) => ({
          date: m.date,
          kind: m.kind,
          note: m.note ?? '',
        }))
      : [{ date: '', kind: 'honor', note: '' }],
  );
  const [sukob, setSukob] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [pickedDate, setPickedDate] = useState<string | null>(null);

  function next() {
    if (step === 1) {
      // Persist ceremony_type to events.ceremony_type before moving to
      // step 2. Per CLAUDE.md 2026-05-22 owner directive ("select wedding
      // type is still not showing the initial wedding type") — the prior
      // build captured the pick in local state only, so the EventMetaLine
      // on event home rendered "Set wedding type" CTA even when the host
      // had picked Catholic here. Stamp ceremony_type_locked_at via the
      // action so the chip reads as confirmed.
      //
      // Skip the write when the host hasn't picked anything OR picked
      // "Skip for now" (undecided) — the action treats both as no-op so
      // events.ceremony_type stays NULL and the dashboard CTA still
      // surfaces correctly.
      if (ceremonyChoice && ceremonyChoice !== 'undecided') {
        submitCeremonyType(() => goBy(1));
      } else {
        goBy(1);
      }
    } else if (step === 2) goBy(1);
    else if (step === 3) {
      // Save meaningful dates before moving on
      submitMeaningfulDates(() => goBy(1));
    } else if (step === 4) {
      goBy(1);
    }
  }

  function submitCeremonyType(onSuccess?: () => void) {
    if (!ceremonyChoice || ceremonyChoice === 'undecided') {
      if (onSuccess) onSuccess();
      return;
    }
    const form = new FormData();
    form.set('event_id', eventId);
    form.set('ceremony_type', ceremonyChoice);
    setError(null);
    startTransition(async () => {
      try {
        const result = await setCeremonyTypeFromFlow(form);
        if (!result.ok) {
          setError(result.message);
          return;
        }
        if (onSuccess) onSuccess();
      } catch (e) {
        const message =
          thrownWords(e, 'Could not save your wedding type — please try again');
        setError(message);
      }
    });
  }

  function back() {
    goBy(-1);
  }

  function submitMeaningfulDates(onSuccess?: () => void) {
    const form = new FormData();
    form.set('event_id', eventId);
    for (const d of drafts) {
      if (!d.date.trim()) continue;
      form.append('meaningful_date', d.date);
      form.append('kind', d.kind);
      form.append('note', d.note);
    }
    // If there are zero meaningful dates, we still need to clear any prior
    // rows — the action handles the empty-array case by deleting all and
    // skipping the insert.
    if (drafts.every((d) => !d.date.trim())) {
      // Even when empty, append placeholders so the action sees the arrays.
      form.append('meaningful_date', '');
      form.append('kind', 'honor');
      form.append('note', '');
    }
    setError(null);
    startTransition(async () => {
      try {
        await setMeaningfulDates(form);
        if (onSuccess) onSuccess();
      } catch (e) {
        const message = thrownWords(e, 'Could not save your dates — please try again');
        setError(message);
      }
    });
  }

  function handleLockPicked(date: string) {
    setPickedDate(date);
    const form = new FormData();
    form.set('event_id', eventId);
    form.set('event_date', date);
    form.set('precision', 'day');
    setError(null);
    startTransition(async () => {
      try {
        const res = await lockEventDate(form);
        // 💍 A refusal comes back in words (lib/event-date-floor.ts) — said here, beside the date.
        if (res && res.ok === false) {
          setError(res.error);
          setPickedDate(null);
          return;
        }
      } catch (e) {
        const message = thrownWords(e, 'Could not lock the date — please try again');
        if (isNextControlFlow(e)) {
          return;
        }
        setError(message);
        setPickedDate(null);
      }
    });
  }

  function addDraftRow() {
    setDrafts((prev) => [...prev, { date: '', kind: 'honor', note: '' }]);
  }

  function updateDraft(idx: number, patch: Partial<MeaningfulDateDraft>) {
    setDrafts((prev) =>
      prev.map((d, i) => (i === idx ? { ...d, ...patch } : d)),
    );
  }

  function removeDraft(idx: number) {
    setDrafts((prev) => prev.filter((_, i) => i !== idx));
  }

  return (
    <div className="space-y-6">
      {/* A step back INSIDE the page (to the path chooser): kept in a panel too (panels/panel-body.css). */}
      <a
        href={backHref}
        data-step-back=""
        className="inline-flex items-center gap-1.5 text-sm text-ink/70 hover:text-ink"
      >
        <ArrowLeft aria-hidden className="h-4 w-4" strokeWidth={1.75} />
        Back to date selection
      </a>

      <ProgressStrip at={steps.indexOf(step) + 1} of={steps.length} />

      {step === 1 ? (
        <StepContainer
          eyebrow={stepLine}
          title="What tradition will you celebrate?"
          subtitle="This shapes the small cultural touchpoints we'll surface — feel free to skip if you're still deciding."
        >
          <RadioGroup
            options={CEREMONY_OPTIONS.filter((o) => o.value === 'undecided' || offered.has(o.value)).map((o) => ({
              value: o.value,
              label: o.label,
              hint: o.hint,
            }))}
            selected={ceremonyChoice}
            onChange={(v) => setCeremonyChoice(v as CeremonyType | 'undecided')}
            name="ceremony_type"
          />
        </StepContainer>
      ) : null}

      {step === 2 ? (
        <StepContainer
          eyebrow={stepLine}
          title="Indoor, outdoor, or both?"
          subtitle="Outdoor weddings carry weather considerations we'll gently account for — but rain in Filipino tradition is prosperity."
        >
          <RadioGroup
            options={INDOOR_OUTDOOR_OPTIONS}
            selected={indoorOutdoor}
            onChange={(v) => setIndoorOutdoor(v as IndoorOutdoor)}
            name="indoor_outdoor"
          />
        </StepContainer>
      ) : null}

      {step === 3 ? (
        <StepContainer
          eyebrow={stepLine}
          title={voice === 'wedding' ? 'Are there dates close to your heart?' : 'Are there dates that matter to you?'}
          subtitle={
            voice === 'wedding'
              ? "Birthdays, anniversaries, dates you'd love to honor — or quietly avoid. All optional."
              : 'Birthdays, anniversaries, dates to be near, or dates to avoid. All optional.'
          }
        >
          <div className="space-y-3">
            {drafts.map((draft, idx) => (
              <div
                key={idx}
                className="space-y-3 rounded-lg border border-ink/10 bg-cream p-4 sm:flex sm:items-end sm:gap-3 sm:space-y-0"
              >
                <div className="flex-1">
                  <label
                    htmlFor={`meaningful-date-${idx}`}
                    className="block text-xs font-medium uppercase tracking-wide text-ink/70"
                  >
                    Date
                  </label>
                  <input
                    id={`meaningful-date-${idx}`}
                    type="date"
                    value={draft.date}
                    onChange={(e) => updateDraft(idx, { date: e.target.value })}
                    className="mt-1 w-full rounded-md border border-ink/20 bg-raised px-3 py-2 text-sm text-ink focus:border-terracotta focus:outline-none focus:ring-1 focus:ring-terracotta/30"
                  />
                </div>
                <div className="flex-1">
                  <label
                    className="block text-xs font-semibold uppercase tracking-[0.06em] text-ink/70"
                  >
                    Kind
                  </label>
                  <PickMenu
                    label="Kind"
                    value={draft.kind}
                    options={(Object.keys(KIND_LABEL) as MeaningfulDateKind[]).map((k) => ({ key: k, label: KIND_LABEL[k] }))}
                    onPick={(k) => updateDraft(idx, { kind: k as MeaningfulDateKind })}
                    dataAttr={`data-meaningful-kind-${idx}`}
                    className="mt-1 w-full !min-h-11"
                  />
                </div>
                <div className="flex-1">
                  <label
                    htmlFor={`meaningful-note-${idx}`}
                    className="block text-xs font-medium uppercase tracking-wide text-ink/70"
                  >
                    Note (optional)
                  </label>
                  <input
                    id={`meaningful-note-${idx}`}
                    type="text"
                    value={draft.note}
                    maxLength={80}
                    onChange={(e) => updateDraft(idx, { note: e.target.value })}
                    className="mt-1 w-full rounded-md border border-ink/20 bg-raised px-3 py-2 text-sm text-ink placeholder:text-ink/40 focus:border-terracotta focus:outline-none focus:ring-1 focus:ring-terracotta/30"
                  />
                </div>
                {drafts.length > 1 ? (
                  <button
                    type="button"
                    onClick={() => removeDraft(idx)}
                    aria-label="Remove this date"
                    className="self-end rounded-md p-2 text-ink/70 hover:bg-ink/5 hover:text-ink sm:self-end"
                  >
                    <Trash2 aria-hidden className="h-4 w-4" strokeWidth={1.75} />
                  </button>
                ) : null}
              </div>
            ))}
            <button
              type="button"
              onClick={addDraftRow}
              className="ab ab-neutral quiet inline-flex min-h-11 items-center justify-center gap-1.5"
            >
              <Plus aria-hidden className="h-4 w-4" strokeWidth={1.75} />
              Add another date
            </button>
          </div>
        </StepContainer>
      ) : null}

      {step === 4 ? (
        <StepContainer
          eyebrow={stepLine}
          title="Are siblings getting married around the same time?"
          subtitle="Sukob is a beloved Filipino tradition — many families celebrate compounding joy, others prefer to space the celebrations out. Both are honored."
        >
          <RadioGroup
            options={SUKOB_OPTIONS}
            selected={sukob}
            onChange={(v) => setSukob(v)}
            name="sukob"
          />
        </StepContainer>
      ) : null}

      {step === 'suggestions' ? (
        <SuggestionsList
          voice={voice}
          stepLine={stepLine}
          ceremonyType={
            ceremonyChoice && ceremonyChoice !== 'undecided'
              ? (ceremonyChoice as CeremonyType)
              : initialCeremonyType
          }
          chineseTradition={isChineseWedding({
            // Use the live ceremony pick (the host may have changed it in
            // step 1) OR fall back to the initial type, plus the overlay.
            ceremony_type:
              ceremonyChoice && ceremonyChoice !== 'undecided'
                ? ceremonyChoice
                : initialCeremonyType,
            secondary_ceremony_type: secondaryCeremonyType,
          })}
          meaningfulDates={drafts
            .filter((d) => d.date.trim().length > 0)
            .map((d) => ({ date: d.date, kind: d.kind, note: d.note || null }))}
          onPick={(d) => handleLockPicked(d)}
          pickedDate={pickedDate}
          pending={pending}
        />
      ) : null}

      {error ? (
        <div
          role="alert"
          className="rounded-md bg-danger-50 px-4 py-3 text-sm text-danger-800 ring-1 ring-inset ring-danger-200"
        >
          {error}
        </div>
      ) : null}

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
        {step !== steps[0] ? (
          <button
            type="button"
            onClick={back}
            disabled={pending}
            className="ab ab-neutral inline-flex min-h-11 items-center justify-center gap-1.5 disabled:opacity-50"
          >
            <ArrowLeft aria-hidden className="h-4 w-4" strokeWidth={1.75} />
            Back
          </button>
        ) : (
          <span />
        )}

        {step !== 'suggestions' ? (
          <button
            type="button"
            onClick={next}
            disabled={pending}
            className="ab ab-brand ab-main inline-flex min-h-11 items-center justify-center gap-1.5 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {pending ? (
              <>
                
                Saving...
              </>
            ) : steps[steps.indexOf(step) + 1] === 'suggestions' ? (
              <>
                See suggestions
                <ArrowRight aria-hidden className="h-4 w-4" strokeWidth={1.75} />
              </>
            ) : (
              <>
                Continue
                <ArrowRight aria-hidden className="h-4 w-4" strokeWidth={1.75} />
              </>
            )}
          </button>
        ) : null}
      </div>
    </div>
  );
}

function StepContainer({
  eyebrow,
  title,
  subtitle,
  children,
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <p className="text-xs uppercase tracking-[0.06em] text-terracotta">
          {eyebrow}
        </p>
        <h2 className="text-[20px] leading-tight text-ink sm:text-[22px] font-semibold">
          {title}
        </h2>
        <p className="text-base text-ink/70">{subtitle}</p>
      </div>
      {children}
    </div>
  );
}

function ProgressStrip({ at: stepNum, of }: { at: number; of: number }) {
  return (
    <ol className="flex w-full items-center gap-1.5" aria-label="Guided flow progress">
      {Array.from({ length: of }, (_, i) => i + 1).map((s) => {
        const isActive = s === stepNum;
        const isDone = s < stepNum;
        return (
          <li key={s} className="flex flex-1 items-center">
            <span
              aria-current={isActive ? 'step' : undefined}
              className={`block h-1.5 flex-1 rounded-full transition-colors ${
                isActive ? 'bg-terracotta' : isDone ? 'bg-terracotta/45' : 'bg-ink/10'
              }`}
            />
          </li>
        );
      })}
    </ol>
  );
}

function RadioGroup<T extends string>({
  options,
  selected,
  onChange,
  name,
}: {
  options: Array<{ value: T; label: string; hint: string }>;
  selected: T | null;
  onChange: (value: T) => void;
  name: string;
}) {
  return (
    <fieldset>
      <legend className="sr-only">{name}</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {options.map((opt) => {
          const isSelected = selected === opt.value;
          return (
            <label
              key={opt.value}
              className={`flex cursor-pointer items-start gap-3 rounded-lg border p-4 transition-colors ${
                isSelected
                  ? 'border-terracotta bg-terracotta/[0.06] ring-1 ring-terracotta/40'
                  : 'border-ink/15 bg-cream hover:border-terracotta/40'
              }`}
            >
              <input
                type="radio"
                name={name}
                value={opt.value}
                checked={isSelected}
                onChange={() => onChange(opt.value)}
                className="mt-1 h-4 w-4 accent-terracotta"
              />
              <div className="space-y-0.5">
                <span className="block text-sm font-medium text-ink">{opt.label}</span>
                <span className="block text-xs text-ink/70">{opt.hint}</span>
              </div>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

function SuggestionsList({
  voice,
  stepLine,
  ceremonyType,
  chineseTradition,
  meaningfulDates,
  onPick,
  pickedDate,
  pending,
}: {
  voice: DatePageVoice;
  stepLine: string;
  ceremonyType: CeremonyType | null;
  chineseTradition: boolean;
  meaningfulDates: MeaningfulDate[];
  onPick: (date: string) => void;
  pickedDate: string | null;
  pending: boolean;
}) {
  const suggestions: DateSuggestion[] =
    voice === 'wedding'
      ? suggestMeaningfulDates(meaningfulDates, ceremonyType, undefined, chineseTradition)
      : plainDateSuggestions(meaningfulDates, manilaDayKey());

  if (suggestions.length === 0) {
    return (
      <div className="py-2">
        <p className="text-xs uppercase tracking-[0.06em] text-terracotta">
          {stepLine}
        </p>
        <h2 className="mt-1 text-[20px] leading-tight text-ink sm:text-[22px] font-semibold">
          Almost ready
        </h2>
        <p className="mt-3 text-base text-ink/70">
          We couldn&apos;t find specific resonance from what you shared — but every date holds
          beauty. Pick from the calendar and we&apos;ll show you what makes your chosen date
          special.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <p className="text-xs uppercase tracking-[0.06em] text-terracotta">
          {stepLine}
        </p>
        <h2 className="text-[20px] leading-tight text-ink sm:text-[22px] font-semibold">
          {voice === 'wedding' ? 'A few dates that resonate with what you shared' : 'A few dates to choose from'}
        </h2>
        <p className="text-base text-ink/70">
          Pick one that feels right — or open the calendar to choose your own.
        </p>
      </div>

      <ul className="space-y-3">
        {suggestions.map((s) => {
          const [y, m, d] = s.date.split('-').map(Number);
          const dateObj = y && m && d ? new Date(y, m - 1, d) : null;
          const dow = dateObj ? dayOfWeekLabel(dateObj) : '';
          const isPicked = pickedDate === s.date;
          return (
            <li
              key={s.date}
              className="py-2"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-xl text-ink font-semibold">
                    {formatAuspiciousDate(s.date)}
                  </p>
                  {/* The date already names its weekday. */}
                  {voice === 'wedding' ? <p className="text-xs text-ink/70">{dow}</p> : null}
                </div>
                <button
                  type="button"
                  onClick={() => onPick(s.date)}
                  disabled={pending || isPicked}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-mulberry px-3 py-1.5 text-sm font-medium text-cream shadow-sm hover:bg-mulberry-600 focus:outline-none focus:ring-2 focus:ring-terracotta/40 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isPicked && pending ? (
                    <>
                      
                      Locking...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 aria-hidden className="h-4 w-4" strokeWidth={1.75} />
                      Lock this date
                    </>
                  )}
                </button>
              </div>
              <ul className="mt-3 space-y-1.5">
                {s.reasons.map((r, i) => (
                  <li
                    key={i}
                    className="flex items-start gap-2 text-sm leading-relaxed text-ink/75"
                  >
                    <span
                      aria-hidden
                      className="mt-1.5 inline-block h-1 w-1 flex-shrink-0 rounded-full bg-terracotta/60"
                    />
                    <span>{r}</span>
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
