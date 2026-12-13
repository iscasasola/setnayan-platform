/** Types for `lint-one-state.mjs` (plain `.mjs` so CI runs it before `pnpm install`). */
import type { Hit, Ratchet } from './lib/file-ratchet.mjs';
export declare const SHARED_STATES: Set<string>;
export declare const LOCAL_STATE: RegExp;
export declare function localStates(source: string, relFromWeb?: string): Hit[];
export declare const guard: Ratchet;
