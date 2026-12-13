/**
 * shell-search.test.ts — a search started in the signed-in shell is answered
 * IN the shell.
 *
 * ── WHAT THE OWNER SAW (22 Oct 2026, iPhone, signed in) ─────────────────────
 * He searched "seda" from the shell's search and landed on `/explore?q=seda`:
 * the old top bar with "+ Create event", a second big search box, an
 * "Off-season savings" pill, "No suppliers match exactly… Clear all filters",
 * and no account bar. *"I tried to search for seda and brought me here away
 * from our shell."* Two hops took him out: the palette's row opened the public
 * front door (`/?q=`), and its results handed the words to the marketplace.
 *
 * ── THE PROPERTY ────────────────────────────────────────────────────────────
 *   1. Every search hop the shell offers — the palette's step-out row, in every
 *      scope — resolves, the way the router resolves it, to a page whose
 *      layouts draw the ACCOUNT BAR and the app top bar (never a doorway).
 *   2. The shell's results page renders the shared results view in its shell
 *      form, and the shell form draws no link to `/explore` or back to `/?q=`
 *      (rendered, not grepped — the defect was a link).
 *   3. A member's `/?q=` (old link, paste) is sent to the shell's results.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from './strip-comments';
import { SEARCH_SCOPES } from './search-scope';
import { SHELL_SEARCH_PATH, shellSearchHref } from './shell-search';
import { marketplaceEscapeItem } from '@/app/_components/frontdoor/command-escape';
import { signedInRootLanding } from '@/lib/sign-in-landing';

(globalThis as unknown as { React: unknown }).React = React;

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..');
const APP = join(WEB, 'app');
const code = (abs: string) => stripComments(readFileSync(abs, 'utf8'));

/**
 * Resolve a URL path to its `page.tsx` the way the App Router does: a literal
 * folder, else a route group `( )` holding it, else a dynamic `[ ]` segment.
 * Returns the page and every directory on the way (for the layout chain).
 */
function resolvePage(urlPath: string): { page: string; dirs: string[] } | null {
  const segs = urlPath.split('?')[0]!.split('#')[0]!.split('/').filter(Boolean);
  const walk = (dir: string, rest: string[], trail: string[]): { page: string; dirs: string[] } | null => {
    const here = [...trail, dir];
    if (rest.length === 0) {
      const page = join(dir, 'page.tsx');
      if (existsSync(page)) return { page, dirs: here };
    }
    const kids = readdirSync(dir).filter((k) => statSync(join(dir, k)).isDirectory() && !k.startsWith('_') && !k.startsWith('@'));
    if (rest.length > 0 && kids.includes(rest[0]!)) {
      const hit = walk(join(dir, rest[0]!), rest.slice(1), here);
      if (hit) return hit;
    }
    for (const g of kids.filter((k) => k.startsWith('(') && k.endsWith(')'))) {
      const hit = walk(join(dir, g), rest, here);
      if (hit) return hit;
    }
    if (rest.length > 0) {
      for (const d of kids.filter((k) => k.startsWith('[') && !k.startsWith('[['))) {
        const hit = walk(join(dir, d), rest.slice(1), here);
        if (hit) return hit;
      }
    }
    return null;
  };
  return walk(APP, segs, []);
}

/** The layouts a page renders inside, outermost first. */
function layoutsOf(dirs: string[]): string[] {
  return dirs.map((d) => join(d, 'layout.tsx')).filter((f) => existsSync(f));
}

