/**
 * /dev/polish-lab — the shared building blocks that follow the Polish checklist (DESIGN.md § "Polish checklist",
 * owner 13 Dec 2026), each drawn BEFORE (the old way) beside AFTER (the shared piece as it now is), on fixture data,
 * no sign-in, no database, so each can be shot at 375 and 1440, light and dark.
 */
import { notFound } from 'next/navigation';
import { Check, Download, Send } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { PinnedReviewCard } from '@/app/v/[slug]/_components/pinned-review-card';

const ID = 'S89EVT-0O0D1OO0QZ';
const QUOTE = 'They handled every detail of our day, and the photos came the very next week.';
const H = 'text-sn-sm font-semibold uppercase tracking-wide text-ink/60';

export default function PolishLabPage() {
  if (process.env.NODE_ENV === 'production') notFound();
  return (
    <main className="mx-auto min-h-svh w-full max-w-3xl space-y-8 bg-paper px-4 pb-24 pt-6 text-ink">
      <h1 className="text-sn-2xl font-semibold">Polish lab · before / after</h1>

      <section className="space-y-3">
        <h2 className={H}>5 · 11 ActionButton: one line, focus ring</h2>
        <div className="flex flex-wrap gap-2">
          <ActionButton tone="brand" main icon={<Send aria-hidden />} label="Send the reservation fee reminder" />
          <ActionButton tone="neutral" icon={<Download aria-hidden />} label="Download guest list" />
          <ActionButton tone="ok" icon={<Check aria-hidden />} label="Confirm" data-polish-focus="" />
        </div>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Choice">
          <span role="radio" aria-checked="true" tabIndex={0} data-polish-radio="" className="rounded-full px-3 py-2 text-sn-base">
            role=radio now gets the house ring
          </span>
        </div>
      </section>

      <section className="space-y-2">
        <h2 className={H}>7 · Codes: before font-mono, after .sn-code</h2>
        <p className="text-sn-lg">
          <span className="font-mono">{ID}</span> <span className="text-sn-sm text-ink/60">before</span>
        </p>
        <p className="text-sn-lg">
          <span className="sn-code">{ID}</span> <span className="text-sn-sm text-ink/60">after</span>
        </p>
      </section>

      <section className="space-y-2">
        <h2 className={H}>13 · Small light text: font-light text-sn-md</h2>
        <p className="font-pahina text-sn-md font-light">The reception starts at six in the garden. (floor: 400)</p>
        <p className="font-pahina text-sn-3xl font-light">At 22 px a light weight stays light</p>
      </section>

      <section className="space-y-3">
        <h2 className={H}>16 · Card shadow: before grey, after tinted by the surface</h2>
        <div className="flex flex-wrap gap-6 rounded-lg bg-mulberry p-6">
          <div className="sn-frame grid h-24 w-40 place-items-center rounded-md bg-frame shadow-sn-frame">before</div>
          <div className="sn-shadow-tint">
            <div className="sn-frame grid h-24 w-40 place-items-center rounded-md bg-frame shadow-sn-frame">after</div>
          </div>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className={H}>17 · Quote: before, after (hung mark)</h2>
        <blockquote className="border-l-2 border-terracotta/40 pl-3 font-serif text-base italic leading-snug text-ink/85">“{QUOTE}”</blockquote>
        <PinnedReviewCard quote={QUOTE} stars={5} author="Ana R." when="Nov 2026" />
      </section>
    </main>
  );
}
