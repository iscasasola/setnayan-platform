'use client';

import { Sparkles } from 'lucide-react';
import type { ShortVersionLine } from '@/lib/article-short-version';
import { ReportPageButton } from '@/app/_components/report-page-button';
import { formatCount } from '@/lib/format-number';

/**
 * ✨ "THE SHORT VERSION" (Articles Stage 5b; drawing 5 Dec 2026, screens 25 · 26). Setnayan AI's lines over a thread of
 * five shown replies or more, marked as AI-written, each with the replies it came from: "show" brings the first of
 * them into view and focuses it. Report files against the post, the one queue at Admin › User reports. The lines are
 * made and checked on the server (`lib/article-short-version*.ts`); this only draws them.
 */
export function ShortVersion({ lines, publicId }: { lines: ShortVersionLine[]; publicId: string }) {
  function show(ids: string[]) {
    const first = ids.map((id) => document.getElementById(`reply-${id}`)).find(Boolean);
    if (!first) return;
    first.scrollIntoView({ block: 'center' });
    first.setAttribute('tabindex', '-1');
    (first as HTMLElement).focus({ preventScroll: true });
  }

  return (
    <section className="mt-3 rounded-2xl bg-ink/[0.04] p-4" aria-labelledby="short-version" data-short-version>
      <div className="flex items-start gap-2">
        <h3 id="short-version" className="flex flex-1 items-center gap-1.5 text-sn-xl font-semibold text-ink">
          <Sparkles aria-hidden className="h-5 w-5" strokeWidth={1.75} />
          The short version
        </h3>
        <ReportPageButton
          targetType="chapter"
          targetId={publicId}
          label="Report"
          triggerClassName="-mr-2 -mt-2 inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sn-md font-medium text-ink/75 hover:bg-ink/[0.06] hover:text-ink"
        />
      </div>
      <p className="mt-1 text-sn-base text-ink/70">Written by Setnayan AI from the replies below. It adds nothing that is not in them.</p>
      <ul className="mt-2 divide-y divide-ink/10 border-t border-ink/10">
        {lines.map((l, i) => (
          <li key={i} className="py-2.5">
            <p className="text-sn-lg text-ink">{l.text}</p>
            <button type="button" onClick={() => show(l.replies)} className="mt-0.5 min-h-11 text-sn-md font-medium text-link hover:underline">
              From {l.replies.length === 1 ? '1 reply' : `${formatCount(l.replies.length)} replies`} · show
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
