/**
 * 📱 A ROW THAT TELLS YOU WHAT TO DO SAYS ALL OF IT (shop walk, 25 Dec 2026, 360 and 390 px).
 *
 * "Not set up yet — couples can’t s…", "You are the only Shop Manager — make s…": the half that was cut was the half the
 * row is there for. `DatesRow` already had `wrap` (two lines); these rows now use it. And the Badges page was 16 px wider
 * than the phone, because the badge pictures' clear edge stuck out of the last column.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

const read = (rel: string) => stripComments(readFileSync(join(process.cwd(), 'app/vendor-dashboard', rel), 'utf8'));

const ROWS: ReadonlyArray<readonly [string, string]> = [
  ['settings/settings-view.tsx', 'data="settings-getting-paid"'],
  ['settings/settings-view.tsx', 'data="settings-switch"'],
  ['settings/_components/help-sheet.tsx', 'data="settings-help"'],
  ['settings/_components/help-sheet.tsx', 'data={`help-${r.key}`}'],
  ['team/_components/helpers-view.tsx', 'data="helpers-step-down"'],
  ['team/_components/helpers-view.tsx', 'data="helpers-roles"'],
  ['team/_components/helpers-view.tsx', 'data="helpers-plan"'],
  ['shop/promote/_components/promote-rows.tsx', 'data={`promote-${r.key}`}'],
  ['shop/business/page.tsx', 'data="business-graphs"'],
  ['shop/business/page.tsx', 'data="business-track-record"'],
];

for (const [file, row] of ROWS) {
  test(`${row} may take two lines`, () => {
    const src = read(file);
    const at = src.indexOf(row);
    assert.ok(at > 0, `${row} is gone from ${file}`);
    assert.match(src.slice(at + row.length, at + row.length + 20), /^\s+wrap\s/, 'its line ends in "…" on a phone');
  });
}

test('the Badges page is never wider than the phone', () => {
  assert.match(read('shop/_components/badges-list.tsx'), /className="[^"]*overflow-x-clip[^"]*" data-awards-page=""/);
});
