// Insights Studio surface — the body of the former /admin/offline page,
// re-homed here (2026-07-10) so the App Performance menu is ONE tabbed
// studio. Its actions/_components stay under /admin/offline; the legacy
// route is now a redirect into /admin/app-performance?tab={tab}.
/**
 * /admin/offline — V2 Phase G offline-daemon diagnostic.
 *
 * WHY · Lets the owner verify the IndexedDB + service-worker offline-queue
 *       scaffolding is alive on a given device. Phase G ships
 *       scaffolding only — every per-service handler returns
 *       `{ ok: false, error: 'V1.x post-pilot' }`, so the queues stay
 *       empty during pilot (no production code paths enqueue items yet).
 *       This page is the admin-side smoke test for "did the daemon
 *       initialise? does IndexedDB respond? is the service worker
 *       registered?" — the read-only validation surface for the
 *       substrate per CLAUDE.md 2026-05-28 third row.
 *
 * Surface contract:
 *   • Header eyebrow + display heading + brand-voice intro.
 *   • Status panel — daemon enabled? · SW registered? · IDB available?
 *   • Queue table — one row per service · pending count · last error
 *     (if any) — refreshes on [Refresh] click.
 *   • [Trigger sync now] button — runs `triggerSyncNow()` + shows a
 *     per-service summary (Synced N · Failed N).
 *   • Note panel — "Offline daemon is scaffolded for pilot. Service-
 *     specific sync handlers ship V1.x post-pilot." Brand voice per
 *     [[feedback_setnayan_no_dev_text_post_launch]] — no engineering
 *     jargon, no "TODO" markers in user-facing copy.
 *
 * Implementation note: IndexedDB is client-only, so this page bootstraps
 * via `dynamic({ ssr: false })` against an inner client component. The
 * outer page export is a thin server-component wrapper that sets
 * `metadata` + renders the client child.
 *
 * Cross-references:
 *   • Lib: apps/web/lib/offline/{types,db,sync-daemon}.ts +
 *     service-handlers/*.ts (7 stubs).
 *   • Service worker: apps/web/public/sw.js (its Background Sync pass;
 *     sw-offline.js is retired)
 *   • Mount: apps/web/app/_components/offline-daemon-mount.tsx
 *   • Env feature flag: NEXT_PUBLIC_OFFLINE_DAEMON_ENABLED (default OFF
 *     for pilot per CLAUDE.md 2026-05-28 third row).
 *   • Nav entry: apps/web/app/admin/_components/admin-sidebar.tsx
 *     (Operations group · alongside Telemetry).
 *   • Decision log: CLAUDE.md 2026-05-28 third row.
 */

import { OfflineDiagnosticLoader } from '@/app/admin/offline/_components/offline-diagnostic-loader';
import { PageMasthead } from '@/app/_components/page-masthead';
import { Note } from '../_components/insights-parts';
import { CAMERA_CHECK } from '@/lib/admin/camera-check';

// IndexedDB is client-only (lives on `window`), so the diagnostic panel
// loads via `next/dynamic({ ssr: false })`. Next.js 15 forbids that call
// directly inside a Server Component, so the dynamic import lives in the
// adjacent `<OfflineDiagnosticLoader>` Client Component which renders the
// SSR-disabled child entirely inside the client subtree. Caught + fixed
// 2026-05-29 — was blocking every Vercel production deploy since PR #623
// (Phase G offline daemon) merged.
export function OfflineSurface() {
  // One column, no frames (approved drawing, insights.html › Offline daemon): status rows, the queue, and the
  // pilot note as a closing ⓘ line instead of a boxed aside (T17/T18).
  return (
    <div className="max-w-3xl">
      <PageMasthead title="Offline daemon" className="mb-0" />

      <OfflineDiagnosticLoader />

      {/* 📷 For one check on an iPhone, then removed (`lib/admin/camera-check.ts`). A plain link: it leaves the app's pages. */}
      <p className="mt-4 text-sm">
        <a href={CAMERA_CHECK} className="inline-flex min-h-[44px] items-center font-semibold underline underline-offset-4">
          iPhone camera check
        </a>
      </p>

      <Note label="Scaffolded for pilot">
        Offline daemon is scaffolded for pilot. Service-specific sync handlers ship with the next refresh.
      </Note>
    </div>
  );
}
