/**
 * Saving a shop: a phone has no tooltip, so the reason is drawn, and "Try again" saves into the event that was picked.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8');

test('saving a shop: every error is words on the screen, never only a tooltip and never the database’s own', () => {
  const button = read('app/(shell)/explore/_components/save-vendor-button.tsx');
  assert.match(button, /role="alert"[^>]*data-save-supplier-failed=""[^>]*>\s*\{state\.message\}/);
  assert.match(button, /<PeekToast[^>]*tone="bad"[^>]*>\s*\{state\.message\}/);
  assert.match(button, /attemptSave\(state\.kind === 'error' \? state\.eventId : undefined\)/, '"Try again" saves into another event');
  const src = read('app/(shell)/explore/actions.ts');
  assert.doesNotMatch(src.slice(src.indexOf('export async function saveVendorToPicks(')), /message: \w*Error\??\.message|\?\? iError/);
});
