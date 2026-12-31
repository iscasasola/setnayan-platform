'use client';

import { manilaDayKey } from '@/lib/manila-clock';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { CalendarPlus, Check, MessageSquare, Trash2, Undo2, X } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { Sheet } from '@/app/_components/sheet';
import { ChosenRow, FactRow, FormRows, SwitchRow, TypedRow } from '@/app/_components/form-row';
import { DateRow } from '@/app/_components/form-row-date';
import { TimeRow } from '@/app/_components/form-row-time';
import { chapterMove } from '@/lib/chapter-move';
import { hhmmWords, newDoneWarnings, quarterHourChoices, timesThatStay, type DoneWarning, type ShopNames } from '@/lib/schedule-hand-in-hand';
import type { KeepAnswer } from '@/lib/form-row';
import { INVITED_TO_BLOCKS, INVITED_TO_LABELS } from '@/lib/guests';
import { isInvitedToBlock } from '@/lib/guest-invited-to';
import {
  CALL_LEAD_CHOICES,
  PHOTO_WHEN,
  PHOTO_WHEN_WORDS,
  PHOTO_WHO,
  PHOTO_WHO_WORDS,
  TIME_TBA,
  callLeadWords,
  clockWords,
  capChapterDay,
  chapterWindowFlags,
  egressAt,
  egressMinutesFrom,
  endIsoFrom,
  ingressAt,
  ingressMinutesFrom,
  isCallLead,
  isPhotoWhen,
  isPhotoWho,
  shiftWall,
  wallDay,
  wallIso,
  wallLocal,
  wallTime,
  heldHoursLine,
  type Chapter,
} from '@/lib/schedule-chapters';
import { createScheduleBlock, deleteScheduleBlock, updateScheduleBlock } from '../actions';
import { lengthWords } from '@/lib/day-list';
import { USUAL_CHAPTER_NAMES } from '@/lib/schedule';
import { chapterCountLine, joinChapterNames, type ChapterCount } from '@/lib/invitation-chapters';

/**
 * 📖 THE SCHEDULE'S CHAPTER SHEETS — make, change and delete a chapter (owner 2026-11-01, DECISION_LOG "CHAPTERS LIVE ON
 * THE SCHEDULE PAGE, NOT EVENT SETTINGS": *"Why is the chapters there? Shouldn't it be in schedules?"*; corpus
 * SCHEDULE_CHAPTERS_BUILD_PLAN §2, §3, §12 Step 3; approved prototype `prototypes/schedule_chapters_2026-11-01/` — its
 * `chSheet`). Moved here WHOLE from Home › Event Settings (Step 2, #7143), so there is ONE place per thing: the
 * Schedule page. Event Settings holds no chapters row and no link here (house rule: no go-edit-elsewhere links).
 *
 * A chapter is a top-level schedule block (migration 20271300072429), so every save is the Schedule's OWN door —
 * `createScheduleBlock` · `updateScheduleBlock` · `deleteScheduleBlock` — with the same refusals, the same RLS (the
 * couple, and a helper holding Edit on the Schedule), and no new server action (the route budget).
 *
 *   · A NEW CHAPTER ASKS ONLY NAME AND TIME (plan §2, "the clean slate"): What · Date · Starts, then Create. A blank
 *     Starts is TIME TBA (owner 2026-11-01, ruled yes; migration 20271300482585): the chapter keeps its day, shows
 *     "Time TBA" and has no call time.
 *   · CHAPTER DETAILS: every field saves as it is kept (the Form Row rule) and the sheet stays where it is — a save never
 *     resets the screen. What · Date · Starts (✕ = Time TBA) · Ends · Where (or Venue TBA) · Exact spot · Ingress from ·
 *     Egress until (blank = none; both may cross midnight) · Call time · Who sees the photos · When · On the invitation
 *     · Notes.
 *   · DELETE CHAPTER at its foot: it warns (cannot be undone · its moments · photos stay safe under Unsorted), then
 *     Continue, then a deleting state — the owner's standing delete pattern. Nothing is removed before Continue.
 *   · Moving the date or the start moves its moments with it (`with_moments`, one statement in the database).
 *   · Dates stop at the event day: the calendar ends there, and a later day is set back to it, with a note.
 *
 * 🔒 NO GUEST-VISIBLE CHANGE: a chapter made here starts hidden from guests, and nothing here turns that on. "On the
 * invitation" is stored for the RSVP step and read by no guest page yet. A TBA chapter cannot be shown to guests at all.
 *
 * 🧪 `LAB_DOORS` — `/dev/schedule-chapters-lab` runs the same sheets on fake chapters with doors that only answer
 * "saved"; nothing is written anywhere.
 */

