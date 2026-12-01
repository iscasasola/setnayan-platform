/**
 * ONE THUMB ROW (owner 2026-10-22, "Yes to all", prototype
 * `one_thumb_row_2026-10-22.html`). Properties, not phrasings:
 *
 *  1. The row draws its seats in ONE order — left rounds · field · right rounds/≡ · the main verb LAST — and never two
 *     main verbs (rendered, then read off the markup).
 *  2. Every adopting list screen mounts the shared row exactly once per mode, and no adopter draws its own band.
 *  3. Every placeholder handed to the row names the place in ≤ 3 words — the one exception is a field ALONE in its row
 *     (Discover), which has the whole width. (Fit at 320 is MEASURED in the walk; this keeps the words short enough.)
 *  4. The signed-in top bar carries NO search: the shells hand `false`, the shell draws nothing for `false`, and no
 *     file mounts the old top-bar palette.
 *  5. The account rows' Enter goes where the palette's step-out row goes, and never to a marketplace path or a path
 *     the iPhone app refuses.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as React from 'react';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ChevronsUpDown, SlidersHorizontal, Plus, SquareCheck } from 'lucide-react';
import type * as RowMod from '@/components/thumb-row';
import type * as FindMod from '@/app/dashboard/[eventId]/vendors/_components/find-thumb-row';
import type * as ShellMod from '@/app/_components/frontdoor/shell-thumb-rows';
import { isStoreShellWebOnlyPath } from '@/lib/store-shell';
import { stripComments } from '@/lib/strip-comments';

/* The components compile to classic `React.createElement` under this runner, and a CSS module is its class names
   (the Discover card's test does the same) — set BEFORE the components are required. */
(globalThis as unknown as { React: unknown }).React = React;
{
  const Mod = require('node:module');
  Mod._extensions['.css'] = (m: { exports: unknown }) => {
    m.exports = new Proxy({}, { get: (_t, k) => (k === '__esModule' ? false : String(k)) });
  };
}
const { ThumbRow } = require('@/components/thumb-row') as typeof RowMod;
const { findPlaceholder } = require('@/app/dashboard/[eventId]/vendors/_components/find-thumb-row') as typeof FindMod;
const { searchRowHref } = require('@/app/_components/frontdoor/shell-thumb-rows') as typeof ShellMod;

/** A small `expect` over node:assert — this runner is `tsx --test`. */
function expect(v: unknown, msg?: string) {
  const s = () => String(v);
  return {
    toBe: (x: unknown) => assert.equal(v, x, msg),
    toBeTruthy: () => assert.ok(v, msg),
    toBeNull: () => assert.equal(v, null, msg),
    toContain: (x: string) => assert.ok(s().includes(x), msg ?? `expected to contain ${x}`),
    toMatch: (re: RegExp) => assert.match(s(), re, msg),
    toBeLessThan: (n: number) => assert.ok((v as number) < n, msg ?? `${v} < ${n}`),
    toBeLessThanOrEqual: (n: number) => assert.ok((v as number) <= n, msg ?? `${v} <= ${n}`),
    not: {
      toContain: (x: string) => assert.ok(!s().includes(x), msg ?? `expected not to contain ${x}`),
      toMatch: (re: RegExp) => assert.doesNotMatch(s(), re, msg),
    },
  };
}

const WEB = process.cwd();
const read = (rel: string) => readFileSync(join(WEB, rel), 'utf8');

