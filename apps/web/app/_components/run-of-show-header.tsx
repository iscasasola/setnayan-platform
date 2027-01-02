'use client';

import { useCallback, useEffect, useId, useRef, useState, useTransition, type ReactNode } from 'react';
import { Radio, ChevronRight, CheckCircle2 } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import {
  deriveRunOfShow,
  driftLabel,
  partsAhead,
  type RunOfShowBlock,
  RUN_OF_SHOW_OVER,
} from '@/lib/run-of-show';

/**
 * What a caller that draws the header ITSELF is handed (`draw`) — the same run-state and the same realtime channel;
 * only the drawing is the caller's (the supplier's event day, supplier pages
 * set two, 21 Nov 2026). `empty` is the couple's program with no moment in it. It carries no advance press: the
 * one caller never runs the timeline — a caller that would must be handed `onAdvance` here first.
 */
export type RunOfShowDraw = {
  current: RunOfShowBlock | null;
  next: RunOfShowBlock | null;
  allDone: boolean;
  /** The day is long past, whatever was pressed on it (`over`). */
  over: boolean;
  notStarted: boolean;
  /** The realtime channel is keeping up ("Live · watching") — false = "Syncing". */
  live: boolean;
  ahead: boolean;
  startsOnWords: string | null;
  drift: string | null;
  driftMinutes: number | null;
  empty: boolean;
  /** A moment's wall-clock time, as the couple wrote it (`fmtTime`). */
  time: (iso: string | null) => string;
  /** A real instant — when a part was started — on the venue's clock (`fmtInstant`). */
  instant: (iso: string) => string;
  /** Everything still to come, in program order; its first is `next`. */
  later: RunOfShowBlock[];
  /** The whole program, as it runs now. */
  blocks: RunOfShowBlock[];
};
import { advanceScheduleBlock, fetchRunOfShowBlocks } from '@/app/_actions/run-of-show';
import { applyGuestBlockChange, type BlockChange } from '@/lib/run-of-show-live';
import { herdDelay, jittered } from '@/lib/live-day-timing';
import { nextTimeIsAhead, venueTimeOf } from '@/lib/day-moment';
import { useStripOnThePage } from '@/lib/the-day-answer';
import { pauseWhileHidden } from '@/lib/tab-return';
import { useSaveLoader } from '@/components/sd-loader';
import { DEFAULT_EVENT_TZ } from '@/lib/schedule';

/**
 * Shared "now / next / running ±N min" run-of-show header.
 *
 * Rendered on the couple Schedule page, the vendor client workspace, and the
 * day-of guest card — all three read the SAME run-state on event_schedule_blocks
 * (run_state / actual_start_at, migration 20270321980372). The header keeps
 * itself current in real time by subscribing to Supabase Realtime on
 * event_schedule_blocks (cron-free, modeled on BudgetLiveSummaryCard): any
 * INSERT/UPDATE/DELETE re-pulls the blocks via a server action, so advancing on
 * one device lights up on every open surface within ~500ms.
 *
 * `canAdvance` gates the "Start next" / "End & advance" control.
 *
 * ⚠ IT IS NOT AN AUTHORIZATION BOUNDARY, AND IT IS WIDER THAN THE SERVER.
 * The vendor client workspace passes it as a bare literal, so every booked
 * supplier sees the control; the server action then narrows to host/couple ∪
 * schedule-delegate ∪ the BOOKED COORDINATOR ∪ admin. The DATABASE rpc is wider
 * still (it admits any booked vendor) — so "allowed by the RPC" says nothing
 * about whether a press will work. `lib/run-of-show-advance.ts` is the narrowing
 * that decides, and this header now SHOWS what it decided. See `onAdvance`.
 *
 * The RPC is single-winner + idempotent, so a stray click from a second device
 * is a benign no-op.
 *
 * `initial` is computed in the server render so the header shows correct state
 * on first paint before the channel connects.
 */
/** A guest's re-read (a reconnect, or a change its payload could not settle) lands somewhere in this window. */
const GUEST_REREAD_SPREAD_MS = 10_000;
/** A guest's header asks for the run of show this often while looked at (± 20 %) — EV1, no socket for guests. */
export const GUEST_POLL_MS = 30_000;
/** …and only while a line of the programme starts within this of now (the day itself). */
const GUEST_POLL_DAY_WINDOW_MS = 18 * 60 * 60_000;

