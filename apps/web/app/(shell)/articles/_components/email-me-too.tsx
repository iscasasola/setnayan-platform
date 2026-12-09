'use client';

import { useState, useTransition } from 'react';
import { createClient } from '@/lib/supabase/client';
import { FormRows, SwitchRow } from '@/app/_components/form-row';
import { useToast } from '@/app/_components/toast/toast-provider';

/**
 * "EMAIL ME TOO" (Articles Stage 4; drawing 5 Dec 2026, screen 14). Replies to your posts and replies always reach your
 * bell; this asks for an email as well — "One email per post a day at most. No SMS."
 *
 * 🔑 NO NEW SERVER ACTION. The switch is a row in `article_reply_email_optins`, written through the person's own
 * session (RLS: own row only, migration 20271382571649). It flips at once; if the database refuses, it flips back and
 * says so. The one-a-day rule lives in the database (`article_reply_tells`), not here.
 */
export function EmailMeToo({ on: initial }: { on: boolean }) {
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
      const { error } = next
        ? await supabase.from('article_reply_email_optins').insert({ user_id: uid })
        : await supabase.from('article_reply_email_optins').delete().eq('user_id', uid);
      // Already on (a second tab): the row is there, which is what was asked.
      if (error && !(next && /duplicate|unique/i.test(error.message))) {
        setOn(!next);
        return toast.error('That didn’t go through. Try again.');
      }
      toast.success(next ? 'We’ll email you too' : 'Bell only from now on');
    });
  }

  return (
    <FormRows width="wide" data="articles-email-me-too">
      <SwitchRow
        name="Email me too"
        line="When someone replies to you. One email per post a day at most. No SMS."
        on={on}
        onChange={flip}
        disabled={pending}
      />
    </FormRows>
  );
}
