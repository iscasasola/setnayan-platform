'use client';

import { Suspense, useContext, useEffect, useRef, useState, useTransition, type ReactNode } from 'react';
import { MapPin, Plus } from 'lucide-react';
import { sanitizeName } from '@/lib/match-criteria';
import { makerSave, requestMakerRefresh } from '@/lib/maker-refresh';
import type { ScheduleMatrix } from '@/lib/schedule-matrix';
import { hubDraftAction } from '../../website/hub-draft-actions';
import { updateEventDate } from '../../actions';
import { savedDateNote } from '@/lib/suppliers-fact-sheets';
import { AddressPinField } from '../../_components/address-pin-field';
import type { LatLng } from '@/app/vendor-dashboard/_components/branch-pin-map';
import { CityPick, nearestCity } from './details-city-pick';
import { GovernedFields } from '../../details/_components/governed-fields';
import { FindDateCandidates, FindDatePicked, useDateState } from './details-date-finder';
import { ActionButton } from '@/components/action-button';
import { ChosenRow, FormRows, TypedRow } from '@/app/_components/form-row';
import { PickMenu, type PickOption } from '../../website/editor/_components/pick-menu';
import { PickSheetContext, pickOpensAsSheet } from '../../website/editor/_components/pick-menu-place';
import { SP_ROWS_ROW } from '@/lib/maker-stage-room';
import { FileUpload } from '@/app/_components/file-upload';
import type { VenueChoice, VenuePinSource, VenueSlotKey } from '@/lib/event-venues';
import { bookedPlaceLine, shopPinLine, venuePinDoor } from '@/lib/venue-pin-door';
import { ManualVenuePin, ShopPinNote } from '../../_components/venue-pin-part';
import { useStudioActions } from './studio-actions-context';
import { sceneBackgroundPathPrefix } from '@/lib/scene-media-choices';
import { parishDrawingFor, type ParishDrawing } from '@/lib/parish-drawings';
import { makerProMark, makerProUsable, paidMarkLabel } from '@/lib/paid-mark';
import {
  PICTURE_DRAWING,
  PICTURE_NONE,
  PICTURE_UPLOAD,
  pickVenuePicture,
  uploadedVenuePicture,
  venueDrawingShown,
  venuePictureOptions,
} from '@/lib/venue-picture-choice';
import { NAME_STYLE_CHOICES, type NameStyle } from '@/lib/name-style';
import { PARENT_NAME_MAX_LENGTH, PARENT_NAMES_KEY, PARENT_NAMES_MAX, parentNameBoxes, storedParentNames, storedParentNamesOf, type ParentNames, type ParentNamesAs } from '@/lib/parent-names';
import { nameStyleDraftPatch } from '@/lib/name-style-save';
import { MERGE_BASE_FIELD } from '@/lib/merge-base-field';
import { splitStoredName } from '@/lib/details-your-event';
import { TWO_SCREENS_NOTE } from '@/lib/merge-from-base';
import { noteWithWhatWas } from '@/lib/parent-names-merge';
import { peopleNow, placesToSend, sentFromBase, type FromElsewhere, type SentFromBase } from '@/lib/sent-from-base';
import { coupleNameColumns, nameOrderOf, storedPersonName } from '@/lib/typed-names';
import type { DateClash } from '@/lib/date-fits-booked';
import { DateClashNote } from './details-date-clash';
import { TIME_TBA } from '@/lib/time-tba';

/**
 * DETAILS › YOUR EVENT — the editors (Details part 2a; owner 2026-09-28,
 * DECISION_LOG "DETAILS IS THE ONE FILL-IN AREA…" + "OPTION B…").
 *
 * 🔑 +0 WRITERS. Every field here saves through a door that already exists —
 * the same columns, the same checks (owner: "NO 'GO EDIT IT OVER THERE' LINKS
 * — EDIT IT WHERE YOU ARE"; one source, two doors):
 *
 *   · Names  → the Event Hub DRAFT (`hubDraftAction`, owner 2026-10-01 "wait
 *     for apply": names typed in the Maker are a draft until Apply, like every
 *     Maker edit) — `bride_name` / `groom_name` and the page's names, composed
 *     by `coupleNameColumns`, the rule the Personalization page's writer
 *     (`updateEventMatchCriteria`) writes live. Nothing else is posted, so
 *     region, feel and birth data are never near it. Where the BaZi
 *     birth-data section is live the page still mounts the shipped form whole
 *     (`maker-details.tsx`).
 *   · Date   → `GovernedFields` (only its date row): the booked-supplier
 *     conflict preview, then THE EVENT, at once — the event's one date door
 *     (`updateEventDate`: the floor, the clash refusal at the pick, the booked
 *     suppliers' clearance). Owner 2026-11-05, verbatim *"it shouldn't rely on
 *     the hub."* — the date is a fact of the event, never a draft, so Home,
 *     the suppliers and the published Event Hub read it with no Apply.
 *     "Help me choose" is the shipped Find your date, opened in place; "Use
 *     <day>" saves that day. A month saves the same way.
 *   · Venues → the DRAFT too (owner 2026-10-04, design "venues get a pin and
 *     a picked city"): the typed venue names, street addresses and map pins
 *     the Event Hub, the prints and the Save-the-Date read
 *     (`HUB_DRAFT_VENUE_COLUMNS`; `lib/event-venues.ts`), the one City or area
 *     (a closed pick), and each card's source and photo
 *     (`widgets.venue_map.venue`). A BOOKED venue comes from its booking and
 *     is shown, not retyped — unless the couple picks "Enter your own".
 *   · Ceremony time → the DRAFT (`ceremony_time`): at Apply it creates or
 *     moves the Schedule's Ceremony block — the one the invitation prints.
 *
 * Everything here but the date waits for Apply (guests, Home and suppliers
 * read the live row until then). Opening an item never writes.
 */

/**
 * ✍ NO SAVE BUTTON IN A STEP (owner, live iPhone test 2026-10-05 — "why are
 * there so many inconsistencies"; INTERACTION_RULES §8): every field here is
 * drafted AS IT IS TYPED, a short pause after the last change (`AutoDraft`),
 * shown on the page at once, and guests see it at Apply. The ✓ Apply count
 * rising is the "saved".
 */
const AUTO_DRAFT_MS = 900;

/** 🗓 The date's save brings its own render (`updateEventDate` revalidates) — `makerSave` is asked for no second one. */
const NO_SECOND_RENDER = () => {};

/**
 * ✍ A typed name (never the date) → the Event Hub DRAFT, through the one draft door
 * (`hubDraftAction` intent=save — the same door `who-can-reply-ask.tsx` and
 * every Maker pick use). The Maker then draws once with the draft laid on.
 * Resolves null when saved, else the reason in words.
 */
