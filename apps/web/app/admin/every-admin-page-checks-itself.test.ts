/**
 * A8·L-1 / A8·L-2 (final check 25 Nov) — every /admin page asks for an admin ITSELF.
 *
 * `lib/admin/require-admin.ts` states the rule: a Next.js layout is NOT a safe auth boundary, so a
 * page under /admin calls `requireAdmin()`. Five pages leaned on the layout alone (the government-ID
 * shelf among them, read with the service role). This test derives the page list from the folder,
 * so a new admin page is covered the day it ships.
 *
 * A page that only forwards to another address (`redirect(...)` and nothing else rendered) has no
 * content of its own and is exempt BY SHAPE, not by a hand list: it contains no JSX and no
 * Supabase client.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { stripComments } from '@/lib/strip-comments';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { resolve, dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const adminDir = dirname(fileURLToPath(import.meta.url));
const web = resolve(adminDir, '..', '..');

function pages(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...pages(p));
    else if (name === 'page.tsx') out.push(p);
  }
  return out;
}

const strip = stripComments;

function isForwardOnly(src: string): boolean {
  const code = strip(src);
  const forwards = /\b(redirect|permanentRedirect)\(/.test(code);
  const renders = /(return|=>)\s*\(?\s*<[A-Za-z]/.test(code);
  const reads = /createAdminClient\(|createClient\(/.test(code);
  return forwards && !renders && !reads;
}

const all = pages(adminDir);

test('the scan finds the admin pages (not vacuous)', () => {
  assert.ok(all.length > 60, `expected the admin tree, found ${all.length} pages`);
  const forwardOnly = all.filter((p) => isForwardOnly(readFileSync(p, 'utf8')));
  assert.ok(forwardOnly.length < all.length / 2, 'most admin pages render something');
});

test('every admin page that renders or reads calls requireAdmin() itself', () => {
  const missing = all
    .filter((p) => {
      const src = readFileSync(p, 'utf8');
      if (isForwardOnly(src)) return false;
      return !/\brequireAdmin\(\)/.test(strip(src));
    })
    .map((p) => relative(web, p));
  assert.deepEqual(missing, [], `these admin pages lean on the layout gate alone:\n${missing.join('\n')}`);
});

/* ── AND EVERY ACTION (24 Dec 2026) ─────────────────────────────────────────────────────────────────────────────────
 * The same rule for server actions: each one asks for itself. The scan reads every 'use server' file under /admin and
 * follows same-file calls, so a new action is covered the day it ships.
 */
const GATE = /\b(requireAdmin\w*|assertAdmin|asAdmin|fetchUgatSearch)\b|account_type === 'admin'/;

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return files(p);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [p] : [];
  });
}

/** The exported functions of one 'use server' source that no admin check stands in front of. */
function ungated(src: string, name = 'actions.ts'): string[] {
  const fns = new Map<string, { exported: boolean; code: string; params: string }>();
  const file = ts.createSourceFile(name, src, ts.ScriptTarget.Latest, true);
  const isExported = (n: ts.HasModifiers) => (ts.getModifiers(n) ?? []).some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
  file.forEachChild((n) => {
    if (ts.isFunctionDeclaration(n) && n.name) {
      const params = n.parameters.map((x) => x.getText()).join(', ');
      fns.set(n.name.text, { exported: isExported(n), code: strip(n.body?.getText() ?? ''), params });
    }
    if (ts.isVariableStatement(n)) {
      for (const d of n.declarationList.declarations) {
        if (d.initializer && (ts.isArrowFunction(d.initializer) || ts.isCallExpression(d.initializer))) {
          fns.set(d.name.getText(), { exported: isExported(n), code: strip(d.initializer.getText()), params: '' });
        }
      }
    }
  });
  const gated = (fn: string, seen = new Set<string>()): boolean => {
    if (seen.has(fn)) return false;
    seen.add(fn);
    const code = fns.get(fn)!.code;
    if (GATE.test(code)) return true;
    return [...fns.keys()].some((k) => k !== fn && new RegExp(`\\b${k}\\(`).test(code) && gated(k, seen));
  };
  // A core that is HANDED the server's own database client is called by a gated action, never by a browser: a client
  // cannot be sent over the wire. Its callers are what the scan checks.
  const isCore = (params: string) => /\badmin: (AdminClient|ReturnType<typeof createAdminClient>)/.test(params);
  return [...fns].filter(([fn, f]) => f.exported && !isCore(f.params) && !gated(fn)).map(([fn]) => fn);
}

test('every admin server action asks for an admin itself', () => {
  const actionFiles = files(adminDir).filter((p) => /^\s*['"]use server['"]/.test(strip(readFileSync(p, 'utf8'))));
  assert.ok(actionFiles.length > 40, `expected the admin actions, found ${actionFiles.length} files`);
  const missing = actionFiles.flatMap((p) => ungated(readFileSync(p, 'utf8'), p).map((fn) => `${relative(web, p)} · ${fn}`));
  assert.deepEqual(missing, [], `these admin actions check no admin:\n${missing.join('\n')}`);
});

test('the action scan is not vacuous: a sign-in alone is not an admin check', () => {
  assert.deepEqual(
    ungated(`'use server';
      async function requireAdmin() {}
      export async function a() { await requireAdmin(); }
      export async function b() { return a(); }
      export async function c() { const { data: { user } } = await supabase.auth.getUser(); if (!user) redirect('/login'); }`),
    ['c'],
  );
});

test('a deadline is called saved only when a row changed', () => {
  const src = strip(readFileSync(join(adminDir, 'categories', 'actions.ts'), 'utf8'));
  const body = src.slice(src.indexOf('export async function updatePlanningDeadline'), src.indexOf('export async function setLastMinuteStart'));
  assert.match(body, /\.select\('deadline_id'\)/);
  assert.match(body, /if \(!saved\?\.length\) \{\s*redirectBack\(formData, 'error'/);
});
