'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { normalizePostingName } from '@/lib/article-links';
import { FormRows, TypedRow } from '@/app/_components/form-row';
import { useToast } from '@/app/_components/toast/toast-provider';

/**
 * "Waiting for review · only you see this" (drawing 5 Dec, screen 20). An Anonymous post or reply that names a
 * supplier is held for a quick look; only its writer is ever served it, so only its writer sees this note.
 *
 * "Show it now with my posting name" changes the row from anonymous to named through the writer's own session. The
 * database allows only that direction and lifts the hold itself (`creator_chapter*_fields_guard`), and closes the
 * desk's report (`article_hold_files_a_report`). A writer with no posting name picks one first.
 */
export function HeldNote({
  table,
  id,
  postingName,
}: {
  table: 'creator_chapters' | 'creator_chapter_replies';
  id: string;
  postingName: string | null;
}) {
  const router = useRouter();
  const toast = useToast();
  const [name, setName] = useState('');
  const [askName, setAskName] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function showWithMyName() {
    let chosen: string | null = null;
    if (!postingName) {
      if (!askName) return setAskName(true);
      chosen = normalizePostingName(name);
      if (!chosen) return setError('Pick a name of 3–30 letters, numbers, dots or underscores.');
    }
    setError(null);
    start(async () => {
      const supabase = createClient();
      const { data: auth } = await supabase.auth.getUser();
      const uid = auth.user?.id;
      if (!uid) return setError('Your session ended. Sign in again.');
      if (chosen) {
        const { error: nameError } = await supabase.from('users').update({ posting_name: chosen }).eq('user_id', uid);
        if (nameError) {
          return setError(/duplicate|unique/i.test(nameError.message) ? 'That name is taken. Try another.' : 'We couldn’t save your name. Try again.');
        }
      }
      const key = table === 'creator_chapters' ? 'chapter_id' : 'reply_id';
      const { data, error: flipError } = await supabase
        .from(table)
        .update({ posted_anonymously: false })
        .eq(key, id)
        .select(key);
      if (flipError || !data || data.length === 0) return setError('That didn’t go through. Try again.');
      toast.success('Shown with your posting name');
      // one-render: keep (client-write) — the flip to named was a write in the browser; re-read so the post or reply shows under the posting name.
      router.refresh();
    });
  }

  return (
    // The drawn dashed edge marks "only you see this"; the tile itself is the shared piece.
    <div className="sn-tile border-2 border-dashed border-ink/25 p-3" data-held-note>
      <p className="text-sn-lg font-semibold text-ink">Waiting for review · only you see this</p>
      <p className="mt-1 text-sn-base text-ink/70">
        It names a supplier and you are Anonymous, so Setnayan takes a quick look before it shows. It never counts
        toward a supplier’s reviews or badges.
      </p>
      {askName ? (
        <div className="mt-2">
          <FormRows width="wide" data="held-post-as">
            <TypedRow
              name="Your posting name"
              value={name}
              boxed
              maxLength={30}
              autoComplete="nickname"
              onType={setName}
              onKeep={(t) => setName(t)}
            />
          </FormRows>
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="mt-2 text-sn-base text-danger-700">
          {error}
        </p>
      ) : null}
      {/* The drawing's text link (screen 20): a held note sits in a reply's narrow column at 375 px. */}
      <button
        type="button"
        onClick={showWithMyName}
        disabled={pending}
        aria-busy={pending || undefined}
        className="mt-1 inline-flex min-h-11 items-center text-left text-sn-base font-semibold text-link underline underline-offset-2"
      >
        {pending ? 'Showing…' : askName ? 'Show it with this name' : 'Show it now with my posting name'}
      </button>
    </div>
  );
}
