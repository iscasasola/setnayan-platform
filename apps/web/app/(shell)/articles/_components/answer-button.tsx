'use client';

import { useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useToast } from '@/app/_components/toast/toast-provider';

/**
 * ✓ "THIS ANSWERED IT" (Articles Stage 5; drawing 5 Dec 2026, screen 27). The post's writer marks one reply; it moves
 * to the top of the thread with a check. Pressing the marked one again ("Not the answer") takes it back.
 *
 * 🔑 NO NEW SERVER ACTION. One row per post in `article_answers`, written through the writer's own session: the
 * database admits only the post's writer and only a shown reply of that post (migration 20271382968264). Marking
 * another reply moves the one row. The page then re-reads, so the thread re-orders from the server's `threadOrder`.
 */
export function AnswerButton({ chapterId, replyId, marked }: { chapterId: string; replyId: string; marked: boolean }) {
  const toast = useToast();
  const router = useRouter();
  const [pending, start] = useTransition();

  function press() {
    start(async () => {
      const supabase = createClient();
      const { error } = marked
        ? await supabase.from('article_answers').delete().eq('chapter_id', chapterId)
        : await supabase.from('article_answers').upsert({ chapter_id: chapterId, reply_id: replyId }, { onConflict: 'chapter_id' });
      if (error) return toast.error('That didn’t go through. Try again.');
      toast.success(marked ? 'Unmarked' : 'Marked. It moves to the top.');
      // one-render: keep (client-write) — the mark was a write in the browser; re-read so the thread re-orders from the server.
      router.refresh();
    });
  }

  return (
    <button
      type="button"
      onClick={press}
      disabled={pending}
      aria-pressed={marked}
      className={`inline-flex min-h-11 items-center rounded-full px-3 font-medium transition-colors duration-sn-control disabled:opacity-60 ${
        marked ? 'bg-ink/[0.06] text-ink' : 'hover:bg-ink/[0.06] hover:text-ink'
      }`}
    >
      {marked ? 'Not the answer' : 'This answered it'}
    </button>
  );
}
