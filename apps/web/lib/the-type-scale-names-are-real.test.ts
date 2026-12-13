/**
 * THE TYPE SCALE NAMES ARE REAL: no `text-sn-<digits>` class anywhere in app/, components/ or lib/.
 *
 * The house type scale in tailwind.config.ts (`theme.extend.fontSize`) has NAMED steps only:
 * `text-sn-3xs` 9 · `2xs` 10 · `xs` 11 · `sm` 12 · `md` 13 · `base` 14 · `lg` 15 · `xl` 17 · `2xl` 19 · `3xl` 22 ·
 * `title` 30. A numeric twin such as `text-sn-13` is no class. Tailwind generates nothing for it, so the text quietly
 * takes its parent's size and nothing goes red. About 230 of them had spread through 52 files (13 Dec 2026), partly
 * because CLAUDE.md § 3 and the `lint:type-scale` hint listed the scale as bare numbers.
 *
 * Spacing stays numeric and valid (`gap-sn-3`, `p-sn-4`): this guard only matches the `text-` prefix.
 * Test files are skipped, because their fixtures quote the made-up class on purpose.
 *
 * SABOTAGE (run 13 Dec 2026): `text-sn-14` put back on read-failed-line.tsx turned this file red, naming the file,
 * the line and the named twin `text-sn-base`. Removing it turned it green.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const WEB = join(import.meta.dirname, '..');
const ROOTS = ['app', 'components', 'lib'];

/** Each pixel size of the scale and the class that draws it. */
const NAMED: Readonly<Record<string, string>> = {
  '9': 'text-sn-3xs',
  '10': 'text-sn-2xs',
  '11': 'text-sn-xs',
  '12': 'text-sn-sm',
  '13': 'text-sn-md',
  '14': 'text-sn-base',
  '15': 'text-sn-lg',
  '17': 'text-sn-xl',
  '19': 'text-sn-2xl',
  '22': 'text-sn-3xl',
  '30': 'text-sn-title',
};

// `(?<![\w-])` so a longer word ending in "text" (`context-sn-1`) is not a hit; variants (`md:`, `!`) still are.
const NUMERIC = /(?<![\w-])text-sn-(\d+)\b/g;

function walk(dir: string, out: string[]): string[] {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name.startsWith('.')) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(tsx?|mjs|css)$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(p);
  }
  return out;
}

function numericTypeClasses(src: string): { line: number; cls: string; px: string }[] {
  const hits: { line: number; cls: string; px: string }[] = [];
  for (const m of src.matchAll(NUMERIC)) {
    hits.push({ line: src.slice(0, m.index).split('\n').length, cls: m[0], px: m[1] ?? '' });
  }
  return hits;
}

test('the matcher catches numeric sizes through variants, and spares spacing and longer words', () => {
  assert.equal(numericTypeClasses('<p className="text-sn-13 md:!text-sn-15">').length, 2);
  assert.equal(numericTypeClasses("cn('font-medium', 'text-sn-9')").length, 1);
  assert.equal(numericTypeClasses('<p className="text-sn-md gap-sn-3 p-sn-4 mt-sn-2 text-sn-accent">').length, 0);
  assert.equal(numericTypeClasses('<p className="context-sn-13 text-sn-2xl text-sn-3xs">').length, 0);
});

test('the config really has no numeric font size, so a numeric class can never draw', () => {
  const config = readFileSync(join(WEB, 'tailwind.config.ts'), 'utf8');
  const block = config.slice(config.indexOf('fontSize:'), config.indexOf('}', config.indexOf('fontSize:')));
  assert.ok(block.includes("'sn-md'"), 'the fontSize block was not found: this guard has gone blind');
  assert.doesNotMatch(block, /'sn-\d+'\s*:/, 'a numeric font size was added: update this guard and CLAUDE.md § 3');
  for (const cls of Object.values(NAMED)) {
    assert.ok(block.includes(`'${cls.slice('text-'.length)}'`), `${cls} is no longer in the config`);
  }
});

test('no app, component or lib file uses a made-up text-sn-<digits> class', () => {
  const files = ROOTS.flatMap((root) => walk(join(WEB, root), []));
  assert.ok(files.length > 1000, `scanned ${files.length} files: the walk has gone blind`);
  const hits: string[] = [];
  for (const file of files) {
    for (const h of numericTypeClasses(readFileSync(file, 'utf8'))) {
      const twin = NAMED[h.px] ?? 'a named step (there is no such size; ask the design standard)';
      hits.push(`${relative(WEB, file)}:${h.line}  ${h.cls} → ${twin}`);
    }
  }
  assert.deepEqual(hits, [], `text-sn-<digits> is not a class; Tailwind draws nothing for it:\n${hits.join('\n')}`);
});
