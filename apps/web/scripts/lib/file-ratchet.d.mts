/**
 * Types for the shared per-file ratchet, authored in plain `.mjs` so CI runs the guards before `pnpm install`.
 * The guards' tests import these to execute the matchers and the ratchet, not just read them.
 */
export type Hit = { lineNumber: number; text: string };
export type Counts = Record<string, number>;
export type Violation = { rel: string; count: number; allowed: number };
export type Ratchet = {
  name: string;
  BASELINE_PATH: string;
  MIN_FILES: number;
  scan(webRoot?: string): { files: number; counts: Counts; hits: Record<string, Hit[]> };
  formatBaseline(counts: Counts): string;
  parseBaseline(text: string): Counts;
  compare(counts: Counts, baseline: Counts): Violation[];
  main(argv?: string[]): number;
};
export declare const SCRIPTS_DIR: string;
export declare const WEB_ROOT: string;
export declare function isExempt(relFromWeb: string): boolean;
export declare function parseBaseline(text: string): Counts;
export declare function compare(counts: Counts, baseline: Counts): Violation[];
export declare function fileRatchet(spec: {
  name: string;
  script?: string;
  baselineFile: string;
  what: string;
  hitsIn: (source: string, relFromWeb: string) => Hit[];
  fix: string[];
  annotation: string;
  scanDirs?: string[];
  extensions?: string[];
  skip?: (relFromWeb: string) => boolean;
  inlineOk?: string;
  minFiles?: number;
  summary?: (hits: Record<string, Hit[]>) => string;
}): Ratchet;
export declare function isEntry(metaUrl: string): boolean;
export declare function usesOf(code: string, raw: string, re: RegExp): Hit[];
