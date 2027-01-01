/**
 * A SAVE STARTS WHERE THE PRESS IS, NEVER INSIDE `setState((prev) => …)`. React may run that function again while a
 * transition is pending. The tools list of the supplier's Hub started its save there: the second switch pressed sent
 * the same saves over and over and the list left the screen. A setter's function only works out the next value.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import ts from 'typescript';

const ROOT = process.cwd();

function files(dir: string, out: string[] = []): string[] {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name.startsWith('.')) continue;
    const path = join(dir, e.name);
    if (e.isDirectory()) files(path, out);
    else if (e.name.endsWith('.tsx') || (e.name.endsWith('.ts') && !e.name.includes('.test.'))) out.push(path);
  }
  return out;
}

/** Setter functions in this source that start a transition or await, themselves or through a function of the same file. */
export function savesInsideASetter(source: string): string[] {
  if (!source.includes('useState')) return [];
  const sf = ts.createSourceFile('x.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const setters = new Set<string>();
  const starters = new Set<string>();
  const bodies = new Map<string, ts.Node>();
  const walk = (n: ts.Node, see: (m: ts.Node) => void | false) => {
    if (see(n) !== false) ts.forEachChild(n, (c) => walk(c, see));
  };
  walk(sf, (n) => {
    if (ts.isFunctionDeclaration(n) && n.name && n.body) bodies.set(n.name.text, n.body);
    if (!ts.isVariableDeclaration(n) || !n.initializer) return;
    if (ts.isIdentifier(n.name)) {
      let f: ts.Node = n.initializer;
      if (ts.isCallExpression(f) && /useCallback$/.test(f.expression.getText(sf)) && f.arguments[0]) f = f.arguments[0];
      if (ts.isArrowFunction(f) || ts.isFunctionExpression(f)) bodies.set(n.name.text, f.body);
      return;
    }
    if (!ts.isArrayBindingPattern(n.name) || !ts.isCallExpression(n.initializer)) return;
    const second = n.name.elements[1];
    if (!second || !ts.isBindingElement(second)) return;
    const hook = n.initializer.expression.getText(sf);
    if (/useState$/.test(hook)) setters.add(second.name.getText(sf));
    if (/useTransition$/.test(hook)) starters.add(second.name.getText(sf));
  });
  const starts = (body: ts.Node, seen: Set<string>): boolean => {
    let hit = false;
    walk(body, (m) => {
      if (hit) return false;
      if (ts.isAwaitExpression(m)) hit = true;
      if (!ts.isCallExpression(m) || !ts.isIdentifier(m.expression)) return;
      const name = m.expression.text;
      // A save that waits on its own timer: a second run replaces the timer, and one save is sent.
      if (name === 'setTimeout') return false;
      if (name === 'startTransition' || starters.has(name)) hit = true;
      else if (bodies.has(name) && !seen.has(name)) hit = starts(bodies.get(name)!, new Set([...seen, name]));
    });
    return hit;
  };
  const found: string[] = [];
  walk(sf, (n) => {
    if (!ts.isCallExpression(n) || !ts.isIdentifier(n.expression) || !setters.has(n.expression.text)) return;
    const f = n.arguments[0];
    if (!f || !(ts.isArrowFunction(f) || ts.isFunctionExpression(f)) || !starts(f.body, new Set())) return;
    found.push(`${sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1} ${n.expression.text}`);
  });
  return found;
}

test('the reader finds a save inside a setter, also through a function of the same file', () => {
  const head = `const [s, setS] = useState({}); const [p, go] = useTransition(); function keep(x) { go(async () => { await save(x); }); }`;
  assert.equal(savesInsideASetter(`${head} setS((prev) => { keep(prev); return prev; });`).length, 1);
  assert.equal(savesInsideASetter(`${head} const n = { ...s }; setS(n); keep(n); setS((prev) => ({ ...prev }));`).length, 0);
});

test('no screen starts a save inside a setter', () => {
  const read = [...files(join(ROOT, 'app')), ...files(join(ROOT, 'components')), ...files(join(ROOT, 'lib'))];
  assert.ok(read.length > 2000, `only ${read.length} files read`);
  const found = read.flatMap((f) => savesInsideASetter(readFileSync(f, 'utf8')).map((at) => `${relative(ROOT, f)}:${at}`));
  assert.deepEqual(found, [], 'work out the next value first, set it, then start the save');
});
