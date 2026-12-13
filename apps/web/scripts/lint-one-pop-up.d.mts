/** Types for `lint-one-pop-up.mjs` (plain `.mjs` so CI runs it before `pnpm install`). */
import type { Hit, Ratchet } from './lib/file-ratchet.mjs';
export declare const SHARED_POP_UPS: Set<string>;
export declare const POP_UP: RegExp;
export declare function popUps(source: string): Hit[];
export declare const guard: Ratchet;
