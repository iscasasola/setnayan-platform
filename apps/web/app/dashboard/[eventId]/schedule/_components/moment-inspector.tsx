'use client';

/**
 * The ONE inspector for a moment on the Event Day rail (Schedule rebuild,
 * slice 1 · prototype `.insp`). What used to be repeated on every card — Edit
 * time, Assign responsible party, Show to guests, delete — now appears once,
 * for the moment you tapped.
 *
 * Every field SAVES AS YOU MAKE IT, through the existing actions in
 * `../actions.ts`: text on blur, choices on change. The line at the bottom says
 * what happened — "Saving…", "Saved", or that it did not save — because a field
 * that quietly reverts is indistinguishable from one that saved.
 *
 * View-only people see the same inspector with nothing to press: every input
 * is read-only, the steppers and actions are gone.
 */

import { useEffect, useRef, useState, useTransition } from 'react';
import { ArrowUpDown, Check, Send, Trash2, X } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { SwipeToDelete } from '@/app/_components/swipe-to-delete';
import { deleteWithUndo } from '@/app/_components/undo/delete-with-undo';
import { SheetFoot } from './schedule-sheet';
import { SCHEDULE_BLOCK_TYPES, scheduleBlockLabelFor } from '@/lib/schedule';
import { fromDatetimeLocalValue } from '@/lib/schedule-datetime-local';
import {
  MIN_MOMENT_MINUTES,
  SNAP_MINUTES,
  formatClock,
  formatClockRange,
  formatDuration,
  spanOf,
  toDatetimeLocal,
  wallDateKey,
} from '@/lib/schedule-rail';
import { supplierOnItem, type DayMoment, type DayRequest, type DaySupplier } from './day-types';
import { lockedShopOnMoments } from '@/lib/supplier-part-lock';
import { lockedLine } from '@/lib/supplier-schedule-marks';
import { formatBlockTime, formatBlockTimeRange } from '@/lib/schedule';
import { DETAILS_PIECE_LABEL_EVENT } from '../../launch/_components/details-piece';
import { CARRIED, momentLatestWrite, postMomentToCanvas } from './schedule-live';
import { useMaker } from '../../launch/_components/maker-context';
import { SCHEDULE_AUDIENCE_OPTIONS, readScheduleAudience, scheduleAudienceForWrite } from '@/lib/schedule-audience';

const FIELD_WHAT = { label: 'The name', location: 'The place', notes: 'The note' } as const;
import { Eyebrow, PickMenu, Stepper, Switch, Tip, toFormData, useDayActions } from './day-ui';

type SaveState = 'idle' | 'saving' | 'saved' | 'error';

