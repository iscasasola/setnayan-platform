/**
 * THE CELEBRATION-DATE CALENDAR — shared by every onboarding flow.
 *
 * ── WHY THIS FILE EXISTS (owner, 2026-08-21) ────────────────────────────────
 * *"our date of celebration should have that calendar with the hot date legend.
 * as before, but i do not see that on the on boarding of any event. We used to
 * allow multiple single dates and a 30 days range date."*
 *
 * He is right, and the cause was WIRING, not a missing feature. This calendar
 * — up to 4 candidate dates, a range capped at 30 days, and the predicted
 * demand ("hot date") tint — has shipped since 2026-06-09 (PR #1167). It was
 * declared INSIDE the 3,800-line wedding onboarding shell, so it could only
 * ever appear on a wedding. Every other event type reached
 * `/onboarding/[type]`, which asked for ONE date in a plain box and then hard-
 * coded `dateMode:'specific'`, one candidate and a null window on commit —
 * even though the commit payload had carried all four fields the whole time.
 *
 * So this file MOVES the component; it does not redraw it. The wedding markup
 * is byte-identical (`chrome: 'wedding'` is the default and reproduces the
 * .viewzone/.tapzone skeleton the wedding stylesheet expects).
 *
 * ── THE STYLING TRAP, WHICH IS WRITTEN DOWN AND WAS PAID ONCE ───────────────
 * DECISION_LOG 2026-07-12 records it: reusing a wedding onboarding component
 * elsewhere "would ship UNSTYLED (its classes are `.onbw`-scoped to the
 * onboarding-only stylesheet)". So the calendar's rules move with it, into
 * `date-calendar.css`, re-scoped to `.sn-datecal` — a class the root carries in
 * BOTH flows. The rules are MOVED, not copied: there is one source, so the two
 * flows cannot drift.
 *
 * ⚠ `.onbw` CANNOT be reused as the scope. That class is not a namespace — it
 * paints a full-height flex page (`background:#E9E6DF; min-height:100vh;
 * display:flex`). Wrapping the generic date screen in it would repaint the
 * whole screen.
 *
 * ── ONE JUDGEMENT CALL, FLAGGED ────────────────────────────────────────────
 * `heatTier` is tuned for WEDDINGS (Saturday prime, Dec/Jan/Feb/Nov peak,
 * repeating MM·DD, Valentine's). Those pressures are real for any Philippine
 * celebration that hires suppliers, so the same ramp now shows on every type
 * rather than none. If a type deserves its own curve, that is a product
 * decision and a new tier function — not a reason to leave the calendar off.
 */
'use client';

import { EVENT_DATE_FLOOR_MESSAGE, EVENT_DATE_FLOOR_ON, FIRST_EVENT_DAY, eventDateMinFor } from '@/lib/event-date-floor';
import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import './date-calendar.css';
import { CalendarRange, ChevronLeft, ChevronRight, Minus, Plus, X } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { StepPick } from '@/app/onboarding/_shared/step-field';
import { countNoun } from '@/lib/format-number';
import { manilaDayKey } from '@/lib/manila-clock';
import { daysToGoCount } from '@/lib/countdown-target';
import { heatTier, monthDemand } from '@/lib/hot-date';
import {
  asksHowManyDays,
  clampDays,
  droppedLine,
  keepOptionsForDays,
  optionEnd,
  optionHolding,
  optionOverlapping,
  optionWords,
  sharesDayOffer,
  MAX_DATE_MONTHS,
  MAX_WINDOW_DAYS,
  cleanDateMonths,
  monthWords,
} from '@/lib/event-date-options';

/**
 * What the calendar reports upward. Structurally the same four fields the
 * wedding shell's `OnboardingState` already carries and the generic flow's
 * commit payload has ALWAYS carried — the generic flow simply hard-coded them
 * to one date and a null window. Declared here so the shared component does
 * not depend on either flow's state type.
 */
export type DateCalendarValue = {
  dateMode?: 'specific' | 'window' | 'months';
  /** 🗓 "Some months" (owner 2026-11-17): first-of-month days, up to 3 — reported only where `allowMonths`. */
  dateMonths?: string[];
  dateCandidates?: string[];
  windowStart?: string | null;
  windowEnd?: string | null;
  /** 📅 "How many days is your event?" (owner 2026-11-13) — only reported when the step is shown (`maxDays` > 1). */
  days?: number;
};

/* ── date helpers (prototype initCal) ── */
const DAY = 86400000;
/** Days BETWEEN a window's start and end — one less than the inclusive cap ("A range · up to 3 months"). */
export const MAXSPAN = MAX_WINDOW_DAYS - 1;

