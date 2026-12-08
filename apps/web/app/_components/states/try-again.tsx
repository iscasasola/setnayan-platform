'use client';

import { useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { RefreshCw } from 'lucide-react';
import { ActionButton } from '@/components/action-button';

/**
 * try-again.tsx — THE ONE Try again of an honest failure (house states board, specs
 * `prototypes/house_templates_2026-12-06/piece-states.html`: "Three beats: what broke, what survived, what to do … One
 * Try again"). First drawn for the supplier pages set two (21 Nov 2026), moved here in Phase 5 (8 Dec 2026) so every
 * area's failed read and every error boundary press the same button.
 *
 * It RE-RUNS THE READ IN PLACE — `router.refresh()` asks the server for this page again, so the page never navigates
 * away, and the same words come back if it fails a second time. In an error boundary (`error.tsx`) pass its `reset`:
 * the segment is drawn again after the fresh read (a render that threw is retried, not only the server read).
 *
 *   · `main` — the whole page could not be read: the one main button in the thumb zone;
 *   · otherwise — one part could not be read: the small neutral button inside that part's note.
 *
 * 🔒 app/_components/states/one-error-state.test.ts · app/vendor-dashboard/set-two-reads-are-honest.test.ts (rule 0)
 */
export function TryAgain({ main = false, reset }: { main?: boolean; reset?: () => void }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <ActionButton
      tone={main ? 'brand' : 'neutral'}
      main={main}
      icon={<RefreshCw aria-hidden />}
      label="Try again"
      waiting={pending}
      onClick={() =>
        start(() => {
          // one-render: keep (retry) — Try again re-runs a read that failed; nothing was written, so no action rendered it.
          router.refresh();
          reset?.();
        })
      }
      className={main ? 'w-full tab:w-auto' : undefined}
      data-try-again=""
    />
  );
}
