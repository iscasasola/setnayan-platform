/**
 * file-ratchet.mjs — the per-file RATCHET that `lint-no-card.mjs` invented, as one shared piece.
 *
 * Phase 4 of the consolidation plan (owner, 8 Dec 2026) adds several design guards at once, and every one of them
 * has the same job: freeze TODAY's offenders in a committed baseline and fail only a NEW one. `lint-no-card.mjs`
 * already does exactly that, so this is its mechanism lifted out unchanged, not a new one:
 *
 *   · a committed baseline, one `<count> <path>` line per file, `#` lines are comments, GENERATED, never hand-edited;
 *   · a file's count may FALL, never rise; a file not in the baseline may hold none;
 *   · `--update-baseline` rewrites it (Ship's job, and only ever to lock in a lower count);
 *   · the walk must see at least MIN_FILES files, and a matcher that finds ZERO against a non-empty baseline fails —
 *     both mean the guard has gone blind, which must never read as green;
 *   · comments are stripped first with the repo's ONE stripper (`port-controls.mjs`), so prose that names a banned
 *     pattern is not the pattern;
 *   · in CI each offending line is also printed as a `::error file=…,line=…::` annotation.
 *
 * Scope: `app`, `components` and `lib` (`.ts` / `.tsx` unless a guard says otherwise), minus what the house rules
 * exempt (`.claude/rules/design-and-wiring.md` § D 17): tests, `app/dev/**` and `*.lab.tsx`.
 *
 * A guard file supplies only what is its own: the matcher (`hitsIn(source, rel)` → `[{ lineNumber, text }]`), its
 * name, its baseline file, its words and its fix. See `lint-type-scale.mjs` for the smallest one.
 */

import { readFileSync, writeFileSync, readdirSync, statSync, existsSync, realpathSync } from 'node:fs';
import { join, relative, resolve, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const SCRIPTS_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const WEB_ROOT = resolve(SCRIPTS_DIR, '..');

/** Exempt by house rule: tests, the dev labs, lab pages. */
export function isExempt(relFromWeb) {
  const p = relFromWeb.split(sep).join('/');
  return /\.test\.(?:ts|tsx|mts|mjs)$/.test(p) || /\.lab\.tsx?$/.test(p) || p.startsWith('app/dev/');
}

function* walk(dir, extensions) {
  let entries;
  try {
    entries = readdirSync(dir);
  } catch {
    return;
  }
  for (const name of entries) {
    if (name === 'node_modules' || name === '.next') continue;
    const full = join(dir, name);
    let st;
    try {
      st = statSync(full);
    } catch {
      continue;
    }
    if (st.isDirectory()) yield* walk(full, extensions);
    else if (extensions.some((e) => name.endsWith(e))) yield full;
  }
}

/** Baseline text → `{ path: count }`. Lines are `<count> <path>`; `#` is a comment. */
export function parseBaseline(text) {
  const out = {};
  for (const line of text.split('\n')) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const m = t.match(/^(\d+)\s+(\S.*)$/);
    if (m) out[m[2]] = Number(m[1]);
  }
  return out;
}

/** Files whose count rose above the baseline, or are new with any. */
export function compare(counts, baseline) {
  const violations = [];
  for (const [rel, count] of Object.entries(counts)) {
    const allowed = baseline[rel] ?? 0;
    if (count > allowed) violations.push({ rel, count, allowed });
  }
  return violations;
}

/**
 * @param {{
 *   name: string,                 // 'lint:type-scale'
 *   script?: string,              // the guard's file name, when it is not `lint-<name>.mjs`
 *   baselineFile: string,         // 'type-scale.baseline.txt' (beside the guard, in apps/web/scripts)
 *   what: string,                 // one line: what a counted line is
 *   hitsIn: (source: string, relFromWeb: string) => { lineNumber: number, text: string }[],
 *   fix: string[],                // the "How to fix" lines
 *   annotation: string,           // the CI annotation's message
 *   scanDirs?: string[],
 *   extensions?: string[],
 *   skip?: (relFromWeb: string) => boolean,   // the guard's own shared piece(s), never counted
 *   inlineOk?: string,            // a comment token that spares ONE line, with its reason (no-card's `no-card-ok`)
 *   minFiles?: number,
 *   summary?: (hitsByFile: Record<string, {lineNumber:number,text:string}[]>) => string,  // extra words on OK
 * }} spec
 */