export type ChapterDoors = {
  /** `extra` — Add chapter's end (local, may be the next day) and venue; absent = none. */
  create: (blockId: string, label: string, startLocal: string, tba: boolean, extra?: { endLocal?: string | null; location?: string | null }) => Promise<boolean>;
  save: (blockId: string, fields: Record<string, string>) => Promise<boolean>;
  remove: (blockId: string) => Promise<boolean>;
};

function form(eventId: string, fields: Record<string, string>): FormData {
  const fd = new FormData();
  fd.set('event_id', eventId);
  // 🔄 NOT the Maker's quiet write: these sheets live only on the Schedule page (the Maker draws no chapters), so every
  // save revalidates — Home, Planning and Booked › Schedule read the new answer, and the page behind the sheet
  // re-renders IN PLACE (ChaptersHost takes the fresh rows; the open sheet stays open). Held by
  // `every-schedule-save-refreshes-the-pages.test.ts`.
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
}

export function realChapterDoors(eventId: string): ChapterDoors {
  const ok = (p: Promise<unknown>) => p.then(() => true, () => false);
  return {
    create: (blockId, label, startLocal, tba, extra) =>
      ok(
        createScheduleBlock(
          form(eventId, {
            block_id: blockId,
            label,
            block_type: 'custom',
            start_at: startLocal,
            ...(tba ? { time_tba: '1' } : {}),
            ...(!tba && extra?.endLocal ? { end_at: extra.endLocal } : {}),
            ...(extra?.location ? { location: extra.location } : {}),
          }),
        ),
      ),
    save: (blockId, fields) => ok(updateScheduleBlock(form(eventId, { block_id: blockId, ...fields }))),
    remove: (blockId) => ok(deleteScheduleBlock(form(eventId, { block_id: blockId }))),
  };
}

export const LAB_CHAPTER_DOORS: ChapterDoors = {
  create: () => new Promise((r) => setTimeout(() => r(true), 250)),
  save: () => new Promise((r) => setTimeout(() => r(true), 150)),
  remove: () => new Promise((r) => setTimeout(() => r(true), 700)),
};

const OTHER_PLACE = '__other__';
const EMPTY_SHOPS: ShopNames = new Map();
const NOT_SAVED = { ok: false as const, error: 'Try again.' };
/** The clock a TBA chapter is stored at: its DAY at 00:00 (never drawn). */
const TBA_CLOCK = '00:00';

/** A new chapter as the page lays it on the list at once (the write has landed). */
export function newChapter(blockId: string, label: string, startIso: string, tba: boolean): Chapter {
  return {
    block_id: blockId,
    label,
    start_at: startIso,
    end_at: null,
    location: null,
    spot: null,
    notes: null,
    ingress_minutes_before: null,
    egress_minutes_after: null,
    call_lead_minutes: 60,
    on_invitation: false,
    photo_who: 'chapter',
    photo_when: 'right_away',
    is_public: false,
    moments: 0,
    time_tba: tba,
  };
}

/* ── a new chapter: one sheet ───────────────────────────────────────────────────────────────────────────────── */

/**
 * ➕ ADD A CHAPTER — ONE SHEET (Simplest Schedule, owner 3 Dec 2026: *"adding a chapter does not allow me to pick a time
 * as well"*; drawing frame 6): What (typed, or one of the usual chapters) · Date (stops at the event day) · Starts · Ends
 * (an end time, shown with its length) · Venue (the event's booked venues first). Starts and Ends are the house time
 * rows — a visible time box on a desktop, the phone's wheel on a phone — and either may be cleared to "Not set".
 * Add chapter closes the sheet, places the chapter in time order and opens it.
 */
