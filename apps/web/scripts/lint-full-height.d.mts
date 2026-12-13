/** Types for `lint-full-height.mjs` (plain `.mjs` so CI runs it before `pnpm install`). */
import type { Hit, Ratchet } from './lib/file-ratchet.mjs';
export declare const FULL_HEIGHT_VH: RegExp;
export declare function vhHeights(source: string, rel?: string): Hit[];
export declare const guard: Ratchet;
