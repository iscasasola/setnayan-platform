/** Types for `lint-raw-hex.mjs` (plain `.mjs` so CI runs it before `pnpm install`). */
import type { Hit, Ratchet } from './lib/file-ratchet.mjs';
export declare const RAW_HEX: RegExp;
export declare function rawHexes(source: string, rel?: string): Hit[];
export declare const guard: Ratchet;