const ADOPTERS: Record<string, { file: string; mounts: RegExp; count: number }> = {
  find: { file: 'app/dashboard/[eventId]/vendors/_components/find-thumb-row.tsx', mounts: /<ThumbRow\b/g, count: 1 },
  guests: { file: 'app/dashboard/[eventId]/guests/_components/guests-screen.tsx', mounts: /<ThumbRow\b/g, count: 2 },
  // 🏠 Home › Events (owner 11 Nov 2026, "HOME IS THE PROFILE", v3 row 7): the thumb row folded into Home's ONE pinned
  // row (＋ Event is its action) and the search became the section's first row (`EventsFindInput`, the same Enter).
  events: { file: 'app/(hub)/dashboard/page.tsx', mounts: /<HomePinnedRow\b|<EventsFindInput\b/g, count: 2 },
  discover: { file: 'app/_components/frontdoor/front-door.tsx', mounts: /<DiscoverThumbRow\b/g, count: 1 },
  // The supplier: the ONE Clients screen (Build 2 #43: Events + Dates are one screen, "Check a date" folded into the day
  // bar) · a day — one per screen, two screens in one file.
  customers: { file: 'app/vendor-dashboard/customers/page.tsx', mounts: /<ThumbRow\b/g, count: 2 },
  money: { file: 'app/vendor-dashboard/customers/_components/money-segment.tsx', mounts: /<ThumbRow\b/g, count: 1 },
  page: { file: 'app/vendor-dashboard/website/_components/page-parts.tsx', mounts: /<ThumbRow\b/g, count: 1 },
  // People (and Memories, once it lands on the same component): the account row draws through the shared one.
  account: { file: 'app/dashboard/(account)/_components/account-thumb-row.tsx', mounts: /<ThumbRow\b/g, count: 1 },
  // /help and /features, signed in: the one help · features · guides search (owner 2026-10-25).
  how: { file: 'app/_components/how-search/how-search-row.tsx', mounts: /<ThumbRow\b/g, count: 1 },
};

function seats(html: string): string[] {
  return [...html.matchAll(/data-thumb-seat="([a-z]+)"/g)].map((m) => m[1]!);
}