async function draftFacts(
  eventId: string,
  events: Record<string, unknown>,
  /** 👥 A fact made of several boxes: what this screen last knew them to be (`lib/sent-from-base.ts`). */
  from?: SentFromBase,
  onElsewhere?: (e: FromElsewhere | null) => void,
): Promise<string | null> {
  const fd = new FormData();
  fd.set('intent', 'save');
  fd.set('patch', JSON.stringify({ events }));
  if (from) fd.set(MERGE_BASE_FIELD, JSON.stringify({ events: from.base(events) }));
  const r = await makerSave(() => hubDraftAction(eventId, fd), requestMakerRefresh);
  if (r.ok && from) {
    const stands = r.elsewhere ? { events: r.elsewhere.merged.events ?? {}, note: r.elsewhere.note } : null;
    from.landed(events, stands?.events);
    onElsewhere?.(stands);
  }
  return r.ok ? null : r.error || 'That did not save. Nothing changed — please try again.';
}

// ── NAMES ─────────────────────────────────────────────────────────────────────

export type PersonName = { first: string; last: string };

export function NamesEditor({
  eventId,
  people,
  initial,
  storedName,
  onNames,
}: {
  eventId: string;
  /** The two people's words from the event type (`peopleLabels`). */
  people: readonly [string, string];
  initial: readonly [PersonName, PersonName];
  /** 🔀 The event's name as stored — its order is kept by every save (`nameOrderOf`; changed only by Name order ▾). */
  storedName?: string | null;
  /** 🏷 The names as typed — Studio › Info's "Event name" row composes its line from them (no write). */
  onNames?: (a: PersonName, b: PersonName) => void;
}) {
  const [a, setNameA] = useState<PersonName>(initial[0]);
  const [b, setNameB] = useState<PersonName>(initial[1]);
  /* 🏷 Told as typed, from the change itself — never an effect (opening the editor writes and tells nothing). */
  const setA = (n: PersonName) => {
    setNameA(n);
    onNames?.(n, b);
  };
  const setB = (n: PersonName) => {
    setNameB(n);
    onNames?.(a, n);
  };
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  /* 🔀 The order the stored name keeps, read once from what was read (owner 2026-10-21). */
  const [order, setOrder] = useState(() => nameOrderOf(storedName, initial[0].first, initial[1].first));
  /* 👥 The other host may rename the other person meanwhile: the save says what it started from, and what stands is shown. */
  const [from] = useState(() => sentFromBase({ ...coupleNameColumns(initial[0], initial[1], order), ...(storedName ? { display_name: storedName } : {}) }));
  const [elsewhere, setElsewhere] = useState<string | null>(null);
  const shown = useRef<readonly [PersonName, PersonName]>([a, b]);
  shown.current = [a, b];

  const save = () => {
    setError(null);
    // The Personalization writer's own composition, in the event's order; an all-blank form leaves the page's names alone.
    const events = coupleNameColumns(a, b, order);
    if (from.same(events)) return;
    start(async () => {
      try {
        const refused = await draftFacts(eventId, events, from, (e) => {
          setElsewhere(e?.note ?? null);
          if (!e) return;
          const [na, nb] = peopleNow(shown.current, events, e.events, storedPersonName, splitStoredName);
          setNameA(na);
          setNameB(nb);
          onNames?.(na, nb);
          if (typeof e.events.display_name === 'string') setOrder(nameOrderOf(e.events.display_name, na.first, nb.first));
        });
        if (refused) setError(refused);
      } catch {
        setError('That did not save. Nothing changed — please try again.');
      }
    });
  };

  const row = (label: string, v: PersonName, set: (n: PersonName) => void) => (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="mb-1 text-xs font-medium text-ink/70">{label}</legend>
      <div className="grid grid-cols-2 gap-2">
        <input
          value={v.first}
          onChange={(e) => {
            set({ ...v, first: sanitizeName(e.target.value) });
          }}
          maxLength={80}
          autoCapitalize="words"
          placeholder="First name"
          aria-label={`${label} — first name`}
          className="min-h-11 rounded-md border border-ink/15 bg-raised px-3 text-[16px] text-ink"
        />
        <input
          value={v.last}
          onChange={(e) => {
            set({ ...v, last: sanitizeName(e.target.value) });
          }}
          maxLength={80}
          autoCapitalize="words"
          placeholder="Last name"
          aria-label={`${label} — last name`}
          className="min-h-11 rounded-md border border-ink/15 bg-raised px-3 text-[16px] text-ink"
        />
      </div>
    </fieldset>
  );

  return (
    <section data-details-names="" className="flex flex-col gap-3">
      {row(people[0], a, setA)}
      {row(people[1], b, setB)}
      {elsewhere ? (
        <p role="status" className="text-xs text-ink/65">
          {elsewhere}
        </p>
      ) : null}
      <AutoDraft watch={JSON.stringify([a, b])} pending={pending} error={error} onSave={save} />
    </section>
  );
}

/**
 * 🔤 NAME STYLE ▾ — how every FORMAL surface prints a guest's name (owner
 * 2026-09-30, DECISION_LOG "THE COUPLE PICKS A NAME STYLE"): Full "Mr. Manuel
 * Cortez Casasola" (the default) · Middle initial "Mr. Manuel C. Casasola" ·
 * Surname first "Mr. Casasola, Manuel C.". ONE event-wide PickMenu (a set of
 * choices is a dropdown), under the Names, in place.
 *
 * ✍ A PICK WAITS FOR APPLY (owner 2026-10-01, "in event hub maker will only
 * take effect when pressed apply"): shown AT ONCE here, held in the Event Hub
 * DRAFT (`draftFacts` → `events.print_details` as `{ name_style }` only), and
 * written to the prints' one setting (`print_details.name_style`) when the
 * couple presses Apply. The latest pick is held in a ref so two quick picks
 * never save out of order, and a failure puts back only the latest. Then the
 * Maker's pictures redraw — the invitation and the ticket beside it are drawn
 * in the style.
 */
