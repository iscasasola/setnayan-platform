/**
 * 🔒 THE OVERDUE STRIP IS A LOCK ALONE (owner 2 Dec 2026, phone screenshot: the red strip behind an overdue Today row
 * read "n't / ish / — / ent"). A red row only gives a little before it springs back, so the strip is too narrow for
 * words. The refusal is said in words by the message the release raises (`PUT_OFF_WORDS.refused`).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';

const SRC = stripComments(readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'two-way-drag.tsx'), 'utf8'));

test('the red strip carries no words — only the lock', () => {
  assert.doesNotMatch(SRC, /Can.t push/, 'the cut-off words came back on the red strip');
  assert.match(SRC, /\{red \? null : PUT_OFF_WORDS\.pane\}/, 'the red strip must draw no words');
  assert.match(SRC, /<Lock /, 'the red strip lost its lock');
});

test('the refusal is still said in words by the message', () => {
  const words = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'lib', 'today-put-off.ts'), 'utf8');
  assert.match(words, /refused: '[^']+'/);
});
