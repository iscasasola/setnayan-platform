'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Eye } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { normalizePostingName } from '@/lib/article-links';
import { HELD_REASON, HELD_TITLE, SHOW_WITH_NAME } from '@/lib/article-write-refusals';
import { ActionButton } from '@/components/action-button';
import { FormRows, TypedRow } from '@/app/_components/form-row';

/**
 * 🕶 "Waiting for review · only you see this" (drawing screen 20). An Anonymous post or reply that names a supplier is
 * held; only its writer is ever sent one (lib/articles.server.ts), and this box tells them why.
 *
 * "Show it now with my posting name" turns the row from Anonymous to the posting name through the writer's OWN
 * session. The database then clears the hold and closes its desk report (20271378851984): the browser cannot release
 * a hold any other way. A person with no posting name yet picks one first, as the reply box asks for it.
 */
export function HeldNote({
  table,
  id,
  postingName,
}: {
  table: 'creator_chapters' | 'creator_chapter_replies';
  /** chapter_id for a post, reply_id for a reply. */
  id: string;
  postingName: string | null;
}) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function show() {
    let chosen: string | null = null;
    if (!postingName) {
      if (!asking) return setAsking(true);
      chosen = normalizePostingName(name);
      if (!chosen) return setError('Pick a name of 3–30 letters, numbers, dots or underscores.');
    }
    setError(null);
    start(async () => {
      const supabase = createClient();
      const { data: auth } = await supabase.auth.getUser();
      const uid = auth.user?.id;
      if (!uid) return setError('Your session ended. Sign in again, then try once more.');
      if (chosen) {
        const { error: nameError } = await supabase.from('users').update({ posting_name: chosen }).eq('user_id', uid);
        if (nameError) {
          return setError(/duplicate|unique/i.test(nameError.message) ? 'That name is taken. Try another.' : 'We couldn’t save your name. Please try again.');
        }
      }
      const { data, error: flipError } =
        table === 'creator_chapters'
          ? await supabase.from('creator_chapters').update({ is_anonymous: false }).eq('chapter_id', id).select('is_anonymous, held_at').maybeSingle()
          : await supabase.from('creator_chapter_replies').update({ is_anonymous: false }).eq('reply_id', id).select('is_anonymous, held_at').maybeSingle();
      if (flipError || !data || data.is_anonymous || data.held_at) {
        return setError('That didn’t change. Please try again.');
      }
      // one-render: keep (client-write) — the flip is written from the browser session; no server action rendered it.
      router.refresh();
    });
  }

  // The shared tile, not a hand-drawn dashed box: frames come from one piece (lint:no-card).
  return (
    <div className="sn-tile p-3" data-held-note>
      <p className="text-sn-base font-semibold text-ink">{HELD_TITLE}</p>
      <p className="mt-1 text-sn-base text-ink/75">{HELD_REASON}</p>
      {asking && !postingName ? (
        <div className="mt-2">
          <FormRows width="wide" data="held-post-as">
            <TypedRow
              name="Your posting name"
              value={name}
              boxed
              maxLength={30}
              placeholder="tagaytaybride"
              autoComplete="nickname"
              onType={setName}
              onKeep={(t) => {
                setName(t);
              }}
              note="Readers see this name on it. Your account stays behind it."
            />
          </FormRows>
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="mt-2 text-sn-base text-danger-700">
          {error}
        </p>
      ) : null}
      <div className="mt-2">
        <ActionButton
          tone="info"
          icon={Eye}
          label={SHOW_WITH_NAME}
          type="button"
          onClick={show}
          busy={pending ? 'Showing…' : null}
          // A long verb on a phone: the pill may wrap its word rather than run out of the tile.
          className="h-auto max-w-full whitespace-normal text-left"
          data-show-with-name=""
        />
      </div>
    </div>
  );
}