export function NameStylePicker({ eventId, saved }: { eventId: string; saved: NameStyle }) {
  const [shown, setShown] = useState<NameStyle>(saved);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const latest = useRef<NameStyle>(saved);
  const stored = useRef<NameStyle>(saved);

  const pick = (key: string) => {
    const style = NAME_STYLE_CHOICES.find((c) => c.key === key)?.key;
    if (!style || style === latest.current) return;
    latest.current = style;
    setShown(style);
    setError(null);
    start(async () => {
      let refused: string | null;
      try {
        refused = await draftFacts(eventId, nameStyleDraftPatch(style).events ?? {});
      } catch {
        refused = 'That did not save. Nothing changed — please try again.';
      }
      if (refused === null) {
        stored.current = style;
        return;
      }
      if (latest.current === style) {
        latest.current = stored.current;
        setShown(stored.current);
        setError('That name style did not save — please try again.');
      }
    });
  };

  /* No line under it (owner 2026-10-05: no captions under controls) — the
     style shows on the cards above the sheet the moment it is picked. */
  return (
    <section data-name-style={shown} aria-busy={pending || undefined} className="flex flex-col gap-1.5 border-t border-ink/10 pt-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="text-[13px] font-semibold text-ink">Name style</span>
        <PickMenu
          label="Name style"
          value={shown}
          options={NAME_STYLE_CHOICES.map((c): PickOption => ({ key: c.key, label: c.label }))}
          onPick={pick}
          dataAttr="data-name-style-pick"
        />
      </div>
      {error ? (
        <p role="alert" className="text-[12.5px] text-terracotta-700">
          {error}
        </p>
      ) : null}
    </section>
  );
}

/**
 * ONE NAME — a single-person event's (a birthday, a debut, a wake): the
 * event's own `display_name`, which the hero, every print and every pass read
 * (owner 2026-09-29, "yes to all 4", item 3). Drafted like the two names
 * (owner 2026-10-01, "wait for apply") — `display_name` and nothing else, the
 * one column `updateEventMatchCriteria`'s `celebrant_name` door writes live.
 */
export function OneNameEditor({ eventId, initial }: { eventId: string; initial: string }) {
  const [name, setName] = useState(initial);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const save = () => {
    setError(null);
    const typed = name.replace(/\s+/g, ' ').trim();
    // An emptied box is a name being retyped — nothing is sent until there is one.
    if (!typed) return;
    start(async () => {
      try {
        const refused = await draftFacts(eventId, { display_name: typed });
        if (refused) setError(refused);
      } catch {
        setError('That did not save. Nothing changed — please try again.');
      }
    });
  };
  return (
    <section data-details-one-name="" className="flex flex-col gap-3">
      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-medium text-ink/70">Name</span>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={80}
          autoCapitalize="words"
          aria-label="Name, as guests read it"
          /* 🔗 The Event Name the page types into too (`lib/maker-parts.ts` `info:display_name`) — one value. */
          data-same-field="display_name"
          className="min-h-11 rounded-md border border-ink/15 bg-raised px-3 text-[16px] text-ink"
        />
      </label>
      <AutoDraft watch={name} pending={pending} error={error} onSave={save} />
    </section>
  );
}

/**
 * 👪 PARENTS — the names on a christening's invitation (owner 2 Jan 2027). Optional and typed: no guest, no host, no access.
 * One choice for the whole part, Parents or Guardians. A DRAFT like the Name above it; emptied boxes take the part off.
 */
export function ParentNamesEditor({ eventId, saved }: { eventId: string; saved: ParentNames | null }) {
  const [as, setAs] = useState<ParentNamesAs>(saved?.as ?? 'parents');
  const [names, setNames] = useState<string[]>(() => Array.from({ length: Math.max(2, saved?.names.length ?? 0) }, (_, i) => saved?.names[i] ?? ''));
  /* 👥 The other host may type here meanwhile: a save says what it started from, and the boxes show what stands. */
  const [from] = useState(() => sentFromBase({ print_details: { [PARENT_NAMES_KEY]: saved } }));
  const [elsewhere, setElsewhere] = useState<string | null>(null);
  const shown = useRef(names);
  const sends = useRef(0);
  /* The box being typed in, when another host's name arrived in it: what it held, and what stands there now. */
  const under = useRef<{ i: number; was: string; now: string } | null>(null);
  const [again, setAgain] = useState({ i: -1, n: 0 });
  const show = (next: string[]) => {
    shown.current = next;
    setNames(next);
  };
  const keep = async (nextAs: ParentNamesAs, nextNames: string[], over: string[] = []) => {
    setAs(nextAs);
    show(nextNames);
    const mine = (sends.current += 1);
    const events = { print_details: { [PARENT_NAMES_KEY]: storedParentNames({ as: nextAs, names: nextNames }) } };
    const refused = await draftFacts(eventId, events, from, (e) => {
      // A later save from here is on its way: its own answer says what stands.
      if (mine !== sends.current) return;
      setElsewhere(e?.note ?? (over.length > 0 ? noteWithWhatWas(TWO_SCREENS_NOTE, over) : null));
      if (!e) return;
      const stands = storedParentNamesOf(e.events.print_details);
      setAs(stands?.as ?? 'parents');
      const open = document.querySelector('[data-form-rows="parent-names"] [data-form-row-editing]')?.getAttribute('data-form-row');
      const typing = open ? Number(open.replace('parent-name-', '')) - 1 : null;
      const before = shown.current;
      const next = parentNameBoxes(before, stands?.names ?? [], typing);
      if (typing !== null && next[typing] !== before[typing]) under.current = { i: typing, was: before[typing] ?? '', now: next[typing] ?? '' };
      show(next);
    });
    return refused ? ({ ok: false, error: refused } as const) : undefined;
  };
  const keepName = (i: number, next: string) => {
    const u = under.current?.i === i ? under.current : null;
    if (u) under.current = null;
    // Opened and left as it was: the other host's name stays, and the box shows it.
    if (u && next === u.was) return setAgain((a) => ({ i, n: a.n + 1 }));
    return keep(as, shown.current.map((n, j) => (j === i ? next : n)), u?.now ? [u.now] : []);
  };
  const [pickProblem, setPickProblem] = useState<string | null>(null);
  const one = as === 'guardians' ? 'Guardian' : 'Parent';
  return (
    <FormRows data="parent-names" attrs={{ 'data-parent-names': as }}>
      <ChosenRow
        name="On the invitation"
        value={as}
        buttonText={as === 'guardians' ? 'Guardians' : 'Parents'}
        dataAttr="data-parent-names-as"
        options={[
          { key: 'parents', label: 'Parents' },
          { key: 'guardians', label: 'Guardians' },
        ]}
        onPick={async (key) => {
          const before = as;
          setPickProblem(null);
          const r = await keep(key === 'guardians' ? 'guardians' : 'parents', names).catch(() => ({ ok: false, error: 'That did not save. Nothing changed — please try again.' }) as const);
          if (!r) return;
          setAs(before);
          setPickProblem(r.error);
        }}
      />
      {pickProblem ? (
        <p role="alert" className="text-sn-sm text-danger-800">
          {pickProblem}
        </p>
      ) : null}
      {names.map((name, i) => (
        <TypedRow
          key={again.i === i ? `${i}-${again.n}` : i}
          data={`parent-name-${i + 1}`}
          name={`${one} ${i + 1}`}
          value={name}
          empty="Add a name"
          placeholder="Full name (optional)"
          maxLength={PARENT_NAME_MAX_LENGTH}
          autoCapitalize="words"
          onType={(t) => {
            if (under.current?.i === i && t === under.current.now) under.current = null;
          }}
          onKeep={(next) => keepName(i, next)}
        />
      ))}
      {names.length < PARENT_NAMES_MAX ? (
        <ActionButton type="button" tone="neutral" icon={Plus} label="Add another name" onClick={() => show([...names, ''])} className="self-start" />
      ) : null}
      {elsewhere ? (
        <p role="status" className="text-sn-sm text-ink/65">
          {elsewhere}
        </p>
      ) : null}
    </FormRows>
  );
}

