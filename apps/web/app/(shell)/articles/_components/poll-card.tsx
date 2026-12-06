'use client';

import { useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChartBar } from 'lucide-react';
import type { ArticlePoll } from '@/lib/articles.server';
import { createClient } from '@/lib/supabase/client';
import { useConfirm } from '@/app/_components/confirm-dialog';
import { useToast } from '@/app/_components/toast/toast-provider';

/**
 * 📊 A POLL ON A POST (Articles Stage 5; drawing 5 Dec 2026, screen 34). 2 to 4 choices, one vote per signed-in
 * person. Before voting: the choices as buttons ("Vote to see the results"). After voting, once closed, or for the
 * writer: a bar per choice with its percent and "· your vote". Percent only — never a count, never who voted.
 *
 * 🔑 NO NEW SERVER ACTION. A vote is a row in `article_poll_votes` written through the voter's own session (the
 * database admits one per person, for a choice the open poll has); Close is the writer's own update of
 * `article_polls.closed_at`, and closed stays closed (migration 20271382968264). The page then re-reads: the percents
 * are counted by the server (`readPoll`), never here.
 */
export function PollCard({
  chapterId,
  poll,
  signedIn,
  loginHref,
  isWriter,
}: {
  chapterId: string;
  poll: ArticlePoll;
  signedIn: boolean;
  loginHref: string;
  isWriter: boolean;
}) {
  const toast = useToast();
  const router = useRouter();
  const { confirm, dialog } = useConfirm();
  const [pending, start] = useTransition();
  const results = poll.percents;

  function vote(choice: number) {
    start(async () => {
      const supabase = createClient();
      const { data: auth } = await supabase.auth.getUser();
      const uid = auth.user?.id;
      if (!uid) return toast.error('Your session ended. Sign in again to vote.');
      const { error } = await supabase.from('article_poll_votes').insert({ chapter_id: chapterId, user_id: uid, choice });
      if (error && !/duplicate|unique/i.test(error.message)) {
        return toast.error(/row-level|policy/i.test(error.message) ? 'This poll is closed.' : 'Your vote didn’t go through. Try again.');
      }
      toast.success('Voted');
      // one-render: keep (client-write) — the vote was an insert in the browser; re-read so the server counts the percents.
      router.refresh();
    });
  }

  async function close() {
    const yes = await confirm({
      title: 'Close the poll?',
      body: 'Nobody can vote after this, and it can’t be opened again. The results stay.',
      confirmLabel: 'Close the poll',
      cancelLabel: 'Not now',
    });
    if (!yes) return;
    start(async () => {
      const supabase = createClient();
      const { error } = await supabase.from('article_polls').update({ closed_at: new Date().toISOString() }).eq('chapter_id', chapterId);
      if (error) return toast.error('That didn’t go through. Try again.');
      toast.success('Poll closed');
      // one-render: keep (client-write) — the close was a write in the browser; re-read so the card shows the results.
      router.refresh();
    });
  }

  const choiceLook = 'relative flex min-h-11 w-full items-center gap-2 overflow-hidden rounded-lg border border-ink/15 px-3 py-2 text-left text-sn-lg text-ink'; // no-card-ok: a poll choice is a pressable bar, not a frame

  return (
    <div className="sn-tile mt-4 p-3" data-article-poll>
      {dialog}
      <p className="flex items-center gap-1.5 text-sn-lg font-semibold text-ink">
        <ChartBar aria-hidden className="h-5 w-5 shrink-0" strokeWidth={1.75} />
        {poll.question ?? 'Poll'}
      </p>
      <ul className="mt-2 space-y-2">
        {poll.choices.map((label, i) =>
          results ? (
            <li key={i} className={choiceLook} data-poll-result>
              <i
                aria-hidden
                className={`absolute inset-y-0 left-0 w-full origin-left ${poll.myVote === i ? 'bg-terracotta/10' : 'bg-ink/[0.06]'}`}
                style={{ transform: `scaleX(${(results[i] ?? 0) / 100})` }}
              />
              <span className="relative flex-1">
                {label}
                {poll.myVote === i ? ' · your vote' : ''}
              </span>
              <span className="relative tabular-nums">{results[i] ?? 0}%</span>
            </li>
          ) : (
            <li key={i}>
              {signedIn ? (
                <button type="button" onClick={() => vote(i)} disabled={pending} className={`${choiceLook} hover:bg-ink/[0.04] disabled:opacity-60`}>
                  {label}
                </button>
              ) : (
                <Link href={loginHref} className={`${choiceLook} hover:bg-ink/[0.04]`} aria-label={`${label}. Sign in to vote`}>
                  {label}
                </Link>
              )}
            </li>
          ),
        )}
      </ul>
      <p className="mt-2 text-sn-sm text-ink/70">
        {poll.closed
          ? 'Poll closed.'
          : poll.myVote !== null
            ? 'One vote each. Results show after you vote.'
            : 'One vote each. Vote to see the results.'}
        {isWriter && !poll.closed ? (
          <>
            {' · '}
            <button type="button" onClick={close} disabled={pending} className="font-medium text-link underline-offset-2 hover:underline">
              Close the poll
            </button>
          </>
        ) : null}
      </p>
    </div>
  );
}
