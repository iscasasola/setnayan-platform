/**
 * The Overview must carry the six jobs the owner actually does — and none of
 * their tiles may point nowhere.
 *
 * 🔑 THE DEFECT THIS PINS: "Pricing" — 52% of every admin action in the audit
 * record — appeared ZERO times on the page he lands on, while twelve queue tiles
 * reading zero did. A guard that only checked "the component is imported" would
 * have passed on a component rendering an empty list, so these assert the KEYS
 * and the MOUNT separately.
 */
import { adminViewHref } from '@/lib/admin/admin-pages';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const HERE = join(process.cwd(), 'app/admin');
const read = (rel: string) => readFileSync(join(HERE, rel), 'utf8');
/** Comments name the very things these rules ban, so strip them first. */
const code = (s: string) =>
  s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

const tile = code(read('_components/what-you-change.tsx'));
// The jobs left the Work landing with the old Overview (13 Nov 2026) and live on
// Insights › Overview now, where the approved drawing draws them.
const home = code(read('app-performance/_surfaces/admin-totals-surface.tsx'));

test('every tile resolves to a view of the live menu', () => {
  // 6 Dec 2026: the tiles name a `page:view` of ADMIN_MERGED_PAGES (the legacy shadow menu retired).
  const views = [...tile.matchAll(/view: '([a-z0-9-]+:[a-z0-9-]+)'/g)].map((m) => m[1]!);
  assert.equal(views.length, 6, `expected six jobs, found ${views.length}`);
  const dead = views.filter((v) => {
    try {
      adminViewHref(v);
      return false;
    } catch {
      return true;
    }
  });
  assert.deepEqual(
    dead,
    [],
    `these tiles point at views that no longer exist: ${dead.join(', ')}. ` +
      'A tile whose view is gone throws at render — fix the key, do not delete the check.',
  );
});

test('the job the owner does most is mounted on Insights › Overview', () => {
  // The whole reason this component exists. If the mount goes, so does the point.
  assert.match(home, /<WhatYouChange counts=\{whatYouChange\} \/>/);
  assert.match(tile, /key: 'pricing'/);
});

test('the tiles never re-type a destination', () => {
  // Two copies of an href always drift. Everything routes through hrefFor().
  assert.ok(
    !/href="\/admin\//.test(tile) && !/href: '\/admin\//.test(tile),
    'a tile hardcodes an /admin path — derive it from the live menu by `page:view` instead',
  );
  assert.match(tile, /href=\{hrefFor\(view\)\}/);
});

test('gold stays a rule and an icon, never text', () => {
  // In this repo the slot named `terracotta` IS the atelier gold (3.37:1 on the
  // page ground) — legal on an icon and a hairline, never on something read.
  const goldOnText = /className="[^"]*text-terracotta[^"]*"[^>]*>\s*\{(?:label|note)\}/.test(tile);
  assert.equal(goldOnText, false, 'gold is below the AA floor for text — use it on the icon/rule only');
  assert.match(tile, /text-terracotta[^"]*"\s*\/>/); // the icon carries it
});

test('the tiles never show a typed number — the counts come from the audit log', () => {
  // 🔑 THE DEFECT: the tiles printed "34 changes · 52%", a frozen snapshot of the
  // owner's log from May–Aug 2026, as if it were live. A digit followed by the
  // word "change" in the tile source is that snapshot coming back.
  assert.ok(
    !/\b\d+\s+changes?\b/.test(tile),
    'a tile types a change count — compute it from admin_audit_log (lib/admin/what-you-change.ts)',
  );
  assert.ok(!/share:\s*\d/.test(tile), 'a tile types a bar width — derive it from the live counts');
  assert.match(home, /fetchWhatYouChange\(admin\)/);
});

test('a failed count prints no number, never a zero', () => {
  const lib = code(read('../../lib/admin/what-you-change.ts'));
  assert.match(lib, /return null;/);
  assert.match(tile, /if \(count === null\) return null;/);
});
