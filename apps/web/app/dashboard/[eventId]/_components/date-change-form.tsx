'use client';

import { useState, type ReactNode } from 'react';
import { unstable_rethrow } from 'next/navigation';
import { useToast } from '@/app/_components/toast/toast-provider';

/** What the two doors answer: the date's own (`updateEventDate`) and the date change's (`hubDraftAction`). */
type Answer = { ok: true; message?: string; note?: string } | { ok: false; error: string };

/**
 * 🗓 A PRESS ON HOME'S DATE CHANGE SAYS ITS ANSWER. A yes closes the row it was pressed in, so it is said by the app's
 * own toast, which outlives the row; a no stays under the button that was pressed, in the door's own words.
 */
export function DateChangeForm({ action, said, children }: { action: (formData: FormData) => Promise<Answer>; /** The yes, when the door brings no words of its own. */ said?: string; children: ReactNode }) {
  const toast = useToast();
  const [error, setError] = useState<string | null>(null);
  const press = async (formData: FormData) => {
    setError(null);
    try {
      const r = await action(formData);
      if (r.ok) toast.success(r.message ?? r.note ?? said ?? 'Saved');
      else setError(r.error);
    } catch (e) {
      unstable_rethrow(e);
      setError('That did not go through. Nothing changed — please try again.');
    }
  };
  return (
    <form action={press}>
      {children}
      {error ? (
        <p role="alert" className="mt-1.5 text-sn-sm text-danger-700" data-date-change-refused="">
          {error}
        </p>
      ) : null}
    </form>
  );
}
