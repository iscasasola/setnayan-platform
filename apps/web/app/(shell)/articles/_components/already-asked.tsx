'use client';

import { useEffect, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { logQueryError } from '@/lib/supabase/error-detect';
import { articleHref } from '@/lib/journal-move';
import { formatCount } from '@/lib/format-number';

type Similar = { slug: string; title: string; space_key: string | null; replies: number };

/**
 * "ALREADY ASKED?" (Articles Stage 5b; drawing 5 Dec 2026, screen 32). While a title is typed, up to three open posts
 * with the same words show under it. It only suggests and never blocks posting; each opens in a new tab, so the draft
 * stays where it is. The match is the database's (`article_similar_posts`): titles, addresses and reply counts only.
 */
export function AlreadyAsked({ title, spaceNames }: { title: string; spaceNames: ReadonlyMap<string, string> }) {
  const [found, setFound] = useState<Similar[]>([]);
  useEffect(() => {
    const words = title.trim();
    if (words.length < 8) {
      setFound([]);
      return;
    }
    let live = true;
    const wait = setTimeout(async () => {
      const { data, error } = await createClient().rpc('article_similar_posts', { p_title: words });
      // A refused look-up only means no suggestions: it never stands between the writer and Post.
      if (error) logQueryError('AlreadyAsked.article_similar_posts', error, {}, 'graceful_degrade');
      if (live) setFound(error ? [] : ((data ?? []) as Similar[]));
    }, 400);
    return () => {
      live = false;
      clearTimeout(wait);
    };
  }, [title]);

  if (found.length === 0) return null;
  return (
    <span className="block pt-2" data-already-asked>
      <span className="block text-sn-md font-medium text-ink/70">Already asked?</span>
      <span className="block divide-y divide-ink/10">
        {found.map((p) => (
          <a
            key={p.slug}
            href={articleHref(p.slug)}
            target="_blank"
            rel="noopener"
            className="flex min-h-11 items-center gap-2 py-2 hover:underline"
          >
            <span className="min-w-0 flex-1">
              <span className="block text-sn-lg font-semibold text-ink">{p.title}</span>
              <span className="block text-sn-md text-ink/70">
                {[p.space_key ? spaceNames.get(p.space_key) : null, p.replies === 1 ? '1 reply' : `${formatCount(p.replies)} replies`]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </span>
            <ChevronRight aria-hidden className="h-5 w-5 shrink-0 text-ink/60" strokeWidth={2} />
          </a>
        ))}
      </span>
    </span>
  );
}
