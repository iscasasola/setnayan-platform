'use client';

import { shopInitials } from '@/lib/shop-initials';
import { manilaTodayISO } from '@/lib/event-board';
import { eventDateMinFor } from '@/lib/event-date-floor';
import { useEffect, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { Check, Lock, Pencil, AlertTriangle, X } from 'lucide-react';
import {
  setEventCeremonyType,
  updateVenueSetting,
  updateCeremonyVenueSetting,
  updateGuestCount,
  updateEventDate,
  previewPersonalizationConflicts,
} from '../../actions';
import { deleteVendor } from '../../vendors/actions';
import { CEREMONY_LABEL, VENUE_LABEL, titleCase } from '@/lib/personalized-menu';
import { ALLOWED_CEREMONY_VALUES, FAITH_LABELS } from '@/lib/faith-registry';
import {
  CEREMONY_VENUE_SETTINGS,
  CEREMONY_VENUE_SETTING_LABEL,
  CEREMONY_VENUE_SETTING_SHORT_LABEL,
  VENUE_SETTINGS,
  VENUE_SETTING_LABEL,
} from '@/lib/venue-settings';
import type { ConflictField, ConflictService } from '@/lib/personalization-conflicts';
import { ceremonyChoicesFor } from '@/lib/ceremony-choices';

import { InfoTip } from '@/app/_components/info-tip';
import { thrownWords } from '@/lib/thrown-words';
/**
 * GovernedFields — the four governed personalization fields on the
 * Personalization page, with the change-flow conflict warning.
 * CLAUDE.md 2026-06-02 directive 4 (scope: "All four fields now").
 *
 * ceremony · venue · guest-count · date all carry the booked-vendor
 * change-flow governance. Two states:
 *
 *   confirmedVendorCount > 0 → locked. The fields are read-only with a
 *     "contact support" note. Mirrors the existing setEventCeremonyType +
 *     updateEventDate vendor-confirmed gates (which still fire server-side
 *     as defence-in-depth).
 *
 *   confirmedVendorCount === 0 → editable. Each field has a Change button.
 *     On "Check & save" we ask the server which currently-picked services
 *     would conflict with the PROPOSED value; if any, we show those service
 *     cards (with a per-card Remove) and require an explicit "Apply anyway."
 *     If none, the change applies straight through.
 *
 * ceremony + date apply through their existing gated actions (the date
 * action throws on the vendor-lock gate; the ceremony action returns a
 * coded result). venue + guest-count apply through the new updateVenueSetting
 * / updateGuestCount actions (no hard gate — the conflict preview is the
 * soft warning, and these editors only render at confirmed === 0 anyway).
 */

/**
 * Every ceremony type the database accepts — DERIVED, never re-typed.
 *
 * 🔴 This was a hand-written list of EIGHT, while `events.ceremony_type` accepts
 * EIGHTEEN. A Born Again, Jewish, Aglipayan, LDS, SDA, JW, Hindu, Sikh, Buddhist
 * or Orthodox couple could not pick their own faith here.
 *
 * Worse than missing: a `<select>` whose `value` matches no `<option>` falls back
 * to the first one. So a couple whose ceremony was already set — in onboarding,
 * which DOES offer all of them — opened their own Details page and saw
 * "Choose a type…", as if their faith had never been set. Editing anything else
 * on the row and saving would have written a different faith over theirs.
 *
 * `ALLOWED_CEREMONY_VALUES` is the canonical keyspace (16 registry faiths +
 * civil + mixed) and its own docblock says it mirrors the CHECK constraint.
 * Deriving from it means a faith added to the registry appears here for free —
 * which is exactly what did not happen when jewish and born_again were added.
 */
const CEREMONY_OPTIONS: ReadonlyArray<{ value: string; label: string }> =
  ALLOWED_CEREMONY_VALUES.map((value) => ({
    value,
    label:
      value === 'mixed'
        ? 'Mixed / interfaith'
        : value === 'civil'
          ? 'Civil'
          : (FAITH_LABELS[value] ?? titleCase(value)),
  }));

// The Chinese tea ceremony rides as a SECONDARY overlay on a non-Chinese,
// non-mixed primary rite (the common Tsinoy "church wedding + tea ceremony"
// case — lib/chinese-wedding.ts). 'mixed' has its own dedicated secondary flow
// in onboarding, and a 'chinese' primary already covers the rite outright, so
// the overlay control only renders for the other primaries.
const CHINESE_SECONDARY_KEY = 'chinese';

// RECEPTION venue — where the guests dine. `civil_registrar` left this picker
// on 2026-09-03: it is a CEREMONY venue and now appears in the row below
// (migration 20271197508087 narrowed the CHECK to match, so offering it here
// would be a valid-looking form with a save the database refuses).
// DERIVED from the shared vocabulary (lib/venue-settings.ts), the same way the
// ceremony list below is — a hand-written copy is how `events_place` went
// missing here while the couple's onboarding offered it (owner 2026-09-23).
const VENUE_OPTIONS: ReadonlyArray<{ value: string; label: string }> = VENUE_SETTINGS.map(
  (value) => ({ value, label: VENUE_SETTING_LABEL[value] }),
);

// CEREMONY venue — where the couple marries. DERIVED from the shared
// vocabulary rather than re-typed, so a value added to the CHECK cannot become
// a legal value nobody can pick (the exact failure `CEREMONY_OPTIONS` above was
// rewritten to fix, when a hand-written list of eight faced a CHECK of
// eighteen).
const CEREMONY_VENUE_OPTIONS: ReadonlyArray<{ value: string; label: string }> =
  CEREMONY_VENUE_SETTINGS.map((value) => ({
    value,
    label: CEREMONY_VENUE_SETTING_LABEL[value],
  }));

type Props = {
  /** 💍 The founders' (is_internal) account — any date; everyone else from December 19, 2026 (lib/event-date-floor.ts). */
  dateExempt?: boolean;
  eventId: string;
  confirmedVendorCount: number;
  ceremony: string | null;
  secondaryCeremony: string | null;
  venue: string | null;
  ceremonyVenue: string | null;
  pax: number | null;
  dateDisplay: string | null;
  dateValue: string | null;
  /**
   * 🧩 DETAILS (Maker) — draw only these rows. Details › Date shows the date
   * row alone (owner 2026-09-29, "THE DATE FINDER LIVES IN STEP 2…"), through
   * this SAME governed save: the conflict preview, then `updateEventDate`.
   * Omitted = every row, exactly as the Personalization page draws them.
   */
  only?: readonly EditableField[];
  /** A row's label in the event's own words (Details passes "Birthday date"). */
  labels?: Partial<Record<EditableField, string>>;
  /**
   * A value chosen somewhere else on the same screen ("Use this date" in Find
   * your date) — opens its row with the value in it, ready to check and save.
   * `n` changes on every pick, so picking the same date twice re-opens it.
   */
  proposal?: { field: EditableField; value: string; n: number } | null;
  /** Inside Details: the date finder sits beside this row, so the row does not
   *  send the couple to another page for "more date options". */
  embedded?: boolean;
  /**
   * 🗓 THE MAKER'S OWN DATE SAVE: where given, the date row saves through this —
   * after the SAME booked-supplier preview — so the caller can show who a
   * clashing date belongs to. It calls the same live door (`updateEventDate`):
   * the date is never a draft (owner 2026-11-05, "it shouldn't rely on the
   * hub"). Resolves null when saved, else the reason. Omitted = this row calls
   * `updateEventDate` itself.
   */
  saveDate?: (value: string) => Promise<string | null>;
  /**
   * The live rites (`fetchActiveCeremonyTypes`) — the launch gate onboarding
   * honours. A coming-soon rite is not offered here either; null (the read
   * failed, or a caller that only draws the date row) offers every rite.
   */
  activeCeremonies?: readonly string[] | null;
  /** The first guest count of an event with a booked supplier: nothing changes for anyone, so no "Remove them now" over
   *  a booking — it is saved as typed. */
  firstCount?: boolean;
};

/**
 * The rows this card can open.
 *
 * `ceremony_venue` is NOT a `ConflictField` and that is deliberate, not an
 * omission. The four governed fields are governed because changing them can
 * invalidate a booked vendor — `previewPersonalizationConflicts` knows exactly
 * those four. Nothing in the marketplace matches a vendor on the ceremony
 * venue: migration 20260617000000 established the opposite rule outright, that
 * ceremony venues and officiants are filtered on `ceremony_type` and faith and
 * NEVER on a venue setting, after doing so emptied Card 03 for every couple
 * whose reception was not `heritage`.
 *
 * So this row reuses the same shell, the same footer and the same save path as
 * the other four, and skips only the conflict preview — which would otherwise
 * have to invent a conflict rule nobody has specified. The precedent for a
 * self-contained control on this card is the Chinese tea-ceremony overlay
 * below.
 */
type EditableField = ConflictField | 'ceremony_venue';

/** 📵 What a row says when its request never answered (no signal, a 5xx) — the row stays open with the value in it. */
const NOT_SAVED = 'That did not save. Please try again.';
const NOT_CHECKED = 'We could not check your booked suppliers just now. Please try again.';

/** Does this field run the booked-vendor conflict preview before saving? */
function hasConflictPreview(field: EditableField): field is ConflictField {
  return field !== 'ceremony_venue';
}

const FIELD_LABEL: Record<EditableField, string> = {
  ceremony: 'Wedding type',
  venue: 'Reception venue',
  ceremony_venue: 'Ceremony venue',
  pax: 'Guest count',
  date: 'Wedding date',
};

export function GovernedFields(props: Props) {
  const {
  eventId,
  dateExempt = false,
  confirmedVendorCount,
  ceremony,
  secondaryCeremony,
  venue,
  ceremonyVenue,
  pax,
  dateDisplay,
  dateValue,
  only,
  labels,
  proposal = null,
  embedded = false,
  saveDate,
  activeCeremonies = null,
  firstCount: savesAsTyped = false,
  } = props;
  // The launch gate (lib/ceremony-choices.ts): coming-soon rites are not offered.
  const offeredCeremonies = new Set<string>(
    ceremonyChoicesFor(
      CEREMONY_OPTIONS.map((o) => o.value),
      activeCeremonies,
      ceremony,
    ),
  );
  const shows = (f: EditableField) => !only || only.includes(f);
  const labelOf = (f: EditableField) => labels?.[f] ?? FIELD_LABEL[f];
  /* ✍ EMBEDDED (a step of the Maker's guided flow, owner 2026-10-05: no Save
     button in a step): the one row is open from the start and a pick is sent
     on its own — the booked-supplier check still runs first, and a clash still
     asks "Apply anyway". */
  const autoRow: EditableField | null = embedded && only?.length === 1 ? only[0]! : null;
  const [open, setOpen] = useState<EditableField | null>(autoRow);
  const [proposed, setProposed] = useState(autoRow === 'date' ? (dateValue ?? '') : '');
  const [phase, setPhase] = useState<'edit' | 'confirm'>('edit');
  const [conflicts, setConflicts] = useState<ConflictService[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [savedField, setSavedField] = useState<EditableField | null>(null);
  const [pending, startTransition] = useTransition();

  // Chinese tea-ceremony overlay (secondary_ceremony_type). Self-contained:
  // posts through the same setEventCeremonyType action (which now round-trips
  // secondary_ceremony_type), keeping the current primary unchanged.
  const hasChineseOverlay = secondaryCeremony === CHINESE_SECONDARY_KEY;
  const [overlayError, setOverlayError] = useState<string | null>(null);
  const [overlaySaved, setOverlaySaved] = useState(false);

  const locked = confirmedVendorCount > 0;
  const today = manilaTodayISO(); // 🕗 Manila's day — the UTC day is yesterday until 8 AM

  // The overlay only makes sense on a SET primary that is itself neither
  // 'chinese' (already a Chinese rite) nor 'mixed' (which has its own dedicated
  // secondary flow at create-time).
  const overlayEligible =
    !!ceremony && ceremony !== CHINESE_SECONDARY_KEY && ceremony !== 'mixed';

  function toggleChineseOverlay(next: boolean) {
    if (!ceremony) return;
    setOverlayError(null);
    setOverlaySaved(false);
    startTransition(async () => {
      const fd = new FormData();
      fd.set('event_id', eventId);
      // Keep the current primary; only the overlay changes.
      fd.set('ceremony_type', ceremony);
      fd.set('secondary_ceremony_type', next ? CHINESE_SECONDARY_KEY : '');
      /* 📵 A request that never answered is SAID in the row — thrown into this transition it replaced the whole page
         (and, in the Maker, the whole Maker) with the app's error screen. */
      let res: Awaited<ReturnType<typeof setEventCeremonyType>> | null;
      try {
        res = await setEventCeremonyType(fd);
      } catch {
        res = null;
      }
      if (!res?.ok) {
        setOverlayError(res?.message ?? NOT_SAVED);
        return;
      }
      setOverlaySaved(true);
      // ⚡ Every write on this row revalidates the event, so the action's answer already carries the redrawn page.
    });
  }

  function currentValueFor(field: EditableField): string {
    if (field === 'ceremony') return ceremony ?? '';
    if (field === 'venue') return venue ?? '';
    if (field === 'ceremony_venue') return ceremonyVenue ?? '';
    if (field === 'pax') return pax != null && pax > 0 ? String(pax) : '';
    return dateValue ?? '';
  }

  function startEdit(field: EditableField) {
    setOpen(field);
    setProposed(currentValueFor(field));
    setPhase('edit');
    setConflicts([]);
    setError(null);
    setSavedField(null);
  }

  function close(reset = false) {
    setOpen(autoRow);
    if (reset && autoRow) setProposed(currentValueFor(autoRow));
    setPhase('edit');
    setConflicts([]);
    setError(null);
  }

  /* A pick made elsewhere on the screen opens its row with that value in it —
     the couple still taps "Check & save", so the conflict preview runs. */
  useEffect(() => {
    if (!proposal) return;
    setOpen(proposal.field);
    setProposed(proposal.value);
    setPhase('edit');
    setConflicts([]);
    setError(null);
    setSavedField(null);
  }, [proposal]);

  /* 📵 Returns an error message, or null on success — and NEVER throws: a request that did not answer (no signal, a
     5xx) is a message like any other refusal. Every caller awaits this inside a transition, where a throw replaced
     the whole page (and, in the Maker, the whole Maker) with the app's error screen. */
  async function applyField(field: EditableField, value: string): Promise<string | null> {
    try {
      return await sendField(field, value);
    } catch {
      return NOT_SAVED;
    }
  }

  async function sendField(field: EditableField, value: string): Promise<string | null> {
    const fd = new FormData();
    fd.set('event_id', eventId);
    if (field === 'ceremony') {
      fd.set('ceremony_type', value);
      const res = await setEventCeremonyType(fd);
      return res.ok ? null : res.message;
    }
    if (field === 'venue') {
      fd.set('venue_setting', value);
      const res = await updateVenueSetting(fd);
      return res.ok ? null : res.message;
    }
    if (field === 'ceremony_venue') {
      // An empty string is a real submission here — the column is nullable and
      // the action stores '' as NULL, so a couple can go back to "Not set".
      fd.set('ceremony_venue_setting', value);
      const res = await updateCeremonyVenueSetting(fd);
      return res.ok ? null : res.message;
    }
    if (field === 'pax') {
      fd.set('estimated_pax', value);
      const res = await updateGuestCount(fd);
      return res.ok ? null : res.message;
    }
    // date — the Maker's own save, when it hands one in (it names a clashing supplier)…
    if (saveDate) return saveDate(value);
    // …else the event's one date door, which answers every refusal in words, beside the date.
    fd.set('event_date', value);
    fd.set('precision', 'day');
    const res = await updateEventDate(fd);
    return res.ok ? null : res.error;
  }

  function commit(field: EditableField, value: string) {
    startTransition(async () => {
      const msg = await applyField(field, value);
      if (msg) {
        setError(msg);
        return;
      }
      setSavedField(field);
      close();
    });
  }

  function checkAndSave() {
    if (!open) return;
    const field = open;
    const value = proposed.trim();
    setError(null);

    // Date needs a value; venue/ceremony need a value; pax may be blank? require it.
    // The CEREMONY venue is the exception: its column is nullable, so clearing
    // it is a legitimate save and not an empty form.
    if (value === '' && field !== 'ceremony_venue') {
      setError('Pick a value first.');
      return;
    }

    // No conflict engine behind the ceremony venue — see EditableField above.
    // Apply straight through rather than asking the preview about a field it
    // does not model, which would silently answer "no conflicts" for the wrong
    // reason.
    if (savesAsTyped || !hasConflictPreview(field)) {
      startTransition(async () => {
        const msg = await applyField(field, value);
        if (msg) {
          setError(msg);
          return;
        }
        setSavedField(field);
        close();
      });
      return;
    }

    startTransition(async () => {
      const fd = new FormData();
      fd.set('event_id', eventId);
      fd.set('field', field);
      fd.set('proposed_value', value);
      let res: Awaited<ReturnType<typeof previewPersonalizationConflicts>> | null;
      try {
        res = await previewPersonalizationConflicts(fd);
      } catch {
        res = null; // 📵 did not answer — said below, never thrown into the transition
      }
      if (!res) {
        setError(NOT_CHECKED);
        return;
      }
      if (!res.ok) {
        setError(res.message);
        return;
      }
      if (res.conflicts.length === 0) {
        // No conflicts — apply straight through.
        const msg = await applyField(field, value);
        if (msg) {
          setError(msg);
          return;
        }
        setSavedField(field);
        close();
        return;
      }
      setConflicts(res.conflicts);
      setPhase('confirm');
    });
  }

  /* ✍ Embedded: a changed value is checked and saved on its own, after a pause. */
  const autoSave = useRef(checkAndSave);
  autoSave.current = checkAndSave;
  useEffect(() => {
    if (!autoRow || open !== autoRow || phase !== 'edit') return;
    const value = proposed.trim();
    if (value === '' || value === currentValueFor(autoRow)) return;
    const t = window.setTimeout(() => autoSave.current(), 900);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the row's own value is read fresh each change
  }, [proposed, open, phase]);

  function removeConflict(vendorId: string) {
    if (!open) return;
    const field = open;
    const value = proposed.trim();
    startTransition(async () => {
      const fd = new FormData();
      fd.set('event_id', eventId);
      fd.set('vendor_id', vendorId);
      try {
        const refused = await deleteVendor(fd);
        if (refused) {
          setError(refused.message);
          return;
        }
      } catch (e) {
        setError(thrownWords(e, 'Could not remove that service'));
        return;
      }
      // Re-run the preview so the list reflects the removal.
      const pf = new FormData();
      pf.set('event_id', eventId);
      pf.set('field', field);
      pf.set('proposed_value', value);
      /* 📵 The service IS removed; a re-check that did not answer leaves the list as it was, and says so. */
      try {
        const res = await previewPersonalizationConflicts(pf);
        if (res.ok) setConflicts(res.conflicts);
      } catch {
        setError(NOT_CHECKED);
      }
      // (The page behind is already redrawn: `deleteVendor` revalidates, and its answer carries the render.)
    });
  }

  // ---- Locked state -------------------------------------------------------
  /* Details draws only its own rows, locked, in the event's own words — the
     note says what is locked and why, with no padlock (owner: no padlocks). */
  if (locked && only) {
    /* 👥 A guest count nobody gave is not "set, because a supplier is booked" (corporate walk, 31 Dec 2026): the first one
       is typed here, through the same check and save; from then on it is locked like the rest. */
    const firstCount = only.includes('pax') && !(pax != null && pax > 0);
    const held = firstCount ? only.filter((f) => f !== 'pax') : only;
    const names = held.map((f) => labelOf(f).toLowerCase());
    const heldNames = new Intl.ListFormat('en', { type: 'conjunction' }).format(names);
    return (
      <div className="space-y-2.5" data-governed-only={only.join(' ')}>
        {held.map((f) => (
          <LockedRow
            key={f}
            label={labelOf(f)}
            value={
              f === 'date'
                ? dateDisplay
                : f === 'ceremony'
                  ? ceremonyDisplay(ceremony)
                  : f === 'ceremony_venue'
                    ? ceremonyVenueDisplay(ceremonyVenue)
                    : f === 'venue'
                      ? venueDisplay(venue)
                      : pax != null && pax > 0
                        ? `${pax} guests`
                        : null
            }
          />
        ))}
        {/* The date moves through its own sheet on Suppliers (owner 1 Oct 2026); the other facts still go to support. */}
        {held.length === 0 ? null : held.length === 1 && held[0] === 'date' ? (
          <InfoTip labelAs="p" label="To move your date, open Suppliers and tap it" labelNode={<>To move it, open <Link href={`/dashboard/${eventId}/vendors`} className="font-medium text-terracotta underline-offset-2 hover:underline">Suppliers</Link> and tap your date</>} labelClassName="text-xs text-ink/70" align="start">
            A supplier is booked on it. One who can&rsquo;t do the new day is asked first.
          </InfoTip>
        ) : (
          <InfoTip labelAs="p" ariaLabel={`About your ${heldNames}`} label="Your set, because a supplier is booked on it. Contact support to change it" labelNode={<>Your {heldNames} {names.length === 1 ? 'is' : 'are'} set, because a supplier is booked on it.{' '} <Link href="/help" className="font-medium text-terracotta underline-offset-2 hover:underline"> Contact support </Link>{' '} to change it</>} labelClassName="text-xs text-ink/70" align="start">
            we’ll work it out with your booked suppliers.
          </InfoTip>
        )}
        {firstCount ? (
          <div data-first-guest-count="">
            <GovernedFields {...props} confirmedVendorCount={0} only={['pax']} proposal={null} embedded={false} firstCount />
            <p className="px-3.5 text-xs text-ink/70">A supplier is booked, so after you save it, a change goes through support.</p>
          </div>
        ) : null}
      </div>
    );
  }
  if (locked) {
    return (
      <div className="space-y-2.5">
        <div className="border-t border-ink/10 flex items-start gap-2 px-3.5 py-2.5">
          <Lock aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-ink/70" strokeWidth={1.75} />
          <InfoTip labelAs="p" label="You’ve booked suppliers, so your wedding type, venues, guest count, and date are fixed. Contact support to change any of them" labelNode={<>You’ve booked suppliers, so your wedding type, venues, guest count, and date are fixed.{' '} <Link href="/help" className="font-medium text-terracotta underline-offset-2 hover:underline"> Contact support </Link>{' '} to change any of them</>} labelClassName="text-xs text-ink/70" align="start">
            we’ll coordinate with your booked suppliers.
          </InfoTip>
        </div>
        <LockedRow label="Wedding type" value={ceremonyDisplay(ceremony)} />
        {secondaryCeremony ? (
          <p className="pl-1 text-xs text-ink/70">
            Also honoring a {ceremonyDisplay(secondaryCeremony).toLowerCase()}.
          </p>
        ) : null}
        <LockedRow label={FIELD_LABEL.ceremony_venue} value={ceremonyVenueDisplay(ceremonyVenue)} />
        <LockedRow label={FIELD_LABEL.venue} value={venueDisplay(venue)} />
        <LockedRow label="Guest count" value={pax != null && pax > 0 ? `${pax} guests` : null} />
        <LockedRow label="Wedding date" value={dateDisplay} />
      </div>
    );
  }

  // ---- Editable state -----------------------------------------------------
  return (
    <div className="space-y-2.5">
      {shows('ceremony') ? (
        <>
      <EditableRow
        field="ceremony"
        label={labelOf('ceremony')}
        value={ceremonyDisplay(ceremony)}
        open={open === 'ceremony'}
        saved={savedField === 'ceremony'}
        onEdit={() => startEdit('ceremony')}
      >
        <select
          value={proposed}
          onChange={(e) => setProposed(e.target.value)}
          className={SELECT_CLASS}
        >
          <option value="">Choose a type…</option>
          {CEREMONY_OPTIONS.filter((o) => offeredCeremonies.has(o.value)).map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </EditableRow>

      {/* Non-Chinese secondary overlays (rare) stay a read-only note. */}
      {secondaryCeremony && secondaryCeremony !== CHINESE_SECONDARY_KEY ? (
        <p className="pl-1 text-xs text-ink/70">
          Also honoring a {ceremonyDisplay(secondaryCeremony).toLowerCase()}.
        </p>
      ) : null}

      {/* Chinese tea-ceremony overlay — only where it makes sense (a set,
          non-Chinese, non-mixed primary). The common Tsinoy church-primary +
          Chinese tea ceremony case. */}
      {overlayEligible ? (
        <div className="border-t border-ink/10 px-3.5 py-2.5">
          <label className="flex items-start gap-2.5">
            <input
              type="checkbox"
              checked={hasChineseOverlay}
              disabled={pending}
              onChange={(e) => toggleChineseOverlay(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 rounded border-ink/30 text-mulberry focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta disabled:opacity-60"
            />
            <span className="text-sm text-ink/80">
              We’re also holding a Chinese tea ceremony
              <span className="mt-0.5 block text-xs text-ink/70">
                Adds the Chinese tradition layer — date guidance, seating, and a
                tea-ceremony guide — alongside your{' '}
                {ceremonyDisplay(ceremony).toLowerCase()}.
              </span>
              {overlaySaved ? (
                <span className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-success-700">
                  <Check aria-hidden className="h-3.5 w-3.5" strokeWidth={2} />
                  Saved
                </span>
              ) : null}
            </span>
          </label>
          {overlayError ? (
            <div className="mt-2">
              <ErrorNote message={overlayError} />
            </div>
          ) : null}
        </div>
      ) : null}

        </>
      ) : null}

      {/* CEREMONY venue — where they marry. Sits directly above the reception
          venue, in the order the day happens, so the two are read as a pair.
          Until 2026-09-03 there was only one venue row and nothing said which
          of the two it meant. */}
      {shows('ceremony_venue') ? (
      <EditableRow
        field="ceremony_venue"
        label={labelOf('ceremony_venue')}
        value={ceremonyVenueDisplay(ceremonyVenue)}
        open={open === 'ceremony_venue'}
        saved={savedField === 'ceremony_venue'}
        onEdit={() => startEdit('ceremony_venue')}
      >
        <select
          value={proposed}
          onChange={(e) => setProposed(e.target.value)}
          className={SELECT_CLASS}
        >
          {/* Unlike the rows above, the blank option SAVES — the column is
              nullable, so "haven't decided" is a state, not a missing answer. */}
          <option value="">Haven’t decided yet</option>
          {CEREMONY_VENUE_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <p className="text-[12px] text-ink/70">
          Where you’ll marry. Your reception venue is set separately below.
        </p>
      </EditableRow>
      ) : null}

      {shows('venue') ? (
      <EditableRow
        field="venue"
        label={labelOf('venue')}
        value={venueDisplay(venue)}
        open={open === 'venue'}
        saved={savedField === 'venue'}
        onEdit={() => startEdit('venue')}
      >
        <select
          value={proposed}
          onChange={(e) => setProposed(e.target.value)}
          className={SELECT_CLASS}
        >
          <option value="">Choose a setting…</option>
          {VENUE_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <p className="text-[12px] text-ink/70">
          Where your guests will eat and celebrate.
        </p>
      </EditableRow>
      ) : null}

      {shows('pax') ? (
      <EditableRow
        field="pax"
        label={labelOf('pax')}
        value={pax != null && pax > 0 ? `${pax} guests` : null}
        open={open === 'pax'}
        saved={savedField === 'pax'}
        onEdit={() => startEdit('pax')}
      >
        <input
          type="number"
          inputMode="numeric"
          min={1}
          max={100000}
          value={proposed}
          onChange={(e) => setProposed(e.target.value)}
          className={SELECT_CLASS}
        />
      </EditableRow>
      ) : null}

      {shows('date') ? (
      <EditableRow
        field="date"
        label={labelOf('date')}
        value={dateDisplay}
        open={open === 'date'}
        saved={savedField === 'date'}
        onEdit={() => startEdit('date')}
      >
        <input
          type="date"
          min={eventDateMinFor(today, dateExempt)}
          value={proposed}
          onChange={(e) => setProposed(e.target.value)}
          className={SELECT_CLASS}
        />
        {embedded ? null : (
        <p className="text-[12px] text-ink/70">
          Need a flexible window or year/month only?{' '}
          <Link
            href={`/dashboard/${eventId}/date-selection`}
            className="font-medium text-terracotta underline-offset-2 hover:underline"
          >
            More date options
          </Link>
          .
        </p>
        )}
      </EditableRow>
      ) : null}

      {/* Shared editor footer — appears under whichever row is open. */}
      {open && (!autoRow || phase === 'confirm' || error) ? (
        <div className="border-t border-ink/10 space-y-3 p-3.5">
          {phase === 'confirm' ? (
            <div className="space-y-2.5">
              <div className="flex items-start gap-2">
                <AlertTriangle
                  aria-hidden
                  className="mt-0.5 h-4 w-4 shrink-0 text-warn-600"
                  strokeWidth={2}
                />
                <p className="text-sm text-ink/80">
                  {conflicts.length === 0 ? (
                    <>All clear — no services conflict anymore. You can apply your change.</>
                  ) : (
                    <>
                      Changing your {labelOf(open).toLowerCase()} affects{' '}
                      <strong className="font-semibold">
                        {conflicts.length} service{conflicts.length === 1 ? '' : 's'}
                      </strong>{' '}
                      you’ve picked. Remove them now, or apply anyway and sort them out later.
                    </>
                  )}
                </p>
              </div>

              <div className="space-y-2">
                {conflicts.map((c) => (
                  <div
                    key={c.vendor_id}
                    className="flex items-center gap-3 rounded-xl border border-warn-300/60 bg-warn-50/60 p-2.5"
                  >
                    <span
                      aria-hidden
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-warn-100 text-xs font-semibold text-warn-800"
                    >
                      {initials(c.vendor_name)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-ink">{c.vendor_name}</p>
                      <p className="text-[12px] uppercase tracking-wide text-ink/70">
                        {titleCase(c.category)}
                        {c.raw_status ? ` · ${titleCase(c.raw_status)}` : ''}
                      </p>
                      <p className="mt-0.5 text-xs text-warn-800">{c.reason}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeConflict(c.vendor_id)}
                      disabled={pending}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-ink/15 bg-cream px-2.5 py-1.5 text-xs font-medium text-ink/70 transition-colors hover:border-red-300 dark:hover:border-[rgb(var(--color-danger)/0.4)] hover:text-red-700 dark:hover:text-[rgb(var(--color-danger))] disabled:opacity-60"
                    >
                      <X aria-hidden className="h-3.5 w-3.5" strokeWidth={2} />
                      Remove
                    </button>
                  </div>
                ))}
              </div>

              {error ? <ErrorNote message={error} /> : null}

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => commit(open, proposed.trim())}
                  disabled={pending}
                  className="inline-flex items-center justify-center rounded-xl bg-mulberry px-4 py-2 text-sm font-medium text-cream transition-opacity hover:opacity-90 disabled:opacity-60"
                >
                  {pending ? 'Saving…' : conflicts.length === 0 ? 'Apply change' : 'Apply anyway'}
                </button>
                <button
                  type="button"
                  onClick={() => close(true)}
                  disabled={pending}
                  className="inline-flex items-center justify-center rounded-xl border border-ink/15 px-4 py-2 text-sm font-medium text-ink/70 transition-colors hover:bg-cream disabled:opacity-60"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              {/* The field-specific input renders inside the open EditableRow
                  above; this footer holds the actions for both phases. */}
              {error ? <ErrorNote message={error} /> : null}
              {/* ✍ Embedded: no Save — the pick is sent on its own. */}
              {autoRow ? null : (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={checkAndSave}
                  disabled={pending}
                  className="ab ab-brand ab-main"
                >
                  {/* "Check & save" names the booked-vendor conflict check. The
                      ceremony venue does not run one, so it must not claim to —
                      a button that says it checked something it never looked at
                      is the same lie as a green test that asserts nothing. */}
                  {pending
                    ? !savesAsTyped && hasConflictPreview(open)
                      ? 'Checking…'
                      : 'Saving…'
                    : !savesAsTyped && hasConflictPreview(open)
                      ? 'Check & save'
                      : 'Save'}
                </button>
                <button
                  type="button"
                  onClick={() => close(true)}
                  disabled={pending}
                  className="inline-flex items-center justify-center rounded-xl border border-ink/15 px-4 py-2 text-sm font-medium text-ink/70 transition-colors hover:bg-cream disabled:opacity-60"
                >
                  Cancel
                </button>
              </div>
              )}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------

const SELECT_CLASS =
  'w-full rounded-xl border border-ink/15 bg-paper px-3 py-2.5 text-sm text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta';

function EditableRow({
  field,
  label,
  value,
  open,
  saved,
  onEdit,
  children,
}: {
  field: EditableField;
  label: string;
  value: string | null;
  open: boolean;
  saved: boolean;
  onEdit: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="border-t border-ink/10 px-3.5 py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm text-ink/80">
          {label}
          <span className="ml-1.5 text-ink/70">· {value ?? 'Not set'}</span>
          {saved ? (
            <span className="ml-2 inline-flex items-center gap-1 text-xs font-medium text-success-700">
              <Check aria-hidden className="h-3.5 w-3.5" strokeWidth={2} />
              Saved
            </span>
          ) : null}
        </span>
        {!open ? (
          <button
            type="button"
            data-field={field}
            onClick={onEdit}
            className="inline-flex items-center gap-1.5 rounded-lg border border-ink/15 px-2.5 py-1.5 text-xs font-medium text-ink/70 transition-colors hover:bg-cream"
          >
            <Pencil aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
            Change
          </button>
        ) : null}
      </div>
      {open ? <div className="mt-2.5 space-y-1.5">{children}</div> : null}
    </div>
  );
}

function LockedRow({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="border-t border-ink/10 flex items-center justify-between gap-4 px-3.5 py-2.5">
      <span className="text-sm text-ink/70">{label}</span>
      <span className="text-right text-sm font-medium text-ink/85">
        {value ?? <span className="font-normal text-ink/70">Not set</span>}
      </span>
    </div>
  );
}

function ErrorNote({ message }: { message: string }) {
  return (
    <p className="rounded-xl border border-red-300 dark:border-[rgb(var(--color-danger)/0.4)] bg-red-50 dark:bg-[rgb(var(--color-danger)/0.14)] px-3 py-2 text-xs text-red-700 dark:text-[rgb(var(--color-danger))]">
      {message}
    </p>
  );
}

function ceremonyDisplay(value: string | null): string {
  if (!value) return 'Not set';
  return CEREMONY_LABEL[value] ?? `${titleCase(value)} ceremony`;
}

function venueDisplay(value: string | null): string | null {
  if (!value) return null;
  return VENUE_LABEL[value] ?? titleCase(value);
}

/** The ceremony venue's short label, or null so the row prints "Not set" —
 *  which, unlike on the reception row, is a state the column can really hold. */
function ceremonyVenueDisplay(value: string | null): string | null {
  if (!value) return null;
  return CEREMONY_VENUE_SETTING_SHORT_LABEL[
    value as keyof typeof CEREMONY_VENUE_SETTING_SHORT_LABEL
  ] ?? titleCase(value);
}

function initials(name: string): string {
  return shopInitials(name, 2, '?');
}
