'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { ArrowBigUp } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { formatCount } from '@/lib/format-number';
import { useToast } from '@/app/_components/toast/toast-provider';

/**
 * ⬆ HELPFUL — one up vote on a post or a reply (Articles like Reddit · Stage 2; drawing 5 Dec 2026: "a vote pops at
 * once"). Up only: pressing again takes it back (the vote row is deleted). No down vote, no karma.
 *
 * 🔑 NO NEW SERVER ACTION. The vote is written through the visitor's own session into `article_helpful_votes`, whose
 * RLS admits only the voter's own row on an open post or a shown reply (migration 20271380934589). The count moves at
 * once; if the database refuses, it moves back and the reason is said. The score only orders the feed and a thread:
 * it is never shown on a shop page, a badge or in marketing.
 *
 * Signed out, it is a link to sign in that comes back to this post (reading stays open; voting asks for an account).
 */
export function HelpfulButton({
  target,
  count,
  voted,
  signedIn,
  loginHref,
  worded = false,
}: {
  target: { chapterId: string } | { replyId: string };
  count: number;
  voted: boolean;
  signedIn: boolean;
  loginHref: string;
  /** The post's own pill: "25 · Helpful". A row and a reply show the number alone. */
  worded?: boolean;
}) {
  const toast = useToast();
  const [state, setState] = useState({ count, voted });
  const [pending, start] = useTransition();
  const shown = formatCount(state.count);
  const name = `Helpful, ${shown}${state.voted ? ', you found this helpful' : ''}`;
  const look = `inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sn-md font-medium transition-colors duration-sn-control ${
    state.voted ? 'bg-terracotta/10 text-terracotta' : 'text-ink/75 hover:bg-ink/[0.06] hover:text-ink'
  }`;
  const face = (
    <>
      <ArrowBigUp aria-hidden className="h-5 w-5" strokeWidth={1.75} fill={state.voted ? 'currentColor' : 'none'} />
      <span>
        {shown}
        {worded ? ' · Helpful' : null}
      </span>
    </>
  );

  if (!signedIn) {
    return (
      <Link href={loginHref} className={look} aria-label={`${name}. Sign in to vote`}>
        {face}
      </Link>
    );
  }

  function toggle() {
    const was = state;
    const next = { count: was.count + (was.voted ? -1 : 1), voted: !was.voted };
    setState(next);
    start(async () => {
      const supabase = createClient();
      const { data: auth } = await supabase.auth.getUser();
      const uid = auth.user?.id;
      if (!uid) {
        setState(was);
        return toast.error('Your session ended. Sign in again to vote.');
      }
      const key = 'chapterId' in target ? { chapter_id: target.chapterId } : { reply_id: target.replyId };
      const res = was.voted
        ? await supabase.from('article_helpful_votes').delete().match({ user_id: uid, ...key })
        : await supabase.from('article_helpful_votes').insert({ user_id: uid, ...key });
      if (res.error) {
        setState(was);
        toast.error(was.voted ? 'That didn’t go through. Try again.' : 'This can’t take votes right now. Try again.');
      }
    });
  }

  return (
    <button type="button" onClick={toggle} aria-pressed={state.voted} aria-label={name} aria-busy={pending || undefined} className={look}>
      {face}
    </button>
  );
}
