/** Types for `lint-one-confirm.mjs` (plain `.mjs` so CI runs it before `pnpm install`). */
import type { Hit, Ratchet } from './lib/file-ratchet.mjs';
export declare function bindsName(code: string, name: string): boolean;
export declare function browserDialogs(source: string): Hit[];
export declare const guard: Ratchet;
