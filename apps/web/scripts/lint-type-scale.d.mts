/** Types for `lint-type-scale.mjs` (plain `.mjs` so CI runs it before `pnpm install`). */
import type { Hit, Ratchet } from './lib/file-ratchet.mjs';
export declare const TYPED_SIZE: RegExp;
export declare function typedSizes(source: string): Hit[];
export declare function halfPixelCount(source: string): number;
export declare const guard: Ratchet;
