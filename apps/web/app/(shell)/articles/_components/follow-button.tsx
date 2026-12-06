'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Check, Plus } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { ActionButton } from '@/components/action-button';
import { useToast } from '@/app/_components/toast/toast-provider';

/**
 * Follow a space (Articles like Reddit · Stage 3; drawing 5 Dec 2026, screen 03). Its posts then gather under
 * "Following" on the feed. Written through the visitor's own session into `article_space_follows` (own rows only,
 * migration 20271381628477); pressing again unfollows. Signed out, it asks to sign in and comes back to the space.
 */
export function FollowButton({
  spaceKey,
  spaceName,
  following,
  loginHref,
}: {
  spaceKey: string;
  spaceName: string;
  /** null: signed out. */
  following: boolean | null;
  loginHref: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const [on, setOn] = useState(Boolean(following));
  const [pending, start] = useTransition();

  if (following === null) {
    return <ActionButton tone="neutral" icon={Plus} label="Follow" name={`Follow ${spaceName}. Sign in first`} href={loginHref} />;
  }

  function toggle() {
    const was = on;
    setOn(!was);
    start(async () => {
      const supabase = createClient();
      const { data: auth } = await supabase.auth.getUser();
      const uid = auth.user?.id;
      if (!uid) {
        setOn(was);
        return toast.error('Your session ended. Sign in again to follow.');
      }
      const { error } = was
        ? await supabase.from('article_space_follows').delete().match({ user_id: uid, space_key: spaceKey })
        : await supabase.from('article_space_follows').insert({ user_id: uid, space_key: spaceKey });
      if (error) {
        setOn(was);
        return toast.error('That didn’t go through. Try again.');
      }
      // one-render: keep (client-write) — the follow was a write in the browser; re-read so the Spaces list and Following agree.
      router.refresh();
    });
  }

  return (
    <ActionButton
      tone="neutral"
      icon={on ? Check : Plus}
      label={on ? 'Following' : 'Follow'}
      name={on ? `Following ${spaceName}. Press to unfollow` : `Follow ${spaceName}`}
      type="button"
      aria-pressed={on}
      onClick={toggle}
      busy={pending ? (on ? 'Following…' : 'Unfollowing…') : undefined}
    />
  );
}
