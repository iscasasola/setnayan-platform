'use client';

import { sentHeard } from '@/lib/sent-once-words';
import { useCallback, useEffect, useRef, useState, type ComponentPropsWithoutRef, type Ref } from 'react';
import { announceMakerSave } from '@/lib/maker-save-status';
import { FORM_NOT_SAVED, guardFormAction, keepWhatWasTyped } from '@/lib/safe-form';

/**
 * 🧷 A FORM WHOSE POST NEVER ANSWERED KEEPS THE SCREEN AND WHAT WAS TYPED.
 *
 * Owner, 2026-10-11: *"make sure requests does not cause a crash"*. `<form action={serverAction}>` is run by React
 * inside a transition of its own. When the request never answers (no signal, a 5xx, the daily database stall) the
 * action REJECTS, React rethrows it while rendering, and `app/error.tsx` replaces the whole Maker — the form, and
 * the paragraph just typed into it, go with the screen. There is no `await` in our source to wrap, so the presses
 * guard (`lib/a-failed-press-never-replaces-the-maker.test.ts`) could not see these: 64 forms under `launch/` and
 * `website/` were bare.
 *
 * This is `<form>`, with the action wrapped — nothing else. React still dispatches it natively, so:
 *   · a post that ANSWERS behaves exactly as before — `useFormStatus` still reports pending, the Maker's submit
 *     capture (`maker-shell.tsx`) still points the form back at the page it is on, a redirect still redirects
 *     (`isNextControlFlow` lets Next's own signals through untouched), and React still resets the fields to what
 *     the server sends back;
 *   · a post that NEVER ANSWERED is caught. It is SAID — one line inside the form (`role="alert"`) and the Maker's
 *     own status line (`announceMakerSave`, heard only where a Maker toolbar is mounted) — and the fields are KEPT:
 *     React resets a form whose action returned, so the one `reset` that follows is cancelled
 *     (`keepWhatWasTyped`). Every box, tick, pick and chosen file is still there; Save is still there.
 *
 * ⚠ What it does not do: it cannot tell a request that never LEFT from one whose ANSWER was lost — the save may
 * have landed. The line says "did not save" because that is what the person must act on (look, then press again);
 * every form here writes the value it shows, so pressing again is the same write, not a second one.
 * An action that ANSWERS with a refusal (`{ status: 'error', message }`) is said in its own words, fields kept.
 * A submitter's own `formAction` is NOT wrapped (React hands it to the button, not the form).
 *
 * Usable from a server component: `action` may be a server action reference (bound or not).
 * 🛡 lib/a-bare-form-post-never-replaces-the-maker.test.ts.
 */
type FormAction = (formData: FormData) => void | Promise<unknown>;

export function SafeForm({
  action,
  children,
  ref,
  notSaved = FORM_NOT_SAVED,
  ...rest
}: Omit<ComponentPropsWithoutRef<'form'>, 'action'> & {
  action: FormAction;
  ref?: Ref<HTMLFormElement>;
  /** What to say when the post never answered — a payment says "look before you press again", never just "try again". */
  notSaved?: string;
}) {
  const own = useRef<HTMLFormElement | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const said = useRef<HTMLParagraphElement>(null);
  /* The line is the form's last row, under the button just pressed: in a sheet it landed below the fold and the press
     read as nothing (walk, 24 Dec 2026). `nearest` moves nothing that already shows it. */
  useEffect(() => {
    if (failed) said.current?.scrollIntoView({ block: 'nearest' });
    if (failed) sentHeard(own.current, failed); // "record again" is a new record (`sent-once-field.tsx`)
  }, [failed]);
  const guarded = useCallback(
    (formData: FormData) => {
      setFailed(null);
      const say = (words: string) => {
        keepWhatWasTyped(own.current);
        setFailed(words);
        announceMakerSave({ state: 'error', text: words });
      };
      return guardFormAction(action, () => say(notSaved), say)(formData);
    },
    [action, notSaved],
  );
  const setRef = useCallback(
    (node: HTMLFormElement | null) => {
      own.current = node;
      if (typeof ref === 'function') ref(node);
      else if (ref) ref.current = node;
    },
    [ref],
  );
  return (
    <form {...rest} ref={setRef} action={guarded}>
      {children}
      {failed ? (
        <p role="alert" data-form-not-saved="" ref={said} className="scroll-mb-6 basis-full pt-1 text-xs font-medium text-terracotta-700">
          {failed}
        </p>
      ) : null}
    </form>
  );
}
