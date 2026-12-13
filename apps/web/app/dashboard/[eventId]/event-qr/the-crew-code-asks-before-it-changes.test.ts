/**
 * 💾 THE CREW PAIRING CODE: SAVE ONLY, AND IT ASKS BEFORE IT CHANGES (Phase 8 · Host 1, owner questions 45 and 46, 8 Dec:
 * "The crew pairing code gets Save only, because it is not a link" · "Regenerate the crew pairing code: ask first").
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

const WEB = join(__dirname, '..', '..', '..', '..');
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

test('the page is the one QR card in its save-only variant', () => {
  const page = read('app/dashboard/[eventId]/event-qr/page.tsx');
  assert.match(page, /<QrCard\b[\s\S]*?saveOnly[\s\S]*?\/>/);
  assert.doesNotMatch(page, /dangerouslySetInnerHTML/, 'a hand-made plate is back beside the card');
  assert.match(page, /<RegenerateCrewQr\b/);
  assert.doesNotMatch(page, /<SubmitButton[^>]*>\s*<RefreshCcw/, 'the old one-tap Regenerate is back');
});

test('save-only drops Share, Copy link and the NFC strip, and keeps the big plate', () => {
  const card = read('app/_components/qr-card.tsx');
  const at = card.indexOf('{saveOnly ? (');
  assert.ok(at > -1, 'the save-only branch is gone');
  const branch = card.slice(at, card.indexOf(') : (', at));
  assert.doesNotMatch(branch, /onClick=\{share\}|onClick=\{copy\}|<QrActions/);
  assert.match(branch, /<SaveFileLink[\s\S]*?brand/, 'Save is the one filled button');
  assert.match(card, /data-qr-plate=""/, 'the code still opens big');
});

test('Make a new code asks with the house confirm, and only a yes submits', () => {
  const c = read('app/dashboard/[eventId]/event-qr/_components/regenerate-crew-qr.tsx');
  assert.match(c, /useConfirm\(\)/);
  const ask = c.indexOf('await confirm(');
  const submit = c.indexOf('form.current?.requestSubmit()');
  assert.ok(ask > -1 && submit > ask, 'the form submits before it asks');
  assert.match(c, /e\.preventDefault\(\);/);
  assert.match(c, /if \(!ok\) return;/);
});
