import { Heart } from 'lucide-react';

/**
 * 🧭 "PICK UP WHERE YOU LEFT OFF" (drawing `guided_first_login_2026-12-07` § Resume; owner answer 7: resume only, no
 * Start over). One strip above the run's step line on the screen a signed-in-again person lands on — what they
 * already gave in the second line ("Wedding · Isabel & Marco"). It is not a button: the screen below it is the step.
 * Drawn only when the sign-in landed here from the account's own step record (`?pickup=1`, `readFirstRunResume`).
 */
export function FirstRunResumeStrip({ where }: { where: string }) {
  return (
    <div data-first-run-pickup className="mb-4 flex items-center gap-3 px-3 py-2" style={{ background: 'var(--m-paper-2)', borderRadius: 'var(--m-r-md)' }}>
      <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-full" style={{ background: 'var(--m-line)' }}>
        <Heart className="h-4 w-4" strokeWidth={2} style={{ color: 'var(--m-mulberry)' }} />
      </span>
      <span className="min-w-0">
        <span className="block text-sn-base font-semibold text-ink">Pick up where you left off</span>
        <span className="block truncate text-sn-sm text-ink/70">{where}</span>
      </span>
    </div>
  );
}