// ── DATE ──────────────────────────────────────────────────────────────────────

type GovernedDate = {
  confirmedVendorCount: number;
  dateDisplay: string | null;
  dateValue: string | null;
  /** The date row's label in the event's words ("Wedding date", "Birthday date"). */
  label: string;
};

export function DateEditor({
  eventId,
  governed,
  matrix,
  nudge = null,
  helpFirst = false,
  ceremonyTime = null,
  ceremonyTba = false,
  ceremonyLabel = 'Ceremony time',
}: {
  eventId: string;
  governed: GovernedDate;
  /** 🕒 The ceremony-time box's words for this event type — null = no box (`ceremonyTimeLabel`, lib/ceremony-time-label.ts). */
  ceremonyLabel?: string | null;
  /** 🕒 The Ceremony block's start, `HH:MM` on the venue's wall clock — as drafted, else live (null = none yet). */
  ceremonyTime?: string | null;
  /** ⏰ The live ceremony's time is TBA — the box says "Time TBA" and stays empty. */
  ceremonyTba?: boolean;
  /** Open on "Help me choose" — where the old /find-date lands. */
  helpFirst?: boolean;
  /** The shipped Find your date's matrix, still loading — read only when "Help me choose" opens. */
  matrix: Promise<ScheduleMatrix | null>;
  /** The Chinese-tradition note date-selection shows (null when it does not apply). */
  nudge?: ReactNode;
}) {
  // Shared with the middle (`DateBody`): "Help me choose" puts the candidate days there.
  const [{ mode }, setDate] = useDateState(helpFirst);
  const setMode = (m: 'have' | 'help') => setDate({ mode: m });
  const [proposal, setProposal] = useState<{ field: 'date'; value: string; n: number } | null>(null);
  const [monthError, setMonthError] = useState<string | null>(null);
  /* 🗓 A day or month a BOOKED supplier cannot do is refused at the pick — it
     is never saved — and the supplier is named with one way to ask them (owner
     2026-10-01). `note` is a pick that was saved. */
  const [clash, setClash] = useState<{ reason: string; list: readonly DateClash[]; pick: { date: string; precision: string } } | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [pending, start] = useTransition();

  /**
   * A date to THE EVENT, at once (`updateEventDate` — owner 2026-11-05). Null
   * when saved; else the reason in words — and when a booked supplier clashes,
   * `clashed` is true and the supplier note below says it (with who and where to
   * ask), so a caller does not say it twice. It rides `makerSave` (the Maker's
   * count of saves in flight and its canvas hold) with NO refresh of its own:
   * the action already draws the Maker again once (it revalidates).
   */
  const saveDate = async (date: string, precision: 'day' | 'month'): Promise<{ error: string; clashed: boolean } | null> => {
    setClash(null);
    setNote(null);
    const fd = new FormData();
    fd.set('event_id', eventId);
    fd.set('event_date', date);
    fd.set('precision', precision);
    const r = await makerSave(() => updateEventDate(fd), NO_SECOND_RENDER);
    if (r.ok) {
      setNote(r.note ?? savedDateNote(governed.confirmedVendorCount));
      return null;
    }
    if (r.clash?.length) setClash({ reason: r.error, list: r.clash, pick: { date, precision } });
    return { error: r.error, clashed: Boolean(r.clash?.length) };
  };

  const pickDay = (dateKey: string) => {
    setClash(null);
    setNote(null);
    setMonthError(null);
    // Booked suppliers hold the date row (read-only): the pick saves itself,
    // where a clash is refused with its reason — never silently dropped.
    if (governed.confirmedVendorCount > 0) {
      start(async () => {
        try {
          // Q8 (owner 2026-10-02): a day every booked supplier can do goes live at
          // once, and each of them is told "The date moved to <date>".
          const refused = await saveDate(dateKey, 'day');
          if (refused && !refused.clashed) setMonthError(refused.error);
        } catch {
          setMonthError('That day did not save. Please try again.');
        }
      });
      return;
    }
    setMode('have');
    setProposal((p) => ({ field: 'date', value: dateKey, n: (p?.n ?? 0) + 1 }));
  };
  const month = (m: string) => {
    if (!/^\d{4}-\d{2}$/.test(m)) return;
    setMonthError(null);
    start(async () => {
      try {
        // Saved — a month a booked supplier cannot do (or one gone by, or before
        // the first event day) is refused here, with the reason.
        const refused = await saveDate(`${m}-01`, 'month');
        if (refused && !refused.clashed) setMonthError(refused.error);
      } catch {
        setMonthError('That month did not save. Please try again.');
      }
    });
  };
  /** The governed row's day → the event (after its booked-supplier preview). */
  /* 📵 Handed to the governed row, which awaits it inside its own transition: a save that never answered (no signal,
     a 5xx) comes back as a reason in words, never a throw — a throw there replaced the whole Maker. */
  const saveDay = async (value: string) => {
    try {
      return (await saveDate(value, 'day'))?.error ?? null;
    } catch {
      return 'That day did not save. Please try again.';
    }
  };

  return (
    <section data-details-date="" className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm text-ink">Your date</span>
        <PickMenu
          label="Your date"
          value={mode}
          dataAttr="data-date-mode"
          options={[
            { key: 'have', label: 'I have a date' },
            { key: 'help', label: 'Help me choose' },
          ]}
          onPick={(k) => setMode(k === 'help' ? 'help' : 'have')}
        />
      </div>
      {mode === 'have' ? (
        <>
        <GovernedFields
          eventId={eventId}
          confirmedVendorCount={governed.confirmedVendorCount}
          ceremony={null}
          secondaryCeremony={null}
          venue={null}
          ceremonyVenue={null}
          pax={null}
          dateDisplay={governed.dateDisplay}
          dateValue={governed.dateValue}
          only={['date']}
          labels={{ date: governed.label }}
          proposal={proposal}
          embedded
          saveDate={saveDay}
        />
        {ceremonyLabel ? (
          <CeremonyTimeEditor eventId={eventId} label={ceremonyLabel} initial={ceremonyTime} tba={ceremonyTba} hasDay={Boolean(governed.dateValue)} />
        ) : null}
        </>
      ) : (
        <Suspense fallback={<p className="text-sm text-ink/60">Checking your suppliers’ calendars…</p>}>
          <FindDatePicked matrix={matrix} onUse={pickDay} onMonth={month} monthError={monthError} pending={pending} />
          {nudge}
        </Suspense>
      )}
      {clash ? <DateClashNote eventId={eventId} clash={clash} /> : null}
      {note ? (
        <p className="text-xs text-ink/65" data-date-note="">
          {note}
        </p>
      ) : null}
    </section>
  );
}

