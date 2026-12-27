/**
 * 🎨 EVERY AREA LOADS ONE MAIN STYLESHEET, FIRST.
 *
 * The root layout loads none: a public page takes the small sheet, everything else the full one (`app/_base-styles`).
 * An area that forgets draws as raw HTML, and one that loads it late lets the main sheet win ties it must lose.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, relative } from 'node:path';
import { importsOf, publicPageFiles } from './public-page-files';
import { stripComments } from './strip-comments';

const WEB = join(__dirname, '..');
const read = (p: string) => stripComments(readFileSync(join(WEB, p), 'utf8'));
const PUBLIC_AREAS = ['(shell)'];

const holdsAPage = (dir: string): boolean =>
  readdirSync(dir, { withFileTypes: true }).some((e) =>
    e.isDirectory() ? holdsAPage(join(dir, e.name)) : /^page(\.lab)?\.tsx$/.test(e.name),
  );

const areas = readdirSync(join(WEB, 'app'), { withFileTypes: true })
  .filter((e) => e.isDirectory() && holdsAPage(join(WEB, 'app', e.name)))
  .map((e) => e.name);

test('every folder with a page has a layout whose first import is its main sheet', () => {
  assert.ok(areas.length > 25, `precondition: areas found (${areas.length})`);
  for (const area of areas) {
    const file = [`app/${area}/layout.tsx`, `app/${area}/layout.lab.tsx`].find((f) => existsSync(join(WEB, f)));
    const want = PUBLIC_AREAS.includes(area) ? 'public' : 'full';
    assert.ok(file, `app/${area} has pages and no layout.tsx — add one whose first line is: import '@/app/_base-styles/${want}';`);
    assert.equal(importsOf(read(file))[0], `@/app/_base-styles/${want}`, `${file}: its main sheet must be the first import`);
  }
});

test('no page sits outside an area, and the root loads no main sheet', () => {
  assert.ok(!existsSync(join(WEB, 'app/page.tsx')), 'app/page.tsx would have no main sheet');
  for (const spec of importsOf(read('app/layout.tsx'))) assert.doesNotMatch(spec, /globals\.css|public-pages\.css|_base-styles/);
  for (const f of ['app/not-found.tsx', 'app/error.tsx']) assert.equal(importsOf(read(f))[0], '@/app/_base-styles/full', f);
});

test('the main sheets are loaded nowhere else, and both are followed by the same small sheets', () => {
  assert.deepEqual(importsOf(read('app/_base-styles/full.ts')), ['../globals.css', './after-main']);
  assert.deepEqual(importsOf(read('app/_base-styles/public.ts')), ['../public-pages.css', './after-main']);
  for (const f of ['full', 'public']) assert.match(readFileSync(join(WEB, `app/_base-styles/${f}.ts`), 'utf8'), /^'use client';/);
  const small = importsOf(read('app/_base-styles/after-main.ts'));
  assert.ok(small.length >= 8);
  for (const s of small) assert.ok(existsSync(join(WEB, 'app/_base-styles', s)), s);
});

test('the public sheet is generated from what the public pages reach', () => {
  const files = publicPageFiles(WEB).map((f) => relative(WEB, f));
  for (const f of [
    'app/(shell)/pricing/page.tsx',
    'app/(shell)/pricing/_pricing-pickers.tsx',
    'app/_components/frontdoor/app-rail-shell.tsx',
    'app/_components/info-tip.tsx',
    'app/layout.tsx',
  ]) {
    assert.ok(files.includes(f), `${f} is drawn on a public page and was not read`);
  }
  assert.ok(!files.some((f) => f.includes('.test.')));
  assert.ok(files.length > 500 && files.length < 4000, `${files.length} files: the public sheet is missing most of the pages, or holds the whole app`);
  // Same hand-written rules, its own Tailwind config.
  const { publicPagesSheet } = createRequire(join(WEB, 'package.json'))('./lib/public-pages-sheet.loader.cjs') as { publicPagesSheet: (css: string) => string };
  assert.equal(publicPagesSheet('@config "../tailwind.config.ts";\n.a{}'), '@config "../tailwind.public.config.ts";\n.a{}');
  // Tailwind reuses the last config it met for a sheet that names none — so the full sheet names its own.
  assert.throws(() => publicPagesSheet('.a{}'), /must start with/);
  assert.doesNotThrow(() => publicPagesSheet(readFileSync(join(WEB, 'app/globals.css'), 'utf8')));
  assert.match(read('next.config.ts'), /public-pages-sheet\.loader\.cjs/);
});

test('imports are read in every shape they are written', () => {
  const src = `import a from './a';\nimport type { T } from './t';\nimport './b.css';\nimport {\n  c,\n  type D,\n} from './c';\nexport * from './e';\nexport { f } from "./f";\nimport type from './g';\nconst h = dynamic(() => import(/* webpackChunkName: "x" */ './h'));\nimport k, { m } from './k';`;
  assert.deepEqual(importsOf(src), ['./a', './b.css', './c', './e', './f', './g', './k', './h']);
});
