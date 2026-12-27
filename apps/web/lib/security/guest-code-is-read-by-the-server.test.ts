/**
 * `guests.qr_token` IS READ AND WRITTEN BY THE SERVER ONLY.
 *
 * A guest's code belongs to that guest. A page reads one with the server's own client (`createAdminClient`), after it has
 * checked who asks: `readGuestCodes` (lib/guest-codes.server.ts) does both for the couple's side. A new code is made by
 * the database function `rotate_guest_qr_token`, which also ends the old one.
 *
 * IF THIS TEST STOPS YOU: your query on `guests` names `qr_token`, or takes every column with `*`, on a person's own
 * session. Name the columns you need and leave `qr_token` out; if you do need the code, use `readGuestCodes`.
 *
 * Not seen here: a select list built from a variable, and a table name from a variable.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { APP_ROOT, collectSourceFiles, scanAllSelectSites } from './select-column-scan';
import { classifySite, enclosingParam, isServiceCall, nearestAssignment, receiverBefore, splitArgs, type Site } from './service-role-receiver';
import { stripComments } from '../strip-comments';

const CODE = /\bqr_token\b/;
const EVERYTHING = /\.select\(\s*\)|\.select\(\s*['"`]\s*\*/;
const EMBED = /\bguests(?:![\w]+)?\s*\(([^)]*)\)/g;