/**
 * 🕒 CEREMONY TIME — one line under the date (owner 2026-10-04, "YES TO ALL";
 * frame 3 of `maker_venues_pin_and_time_2026-10-04_fable.html`). It IS the
 * Schedule's Ceremony start — the time the invitation prints ("Ceremony at
 * 3:00 PM"). The phone's own time picker; Save drafts it (`ceremony_time`) and
 * the invitation beside it redraws with the drafted time; at Apply the Ceremony
 * block is made on the day if there is none, else its time moves. Ceremony
 * only — the reception's time stays in the Schedule (owner, answer 3).
 */
function CeremonyTimeEditor({
  eventId,
  label,
  initial,
  tba = false,
  hasDay,
}: {
  eventId: string;
  /** The type's own words — "Ceremony time", "Baptism time", "Funeral service time"… (`ceremonyTimeLabel`). */
  label: string;
  initial: string | null;
  tba?: boolean;
  hasDay: boolean;
}) {
  const [time, setTime] = useState(initial ?? '');
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const save = () => {
    setError(null);
    // A time half picked is not sent; a whole one is.
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return;
    start(async () => {
      try {
        const refused = await draftFacts(eventId, { ceremony_time: time });
        if (refused) setError(refused);
      } catch {
        setError('That did not save. Nothing changed — please try again.');
      }
    });
  };
  return (
    <section data-details-ceremony-time="" className="flex flex-col gap-2">
      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-medium text-ink/70">
          {label}
          {/* ⏰ TIME TBA (follow-up to #7158): the Schedule has no time yet. The box stays empty — never its
              placeholder 00:00 — and nothing is saved until a time is typed, which clears the TBA at Apply. */}
          {tba && !time ? <span data-ceremony-time-tba="" className="font-normal text-ink/60"> · {TIME_TBA}</span> : null}
        </span>
        <input
          type="time"
          value={time}
          onChange={(e) => setTime(e.target.value)}
          aria-label={label}
          className="min-h-11 rounded-md border border-ink/15 bg-raised px-3 text-[16px] text-ink"
        />
      </label>
      <AutoDraft watch={time} pending={pending} error={error} onSave={save} />
    </section>
  );
}

/**
 * THE DATE'S MIDDLE: the print it feeds — or, while "Help me choose" is open,
 * the candidate days, ranked, to tap (DECISION_LOG "A TOOL MOVED INTO THE MAKER
 * IS REBUILT INTO THE THREE PARTS").
 */
export function DateBody({ matrix, picture, helpFirst = false }: { matrix: Promise<ScheduleMatrix | null>; picture: ReactNode; helpFirst?: boolean }) {
  const [{ mode }] = useDateState(helpFirst);
  if (mode !== 'help') return <>{picture}</>;
  return (
    <Suspense fallback={<p className="text-sm text-ink/60">Checking your suppliers’ calendars…</p>}>
      <FindDateCandidates matrix={matrix} />
    </Suspense>
  );
}

// ── VENUES ────────────────────────────────────────────────────────────────────

export type VenueSlot = {
  /** "Ceremony" · "Reception" (`VENUE_ROLE_LABEL`), or "Venue" for one place. */
  label: string;
  /** Which venue card this is (`config_json.venue[slot]` on the Venue scene). */
  slot: VenueSlotKey;
  /** The booked supplier AS OFFERED — shown under "Use the supplier's details";
   *  `photos` are their public shop photos (refs), in their order; `pin` is
   *  where their record puts them. */
  booked: {
    name: string;
    address: string | null;
    photos: readonly string[];
    pin: LatLng | null;
    /** 📍 Whose pin it is (`lib/venue-pin-door.ts`): a shop's is the shop's; a manual supplier's is set on its card. */
    pinFrom?: VenuePinSource | null;
    /** The booking (`event_vendors.vendor_id`) — the manual card's pin is saved through it. */
    vendorId?: string | null;
    /** The typed place the guests read while this one has no address (`standingVenueBookings`). */
    standsInstead?: string | null;
  } | null;
  /** The `events` columns this card's own details draft into (`HUB_DRAFT_VENUE_COLUMNS`). */
  columns: {
    name: 'std_film_ceremony_name' | 'std_film_venue_name';
    address: 'ceremony_venue_address' | 'venue_address';
    lat: 'ceremony_venue_latitude' | 'venue_latitude';
    lng: 'ceremony_venue_longitude' | 'venue_longitude';
  };
  /** Its typed name, street address and pin — as drafted, else as stored. */
  typed: string;
  address: string;
  pin: LatLng | null;
  /** The couple's choice for this card — as drafted, else as stored (validated). */
  choice: VenueChoice;
  /** ref → signed URL, for every photo this card can show. */
  photoUrls: Record<string, string>;
};

const IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];

/**
 * 🏛 A venue card's choice → the Event Hub DRAFT (`widgets.venue_map.venue`),
 * through the one draft door. Apply writes it into the Venue scene's own
 * `config_json.venue` (owner 2026-10-04: venues wait for Apply like everything
 * else in the Maker). Resolves null when saved, else the reason in words.
 */
async function draftVenueChoice(eventId: string, slot: VenueSlotKey, choice: VenueChoice): Promise<string | null> {
  const fd = new FormData();
  fd.set('intent', 'save');
  fd.set('patch', JSON.stringify({ widgets: { venue_map: { venue: { [slot]: choice } } } }));
  const r = await makerSave(() => hubDraftAction(eventId, fd), requestMakerRefresh);
  return r.ok ? null : r.error || 'That did not save. Nothing changed — please try again.';
}

/**
 * 🏛 THE VENUE CARDS' CHOICES — one card's pick is shown at once and drafted
 * behind it; a refused save puts the card back and says why (`say`, null when a
 * new pick clears the last refusal). Shared by Details › Venues and the new
 * Maker's Venue scene › Edit (`VenuePictureRows`), so the two draft the same way.
 */
