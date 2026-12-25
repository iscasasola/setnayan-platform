/**
 * A refused file is said in words, and where the person can see it (shop walk, 25 Dec 2026): the Portfolio sheet said
 * "note.txt is text/plain — allowed: image/png, image/jpeg…" under the fold, and a framed photo was listed by the numbers
 * of its framing.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { filenameFromRef } from './file-upload';
import { typeWordsOf } from '@/lib/upload-type-words';
import { framedFileName } from '@/lib/photo-frame';
import { stripComments } from '@/lib/strip-comments';

const src = stripComments(readFileSync(new URL('./file-upload.tsx', import.meta.url), 'utf8'));

test('the kinds a box takes are named as people name them', () => {
  assert.equal(typeWordsOf(['image/png', 'image/jpeg', 'image/webp']), 'PNG, JPG or WEBP');
  assert.equal(typeWordsOf(['image/jpeg', 'image/jpg']), 'JPG');
  assert.equal(typeWordsOf(['audio/mpeg', 'audio/mp4', 'video/quicktime', 'application/pdf']), 'MP3, M4A, MOV or PDF');
  assert.doesNotMatch(src, /an unknown type|— allowed:/);
});

test('the refusal is brought into view', () => {
  assert.match(src, /if \(error\) errorRef\.current\?\.scrollIntoView\(\{ block: 'nearest' \}\)/);
  assert.match(src, /role="alert"\s+ref=\{errorRef\}/);
});

test('a framed photo is never named by its framing', () => {
  const stored = framedFileName('IMG_1.jpg', { focusX: 0.5, focusY: 0.5, zoom: 1, width: 1600, height: 1200 });
  assert.equal(filenameFromRef(`r2://m/vendors/x/portfolio/6aa64277-a207-4c51-96ae-c47d8cd41464-${stored}`), 'Photo.jpg');
  assert.equal(filenameFromRef('r2://m/vendors/x/portfolio/6aa64277-a207-4c51-96ae-c47d8cd41464-from-ana.jpg'), 'from-ana.jpg');
  assert.equal((src.match(/filename: rawFile\.name,/g) ?? []).length, 2);
  assert.doesNotMatch(src, /filename: file\.name,/);
});
