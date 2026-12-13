'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Check, Info, TriangleAlert } from 'lucide-react';
import { QUICK_MS } from '@/lib/motion-table';

/**
 * TOAST — ONE PILL, FROM THE BOTTOM (owner 18 Nov 2026: *"Bottom"* — the motion standard,
 * `MOTION_STANDARD_2026-11-18.md` § 4 #5 + § 9: "One place: the bottom, just above the thumb row. One shape: the
 * pill"). It RISES from the foot of the screen (Move 320 on Spring), sits above the thumb row or the bottom nav
 * (`--sn-thumb-clear`), and SINKS BACK (Quick 200 on Settle). Undo and Try again are on it. This ruling RETIRES the
 * top slide of 8 Oct below (`PEEK_TOAST_SLIDE`, the place under the top bar, `PEEK_TOAST_UNDER`): the pill, its tones,
 * its words, its lives and its one action are unchanged — only where it comes from and how it moves.
 * The motion is CSS (`.sn-m-toast` in globals.css): the entrance is `@starting-style`, so no frame is spent mounting
 * it off screen first; leaving is `data-leaving`. Reduced motion: it is simply there, then gone.
 * 🔒 lib/the-toast-rises-from-the-bottom.test.ts
 *
 * ── What it was, 8 Oct → 18 Nov (kept for the reasons that still hold: the tones, the words, the lives) ──
 * (`INTERACTION_RULES.md` § 9, kind 12 "Messages"; the approved gallery
 * `prototypes/control_templates_2026-10-08.html` § 12).
 *
 * Owner, 2026-10-08: *"pop up is like a notification. so it should peek from the top"* · on the first drawing: *"the
 * peek on the bottom of the screen saying deleted is not centered properly"* · on the ink-black "Saved":
 * *"teracota"*.
 *
 *   · WHERE: the top centre of the screen, under the safe area — its words centred, and READ IN FULL: one line, or
 *     two when one does not hold them (owner's approved prototype `maker_rsvp_add_drag_group_2026-10-09.html`, `#say`:
 *     a pill of up to 86 % of the screen whose sentence wraps). Never taller than two lines: a third is cut with "…" —
 *     except a FAILURE, whose words are never cut (`PEEK_TOAST_WORDS_ALL`, 10 Dec 2026).
 *     It was one line, cut — and the half that says what to DO was the half that was lost ("A screen takes up to 4
 *     added lines. Remov…", the walk of 2026-10-11, M13 · M14);
 *   · NEVER OVER THE TOP BAR'S BUTTONS: where the screen has a bar of its own at the very top (the Maker's
 *     ✕ · stage · Studio · ↺ · ✓ — `PEEK_TOAST_UNDER`), the toast peeks out from UNDER that bar (it sat over
 *     ↺ and ✓ for its three seconds). A screen with no such bar keeps the place it had;
 *   · A GOOD RESULT is the app's accent with a ✓ (`bg-sn-accent` / `text-sn-on-accent` — never a colour written here);
 *   · A FAILURE never looks like success: the house danger token darkened (the app's red sits close to the
 *     terracotta, so colour alone is never the sign), a warning mark, the words that say what failed, and — where the
 *     caller can do it again — "Try again";
 *   · A NOTE is neither: something the person should know that is not a result ("Nothing to change here — edit it
 *     in Studio."). White with a hairline and ink words — the second button's look — and an ⓘ, so it is never read
 *     as "done" (the accent with a ✓) nor as a fault. ⚠ The approved gallery draws the two results only; this third
 *     look is the controller's reading, kept apart from both, awaiting the owner's look;
 *   · IT LEAVES BY ITSELF (`PEEK_TOAST_MS`: 2.2 s, 4.2 s for a failure) and tells the caller (`onGone`);
 *   · IT NEVER DARKENS THE PAGE and takes no tap of its own — the person keeps working. Only "Try again" is pressable
 *     — and, where the caller hands one over, ONE action (`action`: "Undo"), a small pill at the right of the toast;
 *   · MOTION: it slides down with the family's spring, at a share of the family's one speed (`--sn-pill-dur`), and
 *     slides back up. Under "reduce motion" it is simply there, then gone.
 *
 * 🔙 AN ACTION (`action`, owner 2026-10-09, the guest list's "Removed Maria — Undo"): the toast stays `PEEK_TOAST_ACTION_MS`
 * (6 s — long enough to read it and reach it, and the removal's own undo window), draws the action as a small pill inside
 * it at the right, takes a tap on THAT pill only (the rest of the toast still takes none), and is announced as a polite
 * live region. With no `action` the toast is exactly what it was, byte for byte.
 *
 * ONE DRAWING. A screen never draws its own strip: it renders `<PeekToast>` while it has something to say.
 * (`ToastProvider` / `useToast` beside this file is the older toast — a bordered row at the BOTTOM of the screen,
 * called from ~35 files. It adopts this drawing in the app-wide sweep; until then a screen that moves onto the
 * templates renders this one.)
 *
 * No request, no timer but its own leaving. Guard: `lib/the-toast-rises-from-the-bottom.test.ts`.
 */

