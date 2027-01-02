'use client';

/**
 * 📋 THE EVENT DAY AS A LIST (event chapters slice 8 — owner-approved brief SCHEDULE_SLICES_8_10_BRIEF_2026-11-05; the
 * prototype `prototypes/schedule_redesign_2026-11-04.html`, frames (a) at rest · (b) the day, live · (c) filtered).
 *
 * Where chapters are drawn, the day is no longer an hour grid of giant blocks: each chapter is a row sized by its
 * content — its start large and its end small (the app font with tabular figures, never monospace), its venue, its suppliers' faces (dashed = has not picked yet) and count, and its moments inline.
 * The lines between chapters say how long is free, and where to travel. On the day, the running chapter wears a
 * terracotta top line and "Happening now · 6:12 PM". No 👁 on a row: who sees a chapter is inside its ⓘ.
 *
 * Rows: a tap opens the chapter; a swipe left removes it with Undo (the page's own warning). No row buttons.
 *
 * 🧭 SIMPLEST SCHEDULE (owner 3 Dec 2026, drawing `prototypes/schedule_simplest_2026-12-03/`):
 *   · no tinted spine on a row (the 23 Nov ruling against a coloured side stripe; owner kept it removed, 3 Dec);
 *   · the chapters with no time are the list's LAST GROUP, "Time not set · N", INSIDE the list and above "+ Add a
 *     chapter" — each with ONE press, Set time (the house time row: the wheel on a phone, a visible box on a desktop);
 *   · a desktop row says how many moments; the moments themselves are in the pane beside it (a phone keeps them inline);
 *   · the chapter the desktop's middle shows is marked on its row.
 * Pure rules: `lib/day-list.ts`. 🔒 app/dashboard/[eventId]/schedule/the-day-is-a-list-of-chapters.test.ts
 */
import { useEffect, useRef, useState } from 'react';
import { SwipeToDelete } from '@/app/_components/swipe-to-delete';
import { TimeRow } from '@/app/_components/form-row-time';
import { FormRows } from '@/app/_components/form-row';
import { draggedStart } from '@/lib/chapter-move';
import { formatCount } from '@/lib/format-number';
import { shortClock, unsetWords, type DayListRow, type ListChapterRow } from '@/lib/day-list';

/** A chapter with no time, as the list's last group draws it. */
export type UnsetChapter = { id: string; label: string; location: string | null; suppliers: number; moments: number };

const momentsWords = (n: number) => (n === 0 ? 'No moments yet' : `${formatCount(n)} moment${n === 1 ? '' : 's'}`);

/** ↕ The desktop board (slice 10): ≥1280 with a fine pointer only — never a tablet or a phone. */
export const BOARD_QUERY = '(min-width: 1280px) and (pointer: fine)';
/** A drag reads one pixel as one minute, snapped to 5 (`draggedStart`). It starts past this many pixels, so a tap opens. */
const DRAG_FROM_PX = 6;

function useBoard(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia(BOARD_QUERY);
    const read = () => setOn(mq.matches);
    read();
    mq.addEventListener?.('change', read);
    return () => mq.removeEventListener?.('change', read);
  }, []);
  return on;
}