export function NewChapterSheet({
  lastDay,
  standsOn = null,
  venues = [],
  onClose,
  onCreate,
}: {
  lastDay: string | null;
  /** With no exact day yet: the day the other chapters stand on. A new one starts there, and moves with them later. */
  standsOn?: string | null;
  /** 🏛 The event's booked venues, offered first. */
  venues?: readonly string[];
  onClose: () => void;
  /** `start` blank = no time yet; `end` blank = no end; `venue` blank = not set. */
  onCreate: (c: { label: string; day: string; start: string; end: string; venue: string }) => Promise<boolean>;
}) {
  const headingId = useId();
  const [label, setLabel] = useState('');
  const [typing, setTyping] = useState(0);
  const [day, setDay] = useState<string>(lastDay ?? standsOn ?? todayDay());
  const [time, setTime] = useState('');
  const [end, setEnd] = useState('');
  const [venue, setVenue] = useState('');
  const [state, setState] = useState<'idle' | 'saving' | 'failed'>('idle');
  // A name is enough: a blank Starts is no time yet (owner 2026-11-01).
  const ready = label.trim().length > 0 && (time === '' || /^\d{2}:\d{2}$/.test(time));
  const endLength = time && end ? lengthWords(clockMinutesAcross(time, end)) : null;
  const venueNames = [...new Set(venues.map((v) => v.trim()).filter(Boolean))];
  return (
    <Sheet open onClose={onClose} labelledById={headingId} title="New chapter">
      <div data-new-chapter="" className="flex flex-col gap-3 px-4 pb-[calc(20px+env(safe-area-inset-bottom))] pt-2">
        <h3 id={headingId} className="sr-only">
          New chapter
        </h3>
        {/* 📏 The list's one pill width is WIDE: a whole date ("September 30, 2026") reads in full, never "December 18, …"
            (Schedule follow-ups, owner 3 Dec 2026; measured at 390 and 1280). */}
        <FormRows width="wide">
          {typing > 0 ? (
            <TypedRow
              name="What"
              value={label}
              empty="Not set"
              maxLength={120}
              required
              openNow
              onKeep={(t) => {
                setLabel(t.trim());
                return { ok: true };
              }}
              data="chapter-name"
            />
          ) : (
            <ChosenRow
              name="What"
              value={label}
              buttonText={label || 'Not set'}
              options={[
                ...USUAL_CHAPTER_NAMES.map((n) => ({ key: n, label: n, group: 'Usual chapters' })),
                { key: TYPE_A_NAME, label: 'Another name…' },
              ]}
              onPick={(k) => {
                if (k === TYPE_A_NAME) return setTyping((n) => n + 1);
                setLabel(k);
              }}
              data="chapter-name"
            />
          )}
          <DateRow
            name="Date"
            value={day}
            max={lastDay}
            onKeep={(d) => {
              setDay(capChapterDay(d, lastDay).day);
              return { ok: true };
            }}
            data="chapter-date"
          />
          <TimeRow
            name="Starts"
            value={time}
            empty="Not set"
            clearable
            onKeep={(t) => {
              setTime(t);
              if (!t) setEnd('');
              return { ok: true };
            }}
            data="chapter-start"
          />
          {time ? (
            <TimeRow
              name="Ends"
              value={end}
              empty="Not set"
              clearable
              after={endLength}
              onKeep={(t) => {
                setEnd(t);
                return { ok: true };
              }}
              data="chapter-end"
            />
          ) : null}
          <ChosenRow
            name="Venue"
            value={venue}
            buttonText={venue || 'Not set'}
            options={[{ key: '', label: 'Not set' }, ...venueNames.map((v) => ({ key: v, label: v, group: 'Booked venues' }))]}
            onPick={setVenue}
            data="chapter-venue"
          />
        </FormRows>
        {state === 'failed' ? (
          <p role="alert" className="text-[13px] font-semibold text-danger-700">
            The chapter didn’t save. Nothing was added — try again.
          </p>
        ) : null}
        <ActionButton
          tone="brand"
          main
          icon={CalendarPlus}
          label={state === 'saving' ? 'Adding…' : 'Add chapter'}
          disabled={!ready || state === 'saving'}
          data-testid="chapter-create"
          className="w-full justify-center"
          onClick={async () => {
            setState('saving');
            const ok = await onCreate({ label: label.trim(), day, start: time, end: time ? end : '', venue });
            if (!ok) setState('failed');
          }}
        />
      </div>
    </Sheet>
  );
}

const TYPE_A_NAME = '__type__';

/** "23:00" → "01:00" = 120 (an end before its start runs past midnight). */
/** Minutes from one wall-clock "HH:MM" to the next, across midnight (an end at or before the start is the next day). */
function clockMinutesAcross(from: string, to: string): number {
  const m = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  const d = (m(to) - m(from) + 1440) % 1440;
  return d === 0 ? 1440 : d;
}

/* ── ⚠ the "done" warning — ONE box for Chapter details and the board's drag ─────────────────────────────────────── */

/**
 * ⚠ RULE 2 (owner 2026-11-12): "<Shop> is done at 10:30 PM — ask them?" — warns, never blocks. Three answers, as the
 * approved prototype draws them: Ask <shop> (opens their done moment, where the shipped ask is), Save anyway (saves),
 * and Keep <the time it holds now> (nothing is written). Chapter details and the desktop board's drag both draw it.
 */
export function DoneWarningBox({
  lines,
  keepWords,
  onAsk,
  onSaveAnyway,
  onKeep,
}: {
  lines: readonly DoneWarning[];
  /** The time the chapter keeps on "Keep …" ("2:00 PM") — the button reads "Keep 2:00 PM". */
  keepWords: string;
  onAsk?: ((first: DoneWarning) => void) | null;
  onSaveAnyway: () => void;
  onKeep: () => void;
}) {
  const first = lines[0];
  if (!first) return null;
  return (
    <div role="alert" data-chapter-done-warning="" className="mt-2 grid gap-2 rounded-xl bg-warn-100/60 px-3 py-2">
      {lines.map((w) => (
        <p key={w.blockId} className="text-[14px] font-medium text-warn-800">
          {w.line}
        </p>
      ))}
      <div className="flex flex-wrap gap-2">
        {onAsk ? (
          <ActionButton
            tone="brand"
            icon={MessageSquare}
            label={lines.length === 1 ? `Ask ${first.shop}` : 'Ask them'}
            data-testid="chapter-done-ask"
            onClick={() => onAsk(first)}
          />
        ) : null}
        <ActionButton tone="neutral" icon={Check} label="Save anyway" data-testid="chapter-done-save-anyway" onClick={onSaveAnyway} />
      </div>
      <ActionButton tone="neutral" quiet icon={Undo2} label={`Keep ${keepWords}`} data-testid="chapter-done-keep" onClick={onKeep} />
    </div>
  );
}

