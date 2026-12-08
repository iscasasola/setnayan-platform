/**
 * 🪪 A PAGE IN A PANEL WEARS ONE HEADER (owner 8 Dec 2026: "look at how the page shows too much space we want it to be
 * simple but still ergonomically correct"; "Keep one ✕"). Look rule `look-rule-panel-header-2026-12-08.md`.
 *
 * Inside a panel the name is said ONCE, in one 48 px row with the one ✕, the body starts 12 px under it with one 16 px
 * side margin, and the page's own "‹ Back to …" link and drawn masthead title are not drawn. On its own address the page
 * is untouched. Before this, a sheet drew an eyebrow row (68 px) over the page's own back link and title: Shop → Business
 * began its content at 206 px of a 422 px half sheet.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '../../../lib/strip-comments';

const here = dirname(fileURLToPath(import.meta.url));
const web = resolve(here, '../../..');
const src = (p: string) => readFileSync(p, 'utf8');
const EVENT = join(web, 'app/dashboard/[eventId]');

test('1 · the Sheet has a named title row: one 48 px row, the name in the title size, one ✕, no eyebrow', () => {
  const sheet = src(join(web, 'app/_components/sheet.tsx'));
  assert.match(sheet, /named = false,/, 'the Sheet takes `named`, off by default');
  const row = /\) : title && named \? \(([\s\S]*?)<\/header>/.exec(sheet)?.[1];
  assert.ok(row, 'the named title row is drawn before the eyebrow form');
  assert.match(row, /<header data-sheet-named="" className="pointer-events-none flex min-h-12 shrink-0 items-center/);
  // The handle's 44 px press shares one block with the row (72 px of chrome on a phone, not 92); its ✕ still presses.
  assert.match(sheet, /data-sheet-handle=""[\s\S]{0,400}\$\{named && title \? ' -mb-5' : ''\}/);
  assert.match(row, /className="pointer-events-auto inline-flex h-11 w-11 /);
  assert.match(row, /<h2 id=\{labelledById\} className="[^"]*\btext-sn-xl\b[^"]*\bfont-bold\b/);
  assert.equal(row.match(/data-sheet-close=""/g)?.length, 1, 'one ✕');
  assert.doesNotMatch(row, /font-mono|uppercase|tracking-/, 'no eyebrow');
});

test('2 · the frame uses it: the sheet names the page, both bodies are marked, 12 px gap and one 16 px margin', () => {
  const frame = src(join(web, 'app/_components/panels/panel-frame.tsx'));
  assert.match(frame, /<Sheet open=\{open\} onClose=\{close\} labelledById=\{id\} title=\{title\} named wide backCloses=\{false\}>/);
  assert.match(frame, /<div data-event-panel=\{data\} data-panel-body="" className="px-4 pt-3">/);
  assert.match(frame, /<div className=\{column\} data-panel-body="">/, 'a risen page is marked as in a panel too');
});

test('3 · panel-body.css stops drawing the page’s own way back and drawn title inside a panel, and only there', () => {
  const css = src(join(web, 'app/_components/panels/panel-body.css'));
  assert.match(src(join(web, 'app/layout.tsx')), /^import '\.\/_components\/panels\/panel-body\.css';$/m, 'the root layout loads it');
  for (const icon of ['arrow-left', 'chevron-left']) {
    assert.ok(css.includes(`[data-panel-body] a:not([data-step-back]):has(> .lucide-${icon}:first-child),`), `${icon} back link`);
    assert.ok(css.includes(`[data-panel-body] :is(div, nav, p):has(> a:only-child:not([data-step-back]) > .lucide-${icon}:first-child)`), `${icon} box`);
  }
  assert.match(css, /\[data-panel-body\] :is\(\[data-masthead-shown\], \[data-page-name\]\) \{\s*position: absolute;\s*width: 1px;\s*height: 1px;/, 'the drawn title stays for a screen reader');
  assert.match(css, /\[data-panel-body\] h1:is\(\[data-masthead-shown\], \[data-page-name\]\):not\(\[hidden\]\) \+ :not\(\[hidden\]\) \{\s*margin-top: 0;/);
  assert.match(css, /\[data-panel-body\] > :not\(\[hidden\]\) \{\s*padding-left: 0;\s*padding-right: 0;\s*\}/, 'one side margin, not the page column’s again');
  assert.match(css, /\[data-panel-body\] > :not\(\[hidden\]\):first-child \{\s*padding-top: 0;\s*margin-top: 0;\s*\}/, 'the 12 px gap is the frame’s');
  // The pages whose own h1 only says the panel's name again carry the mark.
  for (const page of ['guests/invite', 'guests/souvenirs', 'guests/checkin', 'guests/import', 'guests/tea-ceremony']) {
    assert.match(src(join(EVENT, page, 'page.tsx')), /<h1 data-page-name="" /, `${page}: its h1 is said twice in a panel`);
  }
  // Every rule of the file is scoped to a panel's body: the page on its own address is untouched.
  const block = stripComments(css);
  const selectors = block.split('{').slice(0, -1).map((s) => s.split('}').pop()!.trim());
  assert.ok(selectors.length >= 5, `found ${selectors.length} rules in the block`);
  for (const list of selectors) for (const one of list.split(/,\s*\n/)) assert.match(one.trim(), /^\[data-panel-body\] /, one);
  const masthead = src(join(web, 'app/_components/page-masthead.tsx'));
  assert.match(masthead, /data-masthead-shown=""/);
});

/** The page files a panel draws: the query map's imports and each intercept's shipped page. */
function panelPageFiles(): string[] {
  const files = new Set<string>();
  const map = src(join(EVENT, '_components/event-panel-pages.ts'));
  for (const m of map.matchAll(/import\('@\/app\/dashboard\/\[eventId\]\/([^']+\/page)'\)/g)) files.add(join(EVENT, `${m[1]}.tsx`));
  const slot = join(EVENT, '@panel');
  for (const m of src(join(web, 'lib/event-panels.ts')).matchAll(/'([a-z0-9/[\]-]+)':\s*\{[^}]*kind:/g)) {
    const page = join(slot, `(.)${m[1]}`, 'page.tsx');
    if (!existsSync(page)) continue;
    const rel = /import Page from '([^']+)';/.exec(src(page))?.[1];
    if (rel) files.add(resolve(dirname(page), rel.endsWith('.tsx') ? rel : `${rel}.tsx`));
  }
  return [...files].filter((f) => existsSync(f));
}

