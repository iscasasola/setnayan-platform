/**
 * 🚫 NO PAGE DRAWS A BIG TITLE (owner 21 Aug 2026, *"each page starts straight at its content"*; again 11 Dec 2026,
 * pointing at "Suppliers": *"These Title/Headers are not needed anymore. they take up a row with no function?"*).
 *
 * `PageMasthead` once took `shown`, which drew its h1 as a 30 px screen title; six pages had turned it back on. The prop
 * is deleted. This holds it deleted, and holds every `<PageMasthead …>` in the app to pass no `shown`: the h1 is
 * screen-reader-only everywhere, so a page begins at its own first element.
 *
 * SABOTAGE seen red: `shown` put back on the Suppliers masthead → (2) names the file.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import React from 'react';
import { stripComments } from '@/lib/strip-comments';

(globalThis as unknown as { React: unknown }).React = React;

const WEB = join(__dirname, '..', '..');

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '.next') continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.tsx$/.test(name)) out.push(p);
  }
  return out;
}

/** Every `<PageMasthead …/>` opening tag in a source, braces balanced. */
function mastheads(src: string): string[] {
  const tags: string[] = [];
  for (const m of src.matchAll(/<PageMasthead\b/g)) {
    let depth = 0;
    let i = m.index! + m[0].length;
    for (; i < src.length; i += 1) {
      const c = src[i];
      if (c === '{') depth += 1;
      else if (c === '}') depth -= 1;
      else if (depth === 0 && (c === '>' || src.startsWith('/>', i))) break;
    }
    tags.push(src.slice(m.index!, i + 1));
  }
  return tags;
}

test('1 · the masthead has no `shown` and draws no title — its h1 is screen-reader-only', async () => {
  const src = stripComments(readFileSync(join(WEB, 'app/_components/page-masthead.tsx'), 'utf8'));
  assert.doesNotMatch(src, /\bshown\b/, 'PageMasthead takes `shown` again');
  assert.doesNotMatch(src, /text-sn-title|data-masthead-shown/, 'PageMasthead draws a big title again');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { PageMasthead } = await import('./page-masthead');
  assert.equal(renderToStaticMarkup(React.createElement(PageMasthead, { title: 'Suppliers' })), '<h1 class="sr-only">Suppliers</h1>');
});

test('2 · no page passes `shown` to the masthead', () => {
  const files = [...walk(join(WEB, 'app')), ...walk(join(WEB, 'components'))].filter((f) => !/\.test\.tsx?$/.test(f));
  let seen = 0;
  const offenders: string[] = [];
  for (const f of files) {
    const src = readFileSync(f, 'utf8');
    if (!src.includes('<PageMasthead')) continue;
    for (const tag of mastheads(stripComments(src))) {
      seen += 1;
      if (/\sshown\b/.test(tag)) offenders.push(`${relative(WEB, f)}: ${tag.replace(/\s+/g, ' ').slice(0, 80)}`);
    }
  }
  assert.ok(seen >= 100, `anti-vacuity: only ${seen} mastheads found`);
  assert.deepEqual(offenders, [], 'a page draws a big title again — the h1 stays screen-reader-only (owner, 21 Aug and 11 Dec 2026)');
});
