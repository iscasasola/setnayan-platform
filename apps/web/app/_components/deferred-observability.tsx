'use client';

import { DEPLOYMENT_SKEW_FAILURE_KEY, STALE_RELOAD_KEY, isRecoverableTabError } from '@/lib/stale-bundle';
import { STYLESHEET_FAILURE_KEY } from '@/lib/stylesheet-recovery';

// Lazy-loads Sentry's browser SDK after the page has become interactive.
//
// Why this exists:
//   The Sentry Next.js wrapper (`withSentryConfig`) auto-injects
//   `sentry.client.config.ts` into every client entry point, which pulls
//   the entire `@sentry/nextjs` browser bundle (~105 kB gzipped — Browser
//   Tracing, Session Replay shims, the full integration set) into the
//   "First Load JS shared by all" chunk for every route. That dominates
//   the lighthouse Performance score on cold loads of `/` and `/login`,
//   neither of which need observability before first paint.
//
// What we do instead:
//   1. Drop `sentry.client.config.ts` so Sentry's webpack plugin doesn't
//      inject the SDK into the shared client entry.
//   2. Render this component from the root `Providers` tree.
//   3. After hydration, schedule a `requestIdleCallback` (with a 2s
//      `setTimeout` fallback) that dynamic-imports `@sentry/nextjs` and
//      calls `Sentry.init` with the same options as before.
//
// Result: Sentry gets its own webpack chunk, fetched lazily only after
// the main route is interactive. Server-side Sentry (instrumentation.ts
// + sentry.server.config.ts + sentry.edge.config.ts) is untouched, so
// server-component / server-action / route-handler error capture still
// works as before. The only behavioral change: client-side errors that
// fire in the first ~1–2 s after hydration won't be captured. That's an
// acceptable trade for the perf recovery — the same window where the
// browser is still parsing/executing the main bundle anyway.

import { useEffect } from 'react';
import { scrubFaceVectorsFromEvent } from '@/lib/observability-scrub';

const SENTRY_DSN = process.env.NEXT_PUBLIC_SENTRY_DSN;

// RA 10173 / NPC telemetry hygiene: best-effort PII scrubber applied to every
// event before it leaves the browser. No screen is recorded (no Session
// Replay), but breadcrumbs, request payloads, extra context and error
// messages can still carry raw PII
// (emails, phone numbers). We redact those in-place so no personal data is
// transmitted to Sentry. This is defense-in-depth, not a guarantee — obfuscated
// PII may slip through, hence "best-effort".
const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
// Loose PH/international phone match (7+ digits, optional +, spaces, dashes).
const PHONE_RE = /(?:\+?\d[\d\s-]{6,}\d)/g;
// Keys whose VALUES are almost always PII regardless of shape.
const PII_KEY_RE =
  /(email|phone|mobile|password|token|secret|authorization|cookie|first_?name|last_?name|full_?name|display_?name|address|birth)/i;
const REDACTED = '[redacted]';

function scrubString(s: string): string {
  return s.replace(EMAIL_RE, REDACTED).replace(PHONE_RE, REDACTED);
}

// Depth-limited, cycle-safe recursive scrub. Redacts values under known PII
// keys outright, and pattern-scrubs any remaining string values.
function scrubValue(value: unknown, seen: WeakSet<object>, depth: number): unknown {
  if (depth > 6) return value;
  if (typeof value === 'string') return scrubString(value);
  if (value === null || typeof value !== 'object') return value;
  if (seen.has(value as object)) return value;
  seen.add(value as object);
  if (Array.isArray(value)) {
    return value.map((v) => scrubValue(v, seen, depth + 1));
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    out[k] = PII_KEY_RE.test(k) ? REDACTED : scrubValue(v, seen, depth + 1);
  }
  return out;
}

function scrubPii<T>(event: T): T {
  try {
    return scrubValue(event, new WeakSet<object>(), 0) as T;
  } catch {
    // Never let scrubbing throw inside Sentry's pipeline — if anything goes
    // wrong, drop the event rather than risk shipping unscrubbed PII.
    return null as unknown as T;
  }
}