/**
 * 🌦 THE MONTH LINES (owner 2026-11-17, drawing v15 "Popular months in the Philippines" — approved as drawn, Q5; the
 * controller checks the weather words against PAGASA). Busy and quiet come from the calendar's own demand rule
 * (`heatTier`, the shades this calendar paints); the words are the drawing's, by month.
 */
export const MONTH_LINE: Readonly<Record<number, string>> = {
  11: 'Peak: the most in demand. Prices run highest.',
  0: 'Peak: the most in demand. Prices run highest.',
  1: 'In demand around Valentine’s. Dry and cool.',
  3: 'Popular. Summer heat; good for beach and garden.',
  4: 'Popular. Summer heat; good for beach and garden.',
  5: 'Quiet. The rainy season starts in June; better rates.',
  6: 'Quiet. The rainy season starts in June; better rates.',
  7: 'Quiet. The rainy season starts in June; better rates.',
  8: 'Quiet. The rainy season starts in June; better rates.',
  9: 'Popular again as the rains ease.',
  10: 'Popular again as the rains ease.',
  // March has no line in the drawing — none is written for it.
};
export const MAXMULTI = 4;
const CLUSTER = 90;
export const M_FULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const keyOf = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
const toISO = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const fromISO = (s: string) => {
  const p = s.split('-').map(Number);
  return new Date(p[0] ?? 1970, (p[1] ?? 1) - 1, p[2] ?? 1);
};
const fmtFull = (d: Date) => `${M_FULL[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
const fmtShort = (d: Date) => `${(M_FULL[d.getMonth()] ?? '').slice(0, 3)} ${d.getDate()}`;
const daysBetween = (a: Date, b: Date) => Math.round((b.getTime() - a.getTime()) / DAY);

/* ── predicted demand "heat" — MOVED to `lib/hot-date.ts` (SHOP-02, 14 Nov 2026) so the shop's Check a date uses the
   same rule. Re-exported here so every existing caller is unchanged. */
export { heatTier } from '@/lib/hot-date';

/* ── DATE CALENDAR — port of the prototype initCal() IIFE ──
 * Working state (multi / window / view month) lives locally; the captured
 * values (dateMode + dateCandidates + windowStart/End) are lifted to the parent
 * via onChange so they persist + Phase 4 can commit them. */
export function DateCalendar({
  mode,
  candidates,
  windowStart,
  windowEnd,
  onChange,
  chrome = 'wedding',
  eyebrow = 'Your wedding',
  title = 'When\u2019s the big day?',
  dateExempt = false,
  undecided = false,
  days = 1,
  maxDays = 1,
  sayFloor = false,
  allowMonths = false,
  months = [],
}: {
  mode: 'specific' | 'window' | 'months';
  candidates: string[];
  windowStart: string | null;
  windowEnd: string | null;
  onChange: (p: DateCalendarValue) => void;
  /**
   * 'wedding' reproduces the .viewzone/.tapzone skeleton the wedding
   * stylesheet expects — the DEFAULT, so that flow is unchanged. 'bare'
   * renders the calendar alone, for a flow that supplies its own heading and
   * page chrome (the generic onboarding already asks the question above it).
   */
  chrome?: 'wedding' | 'bare';
  /** Wedding-only chrome words. A birthday must not be told "Your wedding". */
  eyebrow?: string;
  title?: string;
  /** 💍 The founders' (is_internal) account: days start today, not on December 19, 2026. */
  dateExempt?: boolean;
  /**
   * Offer "Not decided yet" INSIDE the mode dropdown (owner 10 Nov: a choice inside it, never a third control) — it
   * clears the picked days so the step is left blank. Only where a blank date is allowed (the generic flow's "leave it
   * blank if you're not sure yet"); the wedding's Continue needs a date, so it does not offer it.
   */
  undecided?: boolean;
  /**
   * 📅 HOW MANY DAYS IS YOUR EVENT? (owner 2026-11-13, DECISION_LOG "DATE EDIT PROTOTYPE APPROVED"; prototype
   * `event_dates_edit_2026-11-13`). `days` is N; with N > 1 one tap picks N consecutive days as ONE option (drawn as a
   * joined range), each candidate being its START day, and a window is where the N-day block may start. Reported up
   * through `onChange({ days })`.
   */
  days?: number;
  /**
   * The event type's cap (`event_type_profiles.max_days`). Above 1 the "How many days is your event?" stepper is drawn
   * above the calendar (− N +, 1 … maxDays); at 1 (the default) there is no step and the calendar is exactly as before.
   */
  maxDays?: number;
  /**
   * 💍 Say WHY the days before December 19, 2026 cannot be tapped — the owner's own words (`EVENT_DATE_FLOOR_MESSAGE`,
   * the line every other date door already renders) — whenever the month in view holds a day the floor disabled.
   * Opt-in, so the onboarding flows (which say it at Continue) are unchanged; the Suppliers "A few dates" sheet asks.
   */
  sayFloor?: boolean;
  /**
   * 🗓 WHEN IS NEVER LEFT BLANK (owner 2026-11-17, Q1 — "when · where · guests required for every type, each with
   * 'Not sure yet' ending in a pick"). Opt-in (the onboarding flows): the dropdown gains "Some months" (up to 3, apart)
   * and "Not sure yet", which opens the same month list with the season lines — it ends in a 1–3 month pick. With it on,
   * "Not decided yet" (the blank) is not offered. The Suppliers date sheet does not pass it and is unchanged.
   */
  allowMonths?: boolean;
  /** The months already picked (`YYYY-MM-01`), when the mode is 'months'. */
  months?: string[];
}) {
  const [notYet, setNotYet] = useState(false);
  /* "Not sure yet" — the month list, led by the season guide (allowMonths only). */
  const [guide, setGuide] = useState(false);
  /* N — 1 unless the type asks "How many days?" (a 1-day type, or a caller that does not ask, is today's calendar). */
  const stepShown = asksHowManyDays(maxDays);
  const n = stepShown ? clampDays(days, maxDays) : 1;
  /* The one line a refused tap, or a stepper that dropped options, says (the prototype's `.refuse`). */
  const [refuse, setRefuse] = useState<string | null>(null);
  /* The window a shared-day tap offers ("Make it a window") — shown under the refusal line until answered. */
  const [offer, setOffer] = useState<{ windowStart: string; windowEnd: string } | null>(null);
  const daysLabId = useId();
  /* 🕗 TODAY IS MANILA'S DAY (couple walk, 22 Dec 2026 — the Ship's ruling in lib/manila-clock.ts: hosts see Manila
     time everywhere). It was the phone's own midnight: a couple abroad could still pick a day Manila had already left,
     and the server's first paint (UTC) and a Manila phone disagreed on "today" from midnight to 8 AM. */
  const today = useMemo(() => fromISO(manilaDayKey()), []);
  const maxD = useMemo(() => {
    const d = new Date(today);
    d.setFullYear(d.getFullYear() + 3);
    return d;
  }, [today]);
  /* 💍 NO EVENT BEFORE DECEMBER 19, 2026 (owner 2026-11-01, lib/event-date-floor.ts): for a
     normal account the first pickable day is the later of today and the first event day. */
  const minD = useMemo(() => {
    const floor = fromISO(eventDateMinFor(toISO(today), dateExempt));
    return floor > today ? floor : today;
  }, [today, dateExempt]);

  /* seed: nothing picked yet → the FIRST month a day can be picked in (owner default 2026-11-13: "nothing set opens on
     December 2026" — the floor month for a normal account; today's month for the founders'). It was ~6 months out. */
  const seed = minD;

  /* working state — seeded once from props (resume), then local source of truth */
  const [multi, setMulti] = useState<Date[]>(() =>
    candidates.length ? candidates.map(fromISO) : [],
  );
  /**
   * ── THE PROP IS ALLOWED TO SPEAK AFTER MOUNT ───────────────────────────────
   *
   * 🔴 `multi` is seeded ONCE and was then the sole source of truth, so a
   * `candidates` prop that changed later was IGNORED. That is the deeper half of
   * the 2026-08-28 defect: even once the day chips were taught to write the
   * candidate list, the calendar would have gone on drawing what it had at
   * mount. **The chip would still have appeared to do nothing.**
   *
   * 🔑 THIS CANNOT LOOP, and the reason is structural rather than a guard: every
   * local click `lift`s the new list upward, so the parent's value and this
   * state are already equal by the time the prop comes back — the comparison is
   * a no-op on the path a person actually takes. It differs only when something
   * OUTSIDE the calendar changed the answer, which is exactly when the calendar
   * should redraw.
   *
   * ⚖ IT ADOPTS, IT NEVER LIFTS. Writing back from here would let a mounting
   * calendar rewrite its parent's state, which is how a "sync" turns into a
   * second author. Reading is safe; writing is not.
   */
  const lastAdopted = useRef(candidates.join('|'));
  useEffect(() => {
    const incoming = candidates.join('|');
    if (incoming === lastAdopted.current) return;
    lastAdopted.current = incoming;
    setMulti(candidates.map(fromISO));
  }, [candidates]);

  const [rStart, setRStart] = useState<Date | null>(() => (windowStart ? fromISO(windowStart) : null));
  const [rEnd, setREnd] = useState<Date | null>(() => (windowEnd ? fromISO(windowEnd) : null));
  const [pickingEnd, setPickingEnd] = useState(false);
  const [view, setView] = useState(() => {
    const base = candidates.length ? fromISO(candidates[0]!) : windowStart ? fromISO(windowStart) : seed;
    return { y: base.getFullYear(), m: base.getMonth() };
  });

  const clampMax = (d: Date) => (d > maxD ? new Date(maxD) : d);
  const atMin = view.y === minD.getFullYear() && view.m === minD.getMonth();
  /* The floor disabled a day in view: a normal account, the floor still ahead of today, and the floor's own month on
     screen past its 1st (months before it cannot be reached — Previous stops at `atMin`). */
  const floorInView =
    EVENT_DATE_FLOOR_ON && sayFloor && !dateExempt && toISO(minD) === FIRST_EVENT_DAY && atMin && minD.getDate() > 1;
  const atMax = view.y === maxD.getFullYear() && view.m === maxD.getMonth();

  /* push captured values up (persist + Phase-4 commit). */
  const lift = useCallback(
    (m: Date[], rs: Date | null, re: Date | null) => {
      const sorted = [...m].sort((a, b) => a.getTime() - b.getTime());
      onChange({
        dateCandidates: sorted.map(toISO),
        windowStart: rs ? toISO(rs) : null,
        windowEnd: re ? toISO(re) : null,
      });
    },
    [onChange],
  );

  const setMode = (m: 'specific' | 'window' | 'months') => {
    // Switching to the flexible window seeds a starter range to nudge (responds to
    // the explicit mode choice). Specific mode never auto-seeds a date — the screen
    // opens with nothing selected (owner 2026-06-05: no prefilled onboarding values).
    if (m === 'window' && !rStart) {
      const s = new Date(seed);
      const e = clampMax(new Date(seed.getTime() + 13 * DAY));
      setRStart(s);
      setREnd(e);
      setPickingEnd(false);
      lift(multi, s, e);
    }
    onChange({ dateMode: m });
  };

  const clickDay = (cur: Date) => {
    setNotYet(false);
    setRefuse(null);
    setOffer(null);
    if (mode === 'specific') {
      const iso = toISO(cur);
      const starts = multi.map(toISO);
      /* A tap inside an option removes it (with N = 1 the option IS the day — today's toggle). */
      const holding = optionHolding(starts, iso, n);
      let next: Date[];
      if (holding) next = multi.filter((d) => toISO(d) !== holding);
      else if (multi.length >= MAXMULTI) next = multi;
      else {
        /* Two options never share a day (side by side is fine) — said with one line, never moved quietly, and offered
           as a window instead (owner 2026-11-13). */
        const hit = optionOverlapping(starts, iso, n);
        if (hit) {
          const o = sharesDayOffer(iso, hit, n, multi.length);
          setRefuse(o.line);
          setOffer({ windowStart: o.windowStart, windowEnd: o.windowEnd });
          return;
        }
        next = [...multi, new Date(cur)];
      }
      setMulti(next);
      lift(next, rStart, rEnd);
      return;
    }
    if (!pickingEnd) {
      setRStart(cur);
      setREnd(null);
      setPickingEnd(true);
      lift(multi, cur, null);
      return;
    }
    if (rStart && cur <= rStart) {
      setRStart(cur);
      setREnd(null);
      lift(multi, cur, null);
      return;
    }
    const span = rStart ? daysBetween(rStart, cur) : 0;
    let end = cur;
    if (rStart && span > MAXSPAN) end = clampMax(new Date(rStart.getTime() + MAXSPAN * DAY));
    setREnd(end);
    setPickingEnd(false);
    lift(multi, rStart, end);
  };

  /* "Make it a window": Flexible window from the earlier start to the later start; the options are cleared. */
  const takeOffer = () => {
    if (!offer) return;
    const s = fromISO(offer.windowStart);
    const e = fromISO(offer.windowEnd);
    setRefuse(null);
    setOffer(null);
    setNotYet(false);
    setMulti([]);
    setRStart(s);
    setREnd(e);
    setPickingEnd(false);
    lift([], s, e);
    onChange({ dateMode: 'window' });
  };
  const dismissOffer = () => {
    setRefuse(null);
    setOffer(null);
  };
  /* A chip's ×: that option goes. */
  const removeOption = (startIso: string) => {
    setRefuse(null);
    setOffer(null);
    const next = multi.filter((d) => toISO(d) !== startIso);
    setMulti(next);
    lift(next, rStart, rEnd);
  };
  const clearWindow = () => {
    setRefuse(null);
    setRStart(null);
    setREnd(null);
    setPickingEnd(false);
    lift(multi, null, null);
  };
  /* The stepper: a new N re-reads the options — any that would now overlap an earlier one, or run past the calendar,
     is dropped, and how many is said. */
  const setDays = (want: number) => {
    const next = clampDays(want, maxDays);
    if (next === n) return;
    const { kept, dropped } = keepOptionsForDays(multi.map(toISO), next, toISO(maxD));
    setOffer(null);
    setRefuse(droppedLine(dropped, next));
    if (dropped > 0) {
      const keptDates = kept.map(fromISO);
      setMulti(keptDates);
      lift(keptDates, rStart, rEnd);
    }
    onChange({ days: next });
  };

  const prevMonth = () => {
    if (atMin) return;
    setView((v) => (v.m === 0 ? { y: v.y - 1, m: 11 } : { y: v.y, m: v.m - 1 }));
  };
  const nextMonth = () => {
    if (atMax) return;
    setView((v) => (v.m === 11 ? { y: v.y + 1, m: 0 } : { y: v.y, m: v.m + 1 }));
  };

  /* ── derived: grid cells ── */
  const sorted = [...multi].sort((a, b) => a.getTime() - b.getTime());
  let clo = minD;
  let chi = maxD;
  let locked = false;
  if (mode === 'specific' && multi.length >= 1) {
    const ts = multi.map((d) => d.getTime());
    clo = new Date(Math.max(minD.getTime(), Math.max(...ts) - CLUSTER * DAY));
    chi = new Date(Math.min(maxD.getTime(), Math.min(...ts) + CLUSTER * DAY));
    locked = multi.length >= MAXMULTI;
  }
  const first = new Date(view.y, view.m, 1).getDay();
  const dim = new Date(view.y, view.m + 1, 0).getDate();
  const cells: { d?: number; cur?: Date; cls: string; disabled: boolean }[] = [];
  for (let i = 0; i < first; i++) cells.push({ cls: 'calday empty', disabled: true });
  for (let d = 1; d <= dim; d++) {
    const cur = new Date(view.y, view.m, d);
    const curIso = toISO(cur);
    /* The option this day sits in (its start) — with N = 1, the day itself when picked. */
    const block = mode === 'specific' ? optionHolding(multi.map(toISO), curIso, n) : null;
    const isPicked = block !== null;
    let disabled = cur < minD || cur > maxD;
    if (mode === 'specific' && !disabled && !isPicked) {
      if (locked) disabled = true;
      else if (multi.length >= 1 && (cur < clo || cur > chi)) disabled = true;
      // An N-day block that would run past the calendar's last day cannot start here.
      else if (n > 1 && optionEnd(curIso, n) > toISO(maxD)) disabled = true;
    }
    let cls = 'calday';
    if (disabled) cls += ' disabled';
    if (keyOf(cur) === keyOf(today)) cls += ' today';
    if (mode === 'specific') {
      if (block && n === 1) cls += ' sel';
      else if (block) {
        // An N-day option is drawn as one joined range (the range's own classes).
        const end = optionEnd(block, n);
        if (curIso === block) cls += ' rstart';
        if (curIso === end) cls += ' rend';
        if (curIso > block && curIso < end) cls += ' inrange';
      }
    } else if (rStart) {
      if (keyOf(cur) === keyOf(rStart)) cls += ' rstart';
      if (rEnd && keyOf(cur) === keyOf(rEnd)) cls += ' rend';
      if (rEnd && cur > rStart && cur < rEnd) cls += ' inrange';
    }
    // predicted-demand heat tint — only on enabled, non-selected, non-range cells
    // (selection/range mulberry fill always wins). tier 0 = no tint.
    const ht = heatTier(cur);
    if (ht > 0 && !disabled && !/\b(sel|rstart|rend|inrange)\b/.test(cls)) cls += ` heat-${ht}`;
    cells.push({ d, cur, cls, disabled });
  }


  let pickHtml: ReactNode;
  let warn: string | null = null;
  if (mode === 'specific' && n > 1) {
    const noun = 'options';
    if (multi.length === 0) {
      pickHtml = `Tap the first day — ${n} days are picked together. Up to 4 ${noun} within 3 months`;
    } else if (multi.length === 1) {
      pickHtml = (
        <>
          Your option: <b>{optionWords(toISO(sorted[0]!), n)}</b> <span className="addhint">· or add up to 3 more</span>
        </>
      );
    } else {
      const lk = multi.length >= MAXMULTI;
      pickHtml = (
        <>
          Your {noun}: <b>{sorted.map((d) => optionWords(toISO(d), n)).join(' · ')}</b>{' '}
          <span className="addhint">· {lk ? '4 set' : `add ${MAXMULTI - multi.length} more`}</span>
        </>
      );
      if (lk) warn = `4 ${noun} set — tap one to swap.`;
    }
  } else if (mode === 'specific') {
    if (multi.length === 0) {
      pickHtml = 'Pick your date — or up to 4 within 3 months';
    } else if (multi.length === 1) {
      /* 🔢 Home's own count (`daysToGoCount`: whole days of real time left, Manila) — this subtracted calendar days and
         read one more than Home for the same date (walk of 24 Dec 2026). */
      const dd = daysToGoCount(toISO(sorted[0]!), null, Date.now()) ?? 0;
      pickHtml = (
        <>
          Your date: <b>{fmtFull(sorted[0]!)}</b> · {dd <= 0 ? 'today' : countNoun(dd, 'day', 'days')}{' '}
          <span className="addhint">· or add up to 3 nearby</span>
        </>
      );
    } else {
      const lk = multi.length >= MAXMULTI;
      pickHtml = (
        <>
          Your dates: <b>{sorted.map(fmtShort).join(' · ')}</b>{' '}
          <span className="addhint">· {lk ? '4 set' : `add ${MAXMULTI - multi.length} more`}</span>
        </>
      );
      if (lk) warn = '4 dates set — tap one to swap.';
    }
  } else if (!rEnd) {
    pickHtml = (
      <>
        Window start: <b>{rStart ? fmtFull(rStart) : '—'}</b> · tap an end date
      </>
    );
  } else if (rStart) {
    const span = daysBetween(rStart, rEnd) + 1;
    pickHtml = (
      <>
        Your window: <b>{fmtShort(rStart)} – {fmtShort(rEnd)}</b> · {span} days{' '}
        <span className="addhint">· {n > 1 ? `your ${n}-day block starts inside it` : 'we find the shared date'}</span>
      </>
    );
  }

  /* The hint's tail is the one rule (owner default 2026-11-13, DECISION_LOG "ONE MAIN DATE SPAN"): these are options
     until a venue is booked — "your venue's booked day becomes your date". */
  const setRangeMsg =
    mode === 'specific'
      ? n > 1
        ? `Up to 4 options of ${n} days each, within ~3 months — your venue’s booked day becomes your date.`
        : 'Up to 4 dates within ~3 months — your venue’s booked day becomes your date.'
      : n > 1
        ? `A window your ${n}-day block can start in (≤${MAXSPAN + 1} days) — your venue’s booked day inside it becomes your date.`
        : `Tap a start + end (≤${MAXSPAN + 1} days) — your venue’s booked day inside it becomes your date.`;

  /* The chosen days as removable chips under the calendar — the delta's one new piece (a pill with ×, 44 px). */
  const chipLabel = (d: Date) => (n > 1 ? optionWords(toISO(d), n) : fmtShort(d));
  const chips =
    mode === 'specific' && sorted.length > 0 ? (
      <ul className="datechips" aria-label={`Your ${n > 1 ? 'options' : 'dates'}`} data-datecal-chips="">
        {sorted.map((d) => (
          <li key={toISO(d)} className="datechip" data-datecal-chip={toISO(d)}>
            {chipLabel(d)}
            <ActionButton tone="neutral" quiet iconOnly className="rm" icon={<X />} label={`Remove ${chipLabel(d)}`} onClick={() => removeOption(toISO(d))} />
          </li>
        ))}
      </ul>
    ) : mode === 'window' && rStart && rEnd ? (
      <ul className="datechips" aria-label="Your window" data-datecal-chips="">
        <li className="datechip" data-datecal-chip="window">
          {fmtShort(rStart)} – {fmtShort(rEnd)}
          <ActionButton tone="neutral" quiet iconOnly className="rm" icon={<X />} label="Clear the range" onClick={clearWindow} />
        </li>
      </ul>
    ) : null;

  /* "How many days is your event?" — asked BEFORE the calendar (owner 2026-11-13); − N +, every press 44 px. */
  const stepper = stepShown ? (
    <div className="daysstep" data-datecal-days={n}>
      <div className="daysstep-row">
        <span className="daysstep-lab" id={daysLabId}>How many days is your event?</span>
        <div className="daysstep-ctl" role="group" aria-labelledby={daysLabId}>
          <ActionButton tone="neutral" quiet iconOnly icon={<Minus />} label="Fewer days" onClick={() => setDays(n - 1)} disabled={n <= 1} />
          <span className="daysstep-num" aria-live="polite">
            {n}
            <small>{n === 1 ? 'day' : 'days'}</small>
          </span>
          <ActionButton tone="neutral" quiet iconOnly icon={<Plus />} label="More days" onClick={() => setDays(n + 1)} disabled={n >= maxDays} />
        </div>
      </div>
      {n >= maxDays ? <p className="daysstep-cap">Up to {maxDays} days for this kind of event.</p> : null}
    </div>
  ) : null;

  /* 🗓 The months a host can pick: from the first pickable month, two years of them. */
  const monthChoices = useMemo(() => {
    const out: string[] = [];
    const d = new Date(minD.getFullYear(), minD.getMonth(), 1);
    for (let i = 0; i < 24; i++) {
      out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`);
      d.setMonth(d.getMonth() + 1);
    }
    return out;
  }, [minD]);
  const picked = cleanDateMonths(months);
  const toggleMonth = (iso: string) => {
    const has = picked.includes(iso);
    if (!has && picked.length >= MAX_DATE_MONTHS) {
      setRefuse(`Up to ${MAX_DATE_MONTHS} months — tap one to swap.`);
      return;
    }
    setRefuse(null);
    const next = has ? picked.filter((m) => m !== iso) : cleanDateMonths([...picked, iso]);
    onChange({ dateMode: 'months', dateMonths: next });
  };
  const DEMAND_WORD = ['Quiet', 'Popular', 'In demand'] as const;
  const monthList =
    mode === 'months' ? (
      <div className="sn-datemonths" data-datecal-months="">
        {guide ? <p className="sn-datemonths-head">Popular months in the Philippines · pick 1–3</p> : null}
        <ul className="sn-datemonths-list" aria-label="Months">
          {monthChoices.map((iso) => {
            const m = Number(iso.slice(5, 7)) - 1;
            const on = picked.includes(iso);
            const tier = monthDemand(m);
            return (
              <li key={iso}>
                <button /* button-ok: a month cell — the month grid itself, not an action */
                  type="button"
                  className={`sn-datemonth${on ? ' on' : ''}`}
                  aria-pressed={on}
                  data-datecal-month={iso}
                  onClick={() => toggleMonth(iso)}
                >
                  <b>{monthWords(iso)}</b>
                  {/* "Not sure yet" says the drawn line, which already names the demand; otherwise the one word. */}
                  <small>{guide && MONTH_LINE[m] ? MONTH_LINE[m] : DEMAND_WORD[tier]}</small>
                  {on ? <span aria-hidden>✓</span> : null}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    ) : null;
  const monthsPick =
    mode === 'months'
      ? picked.length === 0
        ? guide
          ? 'Not sure yet? Pick 1–3 months — we’ll narrow it down with you.'
          : 'Pick up to 3 months, apart.'
        : `Your months: ${picked.map(monthWords).join(' · ')}`
      : null;

  const hint = chrome === 'wedding' ? 'micro' : 'sn-datecal-hint';

  const inner = (
    <>
      {stepper}
      <div className="calpick">{monthsPick ?? pickHtml}</div>
      {warn && <div className="rangewarn">{warn}</div>}
      {refuse ? (
        <p className="refuse" role="alert" data-datecal-refuse="">
          {refuse}
        </p>
      ) : null}
      {refuse && offer ? (
        <div className="refuse-offer" data-datecal-offer="">
          <ActionButton tone="brand" main icon={<CalendarRange />} label="Make it a window" onClick={takeOffer} />
          <ActionButton tone="neutral" icon={<X />} label="Keep my options" onClick={dismissOffer} />
        </div>
      ) : null}
      {mode === 'months' ? null : <div className={hint}>{setRangeMsg}</div>}
      {floorInView ? (
        <p className="floornote" data-event-date-floor="">
          {EVENT_DATE_FLOOR_MESSAGE}
        </p>
      ) : null}
      {/* 🔘 ONE DROPDOWN, never two hand-drawn toggles (Lane P slice 5 — owner 10 Nov: "the rule or uniform buttons and
          design templates is not followed yet"; any set of choices is ONE PickMenu). */}
      <div className="calmode-pick" data-datecal-mode="">
        <StepPick
          label="How sure are you of the date?"
          value={notYet ? 'undecided' : mode === 'months' && guide ? 'unsure' : mode}
          options={
            allowMonths
              ? [
                  // 🗓 The four choices of drawing v15 (owner 2026-11-17) — never a blank.
                  { key: 'specific', label: 'Specific dates', hint: n > 1 ? '1–4 options' : '1–4 days' },
                  { key: 'window', label: 'A range', hint: 'up to 3 months' },
                  { key: 'months', label: 'Some months', hint: 'up to 3, apart' },
                  { key: 'unsure', label: 'Not sure yet', hint: 'we’ll help you pick' },
                ]
              : [
                  { key: 'specific', label: 'Specific dates', hint: n > 1 ? '1–4 options' : '1–4 days' },
                  { key: 'window', label: 'Flexible window', hint: 'a range' },
                  ...(undecided ? [{ key: 'undecided', label: 'Not decided yet' }] : []),
                ]
          }
          onPick={(k) => {
            if (k === 'months' || k === 'unsure') {
              setNotYet(false);
              setRefuse(null);
              setOffer(null);
              setGuide(k === 'unsure');
              onChange({ dateMode: 'months', dateMonths: picked });
              return;
            }
            setGuide(false);
            if (k === 'undecided') {
              setNotYet(true);
              setMulti([]);
              setRStart(null);
              setREnd(null);
              setPickingEnd(false);
              lift([], null, null);
              return;
            }
            setNotYet(false);
            setRefuse(null);
            setOffer(null);
            setMode(k as 'specific' | 'window');
            // Leaving "Some months" — the months stop counting (one mode is stored at a time).
            if (mode === 'months') onChange({ dateMode: k as 'specific' | 'window', dateMonths: [] });
          }}
        />
      </div>
      {monthList}
      <div className="cal" hidden={mode === 'months'}>
        <div className="calhead">
          <ActionButton tone="neutral" quiet iconOnly icon={<ChevronLeft />} label="Previous month" onClick={prevMonth} disabled={atMin} />
          <div className="calmonth">{M_FULL[view.m]} {view.y}</div>
          <ActionButton tone="neutral" quiet iconOnly icon={<ChevronRight />} label="Next month" onClick={nextMonth} disabled={atMax} />
        </div>
        <div className="caldow"><span>Su</span><span>Mo</span><span>Tu</span><span>We</span><span>Th</span><span>Fr</span><span>Sa</span></div>
        <div className="calgrid">
          {cells.map((c, i) =>
            c.d == null ? (
              <div key={`e${i}`} className={c.cls} />
            ) : (
              <button /* button-ok: a calendar day cell — the grid itself, not an action */
                key={`d${i}`}
                type="button"
                className={c.cls}
                disabled={c.disabled}
                aria-pressed={c.cls.split(' ').some((t) => t === 'sel' || t === 'rstart' || t === 'rend')}
                onClick={() => c.cur && clickDay(c.cur)}
              >
                {c.d}
              </button>
            ),
          )}
        </div>
      </div>
      {chips}
      {/* THE LEGEND. The tint has been on these cells since 2026-06-09 with
          nothing anywhere saying what it meant — the owner calls it "the hot
          date legend", which is the name of a thing you can READ. A colour
          ramp nobody can decode is decoration. */}
      {mode === 'months' ? null : (
      <>
      <ul className="sn-datecal-legend" aria-label="What the shading means">
        <li><span className="swatch heat-0" aria-hidden />Open</li>
        <li><span className="swatch heat-1" aria-hidden />Quiet</li>
        <li><span className="swatch heat-2" aria-hidden />Popular</li>
        <li><span className="swatch heat-3" aria-hidden />In demand</li>
        <li><span className="swatch heat-4" aria-hidden />Hottest</li>
      </ul>
      <p className="sn-datecal-legendnote">
        Shading shows how busy suppliers usually are. A quieter day often costs
        less and gives you more choice.
      </p>
      </>
      )}
    </>
  );

  if (chrome === 'bare') return <div className="sn-datecal">{inner}</div>;

  return (
    <>
      {/* viewzone — title only; the "why these dates" nugget was removed (owner 2026-06-21: clear question, clear answer, no side notes) */}
      <div className="viewzone">
        <div className="eyebrow">{eyebrow}</div>
        <h1 className="q">{title}</h1>
      </div>
      <div className="tapzone sn-datecal">{inner}</div>
    </>
  );
}
