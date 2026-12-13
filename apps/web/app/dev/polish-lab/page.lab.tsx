/**
 * /dev/polish-lab — the shared pieces the design polish checklist PR touched (DESIGN.md § "Polish checklist", owner
 * 13 Dec 2026), on fixture data, no sign-in, no database, so each can be shot at 375 and 1440, light and dark:
 *
 *   · rule 5 + 11 — the shipped `ActionButton`: long labels stay on one line; Tab shows the house focus ring;
 *   · rule 7 — `.sn-code` (DM Mono, slashed zero) beside `font-mono` (Space Mono) and the body face, on a public ID;
 *   · rule 16 — `shadow-m-tint` with `--m-shadow-hue` on a coloured surface, beside the grey-ish `shadow-m-md`;
 *   · rule 17 — the shipped `PinnedReviewCard` with its opening mark hung on `.sn-hang`;
 *   · rule 15 — a `min-h-svh` floor.
 */
import { notFound } from 'next/navigation';
import { Check, Download, Send } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { PinnedReviewCard } from '@/app/v/[slug]/_components/pinned-review-card';

const ID = 'S89EVT-0O0D1OO0QZ';

export default function PolishLabPage() {
  if (process.env.NODE_ENV === 'production') notFound();
  return (
    <main className="mx-auto min-h-svh w-full max-w-3xl space-y-8 bg-paper px-4 pb-24 pt-6 text-ink">
      <h1 className="text-sn-2xl font-semibold">Polish lab</h1>

      <section className="space-y-3">
        <h2 className="text-sn-sm font-semibold uppercase tracking-wide text-ink/60">5 · 11 Buttons on one line, focus ring</h2>
        <div className="flex flex-wrap gap-2">
          <ActionButton tone="brand" main icon={<Send aria-hidden />} label="Send the reservation fee reminder" />
          <ActionButton tone="neutral" icon={<Download aria-hidden />} label="Download guest list" />
          <ActionButton tone="ok" icon={<Check aria-hidden />} label="Confirm" data-polish-focus="" />
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="text-sn-sm font-semibold uppercase tracking-wide text-ink/60">7 · Codes: 0 is never O</h2>
        <p className="text-sn-lg">
          <span className="sn-code">{ID}</span> <span className="text-sn-sm text-ink/60">.sn-code (DM Mono)</span>
        </p>
        <p className="text-sn-lg">
          <span className="font-mono">{ID}</span> <span className="text-sn-sm text-ink/60">font-mono (Space Mono)</span>
        </p>
        <p className="text-sn-lg">
          <span>{ID}</span> <span className="text-sn-sm text-ink/60">body face</span>
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-sn-sm font-semibold uppercase tracking-wide text-ink/60">16 · Tinted shadow on colour</h2>
        <div className="flex flex-wrap gap-6">
          <div className="grid h-24 w-40 place-items-center rounded-md bg-mulberry text-sn-on-accent shadow-m-md">shadow-m-md</div>
          <div className="grid h-24 w-40 place-items-center rounded-md bg-mulberry text-sn-on-accent shadow-m-tint [--m-shadow-hue:var(--color-mulberry)]">
            shadow-m-tint
          </div>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-sn-sm font-semibold uppercase tracking-wide text-ink/60">17 · Hanging quote</h2>
        <PinnedReviewCard
          quote="They handled every detail of our day, and the photos came the very next week."
          stars={5}
          author="Ana R."
          when="Nov 2026"
        />
      </section>
    </main>
  );
}