function useVenueChoices(eventId: string, slots: readonly VenueSlot[], say: (words: string | null) => void) {
  const [choices, setChoices] = useState<Record<string, VenueChoice>>(() =>
    Object.fromEntries(slots.map((s) => [s.slot, s.choice])),
  );
  /** One card's choice: shown now, drafted behind it. */
  const choose = (slot: VenueSlotKey, next: VenueChoice) => {
    const was = choices[slot] ?? {};
    setChoices((c) => ({ ...c, [slot]: next }));
    say(null);
    void draftVenueChoice(eventId, slot, next)
      .then((refused) => {
        if (!refused) return;
        setChoices((c) => ({ ...c, [slot]: was }));
        say(refused);
      })
      .catch(() => {
        setChoices((c) => ({ ...c, [slot]: was }));
        say('That did not save. Nothing changed — please try again.');
      });
  };
  return { choices, choose };
}

/**
 * ⛪ Does the library have a drawing of THIS place? Asked of the name the guest
 * reads — the typed one on their own details, else the booking's — on the
 * card's role (one place for both = "both"). Null where Pro is hidden
 * (`makerProUsable`: in the app-store shell, unless it is owned).
 */
function venueCardDrawing(
  pro: { owns: boolean; storeShell: boolean },
  slots: readonly VenueSlot[],
  s: VenueSlot,
  own: boolean,
  v: { name: string },
): ParishDrawing | null {
  return makerProUsable(pro)
    ? parishDrawingFor({
        role: slots.length === 1 ? 'both' : s.slot,
        name: own ? v.name : (s.booked?.name ?? null),
      })
    : null;
}

/**
 * 📍 DETAILS › VENUES (owner 2026-10-01, "A REAL PIN AND A PICKED CITY";
 * design approved 2026-10-04). A BOOKED venue shows the supplier's details and
 * pin and follows the booking; "Enter your own" is the name, the shipped
 * `AddressPinField` (exact address · Find · the crosshair map · the Pinned-at
 * line — its hint lines hidden here) and the photo. City or area is ONE
 * dropdown from onboarding's list (`CityPick`) — never typed, one per event,
 * the reception's; dropping the reception pin pre-fills it with the nearest
 * place by km. Save puts everything in the DRAFT; guests see it at Apply
 * (which also moves the event's own location anchor to the reception pin).
 */
export function VenuesEditor({
  eventId,
  slots,
  city,
  pro = { owns: false, storeShell: false },
}: {
  eventId: string;
  slots: readonly VenueSlot[];
  /** The reception's city or area (the Save-the-Date's line) — null where the film does not apply. */
  city: string | null;
  /** ⛪ Event Pro as the viewer is shown it — the "Our drawing ◆" mark (`makerProMark`). */
  pro?: { owns: boolean; storeShell: boolean };
}) {
  const [values, setValues] = useState<Record<string, { name: string; address: string; pin: LatLng | null }>>(() =>
    Object.fromEntries(slots.map((s) => [s.slot, { name: s.typed, address: s.address, pin: s.pin }])),
  );
  const [cityValue, setCityValue] = useState(city ?? '');
  /* A city is sent only once PICKED here — a stored line from before the list
     (typed by hand) is never re-sent, so it can never be refused on a save
     that did not touch it. */
  const [cityPicked, setCityPicked] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  /* 🏛 Each card's choice — shown at once, drafted behind it (`useVenueChoices`).
     Switching source never touches the typed words: they stay in `values`. */
  const { choices, choose } = useVenueChoices(eventId, slots, setError);
  const ownDetails = (s: VenueSlot) => !s.booked || choices[s.slot]?.source === 'own';
  const typedSlots = slots.filter(ownDetails);
  const reception = slots.find((s) => s.slot === 'reception') ?? null;
  /* 👥 ONE PLACE IS ONE THING: its name, address and pin are saved together, and only the place that was changed here is
     sent — the other host may be setting the other one. What each place was when it was opened, then as last sent. */
  const kept = useRef(values);
  const keptCity = useRef(city ?? '');
  /* 📍 Where each card's pin is set (owner 2026-10-22, `lib/venue-pin-door.ts`): a shop's is the shop's in every mode. */
  const doorOf = (s: VenueSlot) => venuePinDoor(s.booked, ownDetails(s));
  const { saveManualVenuePin } = useStudioActions();
  const receptionPin = reception
    ? (ownDetails(reception) && doorOf(reception) !== 'shop' ? values.reception?.pin : reception.booked?.pin) ?? null
    : null;

  const edit = (slot: VenueSlotKey, next: Partial<{ name: string; address: string; pin: LatLng | null }>) => {
    setValues((v) => ({ ...v, [slot]: { ...v[slot]!, ...next } }));
    /* 📍 The reception pin pre-fills the city with the nearest place on the
       list, by km (owner 2026-10-04, "YES TO ALL" (1)) — until one is picked. */
    if (slot === 'reception' && next.pin && city !== null && !cityPicked) {
      const near = nearestCity(next.pin);
      if (near) setCityValue(near.n);
    }
  };

  const save = () => {
    setError(null);
    /* A shop's card sends no pin of the couple's — the guests' map follows the shop's own. */
    const { events, places: sending } = placesToSend(typedSlots, values, kept.current, (v) => doorOf(v) === 'shop');
    if (city !== null && cityValue && cityValue !== keptCity.current) events.std_film_venue_city = cityValue;
    if (Object.keys(events).length === 0) return;
    const before = { places: Object.fromEntries(Object.keys(sending).map((k) => [k, kept.current[k]!])), city: keptCity.current };
    kept.current = { ...kept.current, ...sending };
    if ('std_film_venue_city' in events) keptCity.current = cityValue;
    // Not saved: still changed here, so the next save sends it again.
    const putBack = () => {
      kept.current = { ...kept.current, ...before.places };
      keptCity.current = before.city;
    };
    start(async () => {
      try {
        const refused = await draftFacts(eventId, events);
        if (refused) {
          putBack();
          setError(refused);
        }
      } catch {
        putBack();
        setError('That did not save. Nothing changed — please try again.');
      }
    });
  };

  return (
    <section data-details-venues="" className="flex flex-col gap-4">
      {slots.map((s) => {
        const own = ownDetails(s);
        const v = values[s.slot]!;
        return (
          <div key={s.slot} className="flex flex-col gap-1.5" data-venue-slot={s.slot}>
            <div className="flex items-center justify-between gap-3">
              <p className="font-mono text-[10.5px] uppercase tracking-[0.18em] text-ink/55">{s.label}</p>
              {s.booked ? (
                <PickMenu
                  label={`${s.label} — where its details come from`}
                  value={own ? 'own' : 'supplier'}
                  options={[
                    { key: 'supplier', label: 'Use the supplier’s details' },
                    { key: 'own', label: 'Enter your own' },
                  ]}
                  onPick={(k) => choose(s.slot, { ...(choices[s.slot] ?? {}), source: k === 'own' ? 'own' : 'supplier' })}
                  dataAttr="data-venue-source"
                />
              ) : null}
            </div>
            {!own && s.booked ? (
              <div className="flex items-start gap-3 rounded-md bg-ink/[0.03] px-3 py-2" data-venue-booked="">
                <span aria-hidden className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-raised text-terracotta-700">
                  <MapPin className="h-4 w-4" strokeWidth={1.9} />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-ink">{s.booked.name}</p>
                  {s.booked.address ? <p className="text-xs text-ink/65">{s.booked.address}</p> : null}
                  <p className="mt-1 text-[11.5px] text-ink/55">
                    {bookedPlaceLine(s.booked.standsInstead, s.booked.pin !== null && doorOf(s) !== 'shop', doorOf(s) === 'manual' && !s.booked.address && !s.booked.pin ? s.booked.name : null)}
                  </p>
                  {doorOf(s) === 'shop' ? <ShopPinNote shop={s.booked.name} pinned={s.booked.pin != null} /> : null}
                </div>
              </div>
            ) : null}
            {!own && s.booked && doorOf(s) === 'manual' && s.booked.vendorId ? (
              /* 📍 A supplier added by hand: its pin is set right here, on its own card (owner 2026-10-22). */
              <ManualVenuePin
                eventId={eventId}
                vendorId={s.booked.vendorId}
                slot={s.slot}
                address={s.booked.address ?? ''}
                pin={s.booked.pin}
                save={saveManualVenuePin}
              />
            ) : null}
            {!own && s.booked ? null : (
              <>
                <input
                  value={v.name}
                  onChange={(e) => edit(s.slot, { name: e.target.value })}
                  maxLength={160}
                  placeholder="Name of the place"
                  aria-label={`${s.label} — name of the place`}
                  className="min-h-11 rounded-md border border-ink/15 bg-raised px-3 text-[16px] text-ink"
                />
                <AddressPinField
                  id={`venue-address-${s.slot}`}
                  initialAddress={v.address}
                  initialPin={v.pin}
                  hideHints
                  onChange={(next) => edit(s.slot, next)}
                  placeName={v.name}
                  pinLocked={doorOf(s) === 'shop' && s.booked ? shopPinLine(s.booked.name, s.booked.pin != null) : null}
                />
              </>
            )}
            <VenuePhotoPicker
              eventId={eventId}
              slot={s}
              own={own}
              choice={choices[s.slot] ?? {}}
              onChoose={(c) => choose(s.slot, c)}
              /* ⛪ The library's drawing of the name the guest reads, typed as it stands. */
              drawing={venueCardDrawing(pro, slots, s, own, v)}
              pro={pro}
            />
          </div>
        );
      })}
      {city !== null ? (
        <CityPick
          value={cityValue}
          near={receptionPin}
          onPick={(name) => {
            setCityValue(name);
            setCityPicked(true);
          }}
        />
      ) : null}
      {typedSlots.length > 0 || city !== null ? (
        <AutoDraft watch={JSON.stringify([values, cityValue])} pending={pending} error={error} onSave={save} />
      ) : error ? (
        <p role="alert" className="text-xs text-danger-800">
          {error}
        </p>
      ) : null}
    </section>
  );
}