/** Every use of the code in ONE source: a read, a filter, a write, `*`, or guests embedded in another table's read. */
export function codeSitesIn(raw: string, file: string): Site[] {
  if (!raw.includes('guests')) return [];
  const src = stripComments(raw);
  const at = (i: number) => src.slice(0, i).split('\n').length;
  const out: Site[] = [];
  for (const m of src.matchAll(/\.from\(\s*['"`]guests['"`]\s*\)/g)) {
    const rest = src.slice(m.index + m[0].length, m.index + 2500);
    const stop = rest.search(/\.from\(|;\s*\n/);
    let chain = stop > 0 ? rest.slice(0, stop) : rest;
    for (const c of new Set(chain.match(/\b[A-Z][A-Z0-9_]{3,}\b/g) ?? []))
      chain += ` ${new RegExp(`\\b${c}\\s*(?::[^=]+)?=\\s*([\\s\\S]{0,1500}?);`).exec(src)?.[1] ?? ''}`;
    if (CODE.test(chain) || EVERYTHING.test(chain))
      out.push({ file, line: at(m.index), table: 'guests', columns: ['qr_token'], kind: 'select' });
  }
  for (const m of src.matchAll(EMBED)) {
    const from = src.lastIndexOf('.from(', m.index);
    if (from !== -1 && (CODE.test(m[1]!) || /\*/.test(m[1]!)) && m.index - from < 2500)
      out.push({ file, line: at(from), table: 'guests(embed)', columns: ['qr_token'], kind: 'select' });
  }
  return out;
}

const FILES = collectSourceFiles(APP_ROOT);
const rel = (f: string) => path.relative(APP_ROOT, f).split(path.sep).join('/');

function scan(): Site[] {
  const sites = FILES.filter((f) => /^(app|lib|components)\//.test(rel(f))).flatMap((f) => codeSitesIn(fs.readFileSync(f, 'utf8'), rel(f)));
  const seen = new Set(sites.map((s) => `${s.file}:${s.line}`));
  // A select list imported from another file.
  for (const s of scanAllSelectSites().sites)
    if (s.table === 'guests' && s.columns.includes('qr_token') && !seen.has(`${s.file}:${s.line}`)) sites.push({ ...s, kind: 'select' });
  return sites;
}

/** The server's client by a road only a person can follow: file and why. */
const FOLLOWED_BY_HAND: Record<string, string> = {
  'app/[slug]/page.tsx': 'the invitation is handed `admin` as a prop, and every `admin` of this page is createAdminClient()',
  'lib/guest-reentry.ts': 'its one importer, lib/guest-reentry.server.ts, passes its own admin() = createAdminClient()',
};

const sources = new Map<string, string>();
const sourceOf = (file: string) => {
  if (!sources.has(file)) sources.set(file, stripComments(fs.readFileSync(path.join(APP_ROOT, file), 'utf8')));
  return sources.get(file)!;
};

/** Is this client the server's own, also when it was handed down through several functions? Every caller must agree. */
function isTheServers(file: string, client: string, at: number, hops = 4): boolean {
  const expr = client.trim().replace(/\s+as\s+[\s\S]*$/, '');
  if (isServiceCall(expr) || (expr === 'admin' && FOLLOWED_BY_HAND[file])) return true;
  if (!/^[\w$]+$/.test(expr) || hops === 0) return false;
  const src = sourceOf(file);
  const bound = nearestAssignment(src, expr, at);
  const param = enclosingParam(src, at, expr);
  if (bound && (!param || bound.index > param.at)) return isTheServers(file, bound.expr, bound.index, hops - 1);
  if (!param) return false;
  let calls = 0;
  for (const abs of FILES) {
    const other = sourceOf(rel(abs));
    if (!other.includes(param.fn)) continue;
    for (const m of other.matchAll(new RegExp(`(?<![\\w$.])${param.fn}\\(`, 'g'))) {
      if (/function\s+$/.test(other.slice(Math.max(0, m.index - 12), m.index))) continue;
      const open = m.index + m[0].length;
      let depth = 1;
      let end = open;
      for (; end < other.length && depth > 0; end += 1) depth += other[end] === '(' ? 1 : other[end] === ')' ? -1 : 0;
      calls += 1;
      if (!isTheServers(rel(abs), splitArgs(other.slice(open, end - 1))[param.index] ?? '', m.index, hops - 1)) return false;
    }
  }
  return calls > 0;
}

function handedDown(s: Site): boolean {
  if (FOLLOWED_BY_HAND[s.file]) return true;
  const src = sourceOf(s.file);
  const from = src.indexOf('.from(', src.split('\n').slice(0, s.line - 1).join('\n').length);
  return from !== -1 && isTheServers(s.file, receiverBefore(src, from), from);
}

test('every read and write of a guest\u2019s code is the server\u2019s own', () => {
  const sites = scan();
  assert.ok(sites.length >= 25, `only ${sites.length} found: the scan sees nothing`);
  assert.ok(sites.some((s) => s.file === 'lib/guest-codes.server.ts'));
  const wrong = sites.map((s) => ({ s, ...classifySite(FILES, s) })).filter((r) => !r.service && !handedDown(r.s));
  assert.deepEqual(
    wrong.map((r) => `${r.s.file}:${r.s.line} ${r.why}`),
    [],
    'guests.qr_token on a person\u2019s own session: leave it out of the list of columns, or use readGuestCodes',
  );
});

test('the scan tells a session from the server', () => {
  const src = [
    'export async function theirs() {',
    '  const supabase = await createClient();',
    "  await supabase.from('guests').select('guest_id, qr_token');",
    "  await supabase.from('guests').select('guest_id').eq('qr_token', 'x');",
    "  await supabase.from('guests').select('*');",
    "  await supabase.from('guests').update({ qr_token: 'x' });",
    "  await supabase.from('event_tables').select('id, g:guests!fk(qr_token)');",
    "  await supabase.from('guests').select('guest_id, qr_token_rotated_at');",
    '}',
    'export async function ours() {',
    '  const admin = createAdminClient();',
    "  await admin.from('guests').select('qr_token');",
    '}',
  ].join('\n');
  const sites = codeSitesIn(src, 'x.ts');
  assert.deepEqual(sites.map((s) => [s.line, classifySite([], s, src).service]), [[3, false], [4, false], [5, false], [6, false], [12, true], [7, false]]);
});