export type PeekToastTone = 'ok' | 'bad' | 'note' | 'ink';

/** How long a toast stays before it leaves — the approved gallery's own figures. */
export const PEEK_TOAST_MS: Readonly<Record<PeekToastTone, number>> = { ok: 2200, bad: 4200, note: 3200, ink: 2200 };
/** How long a toast that carries an ACTION stays — the removal's undo window, and the time to reach the pill. */
export const PEEK_TOAST_ACTION_MS = 6000;
/** 🧹 How long an Undo for a BULK change stays (`lasting`: Clear all seats · Seat everyone again · an accepted Auto arrange —
 *  one tap that moved every seat). Owner 5 Dec 2026, *"Yes, fix it"*: on the live seat plan the 6-s Undo after Clear all
 *  seats was gone (~5 s once it had risen) before it could be reached. The floor the brief set: about 10 s. */
export const PEEK_TOAST_LASTING_MS = 10000;
/** The room the sink back down is given (Quick, plus a frame or two) before the caller is told it has gone. */
export const PEEK_TOAST_LEAVE_MS = QUICK_MS + 40;
/** The motion: `.sn-m-toast` (globals.css) — in Move on Spring from below, out Quick on Settle. */
export const PEEK_TOAST_MOTION = 'sn-m-toast';

/** The app's notification LAYER — fixed to the screen, over everything, taking no tap; it names no edge (the update
 *  notice stands on this same layer at the top, `stale-tab-notice-lift.tsx`). */
export const PEEK_TOAST_LAYER = 'pointer-events-none fixed inset-x-0 z-[100] flex justify-center pl-[max(0.75rem,var(--sn-safe-l))] pr-[max(0.75rem,var(--sn-safe-r))]';
/** Where the TOAST sits on that layer: bottom centre, above the thumb row or the bottom nav (`--sn-thumb-clear`) — AND above
 *  whatever floats over that row (owner 5 Dec 2026, *"Yes, fix it"*: on the seat plan the "Cleared N seats · Undo" pill sat
 *  ON the "To seat" tray, two guest faces under it). Everything at the foot publishes what it really covers as
 *  `--sn-thumb-room` (lib/thumb-room.ts: the row, the tray, the cards over it), so the toast stands on the higher of the two.
 *  From 1024 the foot is 1.5 rem over the safe area, again unless something floats higher. Its own classes, not a rule in
 *  globals.css (the stylesheet's byte ceiling, lib/the-stylesheet-stays-in-budget.test.ts).
 *  🔒 seating/_components/the-bulk-line-stays-and-clears-the-tray.test.ts */
export const PEEK_TOAST_BOTTOM =
  'bottom-[max(var(--sn-thumb-clear),var(--sn-thumb-room,0px))] lg:bottom-[max(calc(1.5rem+env(safe-area-inset-bottom)),var(--sn-thumb-room,0px))]';
export const PEEK_TOAST_PLACE = `${PEEK_TOAST_BOTTOM} ${PEEK_TOAST_LAYER}`;
/** The pill: 48 px with one line of words — and as tall as two lines need, never more. Its words are centred. */
export const PEEK_TOAST_PILL =
  'flex min-h-12 max-w-full items-center justify-center gap-3 rounded-full px-[22px] py-1.5 text-center text-[14px] font-medium leading-[1.25] shadow-[0_14px_30px_-12px_rgba(0,0,0,.5)]';
/** The words: the whole sentence on one line or two (balanced, so two lines are two halves); a third line is cut. */
export const PEEK_TOAST_WORDS = 'min-w-0 line-clamp-2 [text-wrap:balance]';
/** A FAILURE's words are never cut (owner rule: every word shows — controller review of #8967, 10 Dec 2026: "1 couldn't
 *  be saved: Choir has n…" lost the reason). It wraps to as many lines as it needs; "Try again" stays at the right. */
export const PEEK_TOAST_WORDS_ALL = 'min-w-0 [text-wrap:balance]';
/** The words' class for a tone: a failure in full, the rest on one line or two. */
export const peekToastWords = (tone: PeekToastTone): string => (tone === 'bad' ? PEEK_TOAST_WORDS_ALL : PEEK_TOAST_WORDS);
/** The two looks — the accent for a good result; the danger token, darkened, for a failure. In dark (PR 4, 2026-10-13) the
 *  note and the small pills are the approved card (`dark:bg-raised`, the template's `--surf`) — white with dark-mode ink
 *  was white on white — and the failure's words are the page's ink (cream turns dark there). */
