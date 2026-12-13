/**
 * The ACCENT look: the app's accent and the ink that reads on it (`--sn-accent` / `--sn-on-accent`, `globals.css`; never a colour written here —
 * `lib/the-accent-is-one-token.test.ts`). Lit chips, a picked calendar day, the ticker's pill and the Studio's foot button wear it. It lives HERE, with no
 * 'use client', because a SERVER file (`lib/studio-skin.ts`) builds a class from it at module load, and a plain value imported from a client module is a
 * client reference there, not the string (`lib/a-server-file-never-takes-a-value-from-a-client-module.test.ts`). `pill-selector.tsx` re-exports it, so every
 * existing import keeps working.
 */
export const PILL_ON_CLASS = 'bg-sn-accent text-sn-on-accent';

/**
 * A PICKED SEGMENT OR TAB (owner 10 Dec 2026, DECISION_LOG "ONE ORANGE PER SCREEN": *"too many similar colored buttons. hard to differenatiate from each
 * other."*): a white thumb with the first ink on the grey track. The accent fill is the ONE main button on a screen and nothing else, so a pill selector's
 * picked choice (and its thumb) is the card surface (`bg-frame`, white) in light and the surface one step above the frame (`surface-soft`) in dark, with
 * `text-ink` on it. Tokens only (`lib/a-picked-pill-is-not-the-accent.test.ts`).
 */
export const PILL_PICKED_CLASS = 'bg-frame text-ink dark:bg-surface-soft';
