/**
 * NO CLIENT MODULE REACHES `node:*` (app 1.1 PR 3 review, 9 Dec 2026).
 *
 * The Papic uploader ('use client', lib/papic-upload/browser.ts) imported the iPhone bridge, which imported the
 * server's landing rules, which import `node:crypto`. That pulled a `node:` module into the bundle of EVERY browser,
 * and a `node:` scheme in a client webpack bundle fails the build or drags in a polyfill. The user-agent reader now
 * lives in a client-safe module (lib/papic-upload/background-send-ua.ts).
 *
 * This walks every module a 'use client' file reaches through value imports (`@/…` and relative), and fails on any
 * `node:*` import among them. It stops where the client legitimately stops: a 'use server' module (the client gets
 * only a reference), a `*.server.ts` file, or a module that imports 'server-only' (Next refuses those in a client
 * bundle on its own). A type-only import is erased, so it is not followed.
 *
 * Sabotage: point lib/papic-upload/native-send.ts back at './background-send' → this goes red on that chain.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { stripComments } from './strip-comments';

const WEB = join(__dirname, '..');

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name.startsWith('.')) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$|\.d\.ts$/.test(name)) out.push(p);
  }
  return out;
}

const SOURCES = ['app', 'lib', 'components'].flatMap((d) => (existsSync(join(WEB, d)) ? walk(join(WEB, d)) : []));
const cache = new Map<string, string>();
const code = new Map<string, string>();
const read = (f: string) => {
  if (!cache.has(f)) cache.set(f, readFileSync(f, 'utf8'));
  return cache.get(f)!;
};
/** The file with its comments removed by the repo's one comment stripper. */
const bare = (f: string) => {
  if (!code.has(f)) code.set(f, stripComments(read(f)));
  return code.get(f)!;
};
/** The file's first statement, past comments and blank lines. */
const head = (f: string) => bare(f).trimStart();
const isClient = (f: string) => /^['"]use client['"]/.test(head(f));
const isServerBoundary = (f: string) =>
  f.endsWith('.server.ts') || /^['"]use server['"]/.test(head(f)) || /^\s*import\s+['"]server-only['"]/m.test(bare(f));

function resolve(from: string, spec: string): string | null {
  let base: string;
  if (spec.startsWith('@/')) base = join(WEB, spec.slice(2));
  else if (spec.startsWith('.')) base = join(dirname(from), spec);
  else return null;
  for (const c of [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts'), join(base, 'index.tsx')]) {
    if (existsSync(c) && statSync(c).isFile()) return c;
  }
  return null;
}

/** Every module this file loads at run time: value imports, re-exports and dynamic imports. Type-only ones are erased. */
function valueImports(f: string): string[] {
  const src = bare(f);
  const out: string[] = [];
  for (const m of src.matchAll(/(?:^|[\n;])\s*(import|export)\s+(type\s+)?([\s\S]*?\sfrom\s+)?['"]([^'"\n]+)['"]/g)) {
    if (m[2]) continue;
    const clause = (m[3] ?? '').replace(/\sfrom\s+$/, '').trim();
    // `import { type A, type B } from '…'` is erased too.
    if (/^\{[^}]*\}$/.test(clause) && clause.slice(1, -1).split(',').every((s) => !s.trim() || /^type\s/.test(s.trim()))) {
      continue;
    }
    out.push(m[4]!);
  }
  for (const m of src.matchAll(/import\(\s*['"]([^'"]+)['"]\s*\)/g)) out.push(m[1]!);
  return out;
}

/** Every module reached from a 'use client' file, with the file that first reached it. */
function clientReach(): { parent: Map<string, string | null>; nodeImports: string[] } {
  const parent = new Map<string, string | null>();
  const queue: string[] = [];
  for (const f of SOURCES) {
    if (isClient(f)) {
      parent.set(f, null);
      queue.push(f);
    }
  }
  const nodeImports: string[] = [];
  for (let i = 0; i < queue.length; i++) {
    const f = queue[i]!;
    for (const spec of valueImports(f)) {
      if (spec.startsWith('node:')) {
        const chain: string[] = [];
        for (let x: string | null | undefined = f; x; x = parent.get(x)) chain.unshift(relative(WEB, x));
        nodeImports.push(`${chain.join(' → ')} → ${spec}`);
      }
      const r = resolve(f, spec);
      if (r && !parent.has(r) && !isServerBoundary(r)) {
        parent.set(r, f);
        queue.push(r);
      }
    }
  }
  return { parent, nodeImports };
}

const REACH = clientReach();

test('no module a client file reaches imports node:*', () => {
  assert.deepEqual(REACH.nodeImports, [], 'a client bundle would carry a node: module');
});

test('the walk reaches the Papic bridge (so it checks the chain that broke)', () => {
  for (const f of ['lib/papic-upload/browser.ts', 'lib/papic-upload/native-send.ts', 'lib/papic-upload/background-send-ua.ts']) {
    assert.ok(REACH.parent.has(join(WEB, f)), `${f} should be reached from a 'use client' file`);
  }
  assert.ok(!REACH.parent.has(join(WEB, 'lib/papic-upload/background-send.ts')), 'the server landing rules stay out of the client');
});
