import { firstRunStepWords, WEDDING_RUN_TOTAL } from '@/lib/first-run-path';

/**
 * 🧭 "STEP N OF 9" ABOVE A RUN CARD'S TITLE (guided first login, drawing `guided_first_login_2026-12-07` § The run:
 * "One counter. The spotlight's own 'Step N of M' and bar is the only count from step 1"). Steps 1–5 are one
 * question each, so they carry the line and bar with no dim; the dim, ring and tip card start on Home.
 *
 * The SAME look as the spotlight's tip (`.sn-spot-step` + `.sn-spot-prog` in `spotlight-tour.tsx`): the orange
 * eyebrow words and the 4 px mulberry bar on the line colour. The numbers come from `lib/first-run-path.ts`, never
 * typed at a call site. Draws nothing for a step outside the run.
 */
export function FirstRunStepLine({ step, total, className }: { step: number; total: number | null; className?: string }) {
  // The type isn't picked yet: the words say the step alone, and the bar is measured on the longest run, so it only moves on.
  const outOf = total ?? WEDDING_RUN_TOTAL;
  if (!(step >= 1 && outOf >= step)) return null;
  const words = firstRunStepWords(step, total);
  return (
    <div className={className} data-first-run-step={step} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
      <span
        className="text-sn-xs font-semibold uppercase"
        style={{ letterSpacing: '0.1em', color: 'var(--m-orange)', whiteSpace: 'nowrap' }}
      >
        {words}
      </span>
      <span
        aria-hidden
        style={{ flex: 1, height: 4, borderRadius: 'var(--m-r-xs, 4px)', background: 'var(--m-line)', overflow: 'hidden' }}
      >
        <i
          style={{
            display: 'block',
            height: '100%',
            width: '100%',
            background: 'var(--m-mulberry)',
            transformOrigin: '0 50%',
            transform: `scaleX(${step / outOf})`,
          }}
        />
      </span>
    </div>
  );
}
