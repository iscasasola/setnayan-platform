/** 🎛 The feel kit stays pasteable into a walk's browser tool (see `walk-feel-probes.ts`); the browser proof is
 *  `tests/e2e/the-feel-kit-sees-what-a-person-feels.spec.ts`. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WALK_FEEL_SOURCE } from './walk-feel-probes';

test('the pasteable kit parses on its own, with no imports, and defines all four checks', () => {
  assert.doesNotThrow(() => new Function(`return ${WALK_FEEL_SOURCE}`));
  assert.doesNotMatch(WALK_FEEL_SOURCE, /\brequire\(|\bimport\(/);
  for (const k of ['taps:', 'reach:', 'start:', 'read:']) assert.ok(WALK_FEEL_SOURCE.includes(k), k);
});
