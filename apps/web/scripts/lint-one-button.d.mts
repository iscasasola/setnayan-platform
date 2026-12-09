/** Types for `lint-one-button.mjs` (plain `.mjs` so CI runs it before `pnpm install`). */
import type { Hit, Ratchet } from './lib/file-ratchet.mjs';
export declare function openingTag(code: string, start: number): string;
export declare function legacyButtons(source: string): Hit[];
export declare const guard: Ratchet;
