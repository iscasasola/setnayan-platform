/**
 * 🛡 A BUILD VERCEL WOULD REFUSE IS CAUGHT BEFORE THE MERGE (2026-12-29: every check green, production undeployable).
 * scripts/check-traced-symlinks.mjs runs after CI's build; here its rule is run, and its two homes are held.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { test } from 'node:test';

const web = join(__dirname, '..');
type Rule = (files: string[], isSymlink: (f: string) => boolean) => { link: string; file: string }[];

test('a file listed through a symlink that is listed too is reported; the real path is not', async () => {
  const { filesUnderTracedSymlinks } = (await import(pathToFileURL(join(web, 'scripts/check-traced-symlinks.mjs')).href)) as {
    filesUnderTracedSymlinks: Rule;
  };
  const link = '/r/apps/web/node_modules/@tensorflow/tfjs-backend-wasm';
  const real = '/r/node_modules/.pnpm/x/node_modules/@tensorflow/tfjs-backend-wasm/dist/a.wasm';
  const through = `${link}/dist/a.wasm`;
  const isLink = (f: string) => f === link;
  assert.deepEqual(filesUnderTracedSymlinks([link, real, through], isLink), [{ link, file: through }]);
  assert.deepEqual(filesUnderTracedSymlinks([link, real], isLink), []);
  assert.deepEqual(filesUnderTracedSymlinks([through], isLink), []);
});

test('CI runs the check on the build it made', () => {
  const ci = readFileSync(join(web, '../../.github/workflows/ci.yml'), 'utf8');
  const build = ci.indexOf('pnpm --filter @setnayan/web build\n');
  assert.ok(build > 0 && ci.indexOf('run: node apps/web/scripts/check-traced-symlinks.mjs apps/web/.next') > build);
});

test('the fast engine’s files are named at their real path only', () => {
  const lines = readFileSync(join(web, 'next.config.ts'), 'utf8').split('\n').filter((l) => /^\s*'.*tfjs-backend-wasm.*\.wasm'/.test(l));
  assert.equal(lines.length, 1);
  assert.match(lines[0]!, /'\.\.\/\.\.\/node_modules\/\.pnpm\//);
});
