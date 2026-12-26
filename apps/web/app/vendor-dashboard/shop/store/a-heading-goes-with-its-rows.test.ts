import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { narrow } from './_components/narrow-shelf';

/** A search or a Show pick that leaves a section with no row takes its heading away too, and gives it back after. */
type El = { style: { display: string; order: string }; children: El[]; is: string; dataset: Record<string, string>; textContent: string; up?: El; parentElement?: El } & Record<string, unknown>;
const el = (is: string, children: El[] = [], dataset: Record<string, string> = {}, textContent = ''): El => {
  const e = { style: { display: '', order: '' }, children, is, dataset, textContent } as El;
  for (const c of children) c.parentElement = e;
  const all = (x: El): El[] => x.children.flatMap((c) => [c, ...all(c)]);
  e.querySelectorAll = (q: string) => all(e).filter((c) => q.includes(c.is));
  e.closest = (q: string) => { let at: El | undefined = e; while (at && !q.includes(at.is)) at = at.parentElement; return at ?? null; };
  e.matches = (q: string) => q.includes(e.is);
  return e;
};
const row = (name: string, show: string) => el('data-store-row', [], { storeName: name, storeShow: show }, name);
const block = (...rows: El[]) => el('data-store-block', [el('data-store-list', rows)]);
const section = (...under: El[]) => el('data-tool-section', [el('h2'), ...under]);

test('a heading with no row left is not drawn; it comes back with its rows', () => {
  const on = section(block(row('Opened', 'on')));
  const found = section(block(row('Saved by guests', 'off'), row('Most viewed photos', 'off')));
  const mixed = section(block(row('Asked', 'off')), el('p'));
  const page = el('main', [on, found, mixed]);
  const was = globalThis.document;
  (globalThis as { document: unknown }).document = { querySelectorAll: page.querySelectorAll, querySelector: () => null };
  try {
    const drawn = () => [on, found, mixed].map((s) => s.style.display !== 'none');
    narrow('', 'on', 'listed', null);
    assert.deepEqual(drawn(), [true, false, true], 'a section that also holds something else stays');
    narrow('viewed', 'all', 'listed', null);
    assert.deepEqual(drawn(), [false, true, true]);
    narrow('', 'all', 'listed', null);
    assert.deepEqual(drawn(), [true, true, true]);
  } finally {
    (globalThis as { document: unknown }).document = was;
  }
});

test('a section is its heading, then what is under it', () => {
  assert.match(readFileSync('app/vendor-dashboard/_components/tool-page.tsx', 'utf8'), /<section data-tool-section=\{data \?\? label\}[^>]*>\s*<h2 [\s\S]*?<\/h2>\s*\{children\}\s*<\/section>/);
});
