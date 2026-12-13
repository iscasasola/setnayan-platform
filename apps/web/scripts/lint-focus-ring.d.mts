/** Types for `lint-focus-ring.mjs` (plain `.mjs` so CI runs it before `pnpm install`). */
import type { Hit, Ratchet } from './lib/file-ratchet.mjs';
export declare const REMOVAL: RegExp;
export declare function bareRemovals(source: string, rel?: string): Hit[];
export declare const guard: Ratchet;
export declare const REPLACEMENT: RegExp;