type IdleDeadline = { didTimeout: boolean; timeRemaining: () => number };
type IdleCallbackHandle = number;
type RequestIdleCallback = (
  cb: (deadline: IdleDeadline) => void,
  opts?: { timeout?: number },
) => IdleCallbackHandle;
type CancelIdleCallback = (handle: IdleCallbackHandle) => void;

function scheduleIdle(cb: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const w = window as unknown as {
    requestIdleCallback?: RequestIdleCallback;
    cancelIdleCallback?: CancelIdleCallback;
  };
  if (typeof w.requestIdleCallback === 'function') {
    const handle = w.requestIdleCallback(() => cb(), { timeout: 4000 });
    return () => {
      if (typeof w.cancelIdleCallback === 'function') {
        w.cancelIdleCallback(handle);
      }
    };
  }
  // Fallback: short setTimeout — anything > 0 lets the main thread paint
  // the LCP image and run any synchronous hydration work first.
  const handle = window.setTimeout(cb, 2000);
  return () => window.clearTimeout(handle);
}

export function DeferredObservability() {
  /* 🧊 NO SESSION REPLAY RECORDER (9 Dec 2026, "the app just stops responding … while browsing events dashboard").
     The recorder ran on every signed-in screen in BUFFER mode (`replaysOnErrorSampleRate: 1.0`): it recorded every DOM
     change all the time, and in buffer mode it re-serialises the WHOLE page — every node and every stylesheet — every
     60 s, synchronously, inside the next change it sees: the person's next tap. Measured live on the event's Guests
     page (Mac, the shipped recorder): the first change a minute later 825 ms with it, 7.5 ms without; drawing 300
     guest rows 110 ms with it (741 ms with the snapshot), 0.7–2 ms without. A phone is ~4–5× slower: a freeze of
     seconds on the first tap after a minute of reading. Error reporting is unchanged; our own Problems list and
     load-time log (below) say where a person got stuck. 🔒 lib/telemetry/the-app-records-no-session-replay.test.ts */

  // ── THE STALE-BUNDLE MARKER IS CLEARED HERE ──────────────────────────────
  // The error boundaries reload ONCE per session when a tab is left holding
  // JavaScript a deploy has replaced. Reaching this component means the app
  // rendered, so that reload worked (or was never needed) and the next genuine
  // occurrence — after some later deploy, in the same long-lived session —
  // must get its own one reload rather than being told it already had one.
  //
  // It lives here rather than in a component of its own because this one is
  // already mounted on every route by the root tree, and a second always-on
  // client component to clear one key is a chunk everyone downloads.
  useEffect(() => {
    try {
      window.sessionStorage.removeItem(STALE_RELOAD_KEY);
    } catch {
      // Private mode, or storage disabled. The marker simply never persists,
      // which degrades to today's behaviour rather than breaking anything.
    }
  }, []);

  // 📋 THE PROBLEMS OBSERVER (2026-10-02, "every action that fails is
  // recorded"). One listener set for the whole app — action timeouts and
  // returned errors, dead/rage taps, dead ends, crashes, flow drop-off — loaded
  // at idle as its OWN chunk, so the first load carries only this import()
  // call. Independent of the Sentry DSN: the Problems list is ours.
  useEffect(() => {
    let cancelled = false;
    const cancelIdle = scheduleIdle(() => {
      if (cancelled) return;
      void import('@/lib/telemetry/fault-observer')
        .then((m) => {
          if (!cancelled) m.installFaultObserver();
        })
        .catch(() => {});
      // ⏱ The load-time log (2026-10-16): its own chunk too, same idle moment.
      void import('@/lib/telemetry/load-reporter')
        .then((m) => {
          if (!cancelled) m.installLoadReporter();
        })
        .catch(() => {});
    });
    return () => {
      cancelled = true;
      cancelIdle();
    };
  }, []);

  useEffect(() => {
    if (!SENTRY_DSN) return;

    let cancelled = false;
    const cancelIdle = scheduleIdle(() => {
      if (cancelled) return;
      // Dynamic import keeps `@sentry/nextjs` out of the main entry chunk.
      // Webpack will split it into its own async chunk that's only fetched
      // when this useEffect runs (i.e. post-hydration, post-idle).
      // `webpackExports` names what this component uses, so the Session Replay recorder is in no chunk at all.
      void import(/* webpackExports: ["init", "captureMessage"] */ '@sentry/nextjs')
        .then((Sentry) => {
          if (cancelled) return;
          // Mirror the previous `sentry.client.config.ts` Sentry.init call
          // so behavior is unchanged once the SDK has loaded.
          Sentry.init({
            dsn: SENTRY_DSN,
            // Sample 10% of transactions for performance traces. Tune
            // up/down later once we have a feel for volume vs. quota.
            tracesSampleRate: 0.1,
            // 🧊 No Replay integration and no replay sampling: the recorder froze
            // signed-in pages (see the top of this component).
            // Best-effort PII scrubber on the whole event payload (breadcrumbs,
            // request data, extra context, error messages), plus a fail-closed
            // biometric face-vector scrub (RA 10173 · One-Pool spec §3.4 step 5)
            // so a 128-d descriptor can never leave the browser in an event.
            // 🔁 A STALE OPEN TAB IS NOT SENT (Build 5 F6, 2026-11-10): the boundary cures it with one reload
            // (`recoverStaleTab`), and filing it cost an error event plus a whole on-error replay against the Sentry
            // quota — Sentry's ingest answered 429 on the Create → Shop walk. Dropped here, so no replay is cut for it.
            beforeSend: (event, hint) =>
              isRecoverableTabError(hint?.originalException) ? null : scrubPii(scrubFaceVectorsFromEvent(event)),
            // Only emit events in production. Dev errors are noisy and
            // already visible in the terminal / browser console.
            enabled: process.env.NODE_ENV === 'production',
          });
          // A stylesheet failed on an earlier load and the page reloaded
          // (lib/stylesheet-recovery.ts). Nothing on the server can see that —
          // Vercel's logs carry no CDN static requests — so this report is the
          // only measurement of WHY it happens. Sent once, then cleared.
          try {
            const failure = window.sessionStorage.getItem(STYLESHEET_FAILURE_KEY);
            if (failure) {
              window.sessionStorage.removeItem(STYLESHEET_FAILURE_KEY);
              Sentry.captureMessage('A stylesheet failed to load; the page reloaded once', {
                level: 'warning',
                extra: { failure },
              });
            }
          } catch {
            // Storage disabled: there is nothing recorded to send.
          }
          // A Server Action came back rejected by a server that no longer
          // recognised it (lib/stale-bundle.ts's third shape, 2026-09-25 —
          // the /login 404 incident) and the boundary reloaded once. The
          // reload already fixed it, so this is 'info', not an error — it
          // exists only to measure how often deploy skew still reaches a
          // person once Vercel Skew Protection (the owner-enabled primary
          // fix) is on.
          try {
            const skew = window.sessionStorage.getItem(DEPLOYMENT_SKEW_FAILURE_KEY);
            if (skew) {
              window.sessionStorage.removeItem(DEPLOYMENT_SKEW_FAILURE_KEY);
              Sentry.captureMessage(
                'A Server Action was rejected by an older/newer deployment; the page reloaded once',
                { level: 'info', extra: { skew } },
              );
            }
          } catch {
            // Storage disabled: there is nothing recorded to send.
          }
        })
        .catch(() => {
          // Sentry chunk failed to load (offline, blocked, etc.). Drop
          // silently — observability is best-effort, not load-bearing.
        });
    });

    return () => {
      cancelled = true;
      cancelIdle();
    };
  }, []);

  return null;
}
