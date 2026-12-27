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

test('1 · the sheet names the page in one row: one 48 px row, the name in the title size, one ✕, no eyebrow', () => {
  const sheet = src(join(web, 'app/_components/sheet.tsx'));
  const frame = src(join(web, 'app/_components/panels/panel-frame.tsx'));
  assert.match(sheet, /named = false,/, 'the Sheet takes `named`, off by default');
  // The row is the frame's own `head` (it loads with the panel, not with every page: the Maker ceiling, #8833).
  const row = /head=\{\s*(<header data-sheet-named=""[\s\S]*?<\/header>)\s*\}/.exec(frame)?.[1];
  assert.ok(row, 'the frame hands the Sheet its named row as its head');
  assert.match(row, /<header data-sheet-named="" className="flex min-h-12 items-center/);
  // The handle's 44 px press shares one block with the row (72 px of chrome on a phone, not 92); its ✕ still presses.
  assert.match(sheet, /data-sheet-handle=""[\s\S]{0,400}\$\{named && head \? ' -mb-5' : ''\}/);
  assert.match(sheet, /<div data-sheet-head="" className=\{named \? 'pointer-events-none shrink-0' : 'shrink-0'\}>/);
  assert.match(row, /className="pointer-events-auto inline-flex h-11 w-11 /);
  assert.match(row, /<h2 id=\{id\} className="[^"]*\btext-sn-xl\b[^"]*\bfont-bold\b/);
  assert.equal(row.match(/data-sheet-close=""/g)?.length, 1, 'one ✕');
  assert.match(row, /onClick=\{close\}/);
  assert.doesNotMatch(row, /font-mono|uppercase|tracking-/, 'no eyebrow');
});

test('2 · the frame uses it: the sheet names the page, both bodies are marked, 12 px gap and one 16 px margin', () => {
  const frame = src(join(web, 'app/_components/panels/panel-frame.tsx'));
  assert.match(frame, /<Sheet\s+open=\{open\}\s+onClose=\{close\}\s+labelledById=\{id\}\s+named\s+head=\{/);
  assert.match(frame, /\s+wide\s+backCloses=\{false\}\s*>/);
  assert.match(frame, /<div data-event-panel=\{data\} data-panel-body="" className="px-4 pt-3">/);
  assert.match(frame, /<div className=\{column\} data-panel-body="">/, 'a risen page is marked as in a panel too');
});

test('3 · panel-body.css stops drawing the page’s own way back and drawn title inside a panel, and only there', () => {
  const css = src(join(web, 'app/_components/panels/panel-body.css'));
  assert.match(src(join(web, 'app/_base-styles/after-main.ts')), /^import '\.\.\/_components\/panels\/panel-body\.css';$/m, 'the root layout loads it');
  for (const icon of ['arrow-left', 'chevron-left']) {
    assert.ok(css.includes(`[data-panel-body] a:not([data-step-back]):has(> .lucide-${icon}:first-child),`), `${icon} back link`);
    assert.ok(css.includes(`[data-panel-body] :is(div, nav, p):has(> a:only-child:not([data-step-back]) > .lucide-${icon}:first-child)`), `${icon} box`);
  }
  assert.match(css, /\[data-panel-body\] \[data-page-name\] \{\s*position: absolute;\s*width: 1px;\s*height: 1px;/, 'the drawn title stays for a screen reader');
  assert.match(css, /\[data-panel-body\] \[data-page-name\]:not\(\[hidden\]\) \+ :not\(\[hidden\]\) \{\s*margin-top: 0;/);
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
  // The house masthead draws no title at all since 11 Dec 2026 (`no-page-draws-a-big-title.test.ts`) — nothing to hide.
  const masthead = src(join(web, 'app/_components/page-masthead.tsx'));
  assert.doesNotMatch(masthead, /data-masthead-shown/);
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

/**
 * The element a tag at `at` sits in: the innermost tag opened before it and not yet closed (a small tag stack over the
 * 800 characters before it — enough for a head block; JSX expressions in between are stepped over).
 */
function enclosingTag(s: string, at: number): string | undefined {
  const stack: string[] = [];
  for (const m of s.slice(Math.max(0, at - 800), at).matchAll(/<(\/?)([A-Za-z][\w.]*)\b((?:[^>"'{]|"[^"]*"|'[^']*'|\{[^{}]*\})*?)(\/?)>/g)) {
    if (m[4] === '/') continue;
    if (m[1] === '/') {
      const i = stack.map((t) => /^<([\w.]+)/.exec(t)?.[1]).lastIndexOf(m[2]);
      if (i >= 0) stack.splice(i);
    } else stack.push(m[0]);
  }
  return stack.at(-1);
}

/** A panel's own name, as `lib/event-panels.ts` gives it, for each panel whose title is written out. */
function panelTitles(): Map<string, string> {
  const titles = new Map<string, string>();
  const panels = src(join(web, 'lib/event-panels.ts'));
  for (const m of panels.matchAll(/(?:'([^']+)'|([a-z]+)):\s*\{\s*kind:\s*'(?:sheet|rise)',\s*title:\s*'([^']+)'/g)) titles.set((m[1] ?? m[2])!, m[3]!);
  return titles;
}

/** The files a panel's page draws from inside the event: the page and what it imports, three levels deep. */
function pageTree(page: string, seen = new Set<string>(), depth = 0): Set<string> {
  if (seen.has(page) || depth > 3) return seen;
  seen.add(page);
  for (const m of src(page).matchAll(/from '([^']+)'/g)) {
    const spec = m[1]!;
    const base = spec.startsWith('@/') ? join(web, spec.slice(2)) : spec.startsWith('.') ? resolve(dirname(page), spec) : null;
    const file = base && [`${base}.tsx`, join(base, 'index.tsx'), base].find((c) => c.endsWith('.tsx') && existsSync(c));
    if (file && file.startsWith(EVENT)) pageTree(file, seen, depth + 1);
  }
  return seen;
}

/**
 * A designed cover, not a page title: the couple's Love Story book opens on its own drawn cover ("Our Love Story" over
 * the couple's names), which is the book's content. Every other heading that only says the panel's name again is marked.
 */
const COVERS = new Set(['app/dashboard/[eventId]/website/our-story/_components/love-story-book.tsx']);

test('5 · no page in a panel draws its name a second time: an h1 that only repeats the panel’s name is marked', () => {
  const map = src(join(EVENT, '_components/event-panel-pages.ts'));
  const titles = panelTitles();
  assert.ok(titles.size >= 40, `found only ${titles.size} panel titles`);
  let pages = 0;
  const twice: string[] = [];
  for (const [key, title] of titles) {
    const esc = key.replace(/[[\]().]/g, '\\$&');
    let page = new RegExp(`'${esc}':\\s*\\{\\s*page:\\s*\\(\\)\\s*=>\\s*import\\('@/app/dashboard/\\[eventId\\]/([^']+)'\\)`).exec(map)?.[1];
    let file = page ? join(EVENT, `${page}.tsx`) : undefined;
    const intercept = join(EVENT, '@panel', `(.)${key}`, 'page.tsx');
    if (!file && existsSync(intercept)) {
      const rel = /import Page from '([^']+)';/.exec(src(intercept))?.[1];
      if (rel) file = resolve(dirname(intercept), rel.endsWith('.tsx') ? rel : `${rel}.tsx`);
    }
    if (!file || !existsSync(file)) continue;
    pages++;
    for (const f of pageTree(file)) {
      const rel = f.slice(web.length + 1);
      if (COVERS.has(rel)) continue;
      const s = stripComments(src(f));
      for (const m of s.matchAll(/<h1\b([^>]*)>([\s\S]*?)<\/h1>/g)) {
        const said = m[2]!.replace(/<[^>]+>/g, ' ').replace(/\{[^}]*\}/g, ' ').replace(/\s+/g, ' ').trim();
        if (said.toLowerCase() !== title.toLowerCase()) continue;
        if (/\bdata-page-name=""/.test(m[1]!)) continue;
        if (/\bdata-page-name=""/.test(enclosingTag(s, m.index!) ?? '')) continue;
        twice.push(`${key} (“${title}”): ${rel}:${s.slice(0, m.index).split('\n').length}`);
      }
    }
  }
  assert.ok(pages >= 40, `found only ${pages} panel pages`);
  assert.deepEqual(twice, [], 'mark the h1 (or the head block it sits in) `data-page-name=""`: the panel’s row says the name');
});
