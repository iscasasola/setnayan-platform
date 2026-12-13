/**
 * 📅 "When is it?" for every type (Phase 8 Q16, owner 8 Dec 2026, board `layout-start-flow.html`): "Ships today: A
 * Get-together on most presets is never asked its date. Recommended: Yes. Only the simple shape may skip it."
 *
 * On /onboarding/simple the needs screen drew When only on the Simple shape, and the setup cards after it have no date
 * screen, so a host who picked any other preset made an event with no date: nothing on Today, the countdown or the
 * calendar. The server let it through for any preset. Both ends are held here.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { NEEDS_OF_PRESET, needsAreTheWholeOnboarding, type NeedPreset } from '@/lib/event-needs';

const HERE = join(process.cwd(), 'app/onboarding');
const read = (p: string) => readFileSync(join(HERE, p), 'utf8');

test('only the Simple preset is the whole onboarding: every other preset needs its date asked', () => {
  const shapes = Object.entries(NEEDS_OF_PRESET).map(([p, n]) => [p as NeedPreset, needsAreTheWholeOnboarding(n)] as const);
  assert.deepEqual(
    shapes.filter(([, whole]) => whole).map(([p]) => p),
    ['simple'],
    'a preset other than Simple became the whole form: its When would be optional',
  );
});

test('the Get-together needs screen draws When on every preset, required off the Simple shape', () => {
  const flow = read('simple/_components/simple-setup-flow.tsx');
  assert.match(flow, /when=\{\{ value: when, onChange: setWhen, dateExempt, required: !only \}\}/);
  assert.doesNotMatch(flow, /when=\{only \?/, 'When is drawn only on the Simple shape again');
  const step = read('_shared/needs-step.tsx');
  assert.match(step, /required=\{when\.required === true\}/, 'the date input does not carry required');
  assert.match(step, /When\{when\.required \? null : /, 'a required When still says (optional)');
});

test('the server refuses an empty date unless the posted rows are the Simple shape', () => {
  const act = read('simple/actions.ts');
  assert.match(
    act,
    /const undatedAllowed = needsPosted && event_date === '' && simpleShapePosted\(formData\.get\(SIMPLE_NEEDS_FIELD\)\);\s*if \(!dated && !undatedAllowed\) \{/,
  );
  assert.match(act, /return needsAreTheWholeOnboarding\(sanitizeNeeds\(parsed, defaultNeedsFor\('simple_event', scope\), scope\)\);/);
});
