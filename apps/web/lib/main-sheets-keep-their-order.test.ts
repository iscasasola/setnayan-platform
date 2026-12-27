/** 🎨 Moving between a public page and the rest of the app never changes which stylesheet wins (`lib/sheet-order.ts`). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import { findMainSheets, sheetOrderScript } from '../scripts/write-sheet-order.mjs';

const SMALL = '/_next/static/css/small.css';
const FULL = '/_next/static/css/full.css';

class Link {
  attrs: Record<string, string> = {};
  onload?: () => void;
  onerror?: () => void;
  _p?: Promise<void>;
  constructor(readonly list: Link[]) {}
  setAttribute(k: string, v: string) { this.attrs[k] = v; }
  getAttribute(k: string) { return this.attrs[k] ?? null; }
  remove() { const i = this.list.indexOf(this); if (i >= 0) this.list.splice(i, 1); }
  after(l: Link) { l.remove(); this.list.splice(this.list.indexOf(this) + 1, 0, l); }
  before(l: Link) { l.remove(); this.list.splice(this.list.indexOf(this), 0, l); }
  compareDocumentPosition(o: Link) { return this.list.indexOf(o) > this.list.indexOf(this) ? 4 : 2; }
}

function page(...hrefs: string[]) {
  const list: Link[] = [];
  for (const h of hrefs) {
    const l = new Link(list);
    l.attrs = { rel: 'stylesheet', href: h };
    list.push(l);
  }
  const later: Array<() => void> = [];
  const window = { Promise, requestAnimationFrame: (f: () => void) => void later.push(f), setTimeout: (f: () => void) => void later.push(f) };
  const document = { querySelectorAll: () => list, createElement: () => new Link(list) };
  return {
    list,
    // `__name`: tsx wraps inner functions with it; the build runs plain Node, which does not.
    run: () => vm.runInNewContext(sheetOrderScript(SMALL, FULL), { document, window, __name: (f: unknown) => f }),
    settle: () => { while (later.length) later.shift()!(); },
    order: () => list.map((l) => (l.attrs.href ?? '') + (l.attrs.disabled === undefined ? '' : ' off')),
  };
}

test('a public page paints first, then gets the full sheet right after the small one, at the address React asks for', () => {
  const p = page('/r.css?dpl=1', `${SMALL}?dpl=1`, '/door.css?dpl=1');
  p.run();
  assert.equal(p.list.length, 3, 'nothing is added before the first paint');
  p.settle();
  assert.deepEqual(p.order(), ['/r.css?dpl=1', `${SMALL}?dpl=1`, `${FULL}?dpl=1`, '/door.css?dpl=1']);
  const full = p.list[2]!;
  assert.equal(full.attrs['data-precedence'], 'next');
  assert.equal((full as { snBackground?: boolean }).snBackground, true, 'the failed-stylesheet reload leaves it alone');
  assert.ok(full._p instanceof Promise, 'React waits for a sheet that is still arriving');
  full.onerror!();
  assert.equal(p.list.length, 3, 'a failed sheet is taken away, so the next page asks for it again');
});

test('any other page holds the small sheet’s place, switched off', () => {
  const p = page('/r.css', FULL, '/door.css');
  p.run();
  p.settle();
  assert.deepEqual(p.order(), ['/r.css', `${SMALL} off`, FULL, '/door.css']);
});

test('somebody who moved before the script ran is put right', () => {
  const a = page(SMALL, '/door.css', FULL);
  a.run();
  assert.deepEqual(a.order(), [SMALL, FULL, '/door.css']);
  const b = page(FULL, '/door.css', SMALL);
  b.run();
  assert.deepEqual(b.order(), [FULL, '/door.css', `${SMALL} off`]);
});

test('the build stops when it cannot tell the two sheets apart', () => {
  const css = (n: number) => `:root{--sn-main-sheet:1}${'x'.repeat(n)}`;
  const files = [{ name: 'full', css: css(1000) }, { name: 'other', css: 'y' }, { name: 'small', css: css(400) }];
  assert.equal(findMainSheets(files).small.name, 'small');
  assert.throws(() => findMainSheets(files.slice(0, 2)), /found 1/);
  assert.throws(() => findMainSheets([files[0]!, { name: 'same', css: css(990) }]), /not smaller/);
  const web = join(__dirname, '..');
  assert.match(readFileSync(join(web, 'app/globals.css'), 'utf8'), /--sn-main-sheet:/);
  assert.match(readFileSync(join(web, 'package.json'), 'utf8'), /next build && .*write-sheet-order\.mjs/);
});