/**
 * 🏛📷 THE VENUE CARD'S PICTURE — ONE chooser, "Picture ▾" (owner 2026-09-30): the
 * booked supplier's public photos (their first by default), the couple's own
 * upload (always offered; the only way when the supplier has none, or when the
 * card is on their own details), or None. Uploads go through the shipped
 * `<FileUpload>`, compressed in the browser, into the Maker's scene-media
 * folder (`sceneBackgroundPathPrefix` — the folder `lib/event-venues.ts`
 * `isOwnVenuePhotoRef` accepts).
 *
 * ⛪ "Our drawing ◆" (owner 2026-10-16, DECISION_LOG "A VENUE CARD'S PICTURE IS
 * THE COUPLE'S CHOICE": *"on a church you can upload a photo or use our pro
 * feature photos of the venue"*) — listed ONLY when the parish library has a
 * drawing of this venue (`drawing`), marked ◆ Pro: a free couple may pick it
 * (it is drafted and drawn at once), Apply names it and asks for Event Pro
 * (`venueBagNewDrawings`). Picking it keeps the photo refs, so picking the photo
 * back restores it; the photo stays the default — the drawing never shows
 * until it is picked here.
 */
function VenuePhotoPicker({
  eventId,
  slot,
  own,
  choice,
  onChoose,
  drawing = null,
  pro = { owns: false, storeShell: false },
  row = null,
}: {
  eventId: string;
  slot: VenueSlot;
  own: boolean;
  choice: VenueChoice;
  onChoose: (next: VenueChoice) => void;
  /** The library's drawing of this venue, or null — "Our drawing" is offered only with one. */
  drawing?: ParishDrawing | null;
  pro?: { owns: boolean; storeShell: boolean };
  /**
   * 📱 THE SAME ROW IN THE NEW MAKER'S VENUE SCENE › EDIT (`VenuePictureRows`): only
   * "<caption> ▾" in one 44 px toolbar row — the page behind is the preview, so no
   * picture is drawn here, and an upload opens in the Maker's one bottom sheet.
   */
  row?: { caption: string } | null;
}) {
  const sheet = useContext(PickSheetContext);
  const [local, setLocal] = useState<Record<string, string>>({});
  const [uploading, setUploading] = useState(false);
  const url = (ref: string | null | undefined) => (ref ? (local[ref] ?? slot.photoUrls[ref] ?? null) : null);
  const supplierPhotos = own ? [] : (slot.booked?.photos ?? []);
  const ownRef = choice.ownPhoto ?? (!own && choice.supplierPhoto && !supplierPhotos.includes(choice.supplierPhoto) ? choice.supplierPhoto : null);
  const current = own
    ? (choice.ownPhoto ?? null)
    : choice.supplierPhoto === null
      ? null
      : (choice.supplierPhoto ?? supplierPhotos[0] ?? null);
  /* ⛪ The drawing shows only where it was PICKED and the library has one. */
  const drawingOn = venueDrawingShown(choice, drawing);
  const mark = makerProMark(pro);
  const options: PickOption[] = venuePictureOptions({
    supplierPhotos,
    ownRef,
    drawing,
    mark,
    markLabel: (m) => paidMarkLabel(m, 'the full Event Hub'),
    url,
  });
  const shown = drawingOn ? null : url(current);
  const noneYet = supplierPhotos.length === 0 && !ownRef;

  const picture = (
    <PickMenu
      className="flex-1 justify-between"
      label={`${slot.label} — picture`}
      value={uploading ? PICTURE_UPLOAD : drawingOn ? PICTURE_DRAWING : (current ?? PICTURE_NONE)}
      buttonText={drawingOn && mark === 'try' ? 'Our drawing ◆' : undefined}
      options={options}
      onPick={(k) => {
        if (k === PICTURE_UPLOAD) setUploading(true);
        else {
          setUploading(false);
          onChoose(pickVenuePicture(choice, k, own));
        }
      }}
      dataAttr="data-venue-photo"
    />
  );
  const upload = (
    <FileUpload
      bucket="media"
      pathPrefix={sceneBackgroundPathPrefix(eventId)}
      multiple={false}
      maxSizeMB={25}
      acceptedTypes={IMAGE_TYPES}
      compressImage
      onFilePicked={(file) => {
        try {
          setLocal((l) => ({ ...l, __picked: URL.createObjectURL(file) }));
        } catch {
          /* a preview is a nicety */
        }
      }}
      onChange={(value) => {
        const ref = typeof value === 'string' ? value : null;
        if (!ref) return;
        setLocal((l) => (l.__picked ? { ...l, [ref]: l.__picked } : l));
        setUploading(false);
        /* An upload is a pick of the photo — it takes the drawing off. */
        onChoose(uploadedVenuePicture(choice, ref, own));
      }}
      label="Upload a photo of the place"
      // RW-315: the template's upload piece — a thumb and one button, never the dashed "Drop a file" box.
      thumb={{ add: 'Upload a photo', replace: 'Replace photo' }}
    />
  );

  if (row) {
    /* 📱 The new Maker's row: the list is always offered (Upload your photo · None at the
       least), and the upload opens in the one bottom sheet on a phone. */
    const asSheet = uploading && sheet !== null && typeof window !== 'undefined' && pickOpensAsSheet(true, window.innerWidth);
    return (
      <div
        className="flex min-w-0 flex-1 items-center gap-3"
        data-venue-photo-picker={slot.slot}
        data-venue-picture-row=""
        data-venue-picture-shown={drawingOn ? 'drawing' : shown ? 'photo' : 'none'}
      >
        {/* The stage panel's own ink (`--sp-ink2`, lib/maker-stage-room.ts) — the panel keeps its own ground. */}
        <p className="shrink-0 text-sm text-[var(--sp-ink2)]">{row.caption}</p>
        {picture}
        {asSheet && sheet ? sheet({ label: `${row.caption} — upload`, onClose: () => setUploading(false), children: <div className="px-3 pb-2">{upload}</div> }) : uploading ? upload : null}
      </div>
    );
  }

  return (
    <div className="mt-1 flex flex-col gap-2" data-venue-photo-picker={slot.slot} data-venue-picture-shown={drawingOn ? 'drawing' : shown ? 'photo' : 'none'}>
      {shown ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={shown} alt="" className="aspect-[16/9] w-full max-w-md rounded-md border border-ink/10 object-cover" />
      ) : null}
      {drawingOn && drawing ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={drawing.webp} alt="" className="h-auto w-full max-w-md" data-venue-drawing-preview={drawing.key} />
      ) : null}
      {noneYet && !drawing ? null : (
        <div className="flex items-center gap-3">
          <p className="shrink-0 text-sm text-ink/70">Picture</p>
          {/* The pill takes the row: a list placed under a pill pinned to the right edge
              is only as wide as the room left of the screen, and its labels wrapped
              ("Your / photo") — under a wide pill each choice reads on one line. */}
          {picture}
        </div>
      )}
      {uploading || (noneYet && !drawingOn) ? upload : null}
    </div>
  );
}