describe('the row draws one order', () => {
  it('left · field · right · action — the main verb last, only one', () => {
    const html = renderToStaticMarkup(
      createElement(ThumbRow, {
        name: 'probe',
        // given out of order on purpose: the component owns the order, not the caller
        action: { icon: Plus, label: 'Add' },
        right: [{ menu: [{ key: 'a', label: 'A', icon: createElement(SlidersHorizontal) }], label: 'Sort', value: 'a', onPick: () => {} }],
        field: { placeholder: 'Search guests' },
        left: [
          { icon: ChevronsUpDown, label: 'Expand all' },
          { icon: SquareCheck, label: 'Select' },
          { icon: SquareCheck, label: 'A third left round is never drawn' },
        ],
      }),
    );
    assert.deepEqual(seats(html), ['round', 'round', 'field', 'menu', 'action']);
    expect(html.match(/data-thumb-seat="action"/g)?.length).toBe(1);
    expect(html).not.toContain('A third left round');
  });

  it('a lone verb sits at the right, after an empty seat', () => {
    const html = renderToStaticMarkup(createElement(ThumbRow, { name: 'money', action: { icon: Plus, label: 'Log a payment' } }));
    assert.deepEqual(seats(html), ['action']);
    expect(html.indexOf('aria-hidden')).toBeLessThan(html.indexOf('data-thumb-seat="action"'));
  });

  it('🔤 S9 · the worded action seat shows its word beside the icon, 44 px tall; a plain node seat stays icon only', () => {
    const btn = createElement('button', { className: 'ab' }, createElement('svg', { 'aria-hidden': true }), createElement('span', { className: 'lbl' }, 'Log a payment'));
    const worded = renderToStaticMarkup(createElement(ThumbRow, { name: 'money', action: { node: btn, worded: true } }));
    assert.deepEqual(seats(worded), ['action']);
    expect(worded).toMatch(/<span class="[^"]*\bactionWorded\b[^"]*" data-thumb-seat="action" data-thumb-worded="">/);
    const plain = renderToStaticMarkup(createElement(ThumbRow, { name: 'money', action: { node: btn } }));
    expect(plain).toMatch(/<span class="[^"]*\bactionNode\b[^"]*" data-thumb-seat="action">/);
    expect(plain).not.toContain('data-thumb-worded');
    // The CSS: the plain seat hides the word (icon only); the worded seat keeps it and is never shorter than 44 px.
    const css = read('components/thumb-row.module.css');
    expect(css).toMatch(/\.actionNode :global\(\.ab \.lbl\) \{ display: none; \}/);
    const rule = css.match(/\.actionWorded :global\(\.ab\) \{([^}]*)\}/)?.[1] ?? '';
    expect(rule).toMatch(/min-height: 44px/);
    expect(rule).not.toMatch(/display: none/);
    assert.doesNotMatch(css, /\.actionWorded[^{]*\.lbl/, 'something hides the worded seat\'s word');
  });

  it('🔤 S9 · the worded seat is a NAMED exception — only the screens listed here may use it', () => {
    /* Owner, 29 Nov 2026: Money's "Log a payment" shows its word — the one exception to icon-only. A new screen that
       wants a worded seat needs the owner's word and a row here, never a quiet `worded: true`. Dev labs mirror the
       shipped screen and are exempt. */
    // 🏪 Couple › Suppliers' face (owner 1 Dec 2026, "Approve it" — drawing `event_dashboard_simpler_2026-12-01` S1 draws
    // the words "Find suppliers" in the dock): the face's one main verb, worded.
    // 🏷 + the Service cards tab's "Add a service card" (owner 1 Dec 2026, "yes to all" on the five-tab drawing, frame
    //   `cards`: the one main button, worded, in the thumb zone).
    // The Service cards tab's worded "Add a service card": the same screen's seat, now set by its thumb row component
    // (search · Show & sort · Add, 1 Dec 2026) instead of inline on its page.
    const WORDED_SEATS = new Set([
      'app/vendor-dashboard/customers/_components/money-segment.tsx',
      'app/dashboard/[eventId]/vendors/_components/suppliers-face.tsx',
      'app/vendor-dashboard/services/_components/service-cards-thumb.tsx',
    ]);
    const found: string[] = [];
    const walk = (dir: string) => {
      for (const name of require('node:fs').readdirSync(join(WEB, dir), { withFileTypes: true }) as { name: string; isDirectory: () => boolean }[]) {
        if (name.name === 'node_modules' || name.name === '.next' || name.name === 'dev') continue;
        const rel = `${dir}/${name.name}`;
        if (name.isDirectory()) walk(rel);
        else if (rel === 'components/thumb-row.tsx') continue; // the seat's own definition
        else if (/\.tsx?$/.test(name.name) && !/\.(test|lab)\.tsx?$/.test(name.name) && /\bworded: true\b/.test(stripComments(read(rel)))) found.push(rel);
      }
    };
    for (const root of ['app', 'components', 'lib']) walk(root);
    assert.deepEqual(found.sort(), [...WORDED_SEATS].sort(), 'a worded thumb-row seat outside the named exception');
  });

  it('the row itself has no band — no glass on the row element', () => {
    const html = renderToStaticMarkup(createElement(ThumbRow, { name: 'probe', field: { placeholder: 'Search events' } }));
    const row = html.match(/<div[^>]*data-thumb-row="probe"[^>]*>/)![0];
    expect(row).not.toContain('sn-glass-row');
    expect(html).toContain('sn-glass-row'); // …the field carries it
  });
});

describe('every adopter mounts the one row', () => {
  for (const [name, a] of Object.entries(ADOPTERS)) {
    it(`${name} mounts it ${a.count}×`, () => {
      expect(read(a.file).match(a.mounts)?.length ?? 0).toBe(a.count);
    });
  }
  it('Find and Guests (List / Map) draw no band of their own', () => {
    // No glass of its own anywhere in Find's row file — the shared row draws every glass piece.
    expect(stripComments(read(ADOPTERS.find!.file))).not.toMatch(/sn-glass-row/);
    // Guests keeps the band only for the Select mode's pills (named in the PR as the remaining delta).
    expect(read(ADOPTERS.guests!.file)).toMatch(/selectMode && gview === 'list' \? `\$\{styles\.lower\} sn-glass-row` : styles\.lower/);
  });
});

