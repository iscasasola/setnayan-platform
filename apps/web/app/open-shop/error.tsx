'use client';

import { useEffect, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { RefreshCw } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { CopyButton } from '@/app/_components/copy-button';
import { ErrorState } from '@/app/_components/states/error-state';
import { recoverStaleTab } from '@/lib/stale-bundle';

/**
 * /open-shop · /open-shop/logo · /open-shop/invite — THE HONEST FAILED STATE (Phase 8 · Supplier 1, board
 * `build-sessions/phase8-layouts-2026-12-08/layout-start-flow.html` § "Supplier · /open-shop": the failed state it
 * lacked). Both pages THROW when the shop's own row cannot be read (`page.tsx`, `logo/gate.ts`): a refused read is not
 * "you have no shop", which would restart the setup over a shop that exists. Until now that throw fell through to the
 * site's root boundary, which left the setup layer for a public "Something on our end" page.
 *
 * This boundary sits INSIDE the open-shop layer (`layout.tsx` mounts it above this file), so the head and ✕ stay, and it
 * says the three beats of the one `ErrorState` (house states board, `prototypes/house_templates_2026-12-06/
 * piece-states.html`): what broke, what survived (nothing was changed), what to do. Its one
 * Try again re-reads in place (`router.refresh()`) and redraws the segment (`reset`), as the house Try again does.
 * 🔒 app/open-shop/the-open-shop-waits-on-its-own-ghost.test.ts
 */
type Props = {
  error: Error & { digest?: string };
  reset: () => void;
};

export default function OpenShopError({ error, reset }: Props) {
  const router = useRouter();
  const [pending, start] = useTransition();
  useEffect(() => {
    // A tab older than the deploy is not a crash: the one reload (`lib/stale-bundle.ts`), as the supplier boundary does.
    if (recoverStaleTab(error)) return;
    void import('@/lib/telemetry/report-crash')
      .then((m) => m.reportCrash(error, 'open shop'))
      .catch(() => {});
  }, [error]);

  return (
    <div className="mx-auto w-full max-w-xl" data-error-boundary="open-shop">
      <ErrorState
        title="Couldn’t open your shop setup"
        broke="We couldn’t read your shop just now."
        survived="Nothing was changed. Your shop and your account are as they were."
        todo="Try again in a moment."
        actions={
          <ActionButton
            tone="brand"
            main
            icon={<RefreshCw aria-hidden />}
            label="Try again"
            waiting={pending}
            onClick={() =>
              start(() => {
                // one-render: keep (retry) — Try again re-runs a read that failed; nothing was written.
                router.refresh();
                reset();
              })
            }
            className="w-full tab:w-auto"
            data-try-again=""
          />
        }
      >
        {error?.digest ? (
          <div className="flex flex-wrap items-center gap-2 text-sn-sm text-ink/70">
            <span>Reference: {error.digest}</span>
            {/* 📋 Text is not selectable (owner 27 Nov 2026, R1): the reference is copied with a button. */}
            <CopyButton value={error.digest} label="Copy reference" />
          </div>
        ) : null}
      </ErrorState>
    </div>
  );
}