export function MomentInspector({
  eventId,
  eventType,
  moment: m,
  parts,
  suppliers,
  rosEnabled,
  canEdit,
  mayShow = true,
  canStage,
  request,
  onClose,
  onShift,
  onOpenRequests,
  onDeleted,
  onOverride,
  onRevert,
  onConfirm,
  live = false,
  inSheet = false,
  askDelete = 0,
  onGone,
}: {
  eventId: string;
  eventType: string | null;
  moment: DayMoment;
  parts: DayMoment[];
  suppliers: DaySupplier[];
  rosEnabled: boolean;
  canEdit: boolean;
  /** May turn a moment on for guests (`dayMayShowGuests`). */
  mayShow?: boolean;
  canStage: boolean;
  /** An open supplier request against this moment, if any. */
  request: DayRequest | null;
  onClose: () => void;
  onShift: () => void;
  onOpenRequests: () => void;
  onDeleted: () => void;
  onOverride: (id: string, patch: Partial<DayMoment>) => void;
  onRevert: (ids: string[]) => void;
  /** A change that DID save — a later refusal goes back to it (`day-rail.tsx`). */
  onConfirm?: (id: string, patch: Partial<DayMoment>) => void;
  /**
   * ⚡ In the Event Hub Maker (`schedule-live.ts`): a name, place or note is on
   * the rail and the stage canvases AS IT IS TYPED, and typing and − / + taps
   * are one save after the pause. Off on the standalone Schedule page.
   */
  live?: boolean;
  /**
   * 🗂 Drawn inside the Schedule's ONE pop-up (`schedule-sheet.tsx`, owner 2026-10-31 *"the pop up. design
   * template."*): the sheet names it (title + what it is about), so this head steps aside, and Delete and Done stand
   * in the sheet's foot — the thumb zone — beside each other. Every field and every write is the same.
   */
  inSheet?: boolean;
  /** 👈 Opened by the row's swipe (owner 2026-11-03): open at the delete's warning, not at the fields. A count, so a
   *  second swipe on the same moment asks again after a Keep (0 = not asked). */
  askDelete?: number;
  /**
   * ↩ The day hides / shows a moment (`day-rail.tsx`'s gone set). Given, a confirmed delete waits out the Undo window
   * (`deleteWithUndo`): the moment leaves the day at once, Undo brings it back with nothing written, a refusal brings it
   * back and says so. Not given: the delete is written at once, as before.
   */
  onGone?: (id: string, gone: boolean) => void;
}) {
  const {
    createScheduleBlock,
    deleteScheduleBlock,
    setBlockPrepVisibility,
    setBlockResponsibleParty,
    toggleBlockVisibility,
    updateScheduleBlock,
  } = useDayActions();
  const [save, setSave] = useState<SaveState>('idle');
  /* 🧭 For ▾ is drawn only in the new Maker's Studio (`stagesStudio`, the one Maker since 2026-10-25). */
  const studio = useMaker()?.stagesStudio === true;
  const audience = readScheduleAudience(m.audience ?? null);
  const [, startTransition] = useTransition();
  const [confirmDelete, setConfirmDelete] = useState(askDelete > 0 && canEdit);
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!(askDelete > 0 && canEdit)) return;
    setConfirmDelete(true);
    /* The warning sits at the editor's foot: bring it into view, so the swipe lands on it. */
    const frame = requestAnimationFrame(() =>
      rootRef.current?.querySelector('[data-moment-delete-ask]')?.scrollIntoView({ block: 'center', behavior: 'smooth' }),
    );
    return () => cancelAnimationFrame(frame);
  }, [askDelete, canEdit]);
  /** Parts deleted by their swipe, waiting out the Undo window. */
  const [goneParts, setGoneParts] = useState<ReadonlySet<string>>(() => new Set());
  const [party, setParty] = useState(m.responsible_party ?? '');
  const [partLabel, setPartLabel] = useState('');
  const dateKey = wallDateKey(m.start_at);
  const span = spanOf(m.start_at, m.end_at);
  const [partTime, setPartTime] = useState(toDatetimeLocal(dateKey, span.startMin).slice(11));

  /** What did not save, in the couple's words — said, and put back. */
  const [failed, setFailed] = useState<string | null>(null);
  /** 🔒 The refused change met a supplier's lock (audit D7) — the calm line, not "try again". */
  const [lockedBy, setLockedBy] = useState<string | null>(null);
  const labelBox = useRef<HTMLInputElement>(null);
  const locationBox = useRef<HTMLInputElement>(null);
  const notesBox = useRef<HTMLTextAreaElement>(null);
  /* A refused save put the rail back to what last saved — the boxes follow it. */
  useEffect(() => {
    if (save !== 'error') return;
    if (labelBox.current) labelBox.current.value = m.label;
    if (locationBox.current) locationBox.current.value = m.location ?? '';
    if (notesBox.current) notesBox.current.value = m.notes ?? '';
  }, [save, m.label, m.location, m.notes]);
  function run(
    ids: string[],
    action: () => Promise<unknown>,
    after?: () => void,
    saved?: Partial<DayMoment>,
    what = 'That change',
  ) {
    setSave('saving');
    setFailed(null);
    setLockedBy(null);
    startTransition(async () => {
      try {
        const out = await action();
        /* A later keystroke carried this one — its answer decides. */
        if (out === CARRIED) return;
        if (saved && ids[0]) onConfirm?.(ids[0], saved);
        setSave('saved');
        after?.();
      } catch {
        onRevert(ids);
        setFailed(what);
        setLockedBy(lockedShopOnMoments([m.block_id], [m], suppliers));
        setSave('error');
      }
    });
  }

  /** The confirmed Delete — the warning above already said what goes with it (parts · tasks · Papic). */
  function removeMoment() {
    const id = m.block_id;
    const write = () => deleteScheduleBlock(toFormData({ event_id: eventId, block_id: id }));
    if (!onGone) return run([id], write, onDeleted);
    deleteWithUndo({
      label: `“${m.label}” deleted`,
      hide: () => {
        onGone(id, true);
        onDeleted();
      },
      restore: () => onGone(id, false),
      commit: async () => {
        await write();
      },
      failed: `Couldn’t delete “${m.label}”. It’s back — try again.`,
    });
  }

  /** ⚡ One box, typed: on the rail and the canvas now, saved after the pause. */
  function liveField(field: 'label' | 'location' | 'notes', value: string) {
    const text = value.trim();
    if (field === 'label' && text.length === 0) return;
    const patch: Partial<DayMoment> = { [field]: field === 'label' ? text : text || null };
    onOverride(m.block_id, patch);
    postMomentToCanvas({ id: m.block_id, [field]: text });
    if (field === 'label') {
      window.dispatchEvent(new CustomEvent(DETAILS_PIECE_LABEL_EVENT, { detail: { item: 'schedule', piece: m.block_id, label: text } }));
    }
    run(
      [m.block_id],
      () =>
        momentLatestWrite(m.block_id, field, () =>
          updateScheduleBlock(toFormData({ event_id: eventId, block_id: m.block_id, [field]: value })),
        ),
      undefined,
      patch,
      FIELD_WHAT[field],
    );
  }

  function saveField(field: 'label' | 'location' | 'notes', value: string) {
    const current = field === 'label' ? m.label : field === 'location' ? m.location ?? '' : m.notes ?? '';
    if (value.trim() === current.trim()) return;
    if (field === 'label' && value.trim().length === 0) return;
    onOverride(m.block_id, { [field]: field === 'label' ? value.trim() : value.trim() || null });
    run([m.block_id], () =>
      updateScheduleBlock(toFormData({ event_id: eventId, block_id: m.block_id, [field]: value })),
    );
  }

  function setTimes(nextStart: number, nextEnd: number | null) {
    const patch: Partial<DayMoment> = {
      start_at: fromDatetimeLocalValue(toDatetimeLocal(dateKey, nextStart)) ?? m.start_at,
    };
    const values: Record<string, string> = {
      event_id: eventId,
      block_id: m.block_id,
      start_at: toDatetimeLocal(dateKey, nextStart),
    };
    if (nextEnd !== null) {
      patch.end_at = fromDatetimeLocalValue(toDatetimeLocal(dateKey, nextEnd));
      values.end_at = toDatetimeLocal(dateKey, nextEnd);
    }
    onOverride(m.block_id, patch);
    if (live) {
      /* ⚡ The new time is on the canvas now; quick − / + taps are ONE save. */
      const start = patch.start_at ?? m.start_at;
      postMomentToCanvas({ id: m.block_id, time: formatBlockTimeRange(start, patch.end_at === undefined ? m.end_at : patch.end_at) });
      window.dispatchEvent(
        new CustomEvent(DETAILS_PIECE_LABEL_EVENT, { detail: { item: 'schedule', piece: m.block_id, sub: formatBlockTime(start) } }),
      );
      run([m.block_id], () => momentLatestWrite(m.block_id, 'times', () => updateScheduleBlock(toFormData(values))), undefined, patch, 'The new time');
      return;
    }
    run([m.block_id], () => updateScheduleBlock(toFormData(values)));
  }

  function stepStart(delta: number) {
    const next = span.startMin + delta;
    if (span.hasEnd && next > span.endMin - MIN_MOMENT_MINUTES) return;
    setTimes(next, null);
  }
  function stepEnd(delta: number) {
    const next = span.endMin + delta;
    if (next < span.startMin + MIN_MOMENT_MINUTES) return;
    setTimes(span.startMin, next);
  }

  function setPublic(next: boolean) {
    onOverride(m.block_id, { is_public: next });
    run([m.block_id], () =>
      toggleBlockVisibility(
        toFormData({ event_id: eventId, block_id: m.block_id, desired: next ? 'true' : 'false' }),
      ),
    );
  }

  function saveResponsible(nextParty: string, nextIds: string[]) {
    onOverride(m.block_id, { responsible_party: nextParty.trim() || null, responsible_vendor_ids: nextIds });
    run([m.block_id], () =>
      setBlockResponsibleParty(
        toFormData({
          event_id: eventId,
          block_id: m.block_id,
          responsible_party: nextParty,
          responsible_vendor_ids: nextIds,
        }),
      ),
    );
  }

  function addPart() {
    const label = partLabel.trim();
    if (!label) return;
    run([], () =>
      createScheduleBlock(
        toFormData({
          event_id: eventId,
          label,
          block_type: m.block_type,
          start_at: `${dateKey}T${partTime}`,
          parent_block_id: m.block_id,
          is_public: m.is_public ? 'on' : null,
        }),
      ),
      () => setPartLabel(''),
    );
  }

  const phaseLabel = scheduleBlockLabelFor(m.block_type, eventType);
  const readOnly = !canEdit;

  return (
    <div className={inSheet ? '' : 'px-5 pb-7 pt-3 lg:rounded-2xl lg:bg-raised/80 lg:shadow-[-30px_0_60px_-40px_rgba(30,26,18,0.35)] lg:backdrop-blur'} data-moment-inspector={inSheet ? 'sheet' : 'panel'} ref={rootRef}>
      {/* 🪜 In the Maker's guided flow the step's sheet IS this moment's frame —
          one header row (step ▾ · Peek · ×) — so this row of its own steps aside
          there (owner 2026-10-05: one layout for every step). */}
      <div hidden={inSheet} className="flex min-h-11 items-center gap-2 [&[hidden]]:hidden group-data-[details-mode=guided]/ws:hidden" data-moment-head="">
        <span className="flex-1">
          <Eyebrow>{readOnly ? 'Moment · view only' : 'Moment'}</Eyebrow>
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="sn-dot-btn grid h-10 w-10 place-items-center rounded-md text-ink/55 hover:bg-ink/[0.06] hover:text-ink"
        >
          <X aria-hidden className="h-4 w-4" />
        </button>
      </div>

      {inSheet ? <Eyebrow>Name</Eyebrow> : null}
      <input
        type="text"
        ref={labelBox}
        aria-label="What happens"
        defaultValue={m.label}
        readOnly={readOnly}
        maxLength={120}
        onChange={live ? (e) => liveField('label', e.target.value) : undefined}
        onBlur={(e) => saveField('label', e.target.value)}
        className="w-full border-0 border-b border-ink/15 bg-transparent px-0 pb-1.5 pt-0.5 font-display text-[21px] leading-tight text-ink outline-none focus:border-ink read-only:border-transparent lg:text-2xl"
      />

      <div className="mt-4">
        <Eyebrow>Phase</Eyebrow>
        {readOnly ? (
          <p className="py-1.5 text-[15px] text-ink">{phaseLabel}</p>
        ) : (
          <div className="mt-1">
            <PickMenu
              label="Phase"
              value={m.block_type}
              dataAttr="data-moment-phase"
              options={SCHEDULE_BLOCK_TYPES.map((t) => ({ key: t, label: scheduleBlockLabelFor(t, eventType) }))}
              onPick={(key) => {
                const next = key as DayMoment['block_type'];
                if (next === m.block_type) return;
                onOverride(m.block_id, { block_type: next });
                run([m.block_id], () =>
                  updateScheduleBlock(toFormData({ event_id: eventId, block_id: m.block_id, block_type: next })),
                );
              }}
            />
          </div>
        )}
      </div>

      {/* 👥 FOR ▾ — who this moment is for (owner 2026-10-06/07, the new Maker's
          Studio › Schedule only — `stagesStudio`, the one Maker since 2026-10-25). A role's moment is
          its Arrive by; the guests' schedule shows only the Everyone moments. */}
      {studio ? (
        <div className="mt-4" data-moment-for="">
          <Eyebrow>For</Eyebrow>
          {readOnly ? (
            <p className="py-1.5 text-[15px] text-ink">{SCHEDULE_AUDIENCE_OPTIONS.find((o) => o.key === audience)?.label}</p>
          ) : (
            <div className="mt-1">
              <PickMenu
                label="Who this moment is for"
                value={audience}
                dataAttr="data-moment-for-pick"
                options={SCHEDULE_AUDIENCE_OPTIONS.filter((o) => o.key !== 'everyone' || mayShow || audience === 'everyone' || !m.is_public || m.staged)}
                onPick={(key) => {
                  const stored = scheduleAudienceForWrite(key);
                  if (stored === undefined || key === audience) return;
                  onOverride(m.block_id, { audience: stored });
                  run(
                    [m.block_id],
                    () => updateScheduleBlock(toFormData({ event_id: eventId, block_id: m.block_id, audience: key })),
                    undefined,
                    { audience: stored },
                    'Who it is for',
                  );
                }}
              />
            </div>
          )}
        </div>
      ) : null}

      <div className="mt-4 grid grid-cols-2 gap-4">
        <div>
          <Eyebrow>Starts</Eyebrow>
          <p className="whitespace-nowrap text-[19px] font-semibold tabular-nums text-ink lg:text-xl">
            {formatClock(span.startMin)}
          </p>
          {canEdit ? <Stepper onMinus={() => stepStart(-SNAP_MINUTES)} onPlus={() => stepStart(SNAP_MINUTES)} /> : null}
        </div>
        <div>
          <Eyebrow>Ends</Eyebrow>
          {span.hasEnd ? (
            <>
              <p className="whitespace-nowrap text-[19px] font-semibold tabular-nums text-ink lg:text-xl">
                {formatClock(span.endMin)}
              </p>
              {canEdit ? <Stepper onMinus={() => stepEnd(-SNAP_MINUTES)} onPlus={() => stepEnd(SNAP_MINUTES)} /> : null}
            </>
          ) : canEdit ? (
            <button
              type="button"
              onClick={() => setTimes(span.startMin, span.startMin + 30)}
              className="mt-1 h-10 rounded-full px-3 text-[13px] font-semibold text-ink/75 ring-1 ring-inset ring-ink/15"
            >
              ＋ Add an end
            </button>
          ) : (
            <p className="text-[15px] text-ink/60">No end time</p>
          )}
        </div>
      </div>
      <p className="mt-2.5 flex items-center gap-2.5 text-[12.5px] text-ink/60">
        {span.hasEnd ? (
          <>
            Runs <b className="font-semibold text-ink/80">{formatDuration(span.endMin - span.startMin)}</b>
          </>
        ) : (
          'Open-ended'
        )}
        {canEdit ? (
          <Tip>
            Or drag the moment on the rail: the body moves it, the top and bottom edges resize it.
            Everything snaps to 5 minutes.
          </Tip>
        ) : null}
      </p>

      {request && canEdit ? (
        <p className="mt-3.5 rounded-xl bg-mulberry-50 px-3.5 py-3 text-[12.5px] text-mulberry-700">
          {request.by} {request.kind === 'remove' ? 'asked to remove this moment' : request.kind === 'skip' ? 'asked to skip this moment today' : 'asked for a change to this moment'} ·{' '}
          <button type="button" onClick={onOpenRequests} className="font-bold underline">
            review
          </button>
        </p>
      ) : null}

      {m.staged ? (
        <p className="mt-3.5 rounded-xl bg-terracotta/15 px-3.5 py-3 text-[12.5px] text-terracotta-800">
          Staged by you, the coordinator — the couple, guests and suppliers cannot see it yet. Release it
          when it is ready.
        </p>
      ) : (
        <div className="mt-1.5" data-switch-band="">
          <Switch
            on={m.is_public}
            onChange={setPublic}
            disabled={readOnly || (!m.is_public && !mayShow)}
            label="Visible to guests"
            hint={
              m.is_public
                ? 'Shows on the Event Hub · "happening now" on the day'
                : readOnly || mayShow
                  ? 'Hidden — only you and your suppliers see it'
                  : 'Hidden from guests. The hosts or the coordinator can show it.'
            }
          />
        </div>
      )}

      {rosEnabled ? (
        <div className="mt-4">
          <div className="flex items-center gap-1.5">
            <Eyebrow>Responsible</Eyebrow>
            <Tip>
              Free text for family or crew. Tag a booked supplier and this moment lands on their desk and
              in their view.
            </Tip>
          </div>
          <input
            type="text"
            value={party}
            readOnly={readOnly}
            maxLength={120}
            onChange={(e) => setParty(e.target.value)}
            onBlur={() => {
              if (party.trim() !== (m.responsible_party ?? '').trim()) {
                saveResponsible(party, m.responsible_vendor_ids);
              }
            }}
            className="w-full border-0 border-b border-ink/15 bg-transparent px-0 py-1.5 text-[15px] text-ink outline-none focus:border-ink read-only:border-transparent"
          />
          {suppliers.length > 0 ? (
            <div className="mt-2">
              {/* The suppliers already on this moment, each with its ✕; the ones
                  not yet tagged wait in ONE dropdown — never a row of toggles. */}
              {m.responsible_vendor_ids.length > 0 ? (
                <ul className="mb-1.5 flex flex-wrap gap-1.5">
                  {suppliers
                    .filter((s) => m.responsible_vendor_ids.includes(s.vendor_id))
                    .map((s) => (
                      <li
                        key={s.vendor_id}
                        className="inline-flex min-h-9 items-center gap-1 rounded-full bg-ink pl-3 pr-1.5 text-xs text-cream"
                        data-moment-supplier={s.standing ?? ''}
                      >
                        {supplierOnItem(s)}
                        {readOnly ? (
                          <span className="w-1.5" />
                        ) : (
                          <button
                            type="button"
                            aria-label={`Untag ${s.vendor_name}`}
                            onClick={() =>
                              saveResponsible(
                                party,
                                m.responsible_vendor_ids.filter((id) => id !== s.vendor_id),
                              )
                            }
                            className="sn-dot-btn grid h-7 w-7 place-items-center rounded-full hover:bg-white/15"
                          >
                            <X aria-hidden className="h-3 w-3" />
                          </button>
                        )}
                      </li>
                    ))}
                </ul>
              ) : null}
              {!readOnly && suppliers.some((s) => !m.responsible_vendor_ids.includes(s.vendor_id)) ? (
                <PickMenu
                  label="Tag a supplier"
                  value={null}
                  dataAttr="data-moment-tag-supplier"
                  options={suppliers
                    .filter((s) => !m.responsible_vendor_ids.includes(s.vendor_id))
                    .map((s) => ({ key: s.vendor_id, label: supplierOnItem(s) }))}
                  onPick={(id) => saveResponsible(party, [...m.responsible_vendor_ids, id])}
                />
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {parts.length > 0 || canEdit ? (
        <div className="mt-4">
          <div className="flex items-center gap-1.5">
            <Eyebrow>Parts</Eyebrow>
            <Tip>Parts sit inside this moment and move with it. They show under the moment for guests and in the emcee script.</Tip>
          </div>
          <ul className="mt-1">
            {parts.filter((p) => !goneParts.has(p.block_id)).map((p) => {
              const ps = spanOf(p.start_at, p.end_at);
              const line = (
                <div className="flex min-h-11 items-center justify-between gap-2 border-b border-ink/[0.06] py-2 text-[13.5px]">
                  <span className="min-w-0 truncate">{p.label}</span>
                  <span className="font-mono text-xs text-ink/55">
                    {p.end_at ? formatClockRange(ps.startMin, ps.endMin) : formatClock(ps.startMin)}
                  </span>
                </div>
              );
              if (!canEdit) return <li key={p.block_id}>{line}</li>;
              /* 👈 A part's Delete is its swipe (owner 2026-11-03, "SWIPE LEFT TO DELETE ON EVERY LIST ROW") — it was a
                 small ✕ on the line. Same write; it waits out the Undo window (`deleteWithUndo`). The line is 44 px tall so the
                 revealed Delete's icon and word fit. */
              return (
                <SwipeToDelete
                  key={p.block_id}
                  as="li"
                  label={`Delete the part ${p.label}`}
                  radiusClass=""
                  /* Cream on a phone (the sheet's ground); a computer never shows the Delete behind it, and there the
                     panel is translucent white — so the front adds no band of its own. */
                  surfaceClass="bg-cream [@media(hover:hover)_and_(pointer:fine)]:bg-transparent"
                  onDelete={() =>
                    deleteWithUndo({
                      label: `“${p.label}” deleted`,
                      hide: () => setGoneParts((g) => new Set(g).add(p.block_id)),
                      restore: () =>
                        setGoneParts((g) => {
                          const next = new Set(g);
                          next.delete(p.block_id);
                          return next;
                        }),
                      commit: async () => {
                        await deleteScheduleBlock(toFormData({ event_id: eventId, block_id: p.block_id }));
                      },
                      failed: `Couldn’t delete “${p.label}”. It’s back — try again.`,
                    })
                  }
                >
                  {line}
                </SwipeToDelete>
              );
            })}
          </ul>
          {canEdit ? (
            <div className="mt-2 flex items-center gap-2">
              <input
                type="text"
                value={partLabel}
                maxLength={120}
                onChange={(e) => setPartLabel(e.target.value)}
                placeholder="＋ Add a part"
                aria-label="New part"
                className="min-w-0 flex-1 border-0 border-b border-ink/15 bg-transparent px-0 py-1.5 text-[13.5px] text-ink outline-none focus:border-ink"
              />
              <input
                type="time"
                step={300}
                value={partTime}
                onChange={(e) => setPartTime(e.target.value)}
                aria-label="When the part starts"
                className="w-[6.5rem] border-0 border-b border-ink/15 bg-transparent px-0 py-1.5 font-mono text-xs text-ink outline-none focus:border-ink"
              />
              <button
                type="button"
                onClick={addPart}
                disabled={!partLabel.trim()}
                className="h-9 rounded-full px-3 text-xs font-semibold text-terracotta-700 ring-1 ring-inset ring-terracotta/40 disabled:opacity-40"
              >
                Add
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      <label className="mt-4 block">
        <Eyebrow>Where</Eyebrow>
        <input
          type="text"
          ref={locationBox}
          defaultValue={m.location ?? ''}
          readOnly={readOnly}
          maxLength={200}
          onChange={live ? (e) => liveField('location', e.target.value) : undefined}
          onBlur={(e) => saveField('location', e.target.value)}
          className="w-full border-0 border-b border-ink/15 bg-transparent px-0 py-1.5 text-[15px] text-ink outline-none focus:border-ink read-only:border-transparent"
        />
      </label>

      <label className="mt-4 block">
        <Eyebrow>Notes</Eyebrow>
        <textarea
          rows={2}
          ref={notesBox}
          defaultValue={m.notes ?? ''}
          readOnly={readOnly}
          placeholder={readOnly ? undefined : 'What only the team needs to know'}
          onChange={live ? (e) => liveField('notes', e.target.value) : undefined}
          onBlur={(e) => saveField('notes', e.target.value)}
          className="w-full resize-none border-0 border-b border-ink/15 bg-transparent px-0 py-1.5 text-[13.5px] leading-normal text-ink outline-none focus:border-ink read-only:border-transparent"
        />
      </label>

      {canEdit ? (
        <div className="mt-6 flex flex-wrap items-center gap-2">
          {m.staged && canStage ? (
            <button
              type="button"
              onClick={() =>
                run([m.block_id], () =>
                  setBlockPrepVisibility(
                    toFormData({ event_id: eventId, block_id: m.block_id, visibility: 'couple_visible' }),
                  ),
                )
              }
              className="inline-flex h-10 items-center gap-1.5 rounded-full bg-terracotta-300 px-4 text-[13px] font-semibold text-ink dark:text-cream"
            >
              <Send aria-hidden className="h-3.5 w-3.5" /> Release to couple
            </button>
          ) : null}
          {m.parent_block_id === null ? (
            <button
              type="button"
              onClick={onShift}
              className="inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-[13px] font-semibold text-ink/80 ring-1 ring-inset ring-ink/15 hover:bg-ink/[0.06]"
            >
              <ArrowUpDown aria-hidden className="h-3.5 w-3.5" /> Shift everything after
            </button>
          ) : null}
          {inSheet ? null : confirmDelete ? (
              <span className="ml-auto flex items-center gap-1" data-moment-delete-ask="">
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="h-10 rounded-full px-3 text-[13px] font-semibold text-ink/70"
                >
                  Keep
                </button>
                <button
                  type="button"
                  onClick={() =>
                    removeMoment()
                  }
                  className="h-10 rounded-full bg-danger-700 px-3.5 text-[13px] font-semibold text-cream"
                >
                  {parts.length > 0 ? `Delete it and its ${parts.length} part${parts.length === 1 ? '' : 's'}` : 'Delete it'}
                </button>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="ml-auto inline-flex h-10 items-center gap-1.5 rounded-full px-2.5 text-[13px] font-semibold text-danger-700 hover:bg-danger-700/10"
              >
                <Trash2 aria-hidden className="h-3.5 w-3.5" /> Delete
              </button>
            )}
        </div>
      ) : null}

      {/* The step's sheet says nothing under its fields (no captions) — only a refusal. */}
      {canEdit ? (
        <p role="status" className={`mt-3 text-xs text-ink/55 ${save === 'error' ? '' : 'group-data-[details-mode=guided]/ws:hidden'}`} data-moment-status="">
          {save === 'saving' ? (
            'Saving…'
          ) : save === 'error' ? (
            <span className="font-medium text-danger-700">
              {lockedBy ? lockedLine(lockedBy) : `${failed ?? 'That change'} did not save, so it is back as it was. Try again.`}
            </span>
          ) : save === 'saved' ? (
            <>
              <b className="font-semibold text-success-700">Saved</b> · every change saves as you make it
            </>
          ) : (
            'Every change saves as you make it'
          )}
        </p>
      ) : null}

      {/* 🗂 The sheet's two answers, in the thumb zone (frame 19b: Delete it · Save). Every change has already saved as
          it was made, so the main answer says what it does — Done; Delete asks once, in the same place. */}
      {inSheet ? (
        <SheetFoot>
          {canEdit && confirmDelete ? (
            <>
              <ActionButton tone="neutral" icon={X} label="Keep" onClick={() => setConfirmDelete(false)} />
              <ActionButton
                tone="danger"
                main
                icon={Trash2}
                label={parts.length > 0 ? `Delete it and its ${parts.length} part${parts.length === 1 ? '' : 's'}` : 'Delete it'}
                onClick={() =>
                  removeMoment()
                }
              />
            </>
          ) : (
            <>
              {canEdit ? (
                <ActionButton tone="danger" icon={Trash2} label="Delete it" onClick={() => setConfirmDelete(true)} />
              ) : (
                <span aria-hidden />
              )}
              <ActionButton tone="brand" main icon={Check} label="Done" onClick={onClose} />
            </>
          )}
        </SheetFoot>
      ) : null}
    </div>
  );
}