describe('the supplier rows carry the one row, with no band', () => {
  for (const key of ['customers', 'money', 'page'] as const) {
    it(`${key}: every SupplierThumbRow hands in a row`, () => {
      const src = stripComments(read(ADOPTERS[key]!.file));
      const opens = [...src.matchAll(/<SupplierThumbRow\b/g)].length;
      expect(opens > 0, 'premise: no SupplierThumbRow').toBeTruthy();
      expect([...src.matchAll(/<SupplierThumbRow\b[^>]*?\brow=\{/g)].length).toBe(opens);
    });
  }
  it('a row-carrying SupplierThumbRow draws no band', () => {
    const src = stripComments(read('app/vendor-dashboard/_components/supplier-thumb-row.tsx'));
    const branch = src.slice(src.indexOf('if (row) {'), src.indexOf('}', src.indexOf('document.body', src.indexOf('if (row) {'))));
    expect(branch).toMatch(/className=\{styles\.lower\}/);
    expect(branch).not.toMatch(/sn-glass-row/);
  });
});

describe('placeholders name the place, short', () => {
  const files = [...Object.values(ADOPTERS).map((a) => a.file), 'app/_components/frontdoor/shell-thumb-rows.tsx'];
  const found: { file: string; words: string; alone: boolean }[] = [];
  for (const f of files) {
    const src = read(f);
    for (const m of src.matchAll(/placeholder(?:: '|=")([^'"]+)['"]/g)) {
      if (src.lastIndexOf('<ThumbRow', m.index) === -1 && !/placeholder: '/.test(m[0])) continue;
      // A field alone in its row: the row literal around it has no `action`, `left` or `right`.
      const start = src.lastIndexOf('<ThumbRow', m.index);
      const end = src.indexOf('/>', m.index);
      const block = src.slice(start, end);
      found.push({ file: f, words: m[1]!, alone: start !== -1 && !/\b(action|left|right)=/.test(block) });
    }
  }
  it('finds every placeholder (premise)', () => {
    assert.deepEqual(found.map((p) => p.words).sort(), 
      // Build 2 #43d (v113 `thumb()`): the one Clients screen says "Search clients"; the shell's Events search is untouched.
      // 🏠 "Search events" twice: the dock row (`EventsThumbRow`, kept for the thumb-row lab) and Home › Events' first row.
      // 19 Nov 2026: "Search clients" left this page for `ClientsSearch` (the search is the add) — pinned just below.
      ['Search events', 'Search events', 'Search events, people, suppliers', 'Search guests'].sort(),
    );
    assert.match(read('app/vendor-dashboard/customers/_components/clients-search.tsx'), /<SearchBox\s+placeholder="Search clients"/, 'the Clients search lost its two-word name');
  });
  it('≤ 3 words unless the field is alone in its row', () => {
    for (const p of found) {
      if (p.alone) continue;
      expect(p.words.split(/\s+/).length, `${p.file}: "${p.words}"`).toBeLessThanOrEqual(3);
    }
  });
  it('Memories draws through the shared page top — never a band of its own', () => {
    // 🏠 Since 11 Nov 2026 ("HOME IS THE PROFILE") Memories was a section of Home with `Memories ▾` · ⚙ as the shared
    // PinnedRow. 🔁 2 Dec 2026 (MY HOME SIMPLER, answer 8): it is its own page — the shared top (`AccountListTop`: your
    // name · Memories · count · sliders · ⚙) — and its search is still the page's first row.
    const f = 'app/dashboard/(account)/library/_components/memories-thumb.tsx';
    if (!existsSync(join(WEB, f))) return;
    const src = stripComments(read(f));
    expect(src).toMatch(/<AccountListTop\b/);
    expect(src).not.toMatch(/sn-glass-row/);
    expect(src).toMatch(/placeholder="Search memories"/);
  });
  it('People says the owner’s words, short', () => {
    const src = read('app/dashboard/(account)/people/_components/find-or-invite.tsx');
    expect(src).toMatch(/placeholder="Find or invite"/);
  });
  it('Find names the open category only while it stays short', () => {
    expect(findPlaceholder('all suppliers')).toBe('Search suppliers');
    for (const scope of ['Florists', 'Photo & video', 'Hair and makeup artists', 'Lights, sound and effects']) {
      expect(findPlaceholder(scope).split(/\s+/).length, scope).toBeLessThanOrEqual(3);
      expect(findPlaceholder(scope).length, scope).toBeLessThanOrEqual(21);
    }
    expect(read(ADOPTERS.find!.file)).toMatch(/placeholder: findPlaceholder\(scope\)/);
  });
});

describe('the signed-in top bar has no search', () => {
  it('the app shell and the front door hand `false` when signed in', () => {
    expect(read('app/_components/frontdoor/app-rail-shell.tsx')).toMatch(/search=\{searchSlot \?\? \(account\.signedIn \? false : undefined\)\}/);
    expect(read('app/_components/frontdoor/front-door.tsx')).toMatch(/search=\{account\.signedIn \? false : undefined\}/);
  });
  it('the shell draws neither search row for `false`', () => {
    const src = read('app/_components/frontdoor/front-door-shell.tsx');
    // `search` is the prop (read as `searchProp`), or `false` on a page that searches in its own bottom row (/help, /features — 2026-10-25),
    // or `false` for a signed-in viewer nobody handed a search (2026-11-01) — one rule, `topBarSearch` (`shell-page-search.ts`).
    expect(src).toMatch(/const search = topBarSearch\(\{[^}]*handed: searchProp,[^}]*signedIn: account\.signedIn,[^}]*pageHasOwnSearch: pageSearchPaths\?\.includes\(pathname \?\? ''\)/);
    expect(src).toMatch(/search === false \? null : \(\s*<div className="fd-searchwrap">/);
    expect(src).toMatch(/inApp \|\| search === false \? null : \(\s*<div className="fd-searchrow">/);
  });
  it('nothing mounts the old top-bar palette', () => {
    for (const f of ['app/_components/frontdoor/app-rail-shell.tsx', 'app/_components/frontdoor/front-door.tsx', 'app/_components/frontdoor/front-door-shell.tsx']) {
      expect(read(f), f).not.toMatch(/<HomeCommandBar\b/);
    }
  });
});

describe('the account rows search inside', () => {
  const REFUSED = /^\/(explore|marketplace|vendors|suppliers)(\/|$|\?)/;
  // Discover answers on Discover since 2026-10-24 (owner: "not a new screen") — its row is held by
  // `app/_components/frontdoor/discover-search-stays-on-page.test.ts`; `searchRowHref` still serves every scope.
  for (const scope of ['events', 'discover'] as const) {
    for (const q of ['seda', 'Cale & Ice', '  reyes  ']) {
      it(`${scope} "${q}" → the step-out destination, never a marketplace or a web-only path`, () => {
        const href = searchRowHref(q, scope);
        expect(href).toBeTruthy();
        const path = new URL(href!, 'https://x.test').pathname;
        expect(href).not.toMatch(REFUSED);
        expect(isStoreShellWebOnlyPath(path)).toBe(false);
        expect(new URL(href!, 'https://x.test').searchParams.get('q')).toBe(q.trim());
      });
    }
  }
  it('an empty field goes nowhere', () => {
    expect(searchRowHref('   ', 'events')).toBeNull();
  });
  it('the rows build no destination of their own', () => {
    const src = read('app/_components/frontdoor/shell-thumb-rows.tsx');
    expect(src).not.toMatch(/['`]\/(explore|\?q=|dashboard\/search)/);
    expect(src).toMatch(/marketplaceEscapeItem\(q, SEARCH_SCOPES\[scope\]\)/);
  });
});
