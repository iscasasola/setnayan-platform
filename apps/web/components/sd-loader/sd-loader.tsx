'use client';

/**
 * <SDLoader> — THE brand loading screen (one loader everywhere: owner 2026-07-05; new look owner 2026-12-08,
 * DECISION_LOG "LOADER NEW LOOK"; the approved drawing is the plan's `loader.html`).
 *
 * The mark draws itself (three parts), fills, and one soft light crosses it; the name, the tagline
 * (`BRAND_TAGLINE`) and a hairline bar rise in; under the bar, the "what is being done" words from
 * `loader-steps.ts`. Light ground with a faint gold glow; dark is flat. The face is `./sd-face.tsx`, which the
 * app-start splash in app/layout.tsx renders too — one markup, two places.
 *
 * Kept from before: the words HOLD on the last step, never loop (owner 2026-06-05: "a slow load never looks like it
 * restarted"); "Ready" on `done`. Retired (owner 2026-12-08): the Gather / Aurora / Pulse looks, the particles, the
 * twin orbit, the dots, the small capital hint and tap-to-pop — this one look replaces them all.
 *
 * THE BAR IS HONEST: no percent. It creeps toward, never to, the end while the work runs (CSS `sd-creep`), and fills
 * only on `done` (`finishBar`). After `LOAD_GIVE_UP_MS` (12 s) with no answer, the bar leaves, the words say
 * "Couldn't open Setnayan", the light stops, and ONE "Try again" reloads.
 *
 * Reduced motion: the still version — no draw-in, no travel, no loop; the words change by a 120 ms fade; the bar
 * moves in steps (globals.css).
 *
 * Usage (unchanged):
 *   <SDLoader steps={LOADER_STEPS.checkout} />
 *   <SDLoader steps={[...]} done doneLabel="Order sent" />
 * For app-wide blocking covers use `useLoader()` from `./loader-overlay`.
 */

import { useEffect, useId, useRef, useState } from 'react';
import { useLoaderConfig } from '@/app/_components/loader-config-provider';
import { LOAD_GIVE_UP_MS } from '@/lib/load-rules';
import { MOTION_TABLE } from '@/lib/motion-table';
import { LOADER_STEPS, LOADER_WORDS } from './loader-steps';
import { SdFace } from './sd-face';
import { finishBar } from './finish-bar';

export type SDLoaderProps = {
  /** Per-screen narration. 3–5 specific, true-to-the-work lines read best. */
  steps?: readonly string[];
  /** The work is done: the bar fills and the words say `doneLabel`. */
  done?: boolean;
  /** Label shown on completion. */
  doneLabel?: string;
  /** The section's human name — the loader's accessible name (no longer drawn: the small capital hint is retired). */
  hint?: string;
  /** Follows the app's light/dark by default; `light` / `dark` force one. */
  theme?: 'light' | 'dark';
  /** Step cadence in ms. Defaults to the admin-configured word speed. */
  stepIntervalMs?: number;
  /** Extra classes on the root (e.g. to size an inline instance). */
  className?: string;
  /** "Try again" after the give-up. Reloads the page by default; the admin preview replays itself instead. */
  onRetry?: () => void;
};

export function SDLoader({
  steps,
  done = false,
  doneLabel = LOADER_WORDS.ready,
  hint,
  theme,
  stepIntervalMs,
  className = '',
  onRetry,
}: SDLoaderProps) {
  const config = useLoaderConfig();
  const resolvedInterval = stepIntervalMs ?? config.stepIntervalMs;
  const stepList = steps && steps.length ? steps : LOADER_STEPS.default;
  const stepsKey = stepList.join('|');
  const [stepIndex, setStepIndex] = useState(0);
  const [failed, setFailed] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const markId = `sd-mark-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;

  // Restart narration from the top whenever the step copy changes.
  useEffect(() => {
    setStepIndex(0);
  }, [stepsKey]);

  // Advance the words, HOLDING on the last step (no loop). Words are information, not motion, so the timer runs
  // under reduced motion too.
  useEffect(() => {
    if (done || failed) return;
    if (stepIndex >= stepList.length - 1) return;
    const t = setTimeout(() => setStepIndex((i) => Math.min(i + 1, stepList.length - 1)), resolvedInterval);
    return () => clearTimeout(t);
  }, [stepIndex, stepList.length, resolvedInterval, done, failed]);

  // ⏳ The give-up: no answer after LOAD_GIVE_UP_MS → say so, offer one Try again. A loader that finishes first never
  // fails; a fresh start (done → not done) gets a fresh 12 s.
  useEffect(() => {
    if (done) return;
    setFailed(false);
    const t = setTimeout(() => setFailed(true), LOAD_GIVE_UP_MS);
    return () => clearTimeout(t);
  }, [done, stepsKey]);

  // The work is done → the bar fills from wherever its creep had reached. Shown again afterwards (the cover is
  // reused: done → not done) → a fresh face, so the bar creeps from the start instead of sitting full.
  const [run, setRun] = useState(0);
  const wasDone = useRef(done);
  useEffect(() => {
    if (done) finishBar(rootRef.current?.querySelector<HTMLElement>('.sd-fill') ?? null);
    else if (wasDone.current) setRun((r) => r + 1);
    wasDone.current = done;
  }, [done]);

  const wordKey = done ? 'done' : failed ? 'failed' : stepIndex;
  // Reduced motion: the words still change by a 120 ms fade (the global reduce rule flattens every CSS animation to
  // nothing, so this one fade is played by the Web Animations API).
  useEffect(() => {
    if (!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    rootRef.current
      ?.querySelector<HTMLElement>('.sd-word')
      ?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: MOTION_TABLE.reducedFadeMs, easing: 'linear' });
  }, [wordKey]);

  const word = done ? doneLabel : failed ? LOADER_WORDS.failed : (stepList[stepIndex] ?? '');

  return (
    <div
      ref={rootRef}
      className={`sd-loader ${className}`.trim()}
      data-theme={theme}
      data-done={done || undefined}
      data-failed={(failed && !done) || undefined}
      role="status"
      aria-live="polite"
      aria-busy={!done && !failed}
      aria-label={hint}
    >
      <SdFace
        key={run}
        markId={markId}
        word={word}
        wordKey={wordKey}
        failed={failed && !done}
        onRetry={onRetry ?? (() => window.location.reload())}
      />
    </div>
  );
}
