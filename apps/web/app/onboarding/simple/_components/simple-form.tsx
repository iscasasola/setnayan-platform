'use client';

/**
 * simple-form.tsx — the Get-together's one form, and the draft it keeps (`./simple-draft.ts`).
 *
 * A refresh, a dropped connection or a refused save gives everything back; the draft goes the moment the event is
 * made. The commit answers only by sending the browser somewhere, so the form reads WHERE and passes the redirect on
 * untouched.
 */
import { createContext, useMemo, useRef, type ReactNode } from 'react';
import {
  forgetSimpleDraft,
  keepSimpleDraft,
  readSimpleDraft,
  redirectTarget,
  saveMadeTheEvent,
  type SimpleDraft,
} from './simple-draft';

/** Null outside the form: nothing is kept. */
export const SimpleDraftContext = createContext<{
  read: () => SimpleDraft | null;
  keep: (patch: Parameters<typeof keepSimpleDraft>[1]) => void;
} | null>(null);

export function SimpleForm({
  action,
  owner,
  refused = false,
  className,
  children,
}: {
  action: (formData: FormData) => void | Promise<void>;
  /** The signed-in account — the draft is only ever theirs. */
  owner: string;
  /** This page was opened by a refused save. */
  refused?: boolean;
  className?: string;
  children: ReactNode;
}) {
  // Once the event is made nothing is written again: a late re-render on the way out would bring the draft back.
  const made = useRef(false);
  const draft = useMemo(
    () => ({
      read: () => readSimpleDraft(owner, refused),
      keep: (patch: Parameters<typeof keepSimpleDraft>[1]) => {
        if (!made.current) keepSimpleDraft(owner, patch);
      },
    }),
    [owner, refused],
  );

  async function save(formData: FormData) {
    try {
      await action(formData);
      // Answered, and Next is loading the next page whole, so it did not say which one.
      keepSimpleDraft(owner, { answered: true });
      made.current = true;
    } catch (e) {
      const to = redirectTarget(e);
      if (to !== null && saveMadeTheEvent(to)) {
        made.current = true;
        forgetSimpleDraft();
      }
      throw e;
    }
  }

  return (
    <form action={save} className={className}>
      <SimpleDraftContext.Provider value={draft}>{children}</SimpleDraftContext.Provider>
    </form>
  );
}
