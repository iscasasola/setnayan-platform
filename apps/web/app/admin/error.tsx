'use client';

/**
 * /admin error boundary — self-diagnosing (2026-07-12).
 *
 * WHY: admin crashes used to bubble to the root app/error.tsx, which shows
 * the guest-friendly "Something on our end didn't work" page with only a
 * digest — right for couples, useless for the operator (the owner reported
 * an /admin/money error today that was undiagnosable from the generic page).
 * Admins are internal: show them the actual error message, digest, and route
 * so any future admin crash names itself. No stack traces of third parties —
 * `error.message` + digest only, still safe.
 */

import { useEffect } from 'react';
import Link from 'next/link';
import { isInterruptedRequestError, recoverStaleTab } from '@/lib/stale-bundle';
import { areaRefusalFrom } from '@/lib/admin/area-refusal';
import { CopyButton } from '@/app/_components/copy-button';
import { ActionButton } from '@/components/action-button';
import { RotateCcw } from 'lucide-react';

export default function AdminError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const refusal = areaRefusalFrom(error);
  useEffect(() => {
    // Not a fault: the admin's areas do not cover this. Nothing to report.
    if (refusal) return;
    // 🔁 A stale open tab reloads once instead of drawing this card (Build 5 F6 — `recoverStaleTab`).
    if (recoverStaleTab(error)) return;
    // Mirror to the console for DevTools copy/paste.
    // eslint-disable-next-line no-console
    console.error('[admin-error]', error);
    // 📋 Problems list — a browser-born crash is recorded (a server-born one,
    // with a digest, was already recorded by onRequestError). Lazy: this
    // boundary pays nothing for it until it renders.
    void import('@/lib/telemetry/report-crash')
      .then((m) => m.reportCrash(error, 'admin'))
      .catch(() => {});
  }, [error, refusal]);

  if (refusal) {
    return (
      <main
        data-admin-area-refusal=""
        className="mx-auto flex min-h-[70vh] w-full max-w-2xl flex-col items-center justify-center gap-4 px-6 text-center"
      >
        <h1 className="text-2xl font-bold tracking-tight text-ink">Not one of your areas</h1>
        <p role="alert" className="max-w-md text-sn-base text-ink/75">
          {refusal}
        </p>
        <p className="max-w-md text-sn-base text-ink/75">Nothing was changed.</p>
        <ActionButton tone="brand" main icon={<RotateCcw aria-hidden strokeWidth={1.9} />} onClick={reset} label="Back to the page" />
      </main>
    );
  }

  // The signal dropped mid-press. Not a crash, and the page cannot know whether the press landed.
  if (isInterruptedRequestError(error)) {
    return (
      <main
        data-admin-not-sent=""
        className="mx-auto flex min-h-[70vh] w-full max-w-2xl flex-col items-center justify-center gap-4 px-6 text-center"
      >
        <h1 className="text-2xl font-bold tracking-tight text-ink">The connection dropped</h1>
        <p role="alert" className="max-w-md text-sn-base text-ink/75">
          Check your signal, then reload. If your last press is not there, press it again.
        </p>
        <ActionButton tone="brand" main icon={<RotateCcw aria-hidden strokeWidth={1.9} />} onClick={() => window.location.reload()} label="Reload" />
      </main>
    );
  }

  return (
    <main className="mx-auto flex min-h-[70vh] w-full max-w-2xl flex-col items-center justify-center gap-5 px-6 text-center">
      <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-ink/50">
        Setnayan HQ · admin error
      </p>
      <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
        This surface crashed — here&rsquo;s exactly why.
      </h1>
      <div className="w-full overflow-x-auto rounded-xl border border-danger-200 bg-danger-50/60 p-4 text-left">
        <p className="font-mono text-[13px] leading-relaxed text-danger-800 break-words">
          {error.message || 'No message on the error object.'}
        </p>
        {error.digest ? (
          <p className="mt-2 font-mono text-[11px] uppercase tracking-[0.16em] text-ink/45">
            digest: {error.digest} · route: {typeof window !== 'undefined' ? window.location.pathname : ''}
          </p>
        ) : null}
        {/* 📋 Text is not selectable, /admin included (owner 27 Nov 2026, R1 + R5): the whole report is one Copy. */}
        <div className="mt-3">
          <CopyButton
            value={[error.message || 'No message on the error object.', error.digest ? `digest: ${error.digest}` : null, typeof window !== 'undefined' ? `route: ${window.location.pathname}` : null].filter(Boolean).join(' · ')}
            label="Copy error"
          />
        </div>
      </div>
      <div className="flex items-center gap-3">
        <ActionButton tone="brand" main icon={<RotateCcw aria-hidden strokeWidth={1.9} />} onClick={reset} label="Try again" />
        <Link
          href="/admin"
          className="rounded-md border border-ink/15 px-5 py-2.5 text-sm font-medium text-ink hover:bg-ink/5"
        >
          Back to Overview
        </Link>
      </div>
      <p className="max-w-md text-xs leading-relaxed text-ink/50">
        Internal surface — this detail view never renders for couples, suppliers,
        or guests (their crashes keep the calm branded page).
      </p>
    </main>
  );
}
