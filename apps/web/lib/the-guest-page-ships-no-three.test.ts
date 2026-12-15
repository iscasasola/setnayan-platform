/**
 * THE GUEST PAGE SHIPS NO three.js IN ITS FIRST DOWNLOAD.
 *
 * Guest walk, live `/cale-ice`, 15 Dec 2026 (three days before the first real wedding): the guest page's first load
 * was ~0.9 MB of script, and one 382 KB chunk of it was all of three.js — listed in the page's own `<script>` tags,
 * evaluated at hydration, while the first screen still waited for its script to say "Tap or swipe up to unveil". The
 * 3D on this page (the veil, the reveals, the venue room) is all loaded on demand (`next/dynamic`); three came in by
 * two plain-data reads:
 *
 *   · `lib/seat-plan-look.ts` read the skin tones from `lib/gown/body/carmina.ts`, which imports three
 *     (now `lib/gown/body/skin-tones.ts`, no imports, re-exported by carmina);
 *   · the guests' seat map → `booth-vendor-card` → `kit/booth-templates.ts` read `CHASSIS_SPECS` from
 *     `kit/booth-chassis.tsx`, which imports three AND builds its geometry at module scope
 *     (now `kit/booth-chassis-specs.ts`, no imports, re-exported by booth-chassis).
 *
 * ── WHAT THIS CLAIMS, EXACTLY ──────────────────────────────────────────────────────────────────────────────
 * Walking the STATIC imports (`import … from`, `import '…'`, `export … from`; never `import type`, an all-`type`
 * specifier list, or a dynamic `import()`) from `app/[slug]/page.tsx` and `app/[slug]/layout.tsx`, no module that the
 * browser receives — one at or under a 'use client' file, stopping at 'use server' files (the client gets only a
 * reference to those) — imports `three` or anything under `three/`. A self-test proves the walk can see three where it
 * is (the venue room), and a population floor proves it still walks the page.
 *
 * Run: node --import tsx --test lib/the-guest-page-ships-no-three.test.ts (from apps/web)
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

import { stripComments } from './strip-comments';

const WEB = join(__dirname, '..');

/** The file's first statement is the directive (comments and whitespace before it allowed). */
const opensWith = (directive: string) => (src: string): boolean => new RegExp(`^\\s*['"]${directive}['"]`).test(stripComments(src));
const isClientModule = opensWith('use client');
const isServerActions = opensWith('use server');

function resolveSpec(from: string, spec: string): string | null {
  const base = spec.startsWith('@/') ? join(WEB, spec.slice(2)) : spec.startsWith('.') ? resolve(dirname(from), spec) : null;
  if (!base) return null;
  for (const c of [base, `${base}.tsx`, `${base}.ts`, join(base, 'index.tsx'), join(base, 'index.ts')]) {
    if (existsSync(c) && statSync(c).isFile() && /\.(tsx?|jsx?|mjs)$/.test(c)) return c;
  }
  return null;
}

/** The module specifiers a file loads at run time — type-only imports and dynamic `import()` are not loads. */
export function staticImports(src: string): string[] {
  const s = stripComments(src);
  const out: string[] = [];
  for (const m of s.matchAll(/(?:^|[;\n])\s*import\s+(type\s+)?([^'";]*?)\s*from\s*['"]([^'"]+)['"]/g)) {
    if (m[1]) continue;
    const clause = m[2]!.trim();
    const named = /^\{([\s\S]*)\}$/.exec(clause);
    if (named && named[1]!.split(',').map((n) => n.trim()).filter(Boolean).every((n) => n.startsWith('type '))) continue;
    out.push(m[3]!);
  }
  for (const m of s.matchAll(/(?:^|[;\n])\s*import\s*['"]([^'"]+)['"]/g)) out.push(m[1]!);
  for (const m of s.matchAll(/(?:^|[;\n])\s*export\s+(type\s+)?(?:\*(?:\s+as\s+\w+)?|\{[^}]*\})\s*from\s*['"]([^'"]+)['"]/g)) {
    if (!m[1]) out.push(m[2]!);
  }
  return out;
}

/** Every client-side module reached from the entries, and the chain to each bare package it imports. */
function walkClient(entries: string[]): { files: Set<string>; packages: Map<string, string[]> } {
  const files = new Set<string>();
  const packages = new Map<string, string[]>();
  const seen = new Set<string>();
  const queue: Array<{ file: string; client: boolean; chain: string[] }> = entries.map((f) => ({ file: f, client: false, chain: [f] }));
  while (queue.length) {
    const { file, client, chain } = queue.shift()!;
    const key = `${file}|${client}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const src = readFileSync(file, 'utf8');
    const inClient = client || isClientModule(src);
    if (inClient) files.add(file);
    for (const spec of staticImports(src)) {
      const target = resolveSpec(file, spec);
      if (!target) {
        if (inClient && !spec.startsWith('.') && !spec.startsWith('@/') && !packages.has(spec)) packages.set(spec, [...chain, spec]);
        continue;
      }
      const tsrc = readFileSync(target, 'utf8');
      if (inClient && isServerActions(tsrc)) continue;
      queue.push({ file: target, client: inClient, chain: [...chain, target] });
    }
  }
  return { files, packages };
}

const rel = (chain: string[]) => chain.map((p) => (p.startsWith('/') ? relative(WEB, p) : p)).join('\n    → ');
const threeIn = (packages: Map<string, string[]>) => [...packages].filter(([p]) => p === 'three' || p.startsWith('three/'));

test('the walk sees three where it is — the venue room imports it (self-test)', () => {
  const { packages } = walkClient([join(WEB, 'app/[slug]/venue/_components/guest-venue-3d.tsx')]);
  assert.ok(threeIn(packages).length > 0, 'the walker cannot see a three import — the guard below would pass blind');
  assert.deepEqual(staticImports(`import type { A } from 'three';\nimport { type B } from 'three';\nconst C = dynamic(() => import('three'));`), []);
  assert.deepEqual(staticImports(`import * as THREE from 'three';\nexport { X } from './x';\nexport type { Y } from './y';\nimport './side';`), ['three', './side', './x']);
});

test('the guest page (and its layout) ships no three.js', () => {
  const { files, packages } = walkClient([join(WEB, 'app/[slug]/page.tsx'), join(WEB, 'app/[slug]/layout.tsx')]);
  console.log(`# [guest-no-three] client modules walked: ${files.size} · packages: ${packages.size}`);
  // A tiny population is a broken walk, not a lean page.
  assert.ok(files.size >= 200, `walked only ${files.size} client modules from the guest page — the walk has stopped seeing it`);
  assert.ok(packages.has('react'), 'the walk no longer reaches react — it is not walking the client graph');
  const hits = threeIn(packages);
  assert.deepEqual(
    hits.map(([p, chain]) => `${p}:\n    ${rel(chain)}`),
    [],
    '\nthe guest page imports three.js statically — read plain data from a module without three, or load the 3D with next/dynamic',
  );
});
