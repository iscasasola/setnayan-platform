'use client';

import { useState, useTransition } from 'react';
import { createClient } from '@/lib/supabase/client';
import { FormRows, SwitchRow } from '@/app/_components/form-row';
import { useToast } from '@/app/_components/toast/toast-provider';

/**
 * "SHOW MY PROOF MARK" (Articles Stage 5b; drawing 5 Dec 2026, screen 36), in the same place the writer chooses who
 * readers see. Off by default. The marks are read from the person's own events by the database
 * (`article_proof_marks`); this switch only says yes or no.
 *
 * 🔑 NO NEW SERVER ACTION: the person's own `users.article_proof_marks`, through their own session. It flips at once;
 * a refusal flips it back and says so.
 */
export function ProofMarkSwitch({ on: initial }: { on: boolean }) {
  const toast = useToast();
  const [on, setOn] = useState(initial);
  const [pending, start] = useTransition();

  function flip(next: boolean) {
    setOn(next);
    start(async () => {
      const supabase = createClient();
      const { data: auth } = await supabase.auth.getUser();
      const uid = auth.user?.id;
      if (!uid) {
        setOn(!next);
        return toast.error('Your session ended. Sign in again.');
      }
      const { error } = await supabase.from('users').update({ article_proof_marks: next }).eq('user_id', uid);
      if (error) {
        setOn(!next);
        return toast.error('That didn’t go through. Try again.');
      }
      toast.success(next ? 'Your proof mark shows where your events earn one' : 'Proof mark off');
    });
  }

  return (
    <FormRows width="wide" data="articles-proof-mark">
      <SwitchRow
        name="Show my proof mark"
        line="“Hosted a wedding on Setnayan”, and “Booked this supplier · completed” when you name one you booked. Read from your own events. Never your name, never a number."
        on={on}
        onChange={flip}
        disabled={pending}
      />
    </FormRows>
  );
}
