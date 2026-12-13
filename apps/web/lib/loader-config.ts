/**
 * Client-safe loader-config shape + default (owner 2026-07-05).
 *
 * This tiny module holds ONLY the type + the default literal so it can be
 * imported from BOTH the server-only cached reader (lib/loader-settings.ts) and
 * the client provider (app/_components/loader-config-provider.tsx). The reader
 * is `server-only`, so the literal can't live there without poisoning the
 * client bundle — hence this split (mirrors lib/brand-constants.ts vs
 * lib/brand-settings.ts).
 *
 * 🖼 ONE LOOK (owner 2026-12-08, DECISION_LOG "LOADER NEW LOOK"): the new loading screen REPLACES the Gather, Aurora
 * and Pulse looks and tap-to-pop, so there is nothing to pick. What the admin still tunes is the cover strength and
 * the word speed. The two retired columns (`platform_settings.loader_variant`, `loader_pop_enabled`) are left in the
 * database untouched (no migration) and are no longer read or written by anything.
 */

export type LoaderConfig = {
  /** Blocking-cover strength, 70–100 (percent). */
  veilOpacity: number;
  /** Word speed: ms per "what is being done" line, 800–3000. */
  stepIntervalMs: number;
};

/** The shipped baseline — matches the migration column defaults exactly. */
export const DEFAULT_LOADER_CONFIG: LoaderConfig = {
  veilOpacity: 90,
  stepIntervalMs: 1500,
};

/** Clamp an arbitrary number into [min,max], falling back on non-finite input. */
export function clampInt(
  value: unknown,
  min: number,
  max: number,
  fallback: number,
): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}
