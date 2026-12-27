'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { Check } from 'lucide-react';
import { updateEventMatchCriteria } from '../../actions';
import { REGION_OPTIONS, FEEL_OPTIONS, sanitizeName } from '@/lib/match-criteria';
import { resolveRegion } from '@/lib/region-source';
import { useSaveLoader } from '@/components/sd-loader';
import { MERGE_BASE_FIELD, formFieldsOf } from '@/lib/event-details-merge';

import { InfoTip } from '@/app/_components/info-tip';
import { PesosInput } from '@/app/_components/pesos-input';
/**
 * DetailsForm — edits the governance-free basics on the Personalization page:
 * couple names + the curated match criteria (region, mood/feel, budget) the
 * Home "Personalized" block shows. CLAUDE.md 2026-06-02 "do both" step 1 +
 * Phase B (names added).
 *
 * Date / ceremony / venue / guest-count are NOT here — they carry the
 * booked-vendor change-flow governance and keep their own governed editors
 * (the parent page surfaces the CeremonyTypeChip + deep-links the date to
 * /date-selection). Everything in THIS form binds no vendor, so it's a plain
 * save; names also recompute the display label (chrome) server-side.
 *
 * Calls the result-returning `updateEventMatchCriteria` server action via
 * useTransition; shows inline saved/error states. Clean Editorial palette.
 */
