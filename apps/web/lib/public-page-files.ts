import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

/**
 * Every source file the public pages, `app/(shell)`, can reach: their own files, the root layout, and whatever those
 * import (static or lazy). `tailwind.public.config.ts` generates the public stylesheet from exactly these.
 *
 * It errs on the side of too many: a type-only import is the one thing skipped, and a commented-out import counts.
 * If something is still missed, the page corrects itself when the full sheet arrives (`lib/sheet-order.ts`).
 */
export function publicPageFiles(web: string): string[] {
  const app = join(web, 'app');
  const seeds = [
    ...['layout.tsx', 'providers.tsx', 'not-found.tsx', 'error.tsx'].map((f) => join(app, f)),
    ...sourceFilesUnder(join(app, '(shell)')),
  ];
  const seen = new Set<string>();
  const queue = [...seeds];
  for (let file = queue.pop(); file; file = queue.pop()) {
    if (seen.has(file)) continue;
    seen.add(file);
    const src = readFileSync(file, 'utf8');
    for (const spec of importsOf(src)) {
      const hit = resolveImport(web, file, spec);
      if (hit && !seen.has(hit)) queue.push(hit);
    }
  }
  return [...seen].sort();
}

const isSource = (f: string) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f) && !f.endsWith('.d.ts');

function sourceFilesUnder(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    return e.isDirectory() ? sourceFilesUnder(p) : isSource(p) ? [p] : [];
  });
}

/** The module names a file imports, re-exports or loads lazily. */
export function importsOf(src: string): string[] {
  const out: string[] = [];
  for (const m of src.matchAll(/\b(import|export)\s+(type\s+(?!from\b))?(?:[\w*{][^;'"]*?\bfrom\s*)?['"]([^'"\n]+)['"]/g)) {
    if (!m[2]) out.push(m[3] as string);
  }
  for (const m of src.matchAll(/\b(?:import|require)\(\s*(?:\/\*[\s\S]*?\*\/\s*)*['"]([^'"\n]+)['"]/g)) out.push(m[1] as string);
  return out;
}

function resolveImport(web: string, from: string, spec: string): string | null {
  const base = spec.startsWith('@/') ? join(web, spec.slice(2)) : spec.startsWith('.') ? resolve(dirname(from), spec) : null;
  if (!base) return null;
  for (const end of ['', '.tsx', '.ts', '/index.tsx', '/index.ts']) {
    const p = base + end;
    if (existsSync(p) && statSync(p).isFile()) return isSource(p) ? p : null;
  }
  return null;
}