export function RunOfShowHeader({
  eventId,
  initial,
  canAdvance = false,
  compact = false,
  variant = 'card',
  forGuests = false,
  onAnswer,
  draw,
  startsOnWords = null,
  over = false,
}: {
  /**
   * 🗓 RW-87 (walk 13 Nov 2026): the day's words ("Fri, Dec 18") while the event is still AHEAD — handed in by the page,
   * which knows the event's date and today in Manila. Then the Now box says when the run of show starts, instead of
   * "Not started yet" 179 days early. Null (the default, and on the day itself) = as shipped.
   */
  startsOnWords?: string | null;
  /** The page knows the day is over (`runOfShowIsOver`): then it says so, and there is no Now, Up next or advance press. */
  over?: boolean;
  eventId: string;
  initial: RunOfShowBlock[];
  canAdvance?: boolean;
  compact?: boolean;
  /**
   * 🔒 The guests' schedule sets this. `initial` there is already only what a
   * guest may see; the realtime refetch must ask by the same rule, or the first
   * change on the day brings the role-only moments back into Now / Up next
   * (`fetchRunOfShowBlocks`, `onlyWhatGuestsMaySee`).
   */
  forGuests?: boolean;
  /** A guest's page hands each answer on to its other lines (`lib/the-day-answer.ts`), so they move with the strip. */
  onAnswer?: (blocks: readonly RunOfShowBlock[]) => void;
  /**
   * `strip` — the Schedule rebuild's ONE live strip (2026-09-27, prototype
   * `schedule_redesign_2026-09-25.html` § "the live strip"): Now and Up next
   * merged into one row, with a single "Done — start …" press. Same run-state,
   * same realtime channel, same advance action and refusal notice — only the
   * drawing differs. Every other caller keeps the card, byte-identically.
   */
  variant?: 'card' | 'strip';
  /** The caller draws it (see `RunOfShowDraw`); every other caller keeps the card or the strip, byte-identically. */
  draw?: (run: RunOfShowDraw) => ReactNode;
}) {
  const [blocks, setBlocks] = useState<RunOfShowBlock[]>(initial);
  /*
    🗓 AHEAD OF THE DAY (owner, 17 Nov: "Run of show · LIVE" and "Up next" on an event 176 days away). `startsOnWords`
    is the page's own day-of check (set only while the event's date is after today in Manila — RW-87). While it is set
    the header is a plan, not a broadcast: no "Live"/"Syncing" badge (that word is the realtime channel's state, and on
    a day months off it read as "this is happening now"), and the second box names the FIRST moment, not "Up next".
  */
  const ahead = startsOnWords != null;
  const [live, setLive] = useState(false);
  /** What the last press was told. Null while nothing has been refused. */
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const save = useSaveLoader();
  // A wall-clock tick (60s) so the drift label re-reads "now" even without a
  // realtime event — purely cosmetic; run-state is the source of truth.
  const [, setTick] = useState(0);

  // By what it SAYS, not by the array: a page that only ticked hands over the same rows in a new list, and that put the
  // strip back to the part the page was loaded with until its next ask.
  const given = JSON.stringify(initial);
  useEffect(() => {
    setBlocks(JSON.parse(given) as RunOfShowBlock[]);
  }, [given]);
  const onAnswerRef = useRef(onAnswer);
  onAnswerRef.current = onAnswer;
  useStripOnThePage(forGuests);

  useEffect(() => {
    const id = setInterval(() => setTick((n) => n + 1), 60_000);
    return () => clearInterval(id);
  }, []);

  const refetch = useCallback(async () => {
    const fresh = await fetchRunOfShowBlocks(eventId, forGuests);
    if (fresh) setBlocks(fresh);
  }, [eventId, forGuests]);

  /*
    🧯 A GUEST'S HEADER READS NOTHING ON A CHANGE (2026-10-18, live-day polling · lib/run-of-show-live.ts).
    Every guest's phone hears every change; answering each with a re-read made one advance by the coordinator into a
    database read from EVERY phone in the same half second. A guest's header applies the row it was sent, behind the
    guests' fence. Only a payload that cannot settle it re-reads — and that re-read, like the one after a reconnect
    (a dropped venue Wi-Fi reconnects every phone at once), waits a random moment first (`herdDelay`). Hosts,
    suppliers and the coordinator — a handful of screens — re-read at once, as before.
  */
  const blocksRef = useRef(blocks);
  blocksRef.current = blocks;
  const rereadTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reread = useCallback(() => {
    if (!forGuests) {
      void refetch();
      return;
    }
    if (rereadTimer.current) return;
    rereadTimer.current = setTimeout(() => {
      rereadTimer.current = null;
      void refetch();
    }, herdDelay(GUEST_REREAD_SPREAD_MS));
  }, [forGuests, refetch]);
  useEffect(
    () => () => {
      if (rereadTimer.current) clearTimeout(rereadTimer.current);
    },
    [],
  );
  const onChange = useCallback(
    (change: BlockChange) => {
      if (!forGuests) {
        void refetch();
        return;
      }
      const next = applyGuestBlockChange(blocksRef.current, change);
      if (next) setBlocks(next);
      else reread();
    },
    [forGuests, refetch, reread],
  );

  /*
    📵 A GUEST'S PHONE HOLDS NO SOCKET (EV1 · owner 2026-10-28, DECISION_LOG "NO EVENT HUB MAY CRASH": guests never hold
    a live connection; live/Realtime only for the few event workers). Realtime evaluates the row's RLS for EVERY
    subscriber on EVERY advance, so a venue of guests each holding `postgres_changes` was the costliest thing on the
    day. A guest's header now asks `/api/live/run-of-show/<event>` — one remembered answer per event, CDN-held for an
    open event — every ~30 s (± 20 %) while it is looked at and the programme is today, and the moment it is looked at
    again. The coordinator, hosts and suppliers keep the socket below.
  */
  useEffect(() => {
    if (!forGuests) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | null = null;
    // The badge says what it always said to a guest — "Live" while the header is keeping up, "Syncing" after a
    // missed ask — now from the last ask rather than a socket's state.
    setLive(true);
    const today = () =>
      blocksRef.current.some((b) => Math.abs(new Date(b.start_at).getTime() - Date.now()) < GUEST_POLL_DAY_WINDOW_MS);
    const ask = async () => {
      if (document.visibilityState !== 'visible' || !today()) return;
      try {
        const res = await fetch(`/api/live/run-of-show/${encodeURIComponent(eventId)}`);
        if (!res.ok) throw new Error(String(res.status)); // a refusal or a blip: keep what is shown, ask again later
        const answer = (await res.json()) as { blocks?: (RunOfShowBlock & { place_withheld?: boolean })[] };
        // 🔒 Before the day the one shared answer keeps the typed places back; what this page was already given stays.
        if (alive && Array.isArray(answer.blocks)) {
          onAnswerRef.current?.(answer.blocks);
          const known = new Map(blocksRef.current.map((b) => [b.block_id, b.location]));
          setBlocks(answer.blocks.map((b) => (b.place_withheld ? { ...b, location: known.get(b.block_id) ?? null } : b)));
        }
        if (alive) setLive(true);
      } catch {
        // Venue Wi-Fi — the next ask covers it.
        if (alive) setLive(false);
      }
    };
    const schedule = () => {
      timer = setTimeout(() => {
        timer = null;
        void ask().finally(() => {
          if (alive) schedule();
        });
      }, jittered(GUEST_POLL_MS));
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') void ask();
    };
    schedule();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [forGuests, eventId]);

  const subscribedOnce = useRef(false);
  // 🔀 One topic per header: two on one screen (a page and the pane beside it) would share a channel and throw.
  const instance = useId().replace(/[^A-Za-z0-9]/g, '');
  useEffect(() => {
    // Guests never subscribe — see above. Only the event's workers hold this socket.
    if (forGuests) return;
    const supabase = createClient();
    // 🔌 A pocketed phone lets the channel go after a while (`pauseWhileHidden`) — on the day that is most of the
    // guests' phones. Looking again opens it, and the re-SUBSCRIBED below re-reads (spaced out for guests).
    return pauseWhileHidden(() => {
      const channel = supabase
        .channel(`run-of-show-${eventId}:${instance}`)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'event_schedule_blocks',
            filter: `event_id=eq.${eventId}`,
          },
          (change) => {
            onChange(change as BlockChange);
          },
        )
        .subscribe((status) => {
          if (status === 'SUBSCRIBED') {
            setLive(true);
            if (subscribedOnce.current) reread();
            subscribedOnce.current = true;
          } else {
            setLive(false);
          }
        });
      return () => supabase.removeChannel(channel);
    });
  }, [eventId, onChange, reread, forGuests, instance]);

  const { current, next, driftMinutes, allDone, notStarted } = deriveRunOfShow(
    blocks,
    undefined,
    DEFAULT_EVENT_TZ,
  );

  // Nothing to show if the couple hasn't built a timeline (a caller that draws it is told so, below).
  if (blocks.length === 0 && !draw) return null;

  // 🔑 THE RESULT IS THE POINT — DO NOT DISCARD IT AGAIN.
  //
  // `advanceScheduleBlock` narrows to host/couple ∪ schedule-delegate ∪ the
  // BOOKED COORDINATOR ∪ admin (lib/run-of-show-advance.ts), and it returns a
  // refusal rather than throwing. `canAdvance` used to be passed as a LITERAL on
  // the vendor client workspace, so EVERY booked supplier — photographer,
  // caterer, florist — saw this button, and the returned status was awaited and
  // thrown away: a supplier pressed "Start next", watched the saving loader run,
  // and the timeline simply did not move. No error, no explanation, nothing to
  // distinguish a refusal from a failed network.
  //
  // That literal is gone (the workspace now computes the coordinator tile) and
  // the database refuses the rest outright (migration 20271227867922). Neither
  // retires this branch. `canAdvance` is a PREDICTION made on the server at
  // render time and this is a live day-of surface: a booking can end, a grant
  // can be withdrawn, and a tab can be open for hours. A refusal must stay
  // visible — a guard that refuses without saying so is indistinguishable from
  // one that passed, which is how this survived review in the first place:
  // every pass was made as the coordinator, for whom the button works.
  const onAdvance = (blockId: string) => {
    setNotice(null);
    startTransition(async () => {
      /* 📵 A press that never answered (no signal, a 5xx) is SAID here like any refusal — `save.run` rethrows, and
         thrown into this transition it replaced the whole page with the app's error screen, on the day. */
      try {
        const result = await save.run(() => advanceScheduleBlock(eventId, blockId), {
          steps: ['Advancing the timeline'],
          hint: 'Saving',
        });
        // `ok` ended this part and `started` started the first one; `already` was moved by somebody else, and the re-read
        // below shows it. Anything else has to say something — and a refusal carries its own sentence, so prefer it
        // over a generic one.
        if (result && !['ok', 'started', 'already'].includes(result.status)) {
          setNotice(result.message ?? 'That didn’t go through. Please try again.');
        }
      } catch {
        setNotice('That didn’t go through. Please try again.');
      }
      /* The list is re-read either way — an answer lost on the way back may still have moved the timeline, and the
         press names its block, so the rows must show what is true before anyone presses again. A re-read that fails
         says nothing new: the live subscription above re-reads on the next change. */
      await refetch().catch(() => undefined);
    });
  };

  // A caller that draws the header itself is handed the run-state (and told when it is empty) — the card and the strip never run.
  if (draw) {
    return (
      <>
        {draw({
          current: current ?? null,
          next: next ?? null,
          allDone,
          over,
          notStarted,
          live,
          ahead,
          startsOnWords: startsOnWords ?? null,
          drift: driftLabel(driftMinutes),
          driftMinutes: driftMinutes ?? null,
          empty: blocks.length === 0,
          time: fmtTime,
          instant: fmtInstant,
          later: partsAhead(blocks),
          blocks,
        })}
      </>
    );
  }

  // advance_schedule_block handles both START (target upcoming + nothing live →
  // light it) and ADVANCE (target live → done + next live), so the control calls
  // the same action on whichever block is actionable: the current live block to
  // advance, or the next upcoming block to start the show.
  // How late the day runs is for the hosts and their team: a guest reads when the part really began, and the next
  // part's time only while it is still ahead (the card on the same page says the same, `day-now-next.tsx`).
  const drift = forGuests ? null : driftLabel(driftMinutes);
  const nowTime = (b: RunOfShowBlock) => {
    const since = forGuests && b.actual_start_at ? venueTimeOf(b.actual_start_at, DEFAULT_EVENT_TZ) : null;
    return since ? `since ${since}` : fmtTime(b.start_at);
  };
  const nextTime = (b: RunOfShowBlock) => (forGuests && !notStarted && !nextTimeIsAhead(b.start_at, DEFAULT_EVENT_TZ, Date.now()) ? null : fmtTime(b.start_at));

  if (variant === 'strip') {
    const doneCount = blocks.filter((b) => b.run_state === 'done').length;
    const progress = blocks.length > 0 ? Math.round((doneCount / blocks.length) * 100) : 0;
    const target = current ?? next;
    const pressLabel = current
      ? next
        ? `Done — start ${trim(next.label)}`
        : `Finish ${trim(current.label)}`
      : next
        ? `Start ${trim(next.label)}`
        : null;
    return (
      <section
        aria-label="Run of show"
        className="relative flex flex-wrap items-center gap-x-5 gap-y-2 rounded-2xl bg-white/70 px-4 pb-3.5 pt-3 shadow-[0_1px_2px_rgba(40,34,24,0.05),0_18px_40px_-26px_rgba(30,26,18,0.4)] sm:px-6"
      >
        {over || allDone ? (
          <p className="flex items-center gap-2 text-sm text-ink/70">
            <CheckCircle2 aria-hidden className="h-4 w-4 text-success-600" />
            {over ? RUN_OF_SHOW_OVER : 'Every moment is done.'}
          </p>
        ) : (
          <>
            <div className="flex min-w-0 flex-[1_1_100%] items-center gap-3 sm:flex-initial">
              <span
                aria-hidden
                className={`h-2 w-2 flex-none rounded-full ${current ? 'animate-pulse bg-mulberry' : 'bg-ink/25'}`}
              />
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-mulberry">{notStarted && startsOnWords ? 'Starts' : 'Now'}</p>
                <p className="truncate font-display text-xl leading-tight text-ink sm:text-2xl">
                  {current ? current.label : notStarted ? (startsOnWords ?? 'Not started yet') : 'Between moments'}
                </p>
                {current ? (
                  <p className="mt-0.5 flex flex-wrap gap-x-2 text-xs text-ink/55">
                    <span className="font-mono">{fmtTime(current.start_at)}</span>
                    {current.actual_start_at ? (
                      <span>started {fmtInstant(current.actual_start_at)}</span>
                    ) : null}
                    {drift ? (
                      <span
                        className={`font-semibold ${driftMinutes && driftMinutes > 0 ? 'text-danger-700' : 'text-success-700'}`}
                      >
                        {drift}
                      </span>
                    ) : null}
                  </p>
                ) : null}
              </div>
            </div>
            <span aria-hidden className="hidden h-9 w-px bg-ink/10 sm:block" />
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-ink/45" data-run-of-show-next={ahead ? 'first' : 'next'}>
                {ahead ? 'First moment' : 'Up next'}
              </p>
              <p className="truncate text-sm font-semibold text-ink/80 sm:text-base">
                {next ? next.label : 'Nothing after this'}
              </p>
              {next ? (
                <p className="hidden text-xs text-ink/55 sm:block">
                  <span className="font-mono">{fmtTime(next.start_at)}</span>
                  {next.location ? ` · ${next.location}` : ''}
                </p>
              ) : null}
            </div>
            <div className="flex items-center gap-2 sm:ml-auto">
              {canAdvance && target && pressLabel ? (
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => onAdvance(target.block_id)}
                  className="inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-full bg-ink px-4 text-[13px] font-semibold text-cream disabled:opacity-50"
                >
                  {pressLabel}
                  <ChevronRight aria-hidden className="h-4 w-4" />
                </button>
              ) : ahead || over ? null : (
                <span
                  className="text-[10px] font-bold uppercase tracking-[0.16em] text-ink/45"
                  title={live ? 'Updating in real time' : 'Reconnecting…'}
                  data-run-of-show-live=""
                >
                  {live ? 'Live · watching' : 'Syncing'}
                </span>
              )}
            </div>
          </>
        )}
        {notice ? (
          <p role="status" className="w-full text-xs font-medium text-mulberry-600">
            {notice}
          </p>
        ) : null}
        <div aria-hidden className="absolute inset-x-4 bottom-0 h-0.5 bg-ink/[0.06] sm:inset-x-6">
          <i className="absolute inset-y-0 left-0 bg-mulberry" style={{ width: `${progress}%` }} />
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="Run of show"
      className={`rounded-2xl border border-terracotta/25 bg-terracotta/[0.04] ${
        compact ? 'p-3' : 'p-4 sm:p-5'
      }`}
    >
      <header className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Radio aria-hidden className="h-4 w-4 text-terracotta" strokeWidth={1.75} />
          <h2 className="font-mono text-[11px] uppercase tracking-[0.2em] text-ink/60">
            Run of show
          </h2>
        </div>
        {ahead || over ? null : (
          <span
            className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.15em] text-ink/45"
            title={live ? 'Updating in real time' : 'Reconnecting…'}
            data-run-of-show-live=""
          >
            <span
              aria-hidden
              className={`h-1.5 w-1.5 rounded-full ${live ? 'bg-success-500 animate-pulse' : 'bg-ink/25'}`}
            />
            {live ? 'Live' : 'Syncing'}
          </span>
        )}
      </header>

      {over || allDone ? (
        <div className="mt-3 flex items-center gap-2 text-sm text-ink/70">
          <CheckCircle2 aria-hidden className="h-4 w-4 text-success-600" />
          {over ? RUN_OF_SHOW_OVER : 'The day-of timeline has wrapped — every moment is done.'}
        </div>
      ) : (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {/* NOW */}
          <div className="rounded-xl border border-ink/10 bg-white/70 p-3">
            {/* RW-87: before the event's day this box is labelled when it starts, never "Now". */}
            <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-terracotta">
              {notStarted && startsOnWords ? 'Starts' : 'Now'}
            </p>
            {current ? (
              <>
                <p className="mt-1 text-sm font-semibold text-ink">{current.label}</p>
                <p className="text-xs text-ink/55">
                  {nowTime(current)}
                  {current.location ? ` · ${current.location}` : ''}
                  {drift ? (
                    <span className={driftMinutes && driftMinutes > 0 ? ' text-terracotta-700' : ' text-success-700'}>
                      {' '}· {drift}
                    </span>
                  ) : null}
                </p>
              </>
            ) : notStarted ? (
              <p className="mt-1 text-sm text-ink/60">{startsOnWords ?? 'Not started yet.'}</p>
            ) : (
              <p className="mt-1 text-sm text-ink/60">Between moments.</p>
            )}
          </div>

          {/* NEXT */}
          <div className="rounded-xl border border-ink/10 bg-white/40 p-3">
            <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-ink/45" data-run-of-show-next={ahead ? 'first' : 'next'}>
              {ahead ? 'First moment' : 'Up next'}
            </p>
            {next ? (
              <>
                <p className="mt-1 text-sm font-semibold text-ink">{next.label}</p>
                <p className="text-xs text-ink/55">
                  {[nextTime(next), next.location].filter(Boolean).join(' · ')}
                </p>
              </>
            ) : (
              <p className="mt-1 text-sm text-ink/60">Nothing scheduled after this.</p>
            )}
          </div>
        </div>
      )}

      {/* Advance control. Shown wider than it is permitted (see the docblock),
          so a refusal must be visible — never a loader that finishes and a
          timeline that did not move. */}
      {canAdvance && !allDone && !over ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {current ? (
            <button
              type="button"
              disabled={pending}
              onClick={() => onAdvance(current.block_id)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-ink px-3 py-1.5 text-xs font-medium text-cream disabled:opacity-50"
            >
              <ChevronRight aria-hidden className="h-3.5 w-3.5" />
              {next ? `End "${trim(current.label)}" → start "${trim(next.label)}"` : `Finish "${trim(current.label)}"`}
            </button>
          ) : next ? (
            <button
              type="button"
              disabled={pending}
              onClick={() => onAdvance(next.block_id)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-ink px-3 py-1.5 text-xs font-medium text-cream disabled:opacity-50"
            >
              <ChevronRight aria-hidden className="h-3.5 w-3.5" />
              Start &ldquo;{trim(next.label)}&rdquo;
            </button>
          ) : null}
          {pending ? <span className="text-xs text-ink/45">Updating…</span> : null}
          {notice ? (
            <p
              role="status"
              className="w-full text-xs font-medium text-mulberry-600"
            >
              {notice}
            </p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

/**
 * The moment's time, as the couple wrote it.
 *
 * `timeZone: 'UTC'` is deliberate: `start_at` holds the venue's WALL CLOCK, so
 * these digits ARE the answer and UTC is what returns them unchanged. Without
 * it this rendered in the READER's zone — so on the same screen, this panel
 * said 10:00 PM while the programme list directly beneath it (which converts
 * properly and labels itself "your time") said 2:00 PM for the identical
 * moment. Two clocks disagreeing by eight hours, one above the other.
 */
function fmtTime(iso: string | null): string {
  if (!iso) return 'Time TBD';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Time TBD';
  return d.toLocaleTimeString('en-PH', {
    timeZone: 'UTC',
    hour: 'numeric',
    minute: '2-digit',
  });
}

/**
 * When a moment ACTUALLY started. Unlike `start_at`, `actual_start_at` is a
 * real instant (the database's `now()` at the press), so it is read in the
 * venue's zone — the one clock everybody in the room shares.
 */
function fmtInstant(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('en-PH', {
    timeZone: DEFAULT_EVENT_TZ,
    hour: 'numeric',
    minute: '2-digit',
  });
}

function trim(label: string): string {
  return label.length > 22 ? `${label.slice(0, 21)}…` : label;
}