export function DayList({
  rows,
  canEdit,
  onOpen,
  onDelete,
  onMove,
  onAdd,
  shownId = null,
  unset = [],
  onSetTime,
  suppliersUnread = false,
  over = false,
}: {
  /** 🖥 The chapter the desktop's middle shows — its row is marked there. */
  shownId?: string | null;
  /** ⏰ The chapters with no time yet — the list's last group (never outside it). */
  unset?: readonly UnsetChapter[];
  /** ⏰ Set time — keep the picked time ('' = still none). Absent = the row only reads. */
  onSetTime?: (chapterId: string, hhmm: string) => Promise<{ ok: true } | { ok: false; error?: string }>;
  rows: readonly DayListRow[];
  canEdit: boolean;
  onOpen: (chapterId: string) => void;
  onDelete: (chapterId: string) => void;
  /** ↕ The desktop board: a chapter dragged by N minutes (snapped to 5). Absent = no drag. */
  onMove?: (chapterId: string, minutes: number) => void;
  /** 🖥 A desktop's "+ Add a chapter" is the list's last row (slice 10); elsewhere it is the floating pill. */
  onAdd?: () => void;
  /** This person may not read the suppliers, or they could not be read: no row counts them, so none says "none yet". */
  suppliersUnread?: boolean;
  /** 🏁 The Day has closed: a chapter nobody was on says nothing, never "No supplier yet". */
  over?: boolean;
}) {
  const board = useBoard();
  const drag = canEdit && board && onMove ? onMove : null;
  return (
    <ol data-day-list={rows.filter((r) => r.kind === 'chapter').length + unset.length} className="font-sans">
      {rows.map((r) =>
        r.kind === 'gap' ? (
          <li key={r.id} data-day-gap="" className="grid grid-cols-[5.25rem_1fr] items-center py-2 text-[12.5px] text-ink/50">
            <span className="tabular-nums">{r.length}</span>
            <span className="border-l border-dashed border-ink/15 pl-3">{r.words}</span>
          </li>
        ) : (
          <li key={r.id} className="border-b border-ink/10 last:border-b-0">
            {canEdit ? (
              <SwipeToDelete label={`Delete ${r.chapter.label}`} onDelete={(close) => { close(); onDelete(r.id); }} radiusClass="rounded-none" surfaceClass="bg-page">
                <ChapterRow r={r} onOpen={onOpen} onMove={drag} shown={r.id === shownId} quiet={suppliersUnread || (over && r.faces.length === 0)} />
              </SwipeToDelete>
            ) : (
              <ChapterRow r={r} onOpen={onOpen} shown={r.id === shownId} quiet={suppliersUnread || (over && r.faces.length === 0)} />
            )}
          </li>
        ),
      )}
      {unset.length > 0 ? (
        <li data-chapters-tba="" className="border-t border-ink/10 pt-3">
          <p className="pb-1 text-xs uppercase tracking-[0.06em] text-ink/60" data-day-unset-head="">
            {unsetWords(unset.length)}
          </p>
          <ul>
            {unset.map((u) => (
              <li key={u.id} className="border-b border-ink/10">
                {canEdit ? (
                  <SwipeToDelete label={`Delete ${u.label}`} onDelete={(close) => { close(); onDelete(u.id); }} radiusClass="rounded-none" surfaceClass="bg-page">
                    <UnsetRow u={u} onOpen={onOpen} onSetTime={onSetTime} shown={u.id === shownId} quiet={suppliersUnread || (over && u.suppliers === 0)} />
                  </SwipeToDelete>
                ) : (
                  <UnsetRow u={u} onOpen={onOpen} shown={u.id === shownId} quiet={suppliersUnread || (over && u.suppliers === 0)} />
                )}
              </li>
            ))}
          </ul>
        </li>
      ) : null}
      {onAdd ? (
        <li className="hidden xl:block">
          <button type="button" onClick={onAdd} data-day-add-row="" className="sn-press flex min-h-12 w-full items-center gap-2 py-3 text-[15px] font-semibold text-sn-accent">
            + Add a chapter
          </button>
        </li>
      ) : null}
    </ol>
  );
}

/** ⏰ A chapter with no time: its name (a press opens it) and ONE press, Set time. No venue words when it has none. */
function UnsetRow({
  u,
  onOpen,
  onSetTime,
  shown,
  quiet,
}: {
  quiet?: boolean;
  u: UnsetChapter;
  onOpen: (id: string) => void;
  onSetTime?: (chapterId: string, hhmm: string) => Promise<{ ok: true } | { ok: false; error?: string }>;
  shown: boolean;
}) {
  return (
    <div className={`grid grid-cols-[5.25rem_1fr_auto] items-center gap-0 py-3 lg:rounded-md lg:px-3 ${shown ? 'lg:bg-ink/[0.05]' : ''}`} data-chapter-tba={u.id} data-day-shown={shown ? '' : undefined}>
      <span aria-hidden />
      <button type="button" onClick={() => onOpen(u.id)} className="sn-press min-w-0 py-1 text-left" aria-label={`Open ${u.label}`}>
        <span className="block text-sn-xl font-semibold leading-tight text-ink">{u.label}</span>
        {u.location?.trim() ? <span className="block text-sn-md text-ink/60">{u.location.trim()}</span> : null}
        {quiet ? null : <span className="block text-sn-md text-ink/60">{u.suppliers > 0 ? `${formatCount(u.suppliers)} supplier${u.suppliers === 1 ? '' : 's'}` : 'No supplier yet'}</span>}
        <span className="hidden text-sn-md text-ink/60 lg:block">{momentsWords(u.moments)}</span>
      </button>
      {onSetTime ? (
        <span className="pl-2 [&_[data-form-row-name]]:sr-only" data-day-set-time={u.id}>
          <FormRows width="auto">
            <TimeRow name="Set time" value="" empty="Set time" onKeep={(t) => (t ? onSetTime(u.id, t) : { ok: true })} data="chapter-set-time" />
          </FormRows>
        </span>
      ) : null}
    </div>
  );
}

