/**
 * 📶 A PRESS WHOSE REQUEST NEVER ARRIVED (QA walk, 15 Dec 2026). A server action awaited inside a transition rejects
 * when the venue's signal drops the request; uncaught, React hands that rejection to the page's error boundary and the
 * whole Hub is swapped for "Something went wrong". Every day-of press catches it instead and says this line where its
 * own refusal would go — the button comes back, so pressing again is the retry. Never a ✓.
 *
 *   const res = await someAction(…).catch(notThrough);
 *   const res = await otherAction(…).catch(notThroughWith<OtherResult>({ status: 'error', message: NOT_THROUGH }));
 *
 * ↪ A server action that `redirect()`s ALSO rejects on the client — with Next's own redirect error, which the router's
 * RedirectBoundary turns into the navigation. That one is not a lost signal: it is handed back (`unstable_rethrow`), so
 * a catch here never swallows a redirect (supplier screens, 15 Dec 2026 — several of their actions redirect).
 *
 * 📝 A FORM THAT SAVES THROUGH `useActionState` (supplier forms, 19 Dec 2026) has no `await` of ours to chain a catch
 * on — React awaits the action itself, in a transition of its own. Its action is wrapped instead:
 *
 *   const [state, formAction] = useActionState(notThroughAction(saveIt, { status: 'error', message: NOT_THROUGH }, formRef), IDLE);
 *
 * A lost request then ANSWERS with the form's own refusal state, so the line sits by its save button and pressing
 * again is the retry. Give it the form's ref when the form has typed (uncontrolled) fields: React resets a form when
 * its action returns, and `keepWhatWasTyped` cancels that one reset so nothing typed is lost.
 */
import { unstable_rethrow } from 'next/navigation';
import { keepWhatWasTyped } from './safe-form';

export const NOT_THROUGH = 'Couldn’t reach Setnayan — check your signal and try again.';

export function notThrough(err?: unknown): { ok: false; error: string } {
  unstable_rethrow(err);
  return { ok: false, error: NOT_THROUGH };
}

/** The same catch for a press whose answer has another shape — `fallback` is what a lost request answers. */
export function notThroughWith<T>(fallback: T): (err?: unknown) => T {
  return (err) => {
    unstable_rethrow(err);
    return fallback;
  };
}

/** Is this said line the lost-signal sentence? (So a form that toasts its refusals can also keep this one in place.) */
export const isNotThrough = (said: string | null | undefined): boolean => said === NOT_THROUGH;

/**
 * The same catch for a form's `useActionState` action — `lost` is the state a lost request answers with (a fresh copy
 * each time, so a second lost press is a new answer); `form` keeps what was typed through React's reset.
 */
export function notThroughAction<S, P = FormData>(
  action: (prev: Awaited<S>, payload: P) => S | Promise<S>,
  lost: S,
  form?: { readonly current: HTMLFormElement | null },
): (prev: Awaited<S>, payload: P) => Promise<S> {
  return async (prev, payload) => {
    try {
      return await action(prev, payload);
    } catch (err) {
      unstable_rethrow(err);
      if (form) keepWhatWasTyped(form.current);
      return (typeof lost === 'object' && lost !== null ? { ...lost } : lost) as S;
    }
  };
}
