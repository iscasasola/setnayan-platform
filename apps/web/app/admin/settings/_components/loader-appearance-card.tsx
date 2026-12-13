'use client';

import { useState } from 'react';
import { Loader } from 'lucide-react';
import { SubmitButton } from '@/app/_components/submit-button';
import { LOADER_STEPS, SDLoader } from '@/components/sd-loader';
import { saveLoaderAppearance } from '../actions';
import { ADMIN_FRAME } from '@/app/admin/_components/admin-frame';

/**
 * Loading-screen card (owner 2026-07-05; ONE look since owner 2026-12-08, DECISION_LOG "LOADER NEW LOOK").
 *
 * The new loading screen REPLACES the Gather, Aurora and Pulse looks and tap-to-pop, so there is no look to pick and
 * no tap toggle — both are gone from this card and from the loader. What stays: the cover strength and the word
 * speed, with a live <SDLoader> preview of the DRAFT (`stepIntervalMs` overrides the saved speed; the cover strength
 * previews via `--sd-veil` on a backdrop that mimics the .sd-overlay wash). Save posts to saveLoaderAppearance, which
 * writes only those two columns.
 */
export function LoaderAppearanceCard({
  initialVeilOpacity,
  initialStepIntervalMs,
}: {
  initialVeilOpacity: number;
  initialStepIntervalMs: number;
}) {
  const [veil, setVeil] = useState<number>(initialVeilOpacity);
  const [interval, setIntervalMs] = useState<number>(initialStepIntervalMs);
  // The preview's "Try again" (after 12 s it shows the give-up, as the real one does) replays the preview instead
  // of reloading the admin page and losing the unsaved sliders.
  const [replay, setReplay] = useState(0);

  const seconds = (interval / 1000).toFixed(1);

  return (
    <div className="mt-10 space-y-4 border-t border-ink/10 pt-8">
      <header className="space-y-1">
        <div className="flex items-center gap-2">
          <Loader className="h-4 w-4 text-terracotta" strokeWidth={1.75} />
          <h2 className="font-mono text-[11px] uppercase tracking-[0.2em] text-ink/55">
            Loading screen
          </h2>
        </div>
        <p className="text-sm text-ink/60">
          The one loading screen, everywhere it shows &mdash; app start, the full-screen
          &ldquo;working&rdquo; cover, and a page that is still loading after 0.7 s. Tune how
          much of the page it covers and how fast its words move. Changes go live on the next
          navigation.
        </p>
      </header>

      <section className={`${ADMIN_FRAME} grid gap-6 p-5 md:grid-cols-[minmax(0,1fr)_260px]`}>
        {/* Controls */}
        <form action={saveLoaderAppearance} className="space-y-6">
          {/* Veil solidity */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="loader_veil_opacity"
                className="font-mono text-[10px] uppercase tracking-[0.15em] text-ink/50"
              >
                Cover strength
              </label>
              <span className="font-mono text-xs font-semibold text-ink/70">{veil}%</span>
            </div>
            <input
              id="loader_veil_opacity"
              name="loader_veil_opacity"
              type="range"
              min={70}
              max={100}
              step={1}
              value={veil}
              onChange={(e) => setVeil(Number(e.target.value))}
              className="sn-range w-full"
            />
            <p className="text-[11px] text-ink/50">
              How much the page behind a blocking action is hidden. Higher = more
              opaque.
            </p>
          </div>

          {/* Narration speed */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="loader_step_interval_ms"
                className="font-mono text-[10px] uppercase tracking-[0.15em] text-ink/50"
              >
                Word speed
              </label>
              <span className="font-mono text-xs font-semibold text-ink/70">
                {seconds}s / line
              </span>
            </div>
            <input
              id="loader_step_interval_ms"
              name="loader_step_interval_ms"
              type="range"
              min={800}
              max={3000}
              step={100}
              value={interval}
              onChange={(e) => setIntervalMs(Number(e.target.value))}
              className="sn-range w-full"
            />
            <p className="text-[11px] text-ink/50">
              How fast the &ldquo;what is being done&rdquo; words move to the next step.
            </p>
          </div>

          <div className="flex items-center gap-3 border-t border-ink/10 pt-4">
            <SubmitButton
              className="button-primary inline-flex items-center gap-2"
              pendingLabel="Saving…"
            >
              Save loading screen
            </SubmitButton>
          </div>
        </form>

        {/* Live preview */}
        <div className="flex flex-col items-center gap-2">
          <div
            className="loader-preview-stage"
            style={{ ['--sd-veil' as string]: `${veil}%` }}
          >
            {/* Backdrop mimics the .sd-overlay veil so the veil slider previews. */}
            <div className="loader-preview-veil" aria-hidden="true" />
            <SDLoader
              key={`${interval}-${replay}`}
              stepIntervalMs={interval}
              steps={LOADER_STEPS.default}
              onRetry={() => setReplay((r) => r + 1)}
              hint="Preview"
              className="loader-preview-loader"
            />
          </div>
          <span className="font-mono text-[10px] uppercase tracking-[0.15em] text-ink/45">
            Live preview
          </span>
        </div>
      </section>
    </div>
  );
}