export const PEEK_TOAST_TONE: Readonly<Record<PeekToastTone, string>> = {
  ok: 'bg-sn-accent text-sn-on-accent',
  bad: 'bg-[color-mix(in_srgb,rgb(var(--color-danger))_68%,black)] !pl-[18px] !pr-2 text-cream dark:text-ink',
  note: 'bg-white text-ink ring-1 ring-inset ring-ink/15 dark:bg-raised',
  /* ✓ A good result on a screen whose one terracotta fill is its main button (owner 10 Dec 2026, the seat plan: "too many
     similar colored buttons"): the ink pill, cream words (paired: cream turns dark where ink turns light), never the accent. */
  ink: 'bg-ink text-cream',
};

/** The toast's mark, and the small pill its one action ("Undo", "Try again") is drawn as. */
export const PEEK_TOAST_MARK = 'h-[18px] w-[18px] flex-none';
export const PEEK_TOAST_ACTION_PILL =
  'sn-press sn-hit pointer-events-auto inline-flex !h-[34px] !min-h-0 flex-none items-center rounded-full bg-white px-3.5 text-[13px] font-bold text-ink dark:bg-raised';

export type PeekToastAction = { label: string; onPress: () => void };

export function PeekToast({
  tone = 'ok',
  children,
  onGone,
  onRetry,
  data,
  action,
  lasting = false,
}: {
  tone?: PeekToastTone;
  /** What happened — one short line. */
  children: ReactNode;
  /** It has left by itself: the caller forgets the message. */
  onGone?: () => void;
  /** A failure the person can try again: draws "Try again" (and only then takes a tap). */
  onRetry?: () => void;
  /** `data-peek-toast="<data>"`. */
  data?: string;
  /** One action drawn as a small pill at the right ("Undo"): the toast then stays 6 s and that pill takes a tap. */
  action?: PeekToastAction;
  /** The action undoes a BULK change: the toast stays `PEEK_TOAST_LASTING_MS` instead of 6 s. */
  lasting?: boolean;
}) {
  /* It rises by itself as it is drawn (`@starting-style`); `leaving` sinks it back before the caller is told. */
  const [leaving, setLeaving] = useState(false);
  /* The caller's latest `onGone`, without restarting the toast's life when its parent re-renders. */
  const gone = useRef(onGone);
  gone.current = onGone;
  const hasAction = Boolean(action);
  /* ✋ NEVER UNDER THE FINGER (owner 5 Dec 2026): while the pointer or a finger is on a LASTING toast's action — or it has
     the keyboard's focus — the toast does not leave; let go and it waits its whole life again. Only `lasting`: the 6-s
     action toasts are an undo WINDOW (the guest list and the supplier's tasks send the change at exactly
     `PEEK_TOAST_ACTION_MS`), so holding them would draw an Undo after the change has already gone. */
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (held) return setLeaving(false);
    const life = hasAction ? (lasting ? PEEK_TOAST_LASTING_MS : PEEK_TOAST_ACTION_MS) : PEEK_TOAST_MS[tone];
    setLeaving(false);
    const leave = window.setTimeout(() => setLeaving(true), life);
    /* Gone once it has sunk back (Quick). */
    const left = window.setTimeout(() => gone.current?.(), life + PEEK_TOAST_LEAVE_MS);
    return () => {
      window.clearTimeout(leave);
      window.clearTimeout(left);
    };
  }, [tone, hasAction, lasting, held]);
  const hold = !lasting ? {} : { onPointerEnter: () => setHeld(true), onPointerDown: () => setHeld(true), onPointerLeave: () => setHeld(false), onPointerCancel: () => setHeld(false), onFocus: () => setHeld(true), onBlur: () => setHeld(false) };
  const Mark = tone === 'bad' ? TriangleAlert : tone === 'note' ? Info : Check;
  return (
    <div data-peek-toast={data ?? ''} data-tone={tone} className={PEEK_TOAST_PLACE}>
      <div
        role={tone === 'bad' ? 'alert' : 'status'}
        aria-live={action ? 'polite' : undefined}
        data-leaving={leaving ? '' : undefined}
        className={`${PEEK_TOAST_MOTION} ${PEEK_TOAST_PILL} ${PEEK_TOAST_TONE[tone]}${action ? ' !pl-[18px] !pr-2' : ''}`}
      >
        <Mark aria-hidden className={PEEK_TOAST_MARK} strokeWidth={2.4} />
        <span className={peekToastWords(tone)}>{children}</span>
        {action ? (
          <button type="button" onClick={action.onPress} {...hold} data-peek-toast-action="" className={PEEK_TOAST_ACTION_PILL}>
            {action.label}
          </button>
        ) : null}
        {tone === 'bad' && onRetry ? (
          <button type="button" onClick={onRetry} data-peek-toast-retry="" className={PEEK_TOAST_ACTION_PILL}>
            Try again
          </button>
        ) : null}
      </div>
    </div>
  );
}
