'use client';

import { sentHeard } from '@/lib/sent-once-words';
import { useEffect, useRef, useState, useTransition, type ComponentProps, type FormEvent, type FormHTMLAttributes, type ReactNode, type Ref } from 'react';
import { unstable_rethrow } from 'next/navigation';
import { saveInPlace } from '@/app/_actions/save-in-place';
import { COULD_NOT_SAVE, type StayResult } from '@/lib/save-in-place';
import { thrownWords } from '@/lib/thrown-words';
import { ConfirmForm } from './confirm-form';
import type { StayDoor } from '@/lib/stay-doors';

/**
 * 📍 A FORM THAT SAVES IN PLACE — app-wide (owner, 2026-10-26, DECISION_LOG "A SAVE NEVER RESETS THE SCREEN —
 * APP-WIDE": *"saving minimum and maximum on papic resets the whole screen. this should not happen"* · *"same to the
 * rest of the website. avoid resetting the whole screen"*).
 *
 *   <StayForm door="sponsors.removeSponsor" action={removeSponsor}>
 *     …the same fields, the same submit button…
 *   </StayForm>
 *
 * The SAME form, the same fields, the same action — kept as `action` for a phone without JavaScript. With JavaScript
 * the submit is answered here: sent through `saveInPlace(door)` (`app/_actions/save-in-place.ts` — the same action, its
 * redirect read as an answer), so the page re-renders in place: the scroll stays, an open sheet stays open. The submit
 * button's own pending state still shows (React keeps `useFormStatus` for a prevented submit inside a transition). A
 * refusal is said right under the form, in the area's own words; the next press clears it. `onSaved` runs after a save
 * that landed (close a sheet, collapse a confirm).
 *
 * `door` is a NAME from `lib/stay-doors.ts`, never a function — the server registry decides what runs. A form that
 * BINDS its action to the event (`action.bind(null, eventId)`) also carries `<input type="hidden" name="event_id">`,
 * which the door reads (its gate, and the event of the action).
 */
export function StayForm({
  door,
  action,
  onSaved,
  onRefused,
  resetOnSaved,
  save,
  sayNote,
  refusalFirst,
  ref,
  children,
  ...rest
}: {
  door: StayDoor;
  /** The form element (a pick that submits it with `requestSubmit()`). */
  ref?: Ref<HTMLFormElement>;
  action: (fd: FormData) => unknown;
  onSaved?: (saved: { leftOut?: string[]; note?: string }) => void;
  /** Runs when the save is REFUSED (or cannot be sent) — a control that already drew the new state flips back to what
   *  the server kept (the Online/Offline switch, owner 15 Nov: "pressing online offline takes too long to update"). */
  onRefused?: () => void;
  /** Clear what was typed once the save lands — what React does itself after a plain form action (React 19 resets an
   *  uncontrolled form when its action succeeds; a prevented submit skips that). On by default; an edit form's boxes
   *  then show the saved values, which the re-render hands them as their defaults. `false` keeps what was typed. */
  resetOnSaved?: boolean;
  /** The saver — `saveInPlace` itself, unless a screen's actions context hands in its own (the Guests lab's stand-ins). */
  save?: StaySave;
  /** ✅ Say the door's own news line (`StayWords.note`) under the form once a save lands — for a press whose result is
   *  not otherwise visible on the page (walk 13 Nov 2026, F-W1-69: "Send link" sent with no word that it had). */
  sayNote?: boolean;
  /** Say a refusal ABOVE the form instead of under it — a tall form whose button sits at its top (Articles' Post): under
   *  the form the line was below the screen. */
  refusalFirst?: boolean;
  children: ReactNode;
} & Omit<FormHTMLAttributes<HTMLFormElement>, 'action' | 'onSubmit' | 'children'>) {
  const stay = useStaySubmit(door, onSaved, resetOnSaved, save, onRefused);
  return (
    <>
      {refusalFirst ? stay.refusal : null}
      <form {...rest} ref={ref} action={action as (fd: FormData) => void} data-stay={door} aria-busy={stay.pending || undefined} onSubmit={stay.onSubmit}>
        {children}
      </form>
      {refusalFirst ? null : stay.refusal}
      {sayNote ? stay.saved : null}
    </>
  );
}