/* ── chapter details ─────────────────────────────────────────────────────────────────────────────────────────── */

export function ChapterSheet({
  chapter: c,
  venues,
  used,
  lastDay,
  mayInvite,
  doors,
  onPatch,
  onClose,
  onDeleted,
  replyCount,
  deleteSuppliers = [],
  heldBy = null,
  moments = [],
  shops = EMPTY_SHOPS,
  onAsk,
  onStayed,
}: {
  /** 🗓 Each booking's shop name(s): only "<that shop> arrives / is done" is a supplier's own time (ruling 5574 #7). */
  shops?: ShopNames;
  /** 🗓 After a move landed: the supplier times that STAYED — the page marks them "stays" (approved prototype). */
  onStayed?: (ids: string[]) => void;
  /** 🏛 The venue that holds this chapter's hours (by name) — its hours are a fact here, not fields. */
  heldBy?: string | null;
  /**
   * 🗓 This chapter's moments (SCHEDULES HAND-IN-HAND part (b), 2026-11-12): a supplier's own "is done" among them
   * WARNS before a new time is saved (rule 2) and their arrive / done stay put when it moves (rule 1).
   */
  moments?: readonly { block_id: string; parent_block_id: string; label: string; start_at: string; vendor_ids: string[] }[];
  /** "Ask them" — opens that supplier's done moment, where the shipped "Ask a supplier to change their times" is. */
  onAsk?: (momentId: string) => void;
  /** 👷 Who Delete chapter takes off their parts, by name (the host reads them; the warning says them). */
  deleteSuppliers?: readonly string[];
  chapter: Chapter;
  venues: string[];
  used: string[];
  lastDay: string | null;
  mayInvite: boolean;
  doors: ChapterDoors;
  /**
   * ✉ Who replied to this chapter (Step 5, `readChapterCounts`) — only for a chapter on the invitation. `null` = the
   * count could not be read (said, never 0). Taking a chapter off the invitation that guests said yes to shows them
   * first (ruled 1 Nov: *"removed = hosts first see who said yes, then guests are notified"*).
   */
  replyCount?: ChapterCount | null;
  onPatch: (next: Partial<Chapter>) => void;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const headingId = useId();
  const [stage, setStage] = useState<'details' | 'ask' | 'deleting' | 'failed' | 'uninvite'>('details');
  const [note, setNote] = useState<string | null>(null);
  const [other, setOther] = useState(false);

  /**
   * ⚠ RULE 2 (owner 2026-11-12): a new start, end or date that runs the chapter past a supplier's "is done" WARNS here
   * before it saves (`newDoneWarnings` — the same gate as the board's drag) and never blocks: Save anyway saves. Keep
   * <time> and closing the sheet SETTLE it — nothing is written and nothing is left waiting. Lock my times still refuses
   * in the database, as shipped.
   */
  type Warn = { row: 'start' | 'end' | 'date'; lines: DoneWarning[]; go: () => Promise<KeepAnswer>; settle: (a: KeepAnswer) => void };
  const [warn, setWarnState] = useState<Warn | null>(null);
  const warnRef = useRef<Warn | null>(null);
  const setWarn = (w: Warn | null) => {
    warnRef.current = w;
    setWarnState(w);
  };
  /** A warning answered without saving (Keep, Ask, the sheet closed): the row's own words, never "didn't save". */
  const unsaid = useRef(false);
  const settleUnsaved = (error: string) => {
    const w = warnRef.current;
    if (!w) return;
    unsaid.current = true;
    setWarn(null);
    w.settle({ ok: false, error });
  };
  // The sheet leaving (✕, the scrim, the page) with a warning up settles it — no promise is left hanging.
  useEffect(
    () => () => {
      const w = warnRef.current;
      warnRef.current = null;
      if (w) w.settle({ ok: false, error: null });
    },
    [],
  );
  const close = () => {
    settleUnsaved('Nothing changed.');
    onClose();
  };
  const tagged = moments.map((m) => ({ ...m, responsible_vendor_ids: m.vendor_ids }));
  const keptIds = timesThatStay(c.block_id, tagged, shops);
  const kept = keptIds.length;
  const gate = (row: Warn['row'], next: { start_at: string | null; end_at: string | null }, go: () => Promise<KeepAnswer>): Promise<KeepAnswer> => {
    const lines = newDoneWarnings({ start_at: c.start_at, end_at: c.end_at }, next, c.block_id, tagged, shops);
    if (lines.length === 0) return go();
    return new Promise((settle) => setWarn({ row, lines, go, settle }));
  };
  const keepWords = (row: Warn['row']) =>
    row === 'end' ? (c.end_at ? clockWords(c.end_at) : 'no end') : row === 'date' ? 'the date' : c.time_tba ? TIME_TBA : clockWords(c.start_at);
  const warning = (row: Warn['row']) =>
    warn && warn.row === row ? (
      <DoneWarningBox
        lines={warn.lines}
        keepWords={keepWords(row)}
        onAsk={
          onAsk
            ? (first) => {
                settleUnsaved(`You chose to ask ${first.shop} first.`);
                onAsk(first.blockId);
              }
            : null
        }
        onSaveAnyway={() => {
          const w = warn;
          setWarn(null);
          void w.go().then(w.settle, () => w.settle({ ok: false }));
        }}
        onKeep={() => settleUnsaved(`Kept ${keepWords(row)}.`)}
      />
    ) : null;

  /**
   * 🕑 Starts ▾ / Ends ▾ — a dropdown that OPENS its quarter-hour choices (house rule; approved prototype), through the
   * same gate. While it saves the row says so; a save that did not land says why; a warning answered without saving
   * says nothing more (the pill is back on the time it holds).
   */
  const [timeLine, setTimeLine] = useState<{ row: 'start' | 'end'; kind: 'saving' | 'failed'; text: string } | null>(null);
  const pickTime = async (row: 'start' | 'end', act: () => Promise<KeepAnswer>) => {
    unsaid.current = false;
    setTimeLine({ row, kind: 'saving', text: 'Saving…' });
    let answer: KeepAnswer;
    try {
      answer = await act();
    } catch {
      answer = NOT_SAVED;
    }
    if (answer && answer.ok === false && !unsaid.current) setTimeLine({ row, kind: 'failed', text: answer.error ?? 'Try again.' });
    else setTimeLine(null);
  };
  const timeBelow = (row: 'start' | 'end') => (
    <>
      {timeLine && timeLine.row === row && !(warn && warn.row === row) ? (
        timeLine.kind === 'saving' ? (
          <p role="status" className="mt-1 text-[13px] text-ink/70" data-chapter-time-saving={row}>
            {timeLine.text}
          </p>
        ) : (
          <p role="alert" className="mt-1 text-[13px] font-semibold text-danger-700" data-chapter-time-failed={row}>
            Couldn’t save. {timeLine.text}
          </p>
        )
      ) : null}
      {warning(row)}
    </>
  );

  /** Save these fields; on success lay the change on the list. */
  const keep = async (fields: Record<string, string>, next: Partial<Chapter>) => {
    const ok = await doors.save(c.block_id, fields);
    if (!ok) return NOT_SAVED;
    onPatch(next);
    return { ok: true as const };
  };

  /** A new start (date or clock): the chapter, its end and its moments move together. A TBA chapter that gets a clock
   *  leaves TBA in the same save; one that only changes day stays TBA and its moments move by the days. */
  const moveTo = async (day: string, hhmm: string, row: 'start' | 'date' = 'start') => {
    // ↕ ONE RULE with the desktop board's drag (`lib/chapter-move.ts`, slice 10): the same fields, the same row.
    // Leaving TBA sets a clock where there was none: the moments keep their own times. Every other move carries them.
    const move = chapterMove(c, day, hhmm, lastDay);
    if (!move) return NOT_SAVED;
    return gate(row, { start_at: move.next.start_at ?? null, end_at: move.next.end_at ?? null }, async () => {
      const answer = await keep(move.fields, move.next);
      const carried = Math.max(0, c.moments - kept);
      if (answer.ok && !move.leavingTba && move.delta !== 0 && kept > 0) onStayed?.(keptIds);
      if (answer.ok && move.capped) setNote('Chapters stop at the event day, so the date was set back to it.');
      else if (answer.ok && !move.leavingTba && move.delta !== 0 && c.moments > 0)
        setNote(
          `${c.label} moved. ${carried > 0 ? `Its ${carried} moment${carried === 1 ? '' : 's'} moved with it.` : ''}${
            kept > 0 ? `${carried > 0 ? ' ' : ''}Suppliers’ arrive and done times stay — each one is told in their chat.` : ''
          }`,
        );
      return answer;
    });
  };

  /** ✕ on Starts — the time is not known (yet): the chapter keeps its DAY, has no end, no ingress, no egress, no call
   *  time, and is hidden from guests (the database refuses a TBA chapter on the Event Hub). Its moments stay put. */
  const goTba = async () => {
    const local = wallLocal(wallDay(c.start_at), TBA_CLOCK);
    const iso = wallIso(wallDay(c.start_at), TBA_CLOCK);
    if (!local || !iso) return NOT_SAVED;
    const answer = await keep(
      { start_at: local, time_tba: '1' },
      { start_at: iso, end_at: null, ingress_minutes_before: null, egress_minutes_after: null, is_public: false, time_tba: true },
    );
    if (answer.ok) setNote(`${c.label} is Time TBA. It has no call time until the time is set.`);
    return answer;
  };

  const venueOptions = useMemo(() => {
    const names = [...new Set([...venues, ...used].map((v) => v.trim()).filter(Boolean))];
    if (c.location && !names.includes(c.location)) names.push(c.location);
    return [{ key: '', label: 'Not set' }, ...names.map((n) => ({ key: n, label: n })), { key: OTHER_PLACE, label: 'Somewhere else…' }];
  }, [venues, used, c.location]);

  const ingress = ingressAt(c);
  const egress = egressAt(c);
  const flags = chapterWindowFlags(c);

  return (
    <Sheet
      open
      onClose={close}
      labelledById={headingId}
      title={stage === 'details' ? 'Chapter details' : stage === 'uninvite' ? 'Take it off the invitation?' : 'Delete chapter'}
    >
      <div data-chapter-sheet={c.block_id} className="flex flex-col gap-3 px-4 pb-[calc(20px+env(safe-area-inset-bottom))] pt-2">
        <h3 id={headingId} className="sr-only">
          {c.label}
        </h3>
        {stage === 'details' ? (
          <>
            <FormRows width="wide">
              <TypedRow
                name="What"
                value={c.label}
                maxLength={120}
                required
                check={(t) => (t.trim() ? null : 'A chapter needs a name.')}
                onKeep={(t) => keep({ label: t.trim() }, { label: t.trim() })}
                data="chapter-name"
              />
              {/* 🏛 VENUE HOURS (2026-11-04): a venue holds them — one fact row, never a field the host can change. */}
              {heldBy ? (
                <FactRow
                  name="Hours"
                  value={heldHoursLine(c)}
                  where={`🔒 ${heldBy} holds these hours — ask them to change on the chapter’s page.`}
                  data="chapter-held-hours"
                />
              ) : null}
              {heldBy ? null : (
              <DateRow
                name="Date"
                value={wallDay(c.start_at)}
                max={lastDay}
                onKeep={(d) => moveTo(d, c.time_tba ? '' : wallTime(c.start_at), 'date')}
                below={warning('date')}
                data="chapter-date"
              />
              )}
              {heldBy ? null : (
              <ChosenRow
                name="Starts"
                label="Starts"
                value={c.time_tba ? '' : wallTime(c.start_at)}
                options={quarterHourChoices({ current: c.time_tba ? '' : wallTime(c.start_at), end: c.end_at && !c.time_tba ? wallTime(c.end_at) : null, none: TIME_TBA })}
                buttonText={c.time_tba ? TIME_TBA : hhmmWords(wallTime(c.start_at))}
                line={c.time_tba ? 'No call time until the time is set.' : undefined}
                onPick={(t) => {
                  if (t === (c.time_tba ? '' : wallTime(c.start_at))) return;
                  void pickTime('start', () => (t ? moveTo(wallDay(c.start_at), t) : goTba()));
                }}
                below={timeBelow('start')}
                data="chapter-start"
              />
              )}
              {c.time_tba || heldBy ? null : (
              <ChosenRow
                name="Ends"
                label="Ends"
                value={wallTime(c.end_at)}
                options={quarterHourChoices({ current: wallTime(c.end_at), none: 'No end time' })}
                buttonText={c.end_at ? hhmmWords(wallTime(c.end_at)) : 'No end time'}
                line={c.end_at && wallDay(c.end_at) !== wallDay(c.start_at) ? 'The next day' : undefined}
                onPick={(t) => {
                  if (t === wallTime(c.end_at)) return;
                  void pickTime('end', () => {
                    const end = endIsoFrom(c.start_at, t);
                    return gate('end', { start_at: c.start_at, end_at: end }, () => keep({ end_at: end ? end.slice(0, 16) : '' }, { end_at: end }));
                  });
                }}
                below={timeBelow('end')}
                data="chapter-end"
              />
              )}
              <ChosenRow
                name="Where"
                value={other ? OTHER_PLACE : (c.location ?? '')}
                options={venueOptions}
                onPick={(k) => {
                  if (k === OTHER_PLACE) {
                    setOther(true);
                    return;
                  }
                  setOther(false);
                  void keep({ location: k }, { location: k || null });
                }}
                data="chapter-where"
              />
              {other ? (
                <TypedRow
                  name="Place"
                  value=""
                  empty="Type the venue"
                  maxLength={200}
                  openNow
                  onKeep={async (t) => {
                    const answer = await keep({ location: t.trim() }, { location: t.trim() || null });
                    if (answer.ok) setOther(false);
                    return answer;
                  }}
                  data="chapter-place"
                />
              ) : null}
              <TypedRow
                name="Exact spot"
                value={c.spot ?? ''}
                empty="Bridal suite, 2F, garden side"
                maxLength={120}
                onKeep={(t) => keep({ spot: t.trim() }, { spot: t.trim() || null })}
                data="chapter-spot"
              />
              {c.time_tba || heldBy ? null : (
              <TimeRow
                name="Ingress from"
                about={{ words: 'When suppliers can start setting up here. Leave it blank for no ingress.' }}
                value={wallTime(ingress)}
                empty="None"
                clearable
                line={ingress && wallDay(ingress) !== wallDay(c.start_at) ? 'The day before' : undefined}
                onKeep={(t) => {
                  const m = ingressMinutesFrom(c.start_at, t);
                  return keep({ ingress_minutes_before: m === null ? '' : String(m) }, { ingress_minutes_before: m });
                }}
                data="chapter-ingress"
              />
              )}
              {c.time_tba || heldBy ? null : (
              <TimeRow
                name="Egress until"
                about={{ words: 'When everything must be out. Leave it blank for no egress. It can be after midnight.' }}
                value={wallTime(egress)}
                empty="None"
                clearable
                line={egress && wallDay(egress) !== wallDay(c.start_at) ? 'The next day' : undefined}
                note={flags.includes('egress_before_end') ? 'Egress is before this chapter ends.' : undefined}
                onKeep={(t) => {
                  const m = egressMinutesFrom(c.start_at, t);
                  return keep({ egress_minutes_after: m === null ? '' : String(m) }, { egress_minutes_after: m });
                }}
                data="chapter-egress"
              />
              )}
              <ChosenRow
                name="Call time"
                value={String(c.call_lead_minutes)}
                options={CALL_LEAD_CHOICES.map((m) => ({ key: String(m), label: callLeadWords(m) }))}
                onPick={(k) => {
                  const n = Number(k);
                  if (isCallLead(n)) void keep({ call_lead_minutes: k }, { call_lead_minutes: n });
                }}
                data="chapter-call"
              />
              <ChosenRow
                name="Who sees the photos"
                value={c.photo_who}
                options={PHOTO_WHO.map((k) => ({ key: k, label: PHOTO_WHO_WORDS[k] }))}
                onPick={(k) => {
                  if (isPhotoWho(k)) void keep({ photo_who: k }, { photo_who: k });
                }}
                data="chapter-photo-who"
              />
              <ChosenRow
                name="When"
                label="When they see the photos"
                value={c.photo_when}
                options={PHOTO_WHEN.map((k) => ({ key: k, label: PHOTO_WHEN_WORDS[k] }))}
                onPick={(k) => {
                  if (isPhotoWhen(k)) void keep({ photo_when: k }, { photo_when: k });
                }}
                data="chapter-photo-when"
              />
              {c.block_type === 'custom' && (
                <ChosenRow
                  name="Counts guests invited to"
                  label="Shows that part’s guest count to your suppliers"
                  value={c.guest_part ?? ''}
                  options={[
                    { key: '', label: 'No part' },
                    ...INVITED_TO_BLOCKS.map((b) => ({ key: b, label: INVITED_TO_LABELS[b] })),
                  ]}
                  onPick={(k) => {
                    if (k === '' || isInvitedToBlock(k)) void keep({ guest_part: k }, { guest_part: k === '' ? null : k });
                  }}
                  data="chapter-guest-part"
                />
              )}
              <SwitchRow
                name="On the invitation"
                line={
                  mayInvite || c.on_invitation
                    ? `Guests reply to this chapter. A TBA venue still sends as “Venue TBA”.${
                        c.on_invitation && replyCount !== undefined ? ` ${chapterCountLine(replyCount)}.` : ''
                      }`
                    : 'Only the hosts and the coordinator can put a chapter on the invitation.'
                }
                on={c.on_invitation}
                disabled={!mayInvite && !c.on_invitation}
                onChange={(next) => {
                  // ✉ Off, with guests who said yes (or a count that could not be read): show them first.
                  if (!next && c.on_invitation && (replyCount === null || (replyCount?.yes ?? 0) > 0)) {
                    setStage('uninvite');
                    return;
                  }
                  void keep({ on_invitation: next ? 'true' : 'false' }, next ? { on_invitation: true } : { on_invitation: false, required: false });
                }}
                data="chapter-invite"
              />
              {c.on_invitation && (
                <SwitchRow
                  name="Required"
                  line="Guests can’t untick this part when they reply. Use it for the part every guest must attend."
                  on={c.required === true}
                  disabled={!mayInvite}
                  onChange={(next) => void keep({ required: next ? 'true' : 'false' }, { required: next })}
                  data="chapter-required"
                />
              )}
              <TypedRow
                name="Notes"
                value={c.notes ?? ''}
                long
                boxed
                maxLength={2000}
                onKeep={(t) => keep({ notes: t.trim() }, { notes: t.trim() || null })}
                data="chapter-notes"
              />
            </FormRows>
            {note ? (
              <p role="status" data-chapter-note="" className="text-[13px] text-ink/70">
                {note}
              </p>
            ) : null}
            <div className="flex justify-start border-t border-ink/10 pt-3">
              <ActionButton tone="danger" icon={Trash2} label="Delete chapter" onClick={() => setStage('ask')} data-testid="chapter-delete" />
            </div>
          </>
        ) : stage === 'uninvite' ? (
          <div data-chapter-uninvite="" className="flex flex-col gap-3">
            <p className="text-[15px] text-ink">
              {replyCount ? (
                <>
                  <span className="font-semibold">
                    {replyCount.yes} {replyCount.yes === 1 ? 'guest' : 'guests'} said yes to {c.label}
                  </span>
                  {replyCount.yesNames.length > 0
                    ? `: ${joinChapterNames(
                        replyCount.yes > replyCount.yesNames.length
                          ? [...replyCount.yesNames, `${replyCount.yes - replyCount.yesNames.length} more`]
                          : replyCount.yesNames,
                      )}.`
                    : '.'}
                </>
              ) : (
                <span className="font-semibold">Who said yes to {c.label} could not be read just now.</span>
              )}{' '}
              If you take it off, everyone who said yes sees that {c.label} is no longer part of their invitation. Their
              replies are kept.
            </p>
            <div className="flex justify-end gap-2">
              <ActionButton tone="neutral" icon={X} label="Not now" quiet onClick={() => setStage('details')} />
              <ActionButton
                tone="danger"
                main
                icon={X}
                label="Take it off"
                data-testid="chapter-uninvite-continue"
                onClick={async () => {
                  const answer = await keep({ on_invitation: 'false' }, { on_invitation: false, required: false });
                  setStage('details');
                  setNote(answer.ok ? `${c.label} is off the invitation. Guests who said yes will see it when they open their invitation.` : `${c.label} is still on the invitation — that didn’t save. Try again.`);
                }}
              />
            </div>
          </div>
        ) : (
          <div data-chapter-delete={stage} className="flex flex-col gap-3">
            <p className="text-[15px] text-ink">
              {stage === 'deleting' ? (
                'Deleting…'
              ) : stage === 'failed' ? (
                <span role="alert" className="font-semibold text-danger-700">
                  {c.label} wasn’t deleted. Nothing was changed — try again.
                </span>
              ) : (
                <ChapterDeleteWords c={c} suppliers={deleteSuppliers} />
              )}
            </p>
            {stage === 'deleting' ? null : (
              <div className="flex justify-end gap-2">
                <ActionButton tone="neutral" icon={X} label="Not now" quiet onClick={() => setStage('details')} />
                <ActionButton
                  tone="danger"
                  main
                  icon={Trash2}
                  label="Continue"
                  data-testid="chapter-delete-continue"
                  onClick={async () => {
                    setStage('deleting');
                    const ok = await doors.remove(c.block_id);
                    if (ok) onDeleted();
                    else setStage('failed');
                  }}
                />
              </div>
            )}
          </div>
        )}
      </div>
    </Sheet>
  );
}

/**
 * 🗑 WHAT DELETING A CHAPTER TAKES — the ONE warning, read by the chapter's own Delete chapter and by a swipe left on
 * the Event Day rail (owner 2026-11-03, prototype frame 3: *"Because deleting a chapter has consequences, the in-page
 * warning stays"*). Since the same ruling a delete has an Undo (frame 4), so it no longer says it cannot be undone.
 */
export function ChapterDeleteWords({
  c,
  suppliers = [],
}: {
  c: Pick<Chapter, 'label' | 'moments' | 'on_invitation'>;
  /** The suppliers on this chapter or its moments, by name — they are taken off their parts (and told, as shipped). */
  suppliers?: readonly string[];
}) {
  const who = joinChapterNames([...suppliers]);
  return (
    <>
      <span className="font-semibold">{c.label}</span>
      {c.moments > 0 ? ` and its ${c.moments} moment${c.moments === 1 ? '' : 's'}` : ''} will be deleted.
      {c.on_invitation ? ' It comes off the invitation and out of every reply.' : ''}
      {suppliers.length > 0 ? ` ${who} ${suppliers.length === 1 ? 'is' : 'are'} taken off ${suppliers.length === 1 ? 'its' : 'their'} parts.` : ''}
      {c.moments > 0 ? ' Its photos stay safe in Memories, under Unsorted.' : ' No moments are in it yet, so no photos move.'} You can undo it for a few
      seconds.
    </>
  );
}

function todayDay(): string {
  return manilaDayKey();
}