/**
 * 📱 THE VENUE CARDS' PICTURES IN THE NEW MAKER — the Venue scene › Edit
 * (controller ruling 2026-10-17 on owner's rules: phones are 99% of users, and
 * *"no go-edit-elsewhere links; put the same field right there"*). Row 1 stays
 * the venue's own door ("Change it in Suppliers" — the place itself is the
 * booking's); rows 2–3 are each card's SAME "Picture ▾" Details › Venues draws
 * (`VenuePhotoPicker`): the same list (`venuePictureOptions`), the same draft
 * (`useVenueChoices` → `draftVenueChoice`), the same ◆ and Pro hold at Apply.
 * One card: "Picture"; two: "Ceremony picture" · "Reception picture".
 */
export function VenuePictureRows({
  eventId,
  slots,
  pro,
  onRefused,
}: {
  eventId: string;
  slots: readonly VenueSlot[];
  pro: { owns: boolean; storeShell: boolean };
  /** A refused save, said on the line under the tools. */
  onRefused: (words: string) => void;
}) {
  const { choices, choose } = useVenueChoices(eventId, slots, (words) => {
    if (words) onRefused(words);
  });
  return (
    <>
      {slots.slice(0, 2).map((s, i) => {
        const choice = choices[s.slot] ?? {};
        const own = !s.booked || choice.source === 'own';
        return (
          <div key={s.slot} className={`${SP_ROWS_ROW} ${PICTURE_ROW[i]}`} data-stage-edit-row="picture">
            <VenuePhotoPicker
              eventId={eventId}
              slot={s}
              own={own}
              choice={choice}
              onChoose={(c) => choose(s.slot, c)}
              drawing={venueCardDrawing(pro, slots, s, own, { name: s.typed })}
              pro={pro}
              row={{ caption: slots.length === 1 ? 'Picture' : `${s.label} picture` }}
            />
          </div>
        );
      })}
    </>
  );
}

/** The grid rows of the cards' Picture ▾ — under the venue's door in row 1; written out, so the stylesheet has them. */
const PICTURE_ROW = ['row-start-2', 'row-start-3'] as const;

// ── SHARED ────────────────────────────────────────────────────────────────────

/**
 * ✍ AUTO-DRAFT — the step's field saves itself (no Save button): a change to
 * `watch` (what the field would send) is sent `AUTO_DRAFT_MS` after the last
 * one, through the editor's own draft door. Opening sends nothing — only a
 * value that differs from what was last sent (or drawn). Only a refusal is
 * said, where the field is.
 */
function AutoDraft({ watch, pending, error, onSave }: { watch: string; pending: boolean; error: string | null; onSave: () => void }) {
  const sent = useRef(watch);
  const save = useRef(onSave);
  save.current = onSave;
  useEffect(() => {
    if (watch === sent.current) return;
    const t = window.setTimeout(() => {
      sent.current = watch;
      save.current();
    }, AUTO_DRAFT_MS);
    return () => window.clearTimeout(t);
  }, [watch]);
  return (
    <div data-auto-draft="" aria-busy={pending || undefined} className="contents">
      {error ? (
        <p role="alert" className="text-xs text-danger-800">
          {error}
        </p>
      ) : null}
    </div>
  );
}
