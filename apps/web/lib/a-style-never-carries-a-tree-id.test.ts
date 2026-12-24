/**
 * 🎨 AN ID FROM useId() NEVER GOES INTO A <style>'s TEXT (guest page, 24 Dec 2026).
 *
 * A guest opening their invitation a second time got React #418 on most loads. `useId` is a function of the component's
 * place in the tree, and the page's late parts (Suspense) move it between the server's pass and the phone's. As an
 * attribute that is a mismatch React leaves alone; inside a <style> it is TEXT, which React compares: it threw the whole
 * server page away and drew it again on the phone. The animated monogram scopes its rules by what it draws instead.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { stripComments } from './strip-comments';
import { AnimatedMonogramHero } from '../app/_components/animated-monogram-hero';
import { BespokeMonogramMark } from '../app/_components/bespoke-monogram-mark';

const styleOf = (html: string) => html.match(/<style>([\s\S]*?)<\/style>/)?.[1] ?? '';
const deep = (node: React.ReactNode) => createElement('div', null, createElement('i'), createElement('div', null, node, createElement('b')));

test('the monogram writes the same rules wherever it stands in the tree', () => {
  for (const motion of ['draw', 'foil', 'bloom', 'editorial', 'halo', 'stardust'] as const) {
    for (const lockupStyle of [null, 'bar', 'infinity']) {
      const mark = createElement(AnimatedMonogramHero, { text: 'M & J', color: '#C97B4B', motion, lockupStyle });
      const html = renderToStaticMarkup(mark);
      const css = styleOf(html);
      const scope = css.match(/\.(am-[\w-]+?)[ {]/)?.[1];
      assert.ok(css && scope && html.includes(`class="${scope}`), `${motion} ${lockupStyle}: its rules reach its own mark`);
      assert.doesNotMatch(css, /_R_|_r_/, `${motion} ${lockupStyle}: a tree id in the rules`);
      assert.equal(css, styleOf(renderToStaticMarkup(deep(mark))), `${motion} ${lockupStyle}: the rules moved with the tree`);
    }
  }
});

test('two marks that draw differently never share a scope; a still mark takes no entrance', () => {
  const scope = (color: string) => styleOf(renderToStaticMarkup(createElement(AnimatedMonogramHero, { text: 'M & J', color }))).match(/\.(am-[\w-]+)/)![1];
  assert.notEqual(scope('#111111'), scope('#222222'));
  const svg = '<svg xmlns="http://www.w3.org/2000/svg"></svg>';
  const still = renderToStaticMarkup(createElement(BespokeMonogramMark, { svg }));
  const plays = renderToStaticMarkup(createElement(BespokeMonogramMark, { svg, entrance: true }));
  assert.match(plays, /class="bm-enter[\s\S]*\.bm-enter img/);
  assert.doesNotMatch(still, /bm-enter/);
});

test('no component writes a useId() value into the text of a <style>', () => {
  const bad: string[] = [];
  const walk = (dir: string) => {
    for (const n of readdirSync(dir)) {
      if (n === 'node_modules' || n.startsWith('.')) continue;
      const p = join(dir, n);
      if (statSync(p).isDirectory()) walk(p);
      else if (n.endsWith('.tsx')) {
        const src = stripComments(readFileSync(p, 'utf8'));
        if (!/\buseId\(\)/.test(src) || !/<style/.test(src)) continue;
        const ids = new Set([...src.matchAll(/const (\w+) = [^\n;]*\buseId\(\)/g)].map((m) => m[1]!));
        for (let more = true; more; ) {
          more = false;
          for (const m of src.matchAll(/const (\w+) = ([^\n;]*)/g)) {
            if (!ids.has(m[1]!) && [...ids].some((id) => new RegExp(`\\b${id}\\b`).test(m[2]!)) && !/^\s*use/.test(m[2]!)) more = !!ids.add(m[1]!);
          }
        }
        // `dangerouslySetInnerHTML` is not compared; the text between the tags is.
        for (const m of src.matchAll(/<style[^>]*>\{([\s\S]*?)\}<\/style>/g)) {
          if ([...ids].some((id) => new RegExp(`\\b${id}\\b`).test(m[1]!))) bad.push(p);
        }
      }
    }
  };
  walk('app');
  walk('components');
  assert.deepEqual(bad, []);
});