/**
 * A `ConfirmForm` (asks first — "Remove this sponsor?") whose CONFIRMED press saves in place through `door`. Kept here,
 * not inside `ConfirmForm`, so the many screens that only confirm never import the door's registry.
 */
export function StayConfirmForm({
  door,
  onSaved,
  action,
  ...rest
}: {
  door: StayDoor;
  onSaved?: (saved: { leftOut?: string[]; note?: string }) => void;
  /** Any shipped action — as on `StayForm`: an action may ANSWER (a select batch's counts) yet still serve as the
   *  no-JavaScript form action, whose answer the browser ignores. */
  action: (fd: FormData) => unknown;
} & Omit<ComponentProps<typeof ConfirmForm>, 'onConfirmedSubmit' | 'formProps' | 'action'>) {
  const stay = useStaySubmit(door, onSaved);
  const formAction = action as ComponentProps<typeof ConfirmForm>['action'];
  return (
    <>
      <ConfirmForm {...rest} action={formAction} onConfirmedSubmit={stay.onSubmit} formProps={{ 'data-stay': door, 'aria-busy': stay.pending || undefined }} />
      {stay.refusal}
    </>
  );
}

/**
 * The submit half of `StayForm`, for a form that owns its own `<form>` (`StayConfirmForm`). `onSubmit` prevents the
 * browser's submit and saves through the door; `refusal` is the line to draw under it.
 */
export type StaySave = (door: StayDoor, fd: FormData) => Promise<StayResult>;

export function useStaySubmit(
  door: StayDoor,
  onSaved?: (saved: { leftOut?: string[]; note?: string }) => void,
  resetOnSaved = true,
  save: StaySave = saveInPlace,
  onRefused?: () => void,
) {
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [pending, start] = useTransition();
  /* 👆 ONE PRESS, ONE SEND (walk 13 Nov 2026, F-W1-69): a second press while the first is still on its way is the same
     press — it is ignored, never a second save racing the first (and the form's reset after it). */
  const inFlight = useRef(false);
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (inFlight.current) return;
    inFlight.current = true;
    const form = e.currentTarget;
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLElement | null;
    const fd = new FormData(form, submitter ?? undefined);
    setError(null);
    setNote(null);
    start(async () => {
      /* ↪ A press that LEAVES the screen (a new article, a sign-in) comes back as Next's own redirect, which rejects the
         call. Caught as a failure it said "That could not be saved" over a save that landed, and freed the button for a
         second one, until the next page was drawn (23 Dec 2026, the first posts on Articles). It is handed back to the
         router (`lib/not-through.ts` has the same rule), and the press stays spent. */
      let leaving = false;
      try {
        const r = await save(door, fd).catch((e: unknown) => {
          leaving = true;
          unstable_rethrow(e);
          leaving = false;
          return { ok: false as const, error: thrownWords(e, COULD_NOT_SAVE) };
        });
        if (!r.ok) {
          setError(r.error);
          onRefused?.();
          sentHeard(form, r.error);
        } else {
          if (r.note) setNote(r.note);
          if (resetOnSaved) form.reset();
          onSaved?.(r);
        }
      } finally {
        if (!leaving) inFlight.current = false;
      }
    });
  };
  /* The line is drawn under the form: in a tall sheet that is below the fold, and the press read as nothing (Add sponsor,
     couple walk 24 Dec 2026). `nearest` moves nothing that already shows it — `SafeForm`'s own rule. */
  const said = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (error) said.current?.scrollIntoView({ block: 'nearest' });
  }, [error]);
  // 🔁 The refusal is a SIBLING of the form, so in a flex row it is one more flex item. `[data-stay-error]` is the hook
  // `app/globals.css` uses to wrap that row and give the line the full width under it — keep the attribute on this `<p>`.
  // 🔒 app/_components/stay-form-refusal-own-line.test.ts
  const refusal = error ? (
    <p role="alert" ref={said} className="scroll-mb-24 whitespace-pre-line text-[12.5px] leading-snug text-danger-700" data-stay-error={door}>
      {error}
    </p>
  ) : null;
  const saved = note ? (
    <p role="status" className="whitespace-pre-line text-[12.5px] leading-snug text-success-800" data-stay-saved={door}>
      {note}
    </p>
  ) : null;
  // `saved` is drawn only where a form asks for it (`StayForm sayNote`) — every other screen shows its news its own way.
  return { onSubmit, pending, refusal, saved };
}
