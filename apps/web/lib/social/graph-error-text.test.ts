/**
 * A Graph refusal keeps Meta's own reason. On 2026-12-01 every ad launch failed with only
 * "Invalid parameter" stored, because the reason (error_user_title / error_user_msg) was dropped.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { graphErrorText } from './graph-error';

test('the user-facing reason and codes are kept, not just "Invalid parameter"', () => {
  const t = graphErrorText(
    { message: 'Invalid parameter', error_user_title: 'Missing budget sharing', error_user_msg: 'Must specify True or False.', code: 100, error_subcode: 4834011 },
    400,
  );
  assert.match(t, /Invalid parameter/);
  assert.match(t, /Missing budget sharing/);
  assert.match(t, /Must specify True or False/);
  assert.match(t, /code 100\/4834011/);
});

test('no error body falls back to the HTTP status; long text is capped', () => {
  assert.equal(graphErrorText(undefined, 502), 'Graph API HTTP 502');
  assert.ok(graphErrorText({ message: 'x'.repeat(900) }, 400).length <= 500);
});
