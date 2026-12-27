/**
 * 🗣 NO INSIDE NAMES IN WORDS PEOPLE READ (27 Dec 2026). A couple read that their photos were "safely in R2". What a guest, a
 * host or a shop reads — text on a page, a text prop, the words of an error — names no storage, host or web part of ours.
 * Admin is ours to read. The privacy and cookie pages name the companies on purpose.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';

const INSIDE = /\bR2\b|\bSupabase\b|\bVercel\b|\bCloudflare\b|\bpresign|\bCORS\b|\bCDN\b|\bfor this bucket\b/;
const OURS = /^(admin|dev|privacy|cookies|terms|health|v1|cron)$/;
const files = (dir: string): string[] =>
  readdirSync(join(process.cwd(), dir), { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? (OURS.test(e.name) ? [] : files(join(dir, e.name))) : /\.tsx?$/.test(e.name) && !/\.(test|lab|d)\.tsx?$/.test(e.name) ? [join(dir, e.name)] : [],
  );

/** The words of one file a person may read: page text, text inside markup, `new Error(…)` and an `error:` answer. */
function wordsRead(file: string, code: string): string[] {
  const src = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const out: string[] = [];
  const visit = (n: ts.Node, read: boolean): void => {
    if (ts.isCallExpression(n) && /^(console|Sentry)\.|^(trackFailure|logQueryError)$/.test(n.expression.getText(src))) return;
    if (ts.isJsxText(n) || (read && (ts.isStringLiteralLike(n) || ts.isTemplateHead(n) || ts.isTemplateMiddleOrTemplateTail(n)))) {
      // One bare word is a mark for our own `catch`, never a sentence somebody reads.
      if (INSIDE.test(n.text) && / /.test(n.text.trim())) out.push(`${file}: ${n.text.replace(/\s+/g, ' ').trim()}`);
    }
    const starts =
      ts.isJsxExpression(n) ||
      ts.isJsxAttribute(n) ||
      (ts.isNewExpression(n) && file.endsWith('x')) ||
      (ts.isPropertyAssignment(n) && n.name.getText(src) === 'error') ||
      (ts.isCallExpression(n) && /^(bad|setError|setErrorMsg)$/.test(n.expression.getText(src)));
    ts.forEachChild(n, (c) => visit(c, read || starts));
  };
  visit(src, false);
  return out;
}

test('the reader finds each kind of words, and leaves our own notes alone', () => {
  const found = (code: string) => wordsRead('x.tsx', code).length;
  for (const code of ['<p>safe in R2</p>', '<A sub="a CDN" />', '<A b={["in R2"]} />', "throw new Error('presign failed')", "({ error: 'set R2' })", 'setError(`no presign ${x}`)', "bad('no R2', 503)"]) assert.equal(found(code), 1, code);
  for (const code of ["console.error('R2 down')", "trackFailure({ error: 'presign' })", '<p>{/* R2 */}</p>', "const a = 'in R2'", "throw new Error('presign')"]) assert.equal(found(code), 0, code);
});

test('no page, prop or error a person reads names an inside part', () => {
  const said = files('app').flatMap((f) => {
    const code = readFileSync(join(process.cwd(), f), 'utf8');
    return INSIDE.test(code) ? wordsRead(f, code) : [];
  });
  assert.deepEqual(said, []);
});
