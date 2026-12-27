/**
 * 📏 A LIST OF GUESTS, SEATS, TAGS OR PHOTOS SAYS WHERE IT ENDS.
 *
 * One answer carries at most 1,000 rows, with no error and no word about the rest. So a read of these tables either asks
 * for a count (`{ count: 'exact' }`, what `readWhole` / `readAllPages` / `readAllByKey` page by), or says how much it
 * wants (`limit`, `range`, one row), or asks about one person, one table or a list of ids it was given, or for the rows at
 * one email address (`rowsAtAddress`, lib/same-address.ts, which hands a full answer back as a failed read).
 *
 * `REST` is what still does none of that, by file. It may only shrink: a new read is written the right way, and a read
 * that was put right leaves the list.
 *
 * What it does not see: a table named by a variable, and a list of ids too long for one address (`readInChunks`).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import ts from 'typescript';

const WEB = join(__dirname, '..');
const TABLES = new Set(['guests', 'event_seat_assignments', 'photo_tags', 'papic_photos', 'papic_guest_captures', 'guest_face_enrollments']);
const SAYS_ITS_END = new Set(['limit', 'range', 'single', 'maybeSingle', 'in']);
const WRITES = new Set(['insert', 'update', 'upsert', 'delete']);
/** One row, or as many as one person or one table can have. */
const ONE = new Set(['guest_id', 'photo_id', 'capture_id', 'source_id', 'qr_token', 'table_id', 'person_id', 'plus_one_of_guest_id', 'represented_by_guest_id']);

/** The reads in one file that neither ask for a count nor say how much they want: `table:line`. */
function openReads(text: string, name = 'x.tsx'): string[] {
  const file = ts.createSourceFile(name, text, ts.ScriptTarget.Latest, true, name.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const out: string[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === 'from') {
      const table = node.arguments[0];
      if (table && ts.isStringLiteralLike(table) && TABLES.has(table.text) && isOpen(node)) out.push(`${table.text}:${file.getLineAndCharacterOfPosition(table.getStart()).line + 1}`);
    }
    ts.forEachChild(node, visit);
  };
  /** Climb `from(…).select(…).eq(…)…` to its top: does the chain say its end, does it select, and what holds it. */
  const climb = (start: ts.Node): { ends: boolean; selects: boolean; top: ts.Node } => {
    let top = start;
    let selects = false;
    for (;;) {
      const access = top.parent;
      if (!ts.isPropertyAccessExpression(access) || !ts.isCallExpression(access.parent) || access.parent.expression !== access) return { ends: false, selects, top };
      const call = access.parent;
      const method = access.name.text;
      const [first, options] = call.arguments;
      if (WRITES.has(method) || SAYS_ITS_END.has(method)) return { ends: true, selects, top };
      if (method === 'eq' && first && ts.isStringLiteralLike(first) && ONE.has(first.text)) return { ends: true, selects, top };
      if (method === 'select') {
        selects = true;
        if (options && /\bcount\b|\bHEAD\b/.test(options.getText())) return { ends: true, selects, top };
      }
      top = call;
    }
  };
  const isOpen = (from: ts.CallExpression): boolean => {
    const { ends, selects, top } = climb(from);
    if (ends || !selects) return false;
    // A query kept in a variable goes on wherever that variable is used.
    let holder: ts.Node = top.parent;
    if (ts.isCallExpression(holder) && holder.expression.getText() === 'rowsAtAddress') return false;
    while (ts.isAsExpression(holder) || ts.isConditionalExpression(holder) || ts.isParenthesizedExpression(holder)) holder = holder.parent;
    if (!ts.isVariableDeclaration(holder) || !ts.isIdentifier(holder.name)) return true;
    const kept = holder.name.text;
    let endsLater = false;
    const uses = (node: ts.Node): void => {
      if (ts.isIdentifier(node) && node.text === kept && climb(node).ends) endsLater = true;
      ts.forEachChild(node, uses);
    };
    let scope: ts.Node = holder;
    while (scope.parent && !ts.isBlock(scope)) scope = scope.parent;
    uses(scope);
    return !endsLater;
  };
  visit(file);
  return out;
}

const REST: Record<string, number> = {
  'lib/capture-credit.ts': 1, // asks for the people it was given, by id
  'app/_actions/plan3d-demo-actions.ts': 1, // the sample event
  'app/tour/seating/page.tsx': 1, // the sample event
  'lib/interconnect/probes.ts': 1, // the admin's check: it compares only the events that came
};

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? (e.name === 'node_modules' ? [] : files(join(dir, e.name))) : /\.tsx?$/.test(e.name) && !/\.(?:test|harness)\.tsx?$/.test(e.name) ? [join(dir, e.name)] : [],
  );
}

test('the rule itself: what passes and what does not', () => {
  const read = (chain: string) => openReads(`async function f(db: any) { ${chain} }`).length;
  assert.equal(read(`await db.from('guests').select('role').eq('event_id', e)`), 1);
  assert.equal(read(`await Promise.all([db.from('guests').select('role').eq('event_id', e), db.from('events').select('x').limit(1)])`), 1, 'a neighbour’s limit is not its own');
  assert.equal(read(`const q = db.from('photo_tags').select('source_id').eq('event_id', e); await q;`), 1);
  assert.equal(read(`// .limit(5)\n await db.from('guests').select('role')`), 1, 'a comment is not a limit');
  for (const fine of [
    `await readWhole(() => db.from('guests').select('role', { count: 'exact' }).eq('event_id', e).order('guest_id'))`,
    `await db.from('guests').select('role').eq('event_id', e).limit(50)`,
    `await db.from('guests').select('role').eq('guest_id', g)`,
    `await db.from('guests').select('role').in('guest_id', part)`,
    `await db.from('guests').update({ role }).eq('event_id', e).select('guest_id')`,
    `let q = db.from('guests').select('role'); q = q.eq('event_id', e); await q.order('id').limit(5);`,
    `await db.from('events').select('role')`,
    `await rowsAtAddress(db.from('guests').select('email').eq('event_id', e), 'email', a)`,
  ])
    assert.equal(read(fine), 0, fine);
});

test('no list of guests, seats, tags or photos is read without saying where it ends', () => {
  const found: Record<string, string[]> = {};
  for (const path of [...files(join(WEB, 'lib')), ...files(join(WEB, 'app'))]) {
    const text = readFileSync(path, 'utf8');
    if (![...TABLES].some((t) => text.includes(`'${t}'`))) continue;
    const open = openReads(text, path);
    if (open.length > 0) found[relative(WEB, path)] = open;
  }
  if (process.env.PRINT_REST) console.log(JSON.stringify(found, null, 1));
  for (const [path, open] of Object.entries(found))
    assert.ok(
      open.length <= (REST[path] ?? 0),
      `${path} reads a list and takes what comes as the whole of it (${open.join(', ')}). One answer stops at 1,000 rows. Use readWhole (lib/read-whole.ts), or say how many with limit.`,
    );
  for (const [path, was] of Object.entries(REST)) assert.equal(found[path]?.length ?? 0, was, `${path} was put right: take it off REST (or lower its number), so it stays right.`);
});
