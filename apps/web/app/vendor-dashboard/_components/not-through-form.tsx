'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ComponentPropsWithoutRef, type Ref } from 'react';
import { NOT_THROUGH } from '@/lib/not-through';
import { guardFormAction, keepWhatWasTyped } from '@/lib/safe-form';
import { NotThroughLine } from './not-through-line';

/**
 * 📶 A PLAIN SUPPLIER FORM WHOSE POST NEVER ARRIVED KEEPS THE SCREEN (supplier plain forms, 19 Dec 2026 — owner:
 * "let's resume all fixes and builds now"; the follow-up to the `useActionState` forms).
 *
 * `<form action={serverAction}>` — Agree, Decline, Confirm, a reply — has no state to answer into: React runs the
 * action in a transition of its own, and a request the venue's signal dropped REJECTS there, so the error page takes
 * the whole screen over one tap. This is the host side's `SafeForm` (`app/dashboard/[eventId]/_components/safe-form.tsx`)
 * with the supplier's sentence: the same `<form>`, its action caught by the same `guardFormAction`.
 *   · a post that ANSWERS is untouched — `useFormStatus` still reports pending, and an action that ends in
 *     `redirect()` still redirects (Next's own signal is rethrown, never swallowed);
 *   · a post that NEVER ANSWERED says `NOT_THROUGH` once, in place, as the form's last line (`role="alert"`), and what
 *     was typed is kept (`keepWhatWasTyped` cancels React's one reset). The button is back, so pressing again is the
 *     retry; the next press clears the line.
 *
 * ⚠ It cannot tell a request that never left from one whose answer was lost — the same limit as `SafeForm`. Every
 * form drawn through it either writes what it shows or is refused by the server the second time (an inquiry already
 * accepted, a deposit already acknowledged), so pressing again is not a second charge. A form that posts a card token
 * must not use it (the guard holds that).
 *
 * Usable from a server component: `action` may be a server action reference (bound or not). A submitter's own
 * `formAction` is NOT wrapped (React hands that to the button, not the form).
 * 🛡 app/vendor-dashboard/a-dropped-request-never-breaks-a-supplier-screen.test.ts
 */
type FormAction = (formData: FormData) => void | Promise<unknown>;

/**
 * ↩ An answer pressed in the Today list is HELD: its row is hidden at once and the form is sent when the Undo window
 * closes (`undoable-answers.tsx`). If that send is lost, the line would be said inside a hidden row — the answer gone
 * from the screen with nothing written. So the row comes back, with the line in it.
 */
const HELD_ROW = '[data-today-ask][hidden], [data-today-row-item][hidden]';
function showItsRowAgain(form: HTMLFormElement | null) {
  const row = form?.closest<HTMLElement>(HELD_ROW);
  if (row) row.hidden = false;
}

/**
 * 📌 A form whose buttons stand in a bar pinned over its foot (`QuotePinnedBar`) says the line IN that bar: as the
 * form's last row it sat behind the bar, and a quote that never left read as a dead Send (shop walk, 390 px, 24 Dec 2026).
 */
const LostContext = createContext(false);
export function NotThroughInBar() {
  return <NotThroughLine said={useContext(LostContext) ? NOT_THROUGH : null} className="mb-2" />;
}

export function NotThroughForm({
  action,
  children,
  ref,
  saidInBar = false,
  savedWords,
  onHeldBack,
  saidAbout,
  ...rest
}: Omit<ComponentPropsWithoutRef<'form'>, 'action'> & { action: FormAction; ref?: Ref<HTMLFormElement>; saidInBar?: boolean; /** The form stays with what was typed: refused, or never through. */ onHeldBack?: () => void; /** What the answer was about (the service picked): once it changes, the old refusal goes. */ saidAbout?: string; /** Said under the button once the action answered without a refusal, until the next press or change. */ savedWords?: string }) {
  const own = useRef<HTMLFormElement | null>(null);
  const [lost, setLost] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  /* The line is the form's last row, under the button just pressed: with that button at the screen's foot the press read
     as nothing ("Agree and book", walk, 24 Dec 2026). `nearest` moves nothing that already shows it; the scroll margin
     keeps a refusal clear of a bar floating over the screen's foot (the card maker's Save card). */
  useEffect(() => {
    if (lost || refused) own.current?.querySelector('[data-not-through], [role="alert"]')?.scrollIntoView({ block: 'nearest' });
  }, [lost, refused]);
  useEffect(() => setRefused(null), [saidAbout]);
  const heldBack = useRef(onHeldBack);
  heldBack.current = onHeldBack;
  const guarded = useCallback(
    (formData: FormData) => {
      let landed = true;
      setSaved(false);
      setLost(false);
      setRefused(null);
      return guardFormAction(action, () => {
        keepWhatWasTyped(own.current);
        setLost(true);
        showItsRowAgain(own.current);
        heldBack.current?.();
        landed = false;
      }, (words) => {
        // The action answered no, with its reason: it stays here, under the button, until the next press.
        landed = false;
        keepWhatWasTyped(own.current);
        setRefused(words);
        showItsRowAgain(own.current);
        heldBack.current?.();
      })(formData).then(() => {
        if (landed) setSaved(true);
      });
    },
    [action],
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
    // A form that is itself a row (a button beside a field) wraps while it holds the line, so the sentence sits under
    // the row instead of squeezing the button; in a grid form it spans every column. On a block form neither does anything.
    <form {...rest} style={lost || refused ? { ...rest.style, flexWrap: 'wrap' } : rest.style} onChange={(e) => { setSaved(false); rest.onChange?.(e); }} ref={setRef} action={guarded}>
      <LostContext.Provider value={lost}>{children}</LostContext.Provider>
      <NotThroughLine said={lost && !saidInBar ? NOT_THROUGH : null} className="col-span-full mt-2 basis-full text-left" />
      {refused ? (
        <p role="alert" data-form-refused="" className="col-span-full mt-2 basis-full scroll-mb-40 text-left text-sn-base font-semibold text-danger-700">
          {refused}
        </p>
      ) : null}
      {savedWords ? (
        <p role="status" data-form-saved="" className={saved ? 'mt-2 text-sn-base text-ink/70' : 'sr-only'}>
          {saved ? savedWords : ''}
        </p>
      ) : null}
    </form>
  );
}
