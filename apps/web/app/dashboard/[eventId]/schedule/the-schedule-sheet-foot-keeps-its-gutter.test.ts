/**
 * GUARD — THE SCHEDULE SHEET'S OWN FOOT KEEPS ITS GUTTER (QA walk for the 18 Dec wedding, 15 Dec 2026).
 *
 * `ScheduleSheet` pins its two answers (`SheetFoot`: Cancel · Add moment) at the sheet's foot, with the sheet's 20 px
 * gutter (`px-5`). A tapped moment draws its OWN answers inside the form, so one rule pulls THAT foot out to the edges:
 * `margin: 1rem -1.25rem -1rem`. The rule was written `[data-sheet-body] [data-sheet-foot]`, meaning this sheet's body.
 * On 18 Nov the shared `Sheet` marked its own scroller `data-sheet-body` too — and the bare selector began to match
 * the sheet's own foot as well. Measured in Chromium at 390 × 844: Add a moment's foot spanned −20 → 410, its buttons
 * touched both screen edges (0 → 190, 200 → 390) and the sheet scrolled sideways (scrollWidth 410 in 390). At 1280 the
 * foot ran 20 px past the panel's right edge.
 *
 * Held here (sabotaged once and seen red): the pull-out rule is scoped to the body that is THIS sheet's own child, and
 * that body and the passed `foot` are siblings — so the sheet's own foot can never be a descendant the rule matches.
 * After: foot 0 → 390, buttons 20 → 190 and 200 → 370, no sideways scroll; a tapped moment's foot unchanged.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';

const HERE = dirname(fileURLToPath(import.meta.url));
const SHEET = stripComments(readFileSync(join(HERE, '_components', 'schedule-sheet.tsx'), 'utf8'));
const SHARED = stripComments(readFileSync(join(HERE, '..', '..', '..', '_components', 'sheet.tsx'), 'utf8'));

test('🔴 the pull-out rule names THIS sheet’s own body, never any sheet body', () => {
  const rules = [...SHEET.matchAll(/'([^']*\[data-sheet-foot\][^']*)\{margin:[^}]*\}'/g)].map((m) => m[1]!);
  assert.equal(rules.length, 1, 'expected exactly one margin rule on the foot');
  assert.equal(rules[0], '[data-schedule-sheet]>[data-sheet-body] [data-sheet-foot]', 'the rule reaches a foot outside this sheet’s own body again');
});

test('🔴 the sheet’s own foot is a sibling of its body, not inside it', () => {
  const frame = SHEET.slice(SHEET.indexOf('<div data-schedule-sheet={data}'), SHEET.indexOf('</Sheet>'));
  assert.match(frame, /<div className="[^"]*" data-sheet-body="">\s*\{children\}\s*<\/div>\s*\{foot\}/, 'the passed foot moved inside the body — the rule would pull it past the edges');
  assert.match(SHEET, /sticky bottom-0[^"]*\bpx-5\b[^"]*" data-sheet-foot=""/, 'the foot lost its gutter');
});

test('why the bare selector broke: the shared Sheet marks its scroller with the same attribute', () => {
  // If this ever stops being true the scoped rule is still right; this only records the cause.
  assert.match(SHARED, /<div data-sheet-body=""/);
});