export function fileRatchet(spec) {
  const {
    name,
    baselineFile,
    what,
    hitsIn,
    fix,
    annotation,
    scanDirs = ['app', 'components', 'lib'],
    extensions = ['.tsx', '.ts'],
    skip = () => false,
    inlineOk,
    minFiles = 3000,
    summary,
  } = spec;
  const BASELINE_PATH = join(SCRIPTS_DIR, baselineFile);

  /** Scan the tree: `{ files, counts: { 'apps/web/…': n }, hits }`. */
  function scan(webRoot = WEB_ROOT) {
    const repoRoot = resolve(webRoot, '..', '..');
    let files = 0;
    const counts = {};
    const hits = {};
    for (const d of scanDirs) {
      const abs = join(webRoot, d);
      if (!existsSync(abs)) continue;
      for (const file of walk(abs, extensions)) {
        const relWeb = relative(webRoot, file).split(sep).join('/');
        if (isExempt(relWeb) || skip(relWeb)) continue;
        files++;
        const source = readFileSync(file, 'utf8');
        const rawLines = inlineOk ? source.split('\n') : null;
        const found = hitsIn(source, relWeb).filter((h) => !rawLines || !rawLines[h.lineNumber - 1]?.includes(inlineOk));
        if (found.length) {
          const rel = relative(repoRoot, file).split(sep).join('/');
          counts[rel] = found.length;
          hits[rel] = found;
        }
      }
    }
    return { files, counts, hits };
  }

  function formatBaseline(counts) {
    const rows = Object.entries(counts).sort(([a], [b]) => a.localeCompare(b));
    const total = rows.reduce((s, [, n]) => s + n, 0);
    return [
      `# ${name} baseline — per file, ${what}`,
      '# Phase 4 of the consolidation plan (owner, 8 Dec 2026): a ratchet at the day it was switched on.',
      '# GENERATED — never hand-edit:',
      `#   node apps/web/scripts/${spec.script ?? `lint-${name.replace(/^lint:/, '')}.mjs`} --update-baseline`,
      '# A RATCHET: a count may fall, never rise; a file not listed may hold none.',
      `# ${rows.length} files · ${total} uses`,
      ...rows.map(([p, n]) => `${n} ${p}`),
      '',
    ].join('\n');
  }

  function main(argv = process.argv) {
    const update = argv.includes('--update-baseline');
    const { files, counts, hits } = scan();
    const total = Object.values(counts).reduce((a, b) => a + b, 0);

    if (files < minFiles) {
      console.error(`FAIL · ${name} scanned only ${files} files (expected ≥ ${minFiles}) — the walk has gone blind.`);
      return 1;
    }

    if (update) {
      writeFileSync(BASELINE_PATH, formatBaseline(counts));
      console.log(`baseline updated · ${Object.keys(counts).length} files · ${total} uses`);
      return 0;
    }

    if (!existsSync(BASELINE_PATH)) {
      console.error(`FAIL · scripts/${baselineFile} is missing. Ship generates it with --update-baseline.`);
      return 1;
    }
    const baseline = parseBaseline(readFileSync(BASELINE_PATH, 'utf8'));
    const baseTotal = Object.values(baseline).reduce((a, b) => a + b, 0);
    if (baseTotal > 0 && total === 0) {
      console.error(`FAIL · ${name} found ZERO uses against a non-empty baseline — the matcher has gone blind.`);
      return 1;
    }

    const violations = compare(counts, baseline);
    if (violations.length === 0) {
      const lower = Object.entries(baseline).filter(([rel, n]) => (counts[rel] ?? 0) < n).length;
      const extra = summary ? ` ${summary(hits)}` : '';
      console.log(`OK · ${name} · ${files} files · ${total} uses, none above baseline (${baseTotal}).${extra}`);
      if (lower) console.log(`   ${lower} file(s) are BELOW baseline — Ship runs --update-baseline to lock the gain in.`);
      return 0;
    }

    const inCI = process.env.GITHUB_ACTIONS === 'true';
    console.error(`\nFAIL · ${name}: ${violations.length} file(s) added ${what}:\n`);
    for (const v of violations) {
      console.error(`  ${v.rel} — ${v.count} use(s), baseline allows ${v.allowed}`);
      for (const h of hits[v.rel]) {
        console.error(`    :${h.lineNumber}  ${h.text.slice(0, 110)}`);
        if (inCI) console.log(`::error file=${v.rel},line=${h.lineNumber}::${annotation}`);
      }
      console.error('');
    }
    console.error('How to fix:');
    for (const line of fix) console.error(`  ${line}`);
    if (inlineOk) console.error(`  A true exception: a \`// ${inlineOk}: <why>\` comment on that line, with the reason.`);
    console.error('  Never raise the baseline to go green. It is regenerated (by Ship) only to LOWER counts.');
    return 1;
  }

  return { name, BASELINE_PATH, MIN_FILES: minFiles, scan, formatBaseline, parseBaseline, compare, main };
}

/** A path with every symlink followed; the path as given when it cannot be read. */
function realPath(p) {
  try {
    return realpathSync(p);
  } catch {
    return resolve(p);
  }
}

/**
 * True when `metaUrl`'s file is the script node was started with.
 *
 * Both sides are compared with their symlinks followed. Node gives the entry module its REAL path in
 * `import.meta.url`, but leaves `process.argv[1]` as typed, so a guard started through a symlinked
 * folder (a macOS `/tmp` worktree is one) used to see two different paths, skip `main()` and exit 0
 * having checked nothing.
 */
export function isEntry(metaUrl) {
  return Boolean(process.argv[1]) && realPath(resolve(process.argv[1])) === realPath(fileURLToPath(metaUrl));
}

/**
 * Every match of `re` (global) in the comment-stripped `code`, as `{ lineNumber, text }` read from the RAW source —
 * one entry per USE, so a line with two uses counts two.
 */
export function usesOf(code, raw, re) {
  const rawLines = raw.split('\n');
  const out = [];
  let line = 1;
  let at = 0;
  for (const m of code.matchAll(re)) {
    for (; at < m.index; at++) if (code.charCodeAt(at) === 10) line++;
    out.push({ lineNumber: line, text: (rawLines[line - 1] ?? '').trim() });
  }
  return out;
}