test('4 · every back arrow on a panel page is the first thing in its link, so the panel can stop drawing it', () => {
  const files = panelPageFiles();
  assert.ok(files.length >= 40, `found only ${files.length} panel pages`);
  const missed: string[] = [];
  for (const f of files) {
    const s = stripComments(src(f));
    for (const m of s.matchAll(/<(ArrowLeft|ChevronLeft)\b/g)) {
      // A JSX comment is left as an empty `{ }` by the stripper: step over it.
      const before = s.slice(0, m.index).replace(/\{\s*\}\s*$/, '').trimEnd();
      const open = /<([A-Za-z][\w.]*)\b[^<]*$/.exec(before);
      const parent = before.endsWith('>') ? open?.[1] : undefined;
      if (parent === 'Link' || parent === 'a') continue;
      // Not a link's first child: fine unless it sits inside a link that is still open (the panel would miss it).
      const window = before.slice(-400);
      const lastOpen = Math.max(window.lastIndexOf('<Link'), window.lastIndexOf('<a '), window.lastIndexOf('<a\n'));
      const lastClose = Math.max(window.lastIndexOf('</Link>'), window.lastIndexOf('</a>'));
      if (lastOpen > lastClose) missed.push(`${f.slice(web.length + 1)}:${before.split('\n').length}`);
    }
  }
  assert.deepEqual(missed, [], 'a back link whose arrow is not its first child is still drawn inside a panel');
});