/** Does this address land inside the account shell — the account bar and the app top bar? */
function landsInShell(href: string): { ok: boolean; why: string } {
  const hit = resolvePage(href);
  if (!hit) return { ok: false, why: `${href} resolves to no page` };
  const layouts = layoutsOf(hit.dirs).map((f) => ({ f, src: code(f) }));
  const doorway = layouts.find((l) => /variant="doorway"/.test(l.src));
  if (doorway) return { ok: false, why: `${href} renders inside a doorway layout (${doorway.f.slice(WEB.length)})` };
  const bar = layouts.find((l) => /<AccountBarSlot\b/.test(l.src) && /<AppRailShell\b/.test(l.src));
  if (!bar) return { ok: false, why: `${href} → ${hit.page.slice(WEB.length)}: no layout draws the account bar and the app top bar` };
  return { ok: true, why: '' };
}

test('premise: the resolver finds the doorway and the shell where they are', () => {
  // A resolver that resolved nothing would make every assertion below vacuous.
  // 🔄 2026-11-12: probed on /help — /explore is no longer a page (it forwards to Discover), so it resolves nowhere.
  assert.equal(landsInShell('/help').ok, false, '/help should resolve into the (shell) doorway layout');
  assert.match(landsInShell('/help').why, /doorway/);
  // 🔄 18 Nov 2026 (owner "unify home and discover"): `/` sits under the (hub) layout, which draws the account bar and the
  // app top bar for a member (and nothing for a stranger — the front door is drawn by the page then). So `/` is in it.
  assert.equal(landsInShell('/').ok, true, landsInShell('/').why);
  // 🔄 8 Dec 2026: probed on /dashboard/notifications — /dashboard/people is no longer a page (it is a row in
  // lib/legacy-redirects.ts that forwards to Home), so it would resolve to the [eventId] page instead.
  assert.equal(landsInShell('/dashboard/notifications').ok, true, landsInShell('/dashboard/notifications').why);
});

test('1 · the shell results page is a page of the account shell', () => {
  const r = landsInShell(SHELL_SEARCH_PATH);
  assert.ok(r.ok, r.why);
});

test('1 · the palette step-out row lands in the shell — every scope, every query', () => {
  let n = 0;
  for (const scope of Object.values(SEARCH_SCOPES)) {
    for (const q of ['seda', 'Seda Vertis North', 'doves & lilies', 'kasal?']) {
      const row = marketplaceEscapeItem(q, scope);
      assert.ok(row, `${scope.key}: no step-out row for "${q}"`);
      const r = landsInShell(row.href);
      assert.ok(r.ok, `${scope.key} "${q}": ${r.why}`);
      assert.equal(row.href, shellSearchHref(q), `${scope.key}: the row stopped carrying the words`);
      n += 1;
    }
  }
  assert.equal(n, Object.keys(SEARCH_SCOPES).length * 4);
});

test('2 · the results page renders the shared results view, in its shell form', () => {
  const page = resolvePage(SHELL_SEARCH_PATH)!.page;
  const src = code(page);
  assert.match(src, /<FrontDoorResults[\s\S]*?place="shell"/, 'the shell page stopped drawing the shared results view in shell form');
});

test('2 · the shell form draws no door out of the shell — rendered', async () => {
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { ShellOnward } = await import('@/app/_components/frontdoor/shell-search-onward');
  const find = { href: '/dashboard/S89E-TESTEVENT1/vendors', eventName: 'Cale & Ice' };
  let drawn = 0;
  for (const total of [0, 3]) {
    for (const findSuppliers of [null, find]) {
      const html = renderToStaticMarkup(React.createElement(ShellOnward, { query: 'seda', total, findSuppliers }));
      for (const href of [...html.matchAll(/href="([^"]*)"/g)].map((m) => m[1]!)) {
        assert.doesNotMatch(href, /^\/explore\b/, `total=${total}: the shell results link to the marketplace`);
        assert.doesNotMatch(href, /^\/(\?|$)/, `total=${total}: the shell results link back to the front door`);
      }
      if (total === 0) {
        // 4 · the empty state names what was searched and where.
        assert.match(html, /Nothing matches “seda”/, 'the empty state no longer names the words');
        assert.match(html, /your events, the suppliers on your events/, 'the empty state no longer says where it looked');
        assert.doesNotMatch(html, /filter|Off-season/i, 'the empty state talks about filters nobody set');
      }
      if (html) drawn += 1;
    }
  }
  assert.ok(drawn >= 3, 'premise: the onward block rendered nothing to judge');
  const r = landsInShell(find.href);
  assert.ok(r.ok || /\[eventId\]/.test(resolvePage(find.href)?.page ?? ''), 'the find row left the shell');
});