export function DetailsForm({
  eventId,
  initialBrideFirst,
  initialBrideLast,
  initialGroomFirst,
  initialGroomLast,
  initialRegion,
  initialFeel,
  initialBudgetPesos,
  mayEditBudget,
  // PR-G — opt-in BaZi birth-data (Chinese weddings, flag-gated). When
  // showBaziBirthData is false the section never renders and the form is
  // byte-identical to before. Defaulted so existing/other call sites stay valid.
  showBaziBirthData = false,
  baziHasConsent = false,
  initialPartnerABirthDate = '',
  initialPartnerABirthTime = '',
  initialPartnerBBirthDate = '',
  initialPartnerBBirthTime = '',
  // The repeat. `repeatOptions` empty ⇒ this type cannot repeat and the section
  // never renders; a single option that is FORCED ⇒ a sentence, not a picker.
  repeatOptions = [],
  repeatForced = false,
  initialCadence = '',
  // Who is being celebrated, and how many of them (owner 2026-08-27). Empty
  // string = "however this kind of celebration usually goes", i.e. the type's
  // own shape — which is what every event holds today.
  showCelebrantShape = false,
  initialCelebrantShape = '',
  celebrantTypeDefaultLabel = '',
  showNames = true,
  autoSave = false,
}: {
  eventId: string;
  initialBrideFirst: string;
  initialBrideLast: string;
  initialGroomFirst: string;
  initialGroomLast: string;
  initialRegion: string;
  initialFeel: string;
  initialBudgetPesos: string;
  /**
   * May THIS reader see and change the couple's budget target? False for a
   * delegate the couple has not given budget access. The field is not
   * rendered, and — critically — `budget_pesos` is then NOT posted at all,
   * because the server action treats an ABSENT key as "leave it alone" and an
   * EMPTY one as "clear it". Posting an empty box she was never shown would
   * have wiped the couple's target.
   */
  mayEditBudget: boolean;
  showBaziBirthData?: boolean;
  baziHasConsent?: boolean;
  initialPartnerABirthDate?: string;
  initialPartnerABirthTime?: string;
  initialPartnerBBirthDate?: string;
  initialPartnerBBirthTime?: string;
  repeatOptions?: readonly { value: string; label: string }[];
  /** FALSE for a type where the question cannot arise — a wedding is always a
   *  couple, and a wake has no celebrant to count. Nothing renders and the key
   *  is not posted, so the payload stays byte-identical for those types. */
  showCelebrantShape?: boolean;
  initialCelebrantShape?: string;
  /** What "usually" means for this event type, shown on the default option so
   *  the person can see what they are leaving alone. */
  celebrantTypeDefaultLabel?: string;
  repeatForced?: boolean;
  initialCadence?: string;
  /**
   * 🗂 Your info › Event settings (owner 2026-10-02, "EVERY ANSWER … LIVES IN
   * EVENT DETAILS") draws this form WITHOUT the names: they are Your info ›
   * Names' own field, drafted until Apply. Off ⇒ no name box is drawn and no
   * name key is posted, so `updateEventMatchCriteria` leaves the names alone.
   */
  showNames?: boolean;
  /** 💾 ONE SAVE IN EVENT SETTINGS (owner 27 Nov 2026, MASTER-PLAN L3 "the 3 saves in event settings become 1"): in
   *  the ⚙ sheet these fields save on their own after a pause — no "Save basics", no full-screen loader — the way the
   *  governed fields above them already do; the sheet's one button is the Hub's Apply ✓. Event Details keeps its
   *  button (false). */
  autoSave?: boolean;
}) {
  const [cadence, setCadence] = useState(initialCadence);
  const [celebrantShape, setCelebrantShape] = useState(initialCelebrantShape);
  const [brideFirst, setBrideFirst] = useState(initialBrideFirst);
  const [brideLast, setBrideLast] = useState(initialBrideLast);
  const [groomFirst, setGroomFirst] = useState(initialGroomFirst);
  const [groomLast, setGroomLast] = useState(initialGroomLast);
  // Normalize the stored region to its canonical hyphen slug so the <select>
  // (whose option values are now canonical slugs via REGION_OPTIONS) preselects
  // regardless of which of the four vocabularies the row was written in
  // (onboarding hyphen slug, dashboard underscore slug, PSGC code, …). Unknown
  // / unset → '' (the "Not set" option), matching prior behavior.
  const [region, setRegion] = useState(resolveRegion(initialRegion)?.slug ?? '');
  const [feel, setFeel] = useState(initialFeel);
  const [budget, setBudget] = useState(initialBudgetPesos);
  // PR-G — BaZi birth-data opt-in (only meaningful when showBaziBirthData).
  // Consent is pre-checked when a consent timestamp already exists (the couple
  // opted in before); otherwise it starts unchecked and gates the write.
  const [baziConsent, setBaziConsent] = useState(baziHasConsent);
  const [partnerABirthDate, setPartnerABirthDate] = useState(initialPartnerABirthDate);
  const [partnerABirthTime, setPartnerABirthTime] = useState(initialPartnerABirthTime);
  const [partnerBBirthDate, setPartnerBBirthDate] = useState(initialPartnerBBirthDate);
  const [partnerBBirthTime, setPartnerBBirthTime] = useState(initialPartnerBBirthTime);
  const [pending, startTransition] = useTransition();
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = useSaveLoader();

  const selectClass =
    'w-full rounded-xl border border-ink/15 bg-paper px-3 py-2.5 text-sm text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta';

  /** The form as posted, from these values (one spelling for the save and for what it started from). */
  type Shown = { brideFirst: string; brideLast: string; groomFirst: string; groomLast: string; region: string; feel: string; budget: string; cadence: string; celebrantShape: string; baziConsent: boolean; partnerABirthDate: string; partnerABirthTime: string; partnerBBirthDate: string; partnerBBirthTime: string };
  function formOf({ brideFirst, brideLast, groomFirst, groomLast, region, feel, budget, cadence, celebrantShape, baziConsent, partnerABirthDate, partnerABirthTime, partnerBBirthDate, partnerBBirthTime }: Shown): FormData {
    const fd = new FormData();
    fd.set('event_id', eventId);
    if (showNames) {
      fd.set('bride_first', brideFirst.trim());
      fd.set('bride_last', brideLast.trim());
      fd.set('groom_first', groomFirst.trim());
      fd.set('groom_last', groomLast.trim());
    }
    fd.set('region', region);
    fd.set('mood_feel_key', feel);
    if (mayEditBudget) fd.set('budget_pesos', budget.replace(/[, ]/g, ''));
    // PR-G — only attach BaZi birth keys when the opt-in section is shown
    // (flag on + Chinese event). With the section hidden, the payload is
    // byte-identical to before, and the server action also re-guards on the
    // flag + ceremony + consent, so nothing is written. The consent flag is the
    // third gate: the server only writes the birth fields when it's '1'.
    // Only send the repeat when this type actually offers one AND the choice is
    // the person's to make. The server treats an ABSENT key as "leave it alone",
    // so somebody editing their budget can never silently switch off a repeat
    // they were never shown.
    if (repeatOptions.length > 0) {
      // A FORCED type posts its one legal cadence rather than nothing. Sending
      // nothing meant the screen could assert "this returns every year" over a
      // row that said otherwise and offer no way to make it true — the exact
      // state every birthday created from the create grid was in. The server's
      // resolveCadence ignores the posted value for a forced type anyway, so
      // this is a repair, never a new decision.
      fd.set('recur_cadence', repeatForced ? (repeatOptions[0]?.value ?? '') : cadence);
    }
    // Only posted when the section is on screen. The server treats an ABSENT
    // key as "leave it alone" and an EMPTY one as "back to the type's default",
    // so posting a box nobody was shown would silently clear a real choice.
    if (showCelebrantShape) fd.set('celebrant_shape', celebrantShape);
    if (showBaziBirthData) {
      fd.set('bazi_birthdata_consent', baziConsent ? '1' : '0');
      fd.set('partner_a_birth_date', partnerABirthDate);
      fd.set('partner_a_birth_time', partnerABirthTime);
      fd.set('partner_b_birth_date', partnerBBirthDate);
      fd.set('partner_b_birth_time', partnerBBirthTime);
    }
    return fd;
  }
  /* 👥 TWO HOSTS NEVER OVERWRITE EACH OTHER (owner 2026-10-18 — `lib/event-details-merge.ts`): every save says what this
     form started from (what it last saved), so only the fields changed HERE are written — the other host's region,
     feel or budget, changed meanwhile, stands. */
  const [startedFrom] = useState(() =>
    formFieldsOf(
      formOf({
      brideFirst: initialBrideFirst, brideLast: initialBrideLast, groomFirst: initialGroomFirst, groomLast: initialGroomLast,
      region: resolveRegion(initialRegion)?.slug ?? '', feel: initialFeel, budget: initialBudgetPesos, cadence: initialCadence,
      celebrantShape: initialCelebrantShape, baziConsent: baziHasConsent, partnerABirthDate: initialPartnerABirthDate,
      partnerABirthTime: initialPartnerABirthTime, partnerBBirthDate: initialPartnerBBirthDate, partnerBBirthTime: initialPartnerBBirthTime,
      }),
    ),
  );
  const savedFields = useRef(startedFrom);

  const current = { brideFirst, brideLast, groomFirst, groomLast, region, feel, budget, cadence, celebrantShape, baziConsent, partnerABirthDate, partnerABirthTime, partnerBBirthDate, partnerBBirthTime };
  function send(quiet: boolean) {
    setError(null);
    setSaved(false);
    const fd = formOf(current);
    const sending = formFieldsOf(fd);
    fd.set(MERGE_BASE_FIELD, JSON.stringify(savedFields.current));
    startTransition(async () => {
      // 📵 an unanswered request is a refusal said here, never the app's error screen (`a-failed-press-never-takes-the-hosts-screen.test.ts`)
      const unheard = () => ({ ok: false as const, message: 'We couldn’t reach Setnayan — nothing changed. Check your connection and try again.' });
      const res = quiet
        ? await updateEventMatchCriteria(fd).catch(unheard)
        : await save
            .run(() => updateEventMatchCriteria(fd), {
              steps: ['Saving your details'],
              hint: 'Saving',
            })
            .catch(unheard);
      if (res.ok) {
        savedFields.current = sending;
        setSaved(true);
      } else {
        setError(res.message);
      }
    });
  }
  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    send(!!autoSave);
  }
  /* 💾 `autoSave`: a change is sent on its own after a pause — only when what is shown differs from what was last
     saved (so opening the sheet, or a save landing, sends nothing). A refused save says why, as the button did. */
  const shownKey = JSON.stringify(formFieldsOf(formOf(current)));
  const sendRef = useRef(send);
  sendRef.current = send;
  useEffect(() => {
    if (!autoSave) return;
    if (shownKey === JSON.stringify(savedFields.current)) return;
    const t = window.setTimeout(() => sendRef.current(true), 900);
    return () => window.clearTimeout(t);
  }, [autoSave, shownKey]);

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      {showNames ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <fieldset className="space-y-1.5">
            <legend className="mb-1.5 block text-xs font-medium text-ink/70">Bride</legend>
            <div className="grid grid-cols-2 gap-2">
              <input
                id="bride_first"
                type="text"
                maxLength={80}
                value={brideFirst}
                onChange={(ev) => {
                  setBrideFirst(sanitizeName(ev.target.value));
                  setSaved(false);
                }}
                placeholder="First name"
                autoCapitalize="words"
                aria-label="Bride first name"
                className={selectClass}
              />
              <input
                id="bride_last"
                type="text"
                maxLength={80}
                value={brideLast}
                onChange={(ev) => {
                  setBrideLast(sanitizeName(ev.target.value));
                  setSaved(false);
                }}
                placeholder="Last name"
                autoCapitalize="words"
                aria-label="Bride last name"
                className={selectClass}
              />
            </div>
          </fieldset>
          <fieldset className="space-y-1.5">
            <legend className="mb-1.5 block text-xs font-medium text-ink/70">Groom</legend>
            <div className="grid grid-cols-2 gap-2">
              <input
                id="groom_first"
                type="text"
                maxLength={80}
                value={groomFirst}
                onChange={(ev) => {
                  setGroomFirst(sanitizeName(ev.target.value));
                  setSaved(false);
                }}
                placeholder="First name"
                autoCapitalize="words"
                aria-label="Groom first name"
                className={selectClass}
              />
              <input
                id="groom_last"
                type="text"
                maxLength={80}
                value={groomLast}
                onChange={(ev) => {
                  setGroomLast(sanitizeName(ev.target.value));
                  setSaved(false);
                }}
                placeholder="Last name"
                autoCapitalize="words"
                aria-label="Groom last name"
                className={selectClass}
              />
            </div>
          </fieldset>
        </div>
      ) : null}

      <div className="space-y-1.5">
        <label htmlFor="region" className="block text-xs font-medium text-ink/70">
          Region
        </label>
        <select
          id="region"
          value={region}
          onChange={(e) => {
            setRegion(e.target.value);
            setSaved(false);
          }}
          className={selectClass}
        >
          <option value="">Not set</option>
          {REGION_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <p className="text-[12px] text-ink/70">Where your wedding is — helps us match suppliers near you.</p>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="feel" className="block text-xs font-medium text-ink/70">
          Style &amp; feel
        </label>
        <select
          id="feel"
          value={feel}
          onChange={(e) => {
            setFeel(e.target.value);
            setSaved(false);
          }}
          className={selectClass}
        >
          <option value="">Not set</option>
          {FEEL_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <p className="text-[12px] text-ink/70">The overall look you&apos;re going for.</p>
      </div>

      {mayEditBudget ? (
        <div className="space-y-1.5">
          <label htmlFor="budget" className="block text-xs font-medium text-ink/70">
            Budget (₱)
          </label>
          <PesosInput
            id="budget"
            value={budget}
            onValue={(next) => {
              setBudget(next);
              setSaved(false);
            }}
            wrapClassName=""
            className={selectClass}
          />
          <p className="text-[12px] text-ink/70">A working figure — refine it anytime. Leave blank if undecided.</p>
        </div>
      ) : null}

      {/* ── DOES IT COME BACK? ───────────────────────────────────────────────
          The control the product has been PROMISING and never had: the
          onboarding wizard says "You can change this later." under the yearly
          question, and until now nothing anywhere could change it — `recurs`
          had no UPDATE path at all, so a one-tap answer at creation was
          permanent.

          Three states, decided by the type, never by taste:
            · no options       → this happens once (a wedding produces an
                                 anniversary; it does not repeat). Nothing renders.
            · forced           → a birthday and an anniversary ARE the return of
                                 one date. A sentence, not a picker — there is
                                 nothing to decide.
            · a choice         → the cadences this type may honestly use. */}
      {/* WHO IS BEING CELEBRATED — owner 2026-08-27: *"the one celebratiing is
          the celebrant that can be single, couple, or multiple people."*

          🔑 THE HOSTS ARE DELIBERATELY NOT ASKED ABOUT HERE. However many
          people run this celebration is already known — it is who holds a
          host's key to it — so asking again would be a second copy of a fact
          that can only disagree with the first. This asks the one thing
          nothing we already store can answer. */}
      {showCelebrantShape ? (
        <div className="space-y-1.5">
          <label htmlFor="celebrant_shape" className="block text-xs font-medium text-ink/70">
            Who is this for?
          </label>
          <select
            id="celebrant_shape"
            value={celebrantShape}
            onChange={(e) => {
              setCelebrantShape(e.target.value);
              setSaved(false);
            }}
            className={selectClass}
          >
            <option value="">
              {celebrantTypeDefaultLabel
                ? `However this usually goes \u2014 ${celebrantTypeDefaultLabel}`
                : 'However this usually goes'}
            </option>
            <option value="single">One person</option>
            <option value="couple">A couple</option>
            <option value="multiple">Several people</option>
          </select>
          <p className="text-[12px] text-ink/70">
            Changes how your guests are spoken to.
          </p>
        </div>
      ) : null}

      {repeatOptions.length > 0 ? (
        <div className="space-y-1.5">
          <label htmlFor="recur_cadence" className="block text-xs font-medium text-ink/70">
            Does it come back?
          </label>
          {repeatForced ? (
            <p className="sn-row px-3 py-2.5 text-sm text-ink/70">
              This one returns every year — that is what it is.
            </p>
          ) : (
            <>
              <select
                id="recur_cadence"
                value={cadence}
                onChange={(e) => {
                  setCadence(e.target.value);
                  setSaved(false);
                }}
                className={selectClass}
              >
                <option value="">Just this once</option>
                {repeatOptions.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
              <p className="text-[12px] text-ink/70">
                We bring it back on your year, quietly — we never create it for you.
              </p>
            </>
          )}
        </div>
      ) : null}

      {/* PR-G — BaZi birth-data opt-in. Renders ONLY when the flag is on AND the
          event is a Chinese wedding (gate computed server-side). Consent is the
          third gate: birth fields are written only when the box is ticked. The
          app never computes a clash/compatibility verdict — these details are
          for a real date specialist. */}
      {showBaziBirthData ? (
        <fieldset className="space-y-3 rounded-2xl border border-terracotta/25 bg-terracotta/[0.03] p-4">
          <legend className="px-1 text-[12px] uppercase tracking-[0.18em] text-terracotta">
            Birth details for your date reading (optional)
          </legend>
          <InfoTip labelAs="p" label="Many Tsinoy families settle the wedding day with a Four Pillars (BaZi) reading, which weighs each partner&apos;s birth date and time of birth." labelClassName="text-xs leading-relaxed text-ink/70" align="start">
            It&apos;s a blessing a Chinese-almanac or feng-shui specialist gives —
            we never calculate compatibility or a date &ldquo;score&rdquo; for you.
            Sharing these here is <strong>optional</strong>; we keep them only so
            you can hand them to a specialist. You can clear them anytime.
          </InfoTip>

          <label className="flex items-start gap-2.5 rounded-xl border border-ink/10 bg-paper px-3 py-2.5">
            <input
              type="checkbox"
              checked={baziConsent}
              onChange={(e) => {
                setBaziConsent(e.target.checked);
                setSaved(false);
              }}
              className="mt-0.5 h-4 w-4 shrink-0 rounded border-ink/30 text-mulberry focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
            />
            <span className="text-xs leading-relaxed text-ink/75">
              I consent to Setnayan storing our birth dates and times of birth for
              this purpose. (RA 10173 — sensitive personal data, kept only for the
              date reading and never shown on any public page.)
            </span>
          </label>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-ink/70">Partner A</span>
              <input
                type="date"
                value={partnerABirthDate}
                disabled={!baziConsent}
                onChange={(ev) => {
                  setPartnerABirthDate(ev.target.value);
                  setSaved(false);
                }}
                aria-label="Partner A birth date"
                className={`${selectClass} disabled:opacity-50`}
              />
              <input
                type="time"
                value={partnerABirthTime}
                disabled={!baziConsent}
                onChange={(ev) => {
                  setPartnerABirthTime(ev.target.value);
                  setSaved(false);
                }}
                aria-label="Partner A time of birth"
                className={`${selectClass} disabled:opacity-50`}
              />
            </div>
            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-ink/70">Partner B</span>
              <input
                type="date"
                value={partnerBBirthDate}
                disabled={!baziConsent}
                onChange={(ev) => {
                  setPartnerBBirthDate(ev.target.value);
                  setSaved(false);
                }}
                aria-label="Partner B birth date"
                className={`${selectClass} disabled:opacity-50`}
              />
              <input
                type="time"
                value={partnerBBirthTime}
                disabled={!baziConsent}
                onChange={(ev) => {
                  setPartnerBBirthTime(ev.target.value);
                  setSaved(false);
                }}
                aria-label="Partner B time of birth"
                className={`${selectClass} disabled:opacity-50`}
              />
            </div>
          </div>
          <p className="text-[12px] text-ink/70">
            Tick the box above to fill these in. Date and time of birth are both
            useful — share whatever you know.
          </p>
        </fieldset>
      ) : null}

      {error ? (
        <p className="rounded-xl border border-red-300 dark:border-[rgb(var(--color-danger)/0.4)] bg-red-50 dark:bg-[rgb(var(--color-danger)/0.14)] px-3 py-2 text-xs text-red-700 dark:text-[rgb(var(--color-danger))]">
          {error}
        </p>
      ) : null}

      <div className="flex items-center gap-3" aria-live="polite">
        {autoSave ? (
          pending ? <span className="text-xs text-ink/70">Saving…</span> : null
        ) : (
          <button
            type="submit"
            disabled={pending}
            className="ab ab-brand ab-main"
          >
            {pending ? 'Saving…' : 'Save basics'}
          </button>
        )}
        {saved && !pending ? (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-success-700">
            <Check aria-hidden className="h-4 w-4" strokeWidth={2} />
            Saved
          </span>
        ) : null}
      </div>
    </form>
  );
}
