/**
 * /articles/write — Write a post (drawing v15; Stage 3: the Space comes first). Signed out → sign in, then back here. A read failure about the
 * writer says so instead of guessing whether to ask for a posting name.
 */
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { listSpaces, writerState } from '@/lib/articles.server';
import { postingWaitWords } from '@/lib/article-posting-limit';
import { myPostingWait } from '@/lib/article-posting-limit.server';
import { createClient } from '@/lib/supabase/server';
import { WriteSheet } from '../_components/write-sheet';

export const metadata: Metadata = {
  title: 'Write a post',
  robots: { index: false, follow: false },
};

type Props = { searchParams: Promise<{ error?: string; space?: string }> };

export default async function WritePage({ searchParams }: Props) {
  const [writer, spaces, sp] = await Promise.all([writerState(), listSpaces(), searchParams]);
  if (!writer.signedIn) redirect(`/login?next=${encodeURIComponent(`/articles/write${sp.space ? `?space=${sp.space}` : ''}`)}`);
  const { error } = sp;
  // The daily limit is said before anyone types, not after they press Post.
  const wait = await myPostingWait(await createClient(), writer.userId);
  // From inside a space, it is already picked (Stage 3, drawing screen 09).
  const picked = spaces.ok && spaces.data.some((s) => s.key === sp.space) ? sp.space! : null;

  return (
    <main className="mx-auto w-full max-w-2xl px-4 pb-24 pt-4 sm:px-6">
      {writer.readFailed || !spaces.ok ? (
        <p role="alert" className="text-sm font-medium text-danger-700">
          {writer.readFailed
            ? 'We couldn’t check your posting name just now. Please try again in a moment.'
            : 'We couldn’t load the spaces just now. Please try again in a moment.'}
        </p>
      ) : (
        <div>
          <WriteSheet
            shopName={writer.shopName}
            postingName={writer.postingName}
            spaces={spaces.data}
            space={picked}
            eventLine={writer.shopName ? null : writer.eventLine ?? null}
            proofMarks={writer.shopName ? undefined : writer.proofMarks ?? false}
            wait={wait ? postingWaitWords(wait) : null}
            error={typeof error === 'string' ? error.slice(0, 200) : null}
          />
        </div>
      )}
    </main>
  );
}