test('2 · in the shared view, the marketplace row lives only in the front-door branch', () => {
  const src = code(join(APP, '_components', 'frontdoor', 'front-door-results.tsx'));
  const branch = src.indexOf('{inShell ? (');
  assert.ok(branch > 0, 'the shell/front-door branch is gone — re-anchor');
  const shellSide = src.slice(branch, src.indexOf(') : (', branch));
  assert.match(shellSide, /<ShellOnward\b/, 'the shell side no longer draws ShellOnward');
  assert.doesNotMatch(shellSide, /\/explore/, 'the shell side links to the marketplace');
  // 🔄 2026-11-12: the marketplace is Discover's supplier view now — the one link is built by `discoverSupplierHref`
  // (`/?q=…&browse=1`), not a `/explore?q=` literal (owner: Find suppliers moved inside Discover).
  const explore = [...src.matchAll(/discoverSupplierHref\(new URLSearchParams\(\{ q: query \}\)\)/g)].map((m) => m.index!);
  assert.equal(explore.length, 1, 'expected exactly one marketplace link, in the front-door branch');
  assert.ok(explore[0]! > branch + shellSide.length, 'the marketplace link moved into the shell branch');
});

test('2 · Clear on the shell results stays in the shell', () => {
  const src = code(join(APP, '_components', 'frontdoor', 'front-door-results.tsx'));
  const clear = /<Link href=\{([^}]*)\} className="fd-sechead-go">/.exec(src);
  assert.ok(clear, 'the Clear link moved — re-anchor');
  assert.match(clear[1]!, /^place === 'shell' \? SHELL_SEARCH_PATH : DISCOVER_HREF$/, 'Clear on the shell results leaves the shell (it went to `/`)');
  assert.equal(landsInShell(SHELL_SEARCH_PATH).ok, true);
});

test('3 · a member’s /?q= answers ON Discover, in the shell form; a stranger’s stays on the front door', () => {
  // Superseded 2026-10-24 (owner: "we will show the result on the page itself. not a new screen"): `/` draws the
  // account bar and Discover's own search row for a member now, so the words stay on it. The shell FORM still holds:
  // the member's results on `/` are the same shell results (no door out to the marketplace) — `place="discover"`.
  const src = code(join(APP, '(hub)', 'page.tsx'));
  // 23 Nov 2026: the page's ONE redirect is a signed-in BARE `/` opening Home (`signedInRootLanding`) — a search
  // (`?q=`, even empty) is never it, so the words still answer here.
  assert.deepEqual(src.match(/redirect\(/g) ?? [], ['redirect('], 'app/(hub)/page.tsx gained a second redirect');
  assert.match(src, /if \(home\) redirect\(home\);/);
  for (const q of ['seda', '']) assert.equal(signedInRootLanding({ q }, { signedIn: true, isAnonymous: false, accountType: 'customer' }), null, 'app/(hub)/page.tsx sends a search somewhere else again');
  assert.match(src, /<FrontDoor[^>]*\bq=\{q\}/, 'the front door lost its query');
  const fd = code(join(APP, '_components', 'frontdoor', 'front-door.tsx'));
  assert.match(fd, /<FrontDoorResults[\s\S]*?place="discover"/, 'a member’s results on Discover are not the shell form');
  // 18 Nov 2026: the account bar is the (hub) layout's now — the one Home wears, never remounted between them.
  assert.equal(landsInShell('/').ok, true, 'Discover lost the account bar the in-place results rely on');
});
