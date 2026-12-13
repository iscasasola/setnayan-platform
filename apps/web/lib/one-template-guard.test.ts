/**
 * one-template-guard.test.ts — `lint:one-template` places every page in one of the five templates (consolidation
 * audit § 4.1), asks every Host and Admin page for PageMasthead, spares pop-up routes and pages that draw nothing,
 * and the committed baseline agrees with the tree (Phase 4 of the consolidation plan, owner 8 Dec 2026). The
 * repo-wide run is the CI step itself (`Lint one template`).
 *
 * 🛡 Sabotage, both directions (watched before this shipped, and in the PR body): a new `app/dashboard/[eventId]/x/
 * page.tsx` with no masthead, and a new top-level `app/zz-new/page.tsx`, each turned the CLI red (exit 1) naming the
 * file; removing them turned it green (exit 0).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { addressOf, drawsSomething, guard, isPopUpRoute, templateFindings, templateOf } from '../scripts/lint-one-template.mjs';

test('an address is read as the URL reads it: groups and slots dropped, intercepts kept', () => {
  assert.deepEqual(addressOf('app/(hub)/dashboard/[eventId]/page.tsx'), ['dashboard', '[eventId]']);
  assert.deepEqual(addressOf('app/papic/@rise/(.)pool/page.tsx'), ['papic', '(.)pool']);
  assert.deepEqual(addressOf('app/(shell)/page.tsx'), []);
});

test('every area sits in exactly one of the five templates; a split area reads its two segments', () => {
  assert.equal(templateOf('app/admin/users/page.tsx'), 'T-Admin');
  assert.equal(templateOf('app/dashboard/[eventId]/budget/page.tsx'), 'T-Host');
  assert.equal(templateOf('app/vendor-dashboard/clients/page.tsx'), 'T-Supplier');
  assert.equal(templateOf('app/[slug]/seat/page.tsx'), 'T-Guest');
  assert.equal(templateOf('app/(shell)/pricing/page.tsx'), 'T-Public');
  assert.equal(templateOf('app/(shell)/page.tsx'), 'T-Public', 'the front door');
  assert.equal(templateOf('app/(hub)/page.tsx'), 'T-Public', 'the front door, in the hub group');
  assert.equal(templateOf('app/(hub)/dashboard/page.tsx'), 'T-Host');
  assert.equal(templateOf('app/panood/control/[eventId]/page.tsx'), 'T-Host');
  assert.equal(templateOf('app/panood/program/[eventId]/page.tsx'), 'T-Guest');
  assert.equal(templateOf('app/panood/demo/page.tsx'), 'T-Public');
  assert.equal(templateOf('app/papic/try/page.tsx'), 'T-Public');
  assert.equal(templateOf('app/papic/guest/page.tsx'), 'T-Guest');
  assert.equal(templateOf('app/zz-brand-new/page.tsx'), null, 'a new area nobody placed');
  assert.equal(templateOf('app/(shell)/zz-new-landing/page.tsx'), 'T-Public', 'inside the doorway layout it is placed');
});

test('a page in no template is a finding; a Host page without a masthead is one; with one it is not', () => {
  const page = 'export default function P() { return <main><h1>x</h1></main>; }';
  assert.match(templateFindings(page, 'app/zz-brand-new/page.tsx', '/nowhere')[0]!.text, /in no template/);
  assert.match(templateFindings(page, 'app/dashboard/[eventId]/zz/page.tsx', '/nowhere')[0]!.text, /T-Host page without PageMasthead/);
  const worn = "import { PageMasthead } from '@/app/_components/page-masthead';\nexport default function P() { return <PageMasthead title=\"x\" />; }";
  assert.deepEqual(templateFindings(worn, 'app/dashboard/[eventId]/zz/page.tsx', '/nowhere'), []);
  assert.deepEqual(templateFindings(page, 'app/(shell)/zz/page.tsx', '/nowhere'), [], 'a public page keeps its own masthead');
});

test('a pop-up route and a page that draws nothing are not asked for a masthead', () => {
  assert.equal(isPopUpRoute('app/vendor-dashboard/@rise/(.)team/page.tsx'), true);
  assert.equal(isPopUpRoute('app/dashboard/[eventId]/page.tsx'), false);
  assert.equal(drawsSomething("import { redirect } from 'next/navigation';\nexport default function P() { redirect('/x'); }"), false);
  assert.equal(drawsSomething('export default function Slot() { return null; }'), false);
  assert.equal(drawsSomething('export default function P() { return <Body />; }'), true);
  const stub = "import { redirect } from 'next/navigation';\nexport default function P() { redirect('/x'); }";
  assert.deepEqual(templateFindings(stub, 'app/admin/old/page.tsx', '/nowhere'), []);
});

test('the committed baseline matches the tree, and the walk is not blind', () => {
  const { files, counts } = guard.scan();
  assert.ok(files >= guard.MIN_FILES, `scanned ${files} files — the walk has gone blind`);
  const baseline = guard.parseBaseline(readFileSync(guard.BASELINE_PATH, 'utf8'));
  assert.ok(Object.keys(baseline).length > 10, 'the baseline is suspiciously empty');
  assert.deepEqual(guard.compare(counts, baseline), [], 'a page outside the templates, or without its masthead, is new');
});
