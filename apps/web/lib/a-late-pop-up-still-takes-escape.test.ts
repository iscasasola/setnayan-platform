/**
 * ⏱ A POP-UP DRAWN A MOMENT LATE STILL TAKES ESCAPE AND HOLDS THE PAGE (30 Dec 2026).
 *
 * `useModalA11y` looks for its box ONCE per opening. A pop-up that says `open: true` from its first render, but draws
 * nothing until an effect has set a flag or a host, has no box at that moment: the hook gives up and never looks again.
 * It looks right on screen, and Escape, the focus and the still page behind it are all missing. A wrapped gift, the menus
 * on People and the guest card's sheet were all like that.
 *
 * So wherever the first render may draw nothing (`if (!mounted) return null`), `open` says when the box is there.
 * `usePortalHost()` gives <body> at once on a tap, but is null while a page hydrates — a sheet that may be up in the
 * page's first HTML asks `portal !== null` as well.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';

const files = ['app', 'components'].flatMap((dir) =>
  readdirSync(join(process.cwd(), dir), { recursive: true, encoding: 'utf8' })
    .filter((f) => /\.tsx$/.test(f) && !/\.test\./.test(f))
    .map((f) => `${dir}/${f}`),
);
const read = (f: string) => stripComments(readFileSync(join(process.cwd(), f), 'utf8'));

/** A name set by an effect after the first render: `const [x, setX] = useState(false | null)` … `if (!x) return null`. */
function lateGates(code: string): string[] {
  return [...code.matchAll(/const \[(\w+), set\w+\] = useState(?:<[^>]*>)?\((?:false|null)\);/g)]
    .map((m) => m[1]!)
    .filter((name) => new RegExp(`if \\(!${name}\\) return null;`).test(code) && new RegExp(`useEffect\\(\\(\\) => \\{?\\s*set${name[0]!.toUpperCase()}${name.slice(1)}\\(`).test(code));
}

test('a pop-up that draws nothing at first never tells the hook it is already open', () => {
  const callers = files.map((file) => ({ file, code: read(file) })).filter(({ code }) => /useModalA11y\(\{/.test(code));
  assert.ok(callers.length >= 20, `found only ${callers.length} — the scan has stopped seeing the code`);
  const late = callers.filter(({ code }) => lateGates(code).length > 0 && /useModalA11y\(\{\s*open: true,/.test(code)).map((c) => c.file);
  assert.deepEqual(late, [], `Escape, focus and the page lock never start in: ${late.join(', ')}`);
});

test('the guest card and the shared menus open once they have a place to be drawn', () => {
  for (const f of ['app/_components/inspector/inspector-column.tsx', 'app/dashboard/[eventId]/guests/_components/overlay-primitives.tsx']) {
    const code = read(f);
    assert.match(code, /const portal = usePortalHost\(\);/, f);
    assert.match(code, /useModalA11y\(\{ open: portal !== null,/, f);
    assert.doesNotMatch(code, /useModalA11y\(\{ open: true,/, f);
  }
});