function ChapterRow({
  r,
  onOpen,
  onMove = null,
  shown = false,
  quiet = false,
}: {
  quiet?: boolean;
  r: ListChapterRow;
  onOpen: (id: string) => void;
  onMove?: ((id: string, minutes: number) => void) | null;
  shown?: boolean;
}) {
  // ↕ The desktop board: drag the band up or down to a new start; the start shows where it will land.
  const grab = useRef<{ y: number; moved: boolean } | null>(null);
  const [minutes, setMinutes] = useState<number | null>(null);
  const canDrag = Boolean(onMove) && !r.chapter.time_tba;
  const landing = minutes !== null ? draggedStart(r.chapter.start_at, minutes) : null;
  return (
    <button
      type="button"
      data-day-chapter={r.id}
      data-day-now={r.now ? '' : undefined}
      data-day-draggable={canDrag ? '' : undefined}
      onPointerDown={(e) => {
        if (!canDrag || e.button !== 0) return;
        // A drag never selects the page's words.
        e.preventDefault();
        grab.current = { y: e.clientY, moved: false };
        e.currentTarget.setPointerCapture?.(e.pointerId);
      }}
      onPointerMove={(e) => {
        const g = grab.current;
        if (!g) return;
        const dy = e.clientY - g.y;
        if (!g.moved && Math.abs(dy) < DRAG_FROM_PX) return;
        g.moved = true;
        setMinutes(Math.round(dy / 5) * 5);
      }}
      onPointerUp={() => {
        const g = grab.current;
        grab.current = null;
        if (g?.moved && minutes !== null && minutes !== 0) onMove?.(r.id, minutes);
        if (g?.moved) setTimeout(() => setMinutes(null), 0);
      }}
      onPointerCancel={() => {
        grab.current = null;
        setMinutes(null);
      }}
      onClick={(e) => {
        // A drag is not a tap: it never opens the chapter.
        if (minutes !== null) {
          e.preventDefault();
          return;
        }
        onOpen(r.id);
      }}
      aria-label={`${r.chapter.label}, ${r.start} ${r.end}`}
      data-day-shown={shown ? '' : undefined}
      className={`sn-press grid w-full grid-cols-[5.25rem_1fr] gap-0 py-4 text-left lg:rounded-md lg:px-3 ${shown ? 'lg:bg-ink/[0.05]' : ''} ${r.now ? 'border-t-2 border-sn-accent' : ''} ${canDrag ? 'cursor-grab select-none active:cursor-grabbing' : ''} ${landing ? 'rounded-md ring-2 ring-sn-accent' : ''}`}
    >
      {/* ⏱ Start big, end small, then the length — tabular figures in the app font. */}
      <span className="pr-2 tabular-nums">
        <span className={`block whitespace-nowrap text-[16px] font-semibold leading-tight ${landing ? 'text-sn-accent' : 'text-ink'}`} data-day-start="">
          {landing ? shortClock(`${landing.day}T${landing.hhmm}:00.000Z`) : r.start}
        </span>
        {landing ? <span className="block text-[11px] text-ink/55" data-day-drag-hint="">snaps to 5 min</span> : null}
        <span className="block text-[12.5px] leading-snug text-ink/60">{r.end}</span>
        {r.length ? <span className="block text-[11.5px] leading-snug text-ink/45">{r.length}</span> : null}
      </span>
      <span className="relative min-w-0 pl-3">
        {r.nowWords ? (
          <span className="block text-[12px] font-semibold text-sn-accent" data-day-now-words="">
            {r.nowWords}
          </span>
        ) : null}
        <span className="block text-[17px] font-semibold leading-tight text-ink">{r.chapter.label}</span>
        {/* R3 (owner 27 Nov): no "Venue TBA" placeholder — a chapter with no venue simply says none. */}
        {r.chapter.location?.trim() ? <span className="block truncate text-[13px] text-ink/60">{r.chapter.location.trim()}</span> : null}
        {/* 👥 Who is on it: faces and a count; a dashed face has not picked this chapter yet. */}
        <span className="mt-1.5 flex items-center gap-1.5" data-day-faces={r.faces.length}>
          {r.faces.slice(0, 5).map((f) => (
            <span
              key={f.id}
              title={f.picking ? `${f.name} hasn’t picked a chapter yet` : f.name}
              data-day-face={f.picking ? 'picking' : 'on'}
              className={`grid h-6 w-6 place-items-center rounded-full text-[10px] font-semibold ${
                f.picking ? 'border border-dashed border-ink/35 text-ink/55' : 'bg-ink/[0.07] text-ink/75'
              }`}
            >
              {f.initials}
            </span>
          ))}
          {quiet ? null : <span className="text-[12.5px] text-ink/55">{r.facesWords}</span>}
        </span>
        {/* 🖥 A desktop row says how many; the moments are in the pane beside it. */}
        <span className="mt-1 hidden text-sn-md text-ink/60 lg:block" data-day-moment-count="">
          {momentsWords(r.moments.length)}
        </span>
        {r.moments.length > 0 ? (
          <span className="mt-2 block border-t border-ink/10 md:grid md:grid-cols-2 md:gap-x-6 lg:hidden" data-day-moments="">
            {r.moments.map((m) => (
              <span key={m.id} data-day-moment={m.id} className="grid grid-cols-[3.5rem_1fr] border-b border-ink/10 py-2 md:last:border-b">
                <span className="text-[14px] tabular-nums text-ink/80">{m.time}</span>
                <span className="min-w-0">
                  <span className={`block text-[15px] leading-snug ${m.backstage ? 'text-ink/60' : 'text-ink'}`}>
                    {m.backstage ? <span className="mr-1.5 text-[10.5px] uppercase tracking-[0.08em] text-gold-deep">Backstage</span> : null}
                    {m.title}
                    {m.now ? <span className="ml-2 text-[10.5px] font-bold uppercase tracking-[0.12em] text-sn-accent">Now</span> : null}
                  </span>
                  {m.sub ? <span className="block truncate text-[12.5px] text-ink/55">{m.sub}</span> : null}
                </span>
              </span>
            ))}
          </span>
        ) : null}
      </span>
    </button>
  );
}
