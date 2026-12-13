/** Types for `lint-no-spinner.mjs` (plain `.mjs` so CI runs it before `pnpm install`). */
import type { Hit, Ratchet } from './lib/file-ratchet.mjs';
export declare const SPINNER: RegExp;
export declare function spinners(source: string): Hit[];
export declare const guard: Ratchet;
