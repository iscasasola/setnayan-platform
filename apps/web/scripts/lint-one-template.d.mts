/** Types for `lint-one-template.mjs` (plain `.mjs` so CI runs it before `pnpm install`). */
import type { Hit, Ratchet } from './lib/file-ratchet.mjs';
export declare const TEMPLATE_OF: Record<string, 'T-Public' | 'T-Host' | 'T-Supplier' | 'T-Guest' | 'T-Admin'>;
export declare const GROUP_TEMPLATE: Record<string, string>;
export declare const MASTHEAD_TEMPLATES: Set<string>;
export declare function addressOf(relFromWeb: string): string[];
export declare function templateOf(relFromWeb: string): string | null;
export declare function isPopUpRoute(relFromWeb: string): boolean;
export declare function drawsSomething(code: string): boolean;
export declare function importedFiles(code: string, fileAbs: string): string[];
export declare function wearsMasthead(code: string, fileAbs: string): boolean;
export declare function templateFindings(source: string, relFromWeb: string, fileAbs?: string): Hit[];
export declare const guard: Ratchet;
